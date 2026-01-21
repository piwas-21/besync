"""
BeSync Alignment Engine - Matching Router

FastAPI endpoints for alignment scoring and recommendations.
"""

from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
import structlog

from .models import (
    ProfileData,
    AlignmentScore,
    AlignmentRequest,
    RecommendationResponse,
    RecommendedProfile,
)
from .service import MatchingService, get_matching_service


logger = structlog.get_logger(__name__)

router = APIRouter()


@router.post(
    "/alignment",
    response_model=AlignmentScore,
    summary="Calculate alignment score",
    description="Calculate compatibility score between two profiles with factor breakdown."
)
async def calculate_alignment(
    request: AlignmentRequest,
    service: MatchingService = Depends(get_matching_service)
) -> AlignmentScore:
    """
    Calculate alignment score between two profiles.
    
    Returns:
        AlignmentScore with overall score and factor breakdown
    """
    try:
        result = service.calculate_alignment(request.profile_a, request.profile_b)
        return result
    except Exception as e:
        logger.error("Alignment calculation failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to calculate alignment: {str(e)}"
        )


@router.post(
    "/recommendations",
    response_model=RecommendationResponse,
    summary="Get profile recommendations",
    description="Get recommended profiles based on alignment scores."
)
async def get_recommendations(
    user_profile: ProfileData,
    candidates: list[ProfileData],
    limit: int = 10,
    min_score: float = 0.4,
    service: MatchingService = Depends(get_matching_service)
) -> RecommendationResponse:
    """
    Get recommended profiles for a user.
    
    Note: In production, candidates would be fetched from database.
    This endpoint accepts candidates list for flexibility and testing.
    
    Args:
        user_profile: The user's profile data
        candidates: List of candidate profiles to evaluate
        limit: Maximum number of recommendations (default: 10)
        min_score: Minimum alignment score threshold (default: 0.4)
        
    Returns:
        RecommendationResponse with sorted list of recommendations
    """
    try:
        recommendations = await service.get_recommendations(
            user_profile=user_profile,
            candidate_profiles=candidates,
            limit=limit,
            min_score=min_score
        )
        
        return RecommendationResponse(
            user_id=user_profile.user_id,
            recommendations=recommendations,
            generated_at=datetime.utcnow()
        )
    except Exception as e:
        logger.error("Recommendation generation failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate recommendations: {str(e)}"
        )


@router.post(
    "/mutual",
    summary="Check mutual alignment",
    description="Check mutual alignment between two profiles."
)
async def check_mutual_alignment(
    request: AlignmentRequest,
    service: MatchingService = Depends(get_matching_service)
) -> dict:
    """
    Check mutual alignment between two profiles.
    
    Returns mutual score and whether it's a strong match.
    """
    try:
        result = service.get_mutual_alignment(request.profile_a, request.profile_b)
        return result
    except Exception as e:
        logger.error("Mutual alignment check failed", error=str(e))
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to check mutual alignment: {str(e)}"
        )


@router.get(
    "/factors",
    summary="Get alignment factors info",
    description="Get information about alignment factors and their weights."
)
async def get_factors_info() -> dict:
    """
    Get information about alignment factors used in scoring.
    """
    from .algorithms import DEFAULT_WEIGHTS
    
    return {
        "factors": {
            "dating_mode": {
                "weight": DEFAULT_WEIGHTS.dating_mode,
                "description": "Compatibility based on dating intentions (SOCIAL/DATING/MARRIAGE)"
            },
            "location": {
                "weight": DEFAULT_WEIGHTS.location,
                "description": "Geographic proximity score"
            },
            "interests": {
                "weight": DEFAULT_WEIGHTS.interests,
                "description": "Bio/interests text similarity"
            },
            "karma": {
                "weight": DEFAULT_WEIGHTS.karma,
                "description": "Reputation/karma score compatibility"
            },
            "activity": {
                "weight": DEFAULT_WEIGHTS.activity,
                "description": "Activity level matching"
            },
            "verification": {
                "weight": DEFAULT_WEIGHTS.verification,
                "description": "Profile verification level"
            },
        },
        "total_weight": 1.0,
        "score_range": {"min": 0.0, "max": 1.0},
        "compatibility_levels": [
            {"min_score": 0.85, "level": "Highly Aligned"},
            {"min_score": 0.70, "level": "Strong Connection"},
            {"min_score": 0.55, "level": "Good Potential"},
            {"min_score": 0.40, "level": "Some Common Ground"},
            {"min_score": 0.00, "level": "Exploring Differences"},
        ]
    }
