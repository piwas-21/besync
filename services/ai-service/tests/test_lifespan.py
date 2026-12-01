"""Exercise the application lifecycle with the installed runtime dependencies."""

from src.main import app


async def test_alignment_service_starts_and_stops():
    async with app.router.lifespan_context(app):
        assert app.title == "BeSync Alignment Engine"
