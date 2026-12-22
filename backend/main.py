"""
main.py — DeepGuard AI FastAPI Application Entry Point.

Dev 1 owns:  auth, cases, scans, evidence, legal, workflow routers
Dev 2 owns:  detection agent, evidence agent, FIR routes
Dev 3 owns:  privacy_guardian middleware, chat router, notify router  ← THIS FILE IS PRE-WIRED FOR ALL
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.middleware.privacy_guardian import PrivacyGuardianMiddleware
from app.db import engine, Base

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s — %(message)s",
)
logger = logging.getLogger("deepguard.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if get_settings().database_migration_target:
        from app.migrate_hosted_database import migrate_hosted_database

        await migrate_hosted_database(get_settings().database_url, engine)

    # Create database tables on startup
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("Database tables created/verified")

    # Warmup ML models on startup (load into memory before first request)
    try:
        from app.services.scan_engine import load_models
        logger.info("Warming up ML models...")
        load_models()
        logger.info("ML models warmed up successfully")
    except ImportError as e:
        logger.warning(f"Scan engine module not found: {e} - models will load on first request")
    except Exception as e:
        logger.error(f"Failed to warmup ML models: {e} - models will load on first request", exc_info=True)

    yield
    # Teardown
    await engine.dispose()
    logger.info("Database connection closed")


def create_app() -> FastAPI:
    settings = get_settings()
    if settings.app_env == "production" and (
        len(settings.secret_key) < 32 or settings.secret_key == "change_me_to_a_strong_random_secret"
    ):
        raise RuntimeError("Set a random production SECRET_KEY before starting the API.")

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "DeepGuard AI — Deepfake detection, evidence archiving, legal escalation. "
            "API for cybercrime victims in India."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    if settings.pause_database_writes:
        @app.middleware("http")
        async def pause_mutations(request: Request, call_next):
            if request.method not in {"GET", "HEAD", "OPTIONS"}:
                return JSONResponse(
                    status_code=503,
                    content={"detail": "The database is being moved. Please try again shortly."},
                )
            return await call_next(request)

    # ── Privacy Guardian (Dev 3) ──────────────────────────────────────
    app.add_middleware(PrivacyGuardianMiddleware)

    # ── CORS ──────────────────────────────────────────────────────────
    # Added AFTER PrivacyGuardianMiddleware to ensure it is the OUTERMOST layer
    # and can add headers to error responses from the privacy middleware.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    from app.routers import auth, cases, evidence, scans

    for router in (auth.router, cases.router, scans.router, evidence.router):
        app.include_router(router, prefix="/api/v1")
    if not settings.lightweight_scanner:
        from app.routers import agent, chat, notify, takedown, workflow

        for router in (chat.router, notify.router, workflow.router, agent.router):
            app.include_router(router, prefix="/api/v1")
        app.include_router(takedown.router)

    # ── Health endpoints ──────────────────────────────────────────────
    @app.get("/health", tags=["Health"])
    async def health() -> dict:
        return {
            "status": "ok",
            "version": settings.app_version,
            "env": settings.app_env,
        }

    @app.get("/health/db", tags=["Health"])
    async def health_db() -> dict:
        try:
            async with engine.begin() as conn:
                from sqlalchemy import text

                await conn.execute(text("SELECT 1"))
            return {"db": "connected", "status": "ok"}
        except Exception as e:
            logger.error(f"Database connection failed: {e}")
            return {"db": "disconnected", "status": "error", "message": str(e)}

    logger.info(
        "DeepGuard AI started — env=%s, cors=%s",
        settings.app_env,
        settings.cors_origins,
    )
    return app


app = create_app()

if __name__ == "__main__":
    import uvicorn

    settings = get_settings()
    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=settings.app_env == "development",
    )
