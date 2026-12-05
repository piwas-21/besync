"""
BeSync Alignment Engine - Matching Module Tests

Unit tests for alignment algorithms and service.
"""

import pytest
from datetime import datetime, timedelta, timezone

from src.matching.clock import utc_now
from src.matching.models import ProfileData, DatingMode, AlignmentFactors
from src.matching.algorithms import (
    calculate_dating_mode_score,
    calculate_location_score,
    calculate_interests_score,
    calculate_karma_score,
    calculate_activity_score,
    calculate_alignment_factors,
    calculate_overall_score,
)
from src.matching.service import MatchingService


# Test fixtures
@pytest.fixture
def profile_a() -> ProfileData:
    """Create test profile A."""
    return ProfileData(
        id="profile-a-123",
        user_id="user-a-123",
        display_name="Alice",
        age=28,
        gender="female",
        bio="Love hiking, photography, and exploring new coffee shops",
        latitude=52.3676,  # Amsterdam
        longitude=4.9041,
        dating_mode=DatingMode.DATING,
        karma_score=7.5,
        email_verified=True,
        photo_verified=True,
        last_active=utc_now() - timedelta(hours=2),
    )


@pytest.fixture
def profile_b() -> ProfileData:
    """Create test profile B - similar to A."""
    return ProfileData(
        id="profile-b-456",
        user_id="user-b-456",
        display_name="Bob",
        age=30,
        gender="male",
        bio="Enjoy hiking outdoors and finding the best coffee in town",
        latitude=52.3702,  # Amsterdam (nearby)
        longitude=4.8952,
        dating_mode=DatingMode.DATING,
        karma_score=8.0,
        email_verified=True,
        photo_verified=False,
        last_active=utc_now() - timedelta(hours=5),
    )


@pytest.fixture
def profile_c() -> ProfileData:
    """Create test profile C - different from A."""
    return ProfileData(
        id="profile-c-789",
        user_id="user-c-789",
        display_name="Charlie",
        age=25,
        gender="male",
        bio="Gaming and tech enthusiast, love coding",
        latitude=51.5074,  # London (far)
        longitude=-0.1278,
        dating_mode=DatingMode.SOCIAL,
        karma_score=4.0,
        email_verified=False,
        photo_verified=False,
        last_active=utc_now() - timedelta(days=30),
    )


# ============================================
# DATING MODE TESTS
# ============================================
class TestDatingModeScore:
    def test_same_mode_perfect_score(self):
        """Same dating mode should return 1.0."""
        assert calculate_dating_mode_score(DatingMode.DATING, DatingMode.DATING) == 1.0
        assert calculate_dating_mode_score(DatingMode.SOCIAL, DatingMode.SOCIAL) == 1.0
        assert calculate_dating_mode_score(DatingMode.MARRIAGE, DatingMode.MARRIAGE) == 1.0
    
    def test_adjacent_modes_medium_score(self):
        """Adjacent modes should return 0.5."""
        assert calculate_dating_mode_score(DatingMode.SOCIAL, DatingMode.DATING) == 0.5
        assert calculate_dating_mode_score(DatingMode.DATING, DatingMode.MARRIAGE) == 0.5
    
    def test_opposite_modes_low_score(self):
        """Opposite modes (SOCIAL-MARRIAGE) should return 0.2."""
        assert calculate_dating_mode_score(DatingMode.SOCIAL, DatingMode.MARRIAGE) == 0.2


# ============================================
# LOCATION TESTS
# ============================================
class TestLocationScore:
    def test_same_location_perfect_score(self):
        """Same location should return 1.0."""
        score = calculate_location_score(52.3676, 4.9041, 52.3676, 4.9041)
        assert score == 1.0
    
    def test_nearby_location_high_score(self):
        """Nearby locations should return high score."""
        # Amsterdam to nearby (few km)
        score = calculate_location_score(52.3676, 4.9041, 52.3702, 4.8952)
        assert score > 0.95
    
    def test_far_location_low_score(self):
        """Far locations should return low score."""
        # Amsterdam to London (~350km)
        score = calculate_location_score(52.3676, 4.9041, 51.5074, -0.1278)
        assert score < 0.5
    
    def test_missing_location_neutral_score(self):
        """Missing location should return 0.5."""
        assert calculate_location_score(None, None, 52.3676, 4.9041) == 0.5
        assert calculate_location_score(52.3676, 4.9041, None, None) == 0.5


# ============================================
# INTERESTS TESTS
# ============================================
class TestInterestsScore:
    def test_similar_bios_high_score(self):
        """Similar bios should return high score."""
        bio_a = "Love hiking, photography, and exploring new coffee shops"
        bio_b = "Enjoy hiking outdoors and finding the best coffee in town"
        score = calculate_interests_score(bio_a, bio_b)
        assert score > 0.5
    
    def test_different_bios_lower_score(self):
        """Different bios should return lower score."""
        bio_a = "Love hiking, photography, and coffee"
        bio_b = "Gaming and programming enthusiast"
        score = calculate_interests_score(bio_a, bio_b)
        assert score < 0.5
    
    def test_missing_bio_neutral_score(self):
        """Missing bio should return 0.5."""
        assert calculate_interests_score(None, "Some bio") == 0.5
        assert calculate_interests_score("Some bio", None) == 0.5


# ============================================
# KARMA TESTS
# ============================================
class TestKarmaScore:
    def test_same_karma_perfect_score(self):
        """Same karma should return 1.0."""
        assert calculate_karma_score(7.5, 7.5) == 1.0
    
    def test_similar_karma_high_score(self):
        """Similar karma should return high score."""
        score = calculate_karma_score(7.5, 8.0)
        assert score >= 0.9
    
    def test_different_karma_lower_score(self):
        """Very different karma should return lower score."""
        score = calculate_karma_score(2.0, 9.0)
        assert score < 0.5


# ============================================
# ACTIVITY TESTS
# ============================================
class TestActivityScore:
    def test_both_active_high_score(self):
        """Both recently active should return 1.0."""
        now = utc_now()
        score = calculate_activity_score(
            now - timedelta(hours=1),
            now - timedelta(hours=2)
        )
        assert score == 1.0
    
    def test_both_inactive_medium_score(self):
        """Both inactive should return 0.6."""
        now = utc_now()
        score = calculate_activity_score(
            now - timedelta(days=30),
            now - timedelta(days=20)
        )
        assert score == 0.6
    
    def test_mismatched_activity_low_score(self):
        """Mismatched activity should return 0.3."""
        now = utc_now()
        score = calculate_activity_score(
            now - timedelta(hours=1),  # Active
            now - timedelta(days=30)   # Inactive
        )
        assert score == 0.3


    def test_timestamp_with_an_offset_is_compared_in_utc(self):
        """An aware timestamp must not raise and counts like the same naive UTC time."""
        aware = datetime.now(timezone(timedelta(hours=5))) - timedelta(hours=1)
        assert calculate_activity_score(aware, utc_now() - timedelta(hours=2)) == 1.0


# ============================================
# OVERALL ALIGNMENT TESTS
# ============================================
class TestOverallAlignment:
    def test_similar_profiles_high_score(self, profile_a, profile_b):
        """Similar profiles should have high alignment."""
        factors = calculate_alignment_factors(profile_a, profile_b)
        overall = calculate_overall_score(factors)
        assert overall > 0.7
    
    def test_different_profiles_lower_score(self, profile_a, profile_c):
        """Different profiles should have lower alignment."""
        factors = calculate_alignment_factors(profile_a, profile_c)
        overall = calculate_overall_score(factors)
        assert overall < 0.6
    
    def test_alignment_is_symmetric(self, profile_a, profile_b):
        """Alignment should be same in both directions."""
        factors_ab = calculate_alignment_factors(profile_a, profile_b)
        factors_ba = calculate_alignment_factors(profile_b, profile_a)
        
        score_ab = calculate_overall_score(factors_ab)
        score_ba = calculate_overall_score(factors_ba)
        
        assert abs(score_ab - score_ba) < 0.001


# ============================================
# MATCHING SERVICE TESTS
# ============================================
class TestMatchingService:
    def test_calculate_alignment(self, profile_a, profile_b):
        """Service should calculate alignment correctly."""
        service = MatchingService()
        result = service.calculate_alignment(profile_a, profile_b)
        
        assert result.profile_a_id == profile_a.id
        assert result.profile_b_id == profile_b.id
        assert 0 <= result.overall_score <= 1
        assert result.compatibility_level in [
            "Highly Aligned",
            "Strong Connection", 
            "Good Potential",
            "Some Common Ground",
            "Exploring Differences"
        ]
    
    def test_get_recommendations(self, profile_a, profile_b, profile_c):
        """Service should return sorted recommendations."""
        service = MatchingService()
        candidates = [profile_b, profile_c]
        
        recommendations = service.get_recommendations(
            user_profile=profile_a,
            candidate_profiles=candidates,
            limit=10,
            min_score=0.0
        )
        
        assert len(recommendations) == 2
        # Should be sorted by score (B should be ahead of C)
        assert recommendations[0].profile.id == profile_b.id
        assert recommendations[0].alignment_score > recommendations[1].alignment_score
    
    def test_get_mutual_alignment(self, profile_a, profile_b):
        """Service should return mutual alignment info."""
        service = MatchingService()
        result = service.get_mutual_alignment(profile_a, profile_b)
        
        assert "mutual_score" in result
        assert "is_strong_match" in result
        assert isinstance(result["is_strong_match"], bool)
