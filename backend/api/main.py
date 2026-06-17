"""
BioLens Backend — FastAPI application
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from loguru import logger
import sys

from api.routes import structure, alignment, analysis, dl, ai, reports, fetch

# ── Logging ──────────────────────────────────────────────────────────────────
logger.remove()
logger.add(sys.stderr, format="<green>{time:HH:mm:ss}</green> | <level>{level}</level> | {message}", level="INFO")

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="BioLens API",
    version="0.3.0",
    description="Structural biology analysis backend for BioLens desktop application",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "file://"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routes ────────────────────────────────────────────────────────────────────
app.include_router(structure.router,  prefix="/structure",  tags=["structure"])
app.include_router(alignment.router,  prefix="/alignment",  tags=["alignment"])
app.include_router(analysis.router,   prefix="/analysis",   tags=["analysis"])
app.include_router(dl.router,         prefix="/dl",         tags=["deep-learning"])
app.include_router(ai.router,         prefix="/ai",         tags=["ai"])
app.include_router(reports.router,    prefix="/reports",    tags=["reports"])
app.include_router(fetch.router,      prefix="/fetch",      tags=["fetch"])

@app.get("/health")
async def health():
    return {"status": "ok", "version": "0.3.0"}

logger.info("BioLens backend initialized")
