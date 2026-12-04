"""
BeSync Alignment Engine - Matching Models

Pydantic schemas for matching API requests and responses.
"""

from datetime import datetime
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field

from .clock import utc_now


class DatingMode(str, Enum):
    """Dating mode enum matching backend schema."""
    SOCIAL = "SOCIAL"
    DATING = "DATING" 
    MARRIAGE = "MARRIAGE"


class ProfileData(BaseModel):
    """Profile data for alignment calculation."""
    id: str = Field(..., description="Profile UUID")
    user_id: str = Field(..., description="User UUID")
    display_name: str = Field(..., description="Display name")
    age: int = Field(..., ge=18, description="Age in years")
    gender: Optional[str] = Field(None, description="Gender identity")
    bio: Optional[str] = Field(None, description="Profile bio text")
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)
    dating_mode: DatingMode = Field(DatingMode.DATING, description="What user is looking for")
    karma_score: float = Field(5.0, ge=0, le=10, description="Reputation score")
    email_verified: bool = Field(False, description="Email verification status")
    photo_verified: bool = Field(False, description="Photo verification status")
    last_active: Optional[datetime] = Field(None, description="Last activity timestamp")


class AlignmentFactors(BaseModel):
    """Breakdown of alignment score by factor."""
    dating_mode: float = Field(..., ge=0, le=1, description="Mode compatibility (0-1)")
    location: float = Field(..., ge=0, le=1, description="Location proximity (0-1)")
    interests: float = Field(..., ge=0, le=1, description="Bio/interests similarity (0-1)")
    karma: float = Field(..., ge=0, le=1, description="Karma compatibility (0-1)")
    activity: float = Field(..., ge=0, le=1, description="Activity level match (0-1)")
    verification: float = Field(..., ge=0, le=1, description="Verification level (0-1)")


class AlignmentScore(BaseModel):
    """Alignment score result between two profiles."""
    profile_a_id: str = Field(..., description="First profile ID")
    profile_b_id: str = Field(..., description="Second profile ID")
    overall_score: float = Field(..., ge=0, le=1, description="Weighted overall alignment (0-1)")
    factors: AlignmentFactors = Field(..., description="Score breakdown by factor")
    compatibility_level: str = Field(..., description="Human-readable level")
    calculated_at: datetime = Field(default_factory=utc_now)

    @staticmethod
    def get_compatibility_level(score: float) -> str:
        """Convert numerical score to human-readable level."""
        if score >= 0.85:
            return "Highly Aligned"
        elif score >= 0.70:
            return "Strong Connection"
        elif score >= 0.55:
            return "Good Potential"
        elif score >= 0.40:
            return "Some Common Ground"
        else:
            return "Exploring Differences"


class AlignmentRequest(BaseModel):
    """Request to calculate alignment between two profiles."""
    profile_a: ProfileData = Field(..., description="First profile")
    profile_b: ProfileData = Field(..., description="Second profile")


class RecommendationRequest(BaseModel):
    """Request for profile recommendations."""
    user_id: str = Field(..., description="User ID to get recommendations for")
    limit: int = Field(10, ge=1, le=50, description="Max recommendations to return")
    min_score: float = Field(0.4, ge=0, le=1, description="Minimum alignment score")


class RecommendedProfile(BaseModel):
    """A recommended profile with alignment score."""
    profile: ProfileData
    alignment_score: float = Field(..., ge=0, le=1)
    compatibility_level: str


class RecommendationResponse(BaseModel):
    """Response with recommended profiles."""
    user_id: str
    recommendations: list[RecommendedProfile]
    generated_at: datetime = Field(default_factory=utc_now)
