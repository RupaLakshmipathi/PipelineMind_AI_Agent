"""
Standalone Band AI Desktop agent runner using the official band-sdk (v9.3.1).

Run this process when BAND_ENABLED=true, BAND_AGENT_ID, and BAND_API_KEY are set:
    python run_band_agent.py

It connects to Band Desktop rooms over WebSocket, listens for @mentions,
delegates incident analysis & feedback to the PipelineMind FastAPI backend,
and replies directly in the Band room.
"""

import asyncio
import logging
import sys
from typing import Any

import httpx
from band import Agent, AgentConfig, PlatformMessage
from band.core.protocols import AgentToolsProtocol
from band.core.simple_adapter import SimpleAdapter

from app.core.config import get_settings
from app.core.logging import configure_logging, redact_secrets

logger = logging.getLogger("pipelinemind.band_runner")


class PipelineMindBandAdapter(SimpleAdapter[Any]):
    """Band SimpleAdapter forwarding room turns to the PipelineMind FastAPI backend."""

    def __init__(self, backend_url: str) -> None:
        super().__init__()
        self.backend_url = backend_url.rstrip("/")

    async def on_message(
        self,
        msg: PlatformMessage,
        tools: AgentToolsProtocol,
        history: Any,
        participants_msg: str | None,
        contacts_msg: str | None,
        *,
        is_session_bootstrap: bool,
        room_id: str,
    ) -> None:
        if msg.sender_type == "System" or not msg.content.strip():
            await tools.no_reply("Ignoring empty or system message")
            return

        sender = msg.sender_name or msg.sender_id
        logger.info("Received Band message in room %s from %s", room_id, sender)

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"{self.backend_url}/api/band/message",
                    json={
                        "room_id": room_id,
                        "sender": sender,
                        "message": msg.content,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
            reply_text = data.get("reply_text") or "PipelineMind processed your request."
            await tools.send_message(content=reply_text)
        except Exception as exc:
            err = redact_secrets(str(exc))
            logger.error("Band-to-backend call failed: %s", err)
            await tools.send_message(
                content=f"[PipelineMind] Unable to complete request due to backend error: {err}"
            )


async def main() -> None:
    settings = get_settings()
    configure_logging([settings.band_api_key, settings.openai_api_key, settings.gemini_api_key], debug=settings.debug)

    if not settings.band_enabled:
        logger.error("BAND_ENABLED is false. Set BAND_ENABLED=true in .env before running Band agent.")
        sys.exit(1)
    if not settings.band_agent_id or settings.band_agent_id.startswith("your-"):
        logger.error("BAND_AGENT_ID is missing or placeholder.")
        sys.exit(1)
    if not settings.band_api_key or settings.band_api_key.startswith("band_live_your"):
        logger.error("BAND_API_KEY is missing or placeholder.")
        sys.exit(1)

    adapter = PipelineMindBandAdapter(backend_url=settings.backend_public_url)
    base_url = settings.band_base_url.rstrip("/")
    ws_url = base_url.replace("https://", "wss://").replace("http://", "ws://") + "/api/v1/socket/websocket"

    agent = Agent.create(
        adapter=adapter,
        agent_id=settings.band_agent_id.strip(),
        api_key=settings.band_api_key.strip(),
        ws_url=ws_url,
        rest_url=base_url,
        config=AgentConfig(auto_subscribe_existing_rooms=True),
    )
    logger.info("Starting PipelineMind Band agent (agent_id=%s)...", settings.band_agent_id)
    await agent.run_forever()


if __name__ == "__main__":
    asyncio.run(main())
