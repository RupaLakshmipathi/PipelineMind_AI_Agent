"""Pytest fixtures for PipelineMind AI backend tests."""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.api.routes import get_hindsight_adapter
from app.core.config import Settings
from app.db.database import Base, create_db_engine, get_db
from app.main import create_app
from app.memory.hindsight_adapter import HindsightMemoryAdapter


@dataclass
class FakeVersionResponse:
    api_version: str = "1.3.2-test-double"


@dataclass
class FakeRetainResponse:
    success: bool
    bank_id: str
    items_count: int = 1
    operation_id: Optional[str] = None


@dataclass
class FakeRecallResult:
    id: str
    text: str
    type: str = "experience"
    document_id: Optional[str] = None
    context: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)
    tags: List[str] = field(default_factory=list)
    scores: Dict[str, float] = field(default_factory=lambda: {"semantic": 0.91})
    occurred_start: Optional[str] = None


@dataclass
class FakeRecallResponse:
    results: List[FakeRecallResult]


@dataclass
class FakeReflectResponse:
    text: str
    based_on: List[str] = field(default_factory=list)


@dataclass
class FakeListMemoriesResponse:
    items: List[FakeRecallResult]


class StatefulHindsightTestClient:
    """
    In-memory stateful test double matching hindsight-client 1.3.2 signatures.
    Used ONLY in automated unit/integration tests when no external Hindsight daemon is running.
    """

    def __init__(self, shared_store: Optional[Dict[str, List[Dict[str, Any]]]] = None) -> None:
        self.banks: Dict[str, Dict[str, Any]] = {}
        self.memories_by_bank: Dict[str, List[Dict[str, Any]]] = shared_store if shared_store is not None else {}

    def get_version(self) -> FakeVersionResponse:
        return FakeVersionResponse()

    def create_bank(self, bank_id: str, **kwargs: Any) -> Dict[str, Any]:
        self.banks[bank_id] = {"bank_id": bank_id, **kwargs}
        self.memories_by_bank.setdefault(bank_id, [])
        return self.banks[bank_id]

    def retain(
        self,
        bank_id: str,
        content: str,
        timestamp: Any = None,
        context: Optional[str] = None,
        document_id: Optional[str] = None,
        metadata: Optional[Dict[str, str]] = None,
        tags: Optional[List[str]] = None,
        **kwargs: Any,
    ) -> FakeRetainResponse:
        bucket = self.memories_by_bank.setdefault(bank_id, [])
        doc_id = document_id or f"doc-{uuid.uuid4().hex[:8]}"
        # Replace existing document_id (mirrors Hindsight document_id upsert semantics)
        bucket[:] = [item for item in bucket if item.get("document_id") != doc_id]
        bucket.append(
            {
                "id": f"mem-{uuid.uuid4().hex[:8]}",
                "text": content,
                "type": "experience",
                "document_id": doc_id,
                "context": context,
                "metadata": dict(metadata or {}),
                "tags": list(tags or []),
                "occurred_start": str(timestamp) if timestamp else None,
            }
        )
        return FakeRetainResponse(success=True, bank_id=bank_id, items_count=1, operation_id=f"op-{doc_id}")

    def recall(self, bank_id: str, query: str, **kwargs: Any) -> FakeRecallResponse:
        bucket = self.memories_by_bank.get(bank_id, [])
        q_tokens = {tok.strip(".,:;()[]{}\"'").lower() for tok in query.split() if len(tok.strip(".,:;()[]{}\"'")) >= 3}
        scored: List[tuple[int, Dict[str, Any]]] = []
        for item in bucket:
            haystack = f"{item['text']} {' '.join(item.get('tags', []))} {item.get('metadata', {})}".lower()
            overlap = sum(1 for tok in q_tokens if tok in haystack)
            if overlap > 0:
                scored.append((overlap, item))
        scored.sort(key=lambda pair: pair[0], reverse=True)
        results = [
            FakeRecallResult(
                id=item["id"],
                text=item["text"],
                type=item["type"],
                document_id=item["document_id"],
                context=item["context"],
                metadata=item["metadata"],
                tags=item["tags"],
                scores={"combined": round(min(0.99, 0.4 + 0.08 * score), 3)},
                occurred_start=item.get("occurred_start"),
            )
            for score, item in scored[:5]
        ]
        return FakeRecallResponse(results=results)

    def reflect(self, bank_id: str, query: str, **kwargs: Any) -> FakeReflectResponse:
        recalled = self.recall(bank_id=bank_id, query=query)
        if not recalled.results:
            return FakeReflectResponse(text="No relevant prior incident memories found.")
        inc_ids = [r.metadata.get("incident_id", r.document_id or r.id) for r in recalled.results]
        return FakeReflectResponse(
            text=f"Synthesized insight across prior incidents ({', '.join(inc_ids)}): check prior failed restarts and verified fixes.",
            based_on=inc_ids,
        )

    def list_memories(self, bank_id: str, limit: int = 100, **kwargs: Any) -> FakeListMemoriesResponse:
        bucket = self.memories_by_bank.get(bank_id, [])[:limit]
        return FakeListMemoriesResponse(
            items=[
                FakeRecallResult(
                    id=item["id"],
                    text=item["text"],
                    type=item["type"],
                    document_id=item["document_id"],
                    context=item["context"],
                    metadata=item["metadata"],
                    tags=item["tags"],
                )
                for item in bucket
            ]
        )


@pytest.fixture
def test_env(tmp_path: Path):
    """Build an isolated SQLite DB + FastAPI app with stateful Hindsight test double."""
    db_file = tmp_path / "test_pipelinemind.db"
    db_url = f"sqlite:///{db_file.as_posix()}"
    shared_memory_store: Dict[str, List[Dict[str, Any]]] = {}

    def make_client(settings: Settings):
        engine = create_db_engine(db_url)
        Base.metadata.create_all(bind=engine)
        TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

        def override_db():
            db = TestingSession()
            try:
                yield db
            finally:
                db.close()

        fake_hs_client = StatefulHindsightTestClient(shared_store=shared_memory_store)
        adapter = HindsightMemoryAdapter(settings=settings, client_factory=lambda: fake_hs_client)

        app = create_app()
        app.dependency_overrides[get_db] = override_db
        app.dependency_overrides[get_hindsight_adapter] = lambda: adapter
        return TestClient(app), engine, shared_memory_store

    settings = Settings(
        database_url=db_url,
        openai_api_key="",
        gemini_api_key="",
        llm_allow_heuristic_fallback=True,
        hindsight_base_url="http://127.0.0.1:8888",
        hindsight_bank_id="test-bank",
        band_enabled=False,
    )
    client, engine, store = make_client(settings)
    return {
        "client": client,
        "db_url": db_url,
        "settings": settings,
        "make_client": make_client,
        "memory_store": store,
    }
