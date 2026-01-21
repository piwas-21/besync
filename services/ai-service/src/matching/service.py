"""
BeSync Alignment Engine - Matching Service

Business logic for profile matching and recommendations.
"""

from datetime import datetime
from typing import Optional
import structlog

from .models import (
    ProfileData,
    AlignmentScore,
    AlignmentRequest,
    RecommendationRequest,
    RecommendationResponse,
    RecommendedProfile,
)
from .algorithms import (
    calculate_alignment_factors,
    calculate_overall_score,
    DEFAULT_WEIGHTS,
)


logger = structlog.get_logger(__name__)


class MatchingService:
    """
    Core matching service for BeSync Alignment Engine.
    
    Provides alignment scoring and recommendation functionality.
    """
    
    def __init__(self):
        """Initialize matching service."""
        self.weights = DEFAULT_WEIGHTS
        logger.info("MatchingService initialized", weights=self.weights)
    
    def calculate_alignment(
        self,
        profile_a: ProfileData,
        profile_b: ProfileData
    ) -> AlignmentScore:
        """
        Calculate alignment score between two profiles.
        
        Returns detailed breakdown of compatibility factors.
        """
        logger.info(
            "Calculating alignment",
            profile_a_id=profile_a.id,
            profile_b_id=profile_b.id
        )
        
        # Calculate individual factors
        factors = calculate_alignment_factors(profile_a, profile_b)
        
        # Calculate weighted overall score
        overall_score = calculate_overall_score(factors, self.weights)
        
        # Determine compatibility level
        compatibility_level = AlignmentScore.get_compatibility_level(overall_score)
        
        result = AlignmentScore(
            profile_a_id=profile_a.id,
            profile_b_id=profile_b.id,
            overall_score=round(overall_score, 4),
            factors=factors,
            compatibility_level=compatibility_level,
            calculated_at=datetime.utcnow(),
        )
        
        logger.info(
            "Alignment calculated",
            overall_score=result.overall_score,
            compatibility_level=compatibility_level
        )
        
        return result
    
    async def get_recommendations(
        self,
        user_profile: ProfileData,
        candidate_profiles: list[ProfileData],
        limit: int = 10,
        min_score: float = 0.4
    ) -> list[RecommendedProfile]:
        """
        Get recommended profiles for a user.
        
        Calculates alignment with all candidates and returns top matches.
        
        Args:
            user_profile: The user's profile
            candidate_profiles: List of potential matches
            limit: Maximum recommendations to return
            min_score: Minimum alignment score threshold
            
        Returns:
            List of recommended profiles sorted by alignment score
        """
        logger.info(
            "Generating recommendations",
            user_id=user_profile.user_id,
            candidate_count=len(candidate_profiles),
            limit=limit,
            min_score=min_score
        )
        
        recommendations = []
        
        for candidate in candidate_profiles:
            # Skip self-matching
            if candidate.user_id == user_profile.user_id:
                continue
            
            # Calculate alignment
            alignment = self.calculate_alignment(user_profile, candidate)
            
            # Filter by minimum score
            if alignment.overall_score >= min_score:
                recommendations.append(
                    RecommendedProfile(
                        profile=candidate,
                        alignment_score=alignment.overall_score,
                        compatibility_level=alignment.compatibility_level,
                    )
                )
        
        # Sort by alignment score (descending)
        recommendations.sort(key=lambda r: r.alignment_score, reverse=True)
        
        # Limit results
        top_recommendations = recommendations[:limit]
        
        logger.info(
            "Recommendations generated",
            total_above_threshold=len(recommendations),
            returned=len(top_recommendations)
        )
        
        return top_recommendations
    
    def get_mutual_alignment(
        self,
        profile_a: ProfileData,
        profile_b: ProfileData
    ) -> dict:
        """
        Get mutual alignment between two profiles.
        
        Calculates both directions and returns combined result.
        Useful for showing mutual interest levels.
        """
        # Alignment is symmetric in our current implementation
        # But this method allows for future asymmetric factors
        alignment = self.calculate_alignment(profile_a, profile_b)
        
        return {
            "profile_a_id": profile_a.id,
            "profile_b_id": profile_b.id,
            "mutual_score": alignment.overall_score,
            "compatibility_level": alignment.compatibility_level,
            "is_strong_match": alignment.overall_score >= 0.7,
            "factors": alignment.factors,
        }


# Singleton instance for dependency injection
_matching_service: Optional[MatchingService] = None


def get_matching_service() -> MatchingService:
    """Get or create the matching service singleton."""
    global _matching_service
    if _matching_service is None:
        _matching_service = MatchingService()
    return _matching_service
