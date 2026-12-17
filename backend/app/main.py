"""FastAPI application entrypoint for PipelineMind AI."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.db.database import SessionLocal, init_db
from app.simulator.engine import seed_simulated_pipelines


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    configure_logging(
        secrets_to_redact=[
            settings.openai_api_key,
            settings.gemini_api_key,
            settings.hindsight_api_key,
            settings.band_api_key,
        ],
        debug=settings.debug,
    )
    init_db()
    db = SessionLocal()
    try:
        seed_simulated_pipelines(db)
    finally:
        db.close()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description="Self-learning ETL/ELT incident troubleshooting agent powered by Hindsight.",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(router)
    return app


app = create_app()
