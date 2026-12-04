"""Exercise the application lifecycle with the installed runtime dependencies."""

import pytest

from src import main
from src.main import app


async def test_alignment_service_starts_and_stops():
    async with app.router.lifespan_context(app):
        assert app.title == "BeSync Alignment Engine"


async def fail_while_running():
    async with app.router.lifespan_context(app):
        raise RuntimeError("boom")


async def test_shutdown_runs_when_the_application_fails(monkeypatch):
    messages = []
    monkeypatch.setattr(main.logger, "info", messages.append, raising=False)

    with pytest.raises(RuntimeError, match="boom"):
        await fail_while_running()

    assert any("shutting down" in message for message in messages)
