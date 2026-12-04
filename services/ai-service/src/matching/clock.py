"""
UTC clock of the matching module.
"""

from datetime import datetime, timezone


def utc_now() -> datetime:
    """Current UTC time, naive: the form this API has always accepted and returned."""
    return as_naive_utc(datetime.now(timezone.utc))


def as_naive_utc(value: datetime) -> datetime:
    """A timestamp with an offset converted to naive UTC; a naive one is already UTC."""
    if value.tzinfo is None:
        return value
    return value.astimezone(timezone.utc).replace(tzinfo=None)
