"""
BeSync Alignment Engine - Compatibility Algorithms

Multi-factor compatibility scoring based on BeSync's Social Synchronization Protocol.
Uses weighted factors to calculate alignment between profiles.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from math import radians, sin, cos, sqrt, atan2
from typing import Optional

from .clock import as_naive_utc, utc_now
from .models import ProfileData, AlignmentFactors, DatingMode


@dataclass
class FactorWeights:
    """Weights for each alignment factor (must sum to 1.0)."""
    dating_mode: float = 0.25
    location: float = 0.20
    interests: float = 0.20
    karma: float = 0.15
    activity: float = 0.10
    verification: float = 0.10


DEFAULT_WEIGHTS = FactorWeights()


def calculate_dating_mode_score(mode_a: DatingMode, mode_b: DatingMode) -> float:
    """
    Calculate compatibility based on dating mode alignment.
    
    Same mode = 1.0, adjacent modes = 0.5, opposite = 0.2
    """
    mode_values = {
        DatingMode.SOCIAL: 0,
        DatingMode.DATING: 1,
        DatingMode.MARRIAGE: 2,
    }
    
    diff = abs(mode_values[mode_a] - mode_values[mode_b])
    
    if diff == 0:
        return 1.0  # Perfect match
    elif diff == 1:
        return 0.5  # Adjacent (SOCIAL-DATING or DATING-MARRIAGE)
    else:
        return 0.2  # Opposite (SOCIAL-MARRIAGE)


def calculate_location_score(
    lat_a: Optional[float], lon_a: Optional[float],
    lat_b: Optional[float], lon_b: Optional[float],
    max_distance_km: float = 100.0
) -> float:
    """
    Calculate location proximity score using Haversine formula.
    
    Returns 1.0 if same location, decays based on distance.
    Returns 0.5 if location data missing for either profile.
    """
    if lat_a is None or lon_a is None or lat_b is None or lon_b is None:
        return 0.5  # Neutral score if location unknown
    
    # Haversine formula
    R = 6371  # Earth's radius in km
    
    lat1, lon1 = radians(lat_a), radians(lon_a)
    lat2, lon2 = radians(lat_b), radians(lon_b)
    
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    
    a = sin(dlat/2)**2 + cos(lat1) * cos(lat2) * sin(dlon/2)**2
    c = 2 * atan2(sqrt(a), sqrt(1-a))
    distance = R * c
    
    # Score: 1.0 at 0km, 0.0 at max_distance_km, linear decay
    score = max(0.0, 1.0 - (distance / max_distance_km))
    return score


def calculate_interests_score(bio_a: Optional[str], bio_b: Optional[str]) -> float:
    """
    Calculate interests compatibility based on bio text similarity.
    
    Uses simple keyword overlap (Jaccard similarity).
    In production, would use NLP embeddings.
    """
    if not bio_a or not bio_b:
        return 0.5  # Neutral if bio missing
    
    # Simple tokenization and stopword removal
    stopwords = {'i', 'me', 'my', 'a', 'an', 'the', 'and', 'or', 'but', 'is', 
                 'are', 'am', 'was', 'were', 'be', 'been', 'for', 'of', 'to',
                 'in', 'on', 'at', 'with', 'looking', 'love', 'like', 'enjoy'}
    
    def tokenize(text: str) -> set:
        words = text.lower().split()
        return {w.strip('.,!?') for w in words if w.lower() not in stopwords and len(w) > 2}
    
    words_a = tokenize(bio_a)
    words_b = tokenize(bio_b)
    
    if not words_a or not words_b:
        return 0.5
    
    # Jaccard similarity
    intersection = len(words_a & words_b)
    union = len(words_a | words_b)
    
    if union == 0:
        return 0.5
    
    # Scale Jaccard to be more generous (dating bios often have few common words)
    raw_score = intersection / union
    return min(1.0, raw_score * 3)  # Amplify small overlaps


def calculate_karma_score(karma_a: float, karma_b: float) -> float:
    """
    Calculate karma compatibility.
    
    Higher karma users are matched with similar karma users.
    Difference penalty to encourage ethical behavior matching.
    """
    # Normalize karma to 0-1 range (assuming 0-10 scale)
    norm_a = karma_a / 10.0
    norm_b = karma_b / 10.0
    
    # Score based on similarity (less difference = higher score)
    diff = abs(norm_a - norm_b)
    return 1.0 - diff


def calculate_activity_score(
    last_active_a: Optional[datetime],
    last_active_b: Optional[datetime],
    active_threshold_days: int = 7
) -> float:
    """
    Calculate activity level compatibility.
    
    Both recently active = high score.
    Both inactive = medium score (they match in inactivity).
    One active, one inactive = lower score.
    """
    now = utc_now()
    threshold = timedelta(days=active_threshold_days)
    
    def is_active(last: Optional[datetime]) -> bool:
        if last is None:
            return False
        return (now - as_naive_utc(last)) < threshold
    
    active_a = is_active(last_active_a)
    active_b = is_active(last_active_b)
    
    if active_a and active_b:
        return 1.0  # Both active - great!
    elif not active_a and not active_b:
        return 0.6  # Both inactive - they match
    else:
        return 0.3  # Mismatched activity levels


def calculate_verification_score(profile_a: ProfileData, profile_b: ProfileData) -> float:
    """
    Calculate verification level score.
    
    Verified profiles get priority, matching verification levels preferred.
    """
    def verification_level(p: ProfileData) -> int:
        level = 0
        if p.email_verified:
            level += 1
        if p.photo_verified:
            level += 2
        return level
    
    level_a = verification_level(profile_a)
    level_b = verification_level(profile_b)
    
    # Both highly verified = best
    # Similar levels = good
    # Different levels = ok but not ideal
    max_level = 3  # email + photo
    
    combined = (level_a + level_b) / (2 * max_level)
    similarity = 1.0 - abs(level_a - level_b) / max_level
    
    return (combined + similarity) / 2


def calculate_alignment_factors(
    profile_a: ProfileData,
    profile_b: ProfileData
) -> AlignmentFactors:
    """
    Calculate all alignment factors between two profiles.
    """
    return AlignmentFactors(
        dating_mode=calculate_dating_mode_score(profile_a.dating_mode, profile_b.dating_mode),
        location=calculate_location_score(
            profile_a.latitude, profile_a.longitude,
            profile_b.latitude, profile_b.longitude
        ),
        interests=calculate_interests_score(profile_a.bio, profile_b.bio),
        karma=calculate_karma_score(profile_a.karma_score, profile_b.karma_score),
        activity=calculate_activity_score(profile_a.last_active, profile_b.last_active),
        verification=calculate_verification_score(profile_a, profile_b),
    )


def calculate_overall_score(
    factors: AlignmentFactors,
    weights: FactorWeights = DEFAULT_WEIGHTS
) -> float:
    """
    Calculate weighted overall alignment score.
    """
    return (
        factors.dating_mode * weights.dating_mode +
        factors.location * weights.location +
        factors.interests * weights.interests +
        factors.karma * weights.karma +
        factors.activity * weights.activity +
        factors.verification * weights.verification
    )
