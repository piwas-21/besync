"""
BeSync Alignment Engine - FastAPI Application Entry Point

High-Frequency Alignment Engine for intelligent social synchronization,
compatibility analysis, and content moderation.
"""

from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import structlog

# Configure structured logging
logging.basicConfig(level=logging.INFO, format="%(message)s")
structlog.configure(
    processors=[
        structlog.stdlib.filter_by_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.dev.ConsoleRenderer()
    ],
    wrapper_class=structlog.stdlib.BoundLogger,
    context_class=dict,
    logger_factory=structlog.stdlib.LoggerFactory(),
    cache_logger_on_first_use=True,
)

logger = structlog.get_logger(__name__)

# Import routers
from src.matching.router import router as matching_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler for startup/shutdown events."""
    # Startup
    logger.info("🚀 BeSync Alignment Engine starting...")
    logger.info("📊 Matching module loaded")
    # Initialize connections (Redis, Neo4j, etc.) - future
    try:
        yield
    finally:
        # Shutdown: runs even when the application stops with an error
        logger.info("👋 BeSync Alignment Engine shutting down...")
        # Cleanup connections


app = FastAPI(
    title="BeSync Alignment Engine",
    description="""
    High-Frequency Alignment Engine for BeSync's Social Synchronization Protocol.
    
    ## Features
    
    - **Alignment Scoring** - Multi-factor compatibility calculation
    - **Recommendations** - Intelligent profile matching
    - **Mutual Alignment** - Bidirectional compatibility analysis
    
    ## Core Philosophy
    
    > "Synchronization, not matching. Depth, not speed."
    
    The Alignment Engine uses a weighted multi-factor approach to find genuine
    connections rather than superficial matches.
    """,
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",  # Core API
        "http://localhost:5173",  # Vite dev
        "https://besync.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    """Health check endpoint for container orchestration."""
    return {
        "status": "healthy",
        "service": "besync-alignment-engine",
        "version": "0.1.0"
    }


@app.get("/")
async def root():
    """Root endpoint with service information."""
    return {
        "service": "BeSync Alignment Engine",
        "version": "0.1.0",
        "description": "Social Synchronization Protocol - Alignment Module",
        "modules": {
            "matching": {
                "status": "active",
                "endpoints": "/api/matching/*"
            },
            "concierge": {
                "status": "planned",
                "description": "AI Wingman - chat suggestions"
            },
            "moderation": {
                "status": "planned",
                "description": "Content moderation"
            }
        },
        "documentation": {
            "swagger": "/docs",
            "redoc": "/redoc"
        }
    }


# Register routers
app.include_router(
    matching_router,
    prefix="/api/matching",
    tags=["Matching & Alignment"]
)
