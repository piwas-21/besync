"""
TrueMatch AI Service - FastAPI Application Entry Point

The AI Wingman / Concierge service for intelligent chat assistance,
matching algorithm support, and content moderation.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

# Import routers (will be created)
# from src.concierge.router import router as concierge_router
# from src.matching.router import router as matching_router
# from src.moderation.router import router as moderation_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler for startup/shutdown events."""
    # Startup
    print("🚀 TrueMatch AI Service starting...")
    # Initialize connections (Redis, Neo4j, etc.)
    yield
    # Shutdown
    print("👋 TrueMatch AI Service shutting down...")
    # Cleanup connections


app = FastAPI(
    title="TrueMatch AI Service",
    description="AI Wingman, Matching Engine, and Content Moderation",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure properly for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    """Health check endpoint for container orchestration."""
    return {"status": "healthy", "service": "ai-service"}


@app.get("/")
async def root():
    """Root endpoint with service information."""
    return {
        "service": "TrueMatch AI Service",
        "version": "0.1.0",
        "modules": ["concierge", "matching", "moderation"],
    }


# Register routers (uncomment when created)
# app.include_router(concierge_router, prefix="/api/concierge", tags=["Concierge"])
# app.include_router(matching_router, prefix="/api/matching", tags=["Matching"])
# app.include_router(moderation_router, prefix="/api/moderation", tags=["Moderation"])
