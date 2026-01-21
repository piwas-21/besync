"""
BeSync Alignment Engine - Matching Module

Multi-factor compatibility scoring and profile recommendation system.
"""

from .router import router
from .service import MatchingService
from .models import AlignmentScore, ProfileData, RecommendationRequest

__all__ = [
    "router",
    "MatchingService",
    "AlignmentScore",
    "ProfileData",
    "RecommendationRequest",
]
