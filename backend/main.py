"""
main.py — DeepGuard AI FastAPI Application Entry Point.

Dev 1 owns:  auth, cases, scans, evidence, legal, workflow routers
Dev 2 owns:  detection agent, evidence agent, FIR routes
Dev 3 owns:  privacy_guardian middleware, chat router, notify router  ← THIS FILE IS PRE-WIRED FOR ALL
"""

import logging
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.middleware.privacy_guardian import PrivacyGuardianMiddleware
from app.routers import chat, notify
from app.db import engine, Base

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s — %(message)s",
)
logger = logging.getLogger("deepguard.main")


@asynccontextmanager
async def lifespan(app: FastAPI):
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

    # ── Dev 3 Routers ─────────────────────────────────────────────────
    app.include_router(chat.router, prefix="/api/v1")
    app.include_router(notify.router, prefix="/api/v1")

    # ── Dev 1/2 Routers ──
    from app.routers import (
        scans,
        auth as auth_router,
        cases,
        evidence,
        workflow as workflow_router,
        agent,
        takedown,
    )

    app.include_router(auth_router.router, prefix="/api/v1")
    app.include_router(cases.router, prefix="/api/v1")
    app.include_router(scans.router, prefix="/api/v1")
    app.include_router(evidence.router, prefix="/api/v1")
    app.include_router(workflow_router.router, prefix="/api/v1")
    app.include_router(agent.router, prefix="/api/v1")
    app.include_router(takedown.router)
    # app.include_router(legal.router, prefix="/api/v1")     # Dev 1
    # app.include_router(admin.router, prefix="/api/v1")     # Dev 1
    # ── Serve generated PDFs at /pdfs/<case_id>/evidence.pdf ────────────────
    _pdfs_dir = Path(__file__).resolve().parent / "pdfs"
    _pdfs_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/pdfs", StaticFiles(directory=str(_pdfs_dir)), name="pdfs")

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
