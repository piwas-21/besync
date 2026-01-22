# BeSync AI Integration Architecture

> **Version**: 1.0.0  
> **Last Updated**: January 22, 2026  
> **Status**: Blueprint / Design Phase  
> **Author**: AI Architecture Team

---

## Executive Summary

This document defines the architecture for integrating AI/ML capabilities into BeSync's Social Synchronization Protocol. The system enables deeper alignment matching, conversational AI assistance, and intelligent content moderation while maintaining strict privacy standards and cost efficiency.

### Core Principles

1. **Privacy First**: No PII sent to external LLMs
2. **User Agency**: AI suggests, never acts autonomously
3. **Cost Efficiency**: Gemini Flash as primary, escalation for complex cases
4. **Transparency**: Clear AI labeling, explainable recommendations
5. **Graceful Degradation**: Platform works fully without AI features

---

## 1. System Architecture

### 1.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           CLIENT LAYER                                   │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐                  │
│  │   Web App   │    │  iOS App    │    │ Android App │                  │
│  │  (React)    │    │   (RN)      │    │    (RN)     │                  │
│  └──────┬──────┘    └──────┬──────┘    └──────┬──────┘                  │
└─────────┼──────────────────┼──────────────────┼─────────────────────────┘
          │                  │                  │
          ▼                  ▼                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         API GATEWAY LAYER                                │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │                    Core API (NestJS)                              │   │
│  │  ├── /api/auth/*        - Authentication                         │   │
│  │  ├── /api/profiles/*    - Profile Management                     │   │
│  │  ├── /api/chat/*        - Messaging (REST)                       │   │
│  │  ├── /api/ai/*          - AI Features (proxy to AI Service)      │   │
│  │  └── /ws/chat           - WebSocket Gateway                      │   │
│  └──────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────┬───────────────────────────────────────────┘
                              │ Internal HTTP (mTLS)
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        AI SERVICE LAYER                                  │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │              Alignment Engine (FastAPI - Python)                  │   │
│  │                                                                   │   │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐               │   │
│  │  │  Matching   │  │  Concierge  │  │ Moderation  │               │   │
│  │  │   Module    │  │   Module    │  │   Module    │               │   │
│  │  │  (Done ✅)  │  │  (Planned)  │  │  (Planned)  │               │   │
│  │  └─────────────┘  └─────────────┘  └─────────────┘               │   │
│  │                                                                   │   │
│  │  ┌─────────────────────────────────────────────────────────────┐ │   │
│  │  │                  Privacy Layer (Anonymizer)                  │ │   │
│  │  │  • PII Stripping    • Tokenization    • Consent Validation  │ │   │
│  │  └─────────────────────────────────────────────────────────────┘ │   │
│  │                                                                   │   │
│  │  ┌─────────────────────────────────────────────────────────────┐ │   │
│  │  │                   LLM Router (Provider Abstraction)          │ │   │
│  │  │  • Cost-based routing   • Fallback chains   • Rate limiting │ │   │
│  │  └─────────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────┬───────────────────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
┌───────────────┐     ┌───────────────┐     ┌───────────────┐
│  Google AI    │     │   OpenAI      │     │  Local Models │
│  (Gemini)     │     │   (GPT-4o)    │     │  (Ollama)     │
│               │     │               │     │               │
│  • Flash ⚡   │     │  • GPT-4o     │     │  • Embeddings │
│  • Pro 🧠     │     │  • Mini       │     │  • Fallback   │
└───────────────┘     └───────────────┘     └───────────────┘
```

### 1.2 Service Communication

| From       | To            | Protocol  | Auth           | Purpose             |
| :--------- | :------------ | :-------- | :------------- | :------------------ |
| Client     | Core API      | HTTPS     | JWT            | User requests       |
| Core API   | AI Service    | HTTP/gRPC | mTLS + API Key | AI feature requests |
| AI Service | LLM Providers | HTTPS     | API Keys       | Model inference     |
| AI Service | Redis         | TCP       | Password       | Response caching    |
| AI Service | PostgreSQL    | TCP       | Credentials    | Prompt logging      |

### 1.3 AI Service Module Structure

```
ai-service/
├── src/
│   ├── main.py                    # FastAPI entry point
│   ├── config.py                  # Settings & environment
│   │
│   ├── common/
│   │   ├── privacy/
│   │   │   ├── anonymizer.py      # PII stripping
│   │   │   ├── tokenizer.py       # ID tokenization
│   │   │   └── consent.py         # Consent validation
│   │   ├── llm/
│   │   │   ├── router.py          # Provider routing
│   │   │   ├── gemini.py          # Google AI client
│   │   │   ├── openai.py          # OpenAI client
│   │   │   └── fallback.py        # Fallback chain
│   │   └── cache/
│   │       └── response_cache.py  # Redis caching
│   │
│   ├── matching/                  # ✅ Implemented
│   │   ├── algorithms.py
│   │   ├── service.py
│   │   └── router.py
│   │
│   ├── concierge/                 # 🔮 Planned
│   │   ├── prompts/
│   │   │   ├── ice_breaker.py
│   │   │   ├── conversation_revival.py
│   │   │   └── topic_suggestion.py
│   │   ├── service.py
│   │   └── router.py
│   │
│   ├── enhancement/               # 🔮 Planned
│   │   ├── prompts/
│   │   │   └── bio_enhancement.py
│   │   ├── service.py
│   │   └── router.py
│   │
│   └── moderation/                # 🔮 Planned
│       ├── prompts/
│       │   ├── toxicity.py
│       │   └── scam_detection.py
│       ├── service.py
│       └── router.py
│
├── tests/
├── requirements.txt
└── Dockerfile
```

---

## 2. Privacy Implementation

### 2.1 Privacy Architecture

Following **Google DeepMind**, **Anthropic**, and **OpenAI** engineering best practices:

```
┌─────────────────────────────────────────────────────────────────┐
│                    PRIVACY PIPELINE                              │
│                                                                  │
│  ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐  │
│  │  Input   │───▶│ Consent  │───▶│   PII    │───▶│ Tokenize │  │
│  │  Request │    │  Check   │    │ Stripper │    │   IDs    │  │
│  └──────────┘    └──────────┘    └──────────┘    └──────────┘  │
│                       │               │               │         │
│                       ▼               ▼               ▼         │
│                  ┌─────────────────────────────────────────┐    │
│                  │         Anonymized Request              │    │
│                  │  • No names, emails, phone numbers      │    │
│                  │  • IDs replaced with session tokens     │    │
│                  │  • Locations generalized to regions     │    │
│                  └─────────────────────────────────────────┘    │
│                                    │                            │
│                                    ▼                            │
│                            ┌──────────────┐                     │
│                            │  LLM Call    │                     │
│                            │  (External)  │                     │
│                            └──────────────┘                     │
│                                    │                            │
│                                    ▼                            │
│                  ┌─────────────────────────────────────────┐    │
│                  │         Response Processing             │    │
│                  │  • Detokenize IDs back to real ones    │    │
│                  │  • Validate no PII in response         │    │
│                  │  • Log audit trail                     │    │
│                  └─────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 PII Categories & Handling

| Category               | Examples           | Handling                            |
| :--------------------- | :----------------- | :---------------------------------- |
| **Direct Identifiers** | Name, email, phone | **NEVER** send to LLM               |
| **User IDs**           | UUIDs              | Tokenize to session ID              |
| **Location**           | "Amsterdam"        | Generalize to "Netherlands" or omit |
| **Age**                | 28                 | Use range: "25-30"                  |
| **Bio Content**        | User-written text  | Keep but strip names/contacts       |
| **Photos**             | Profile images     | **NEVER** send to external LLM      |

### 2.3 Anonymizer Implementation

```python
# ai-service/src/common/privacy/anonymizer.py

from dataclasses import dataclass
from typing import Optional
import re
import hashlib

@dataclass
class AnonymizedProfile:
    """Profile data safe to send to external LLMs."""
    session_token: str          # Temporary ID (not real UUID)
    age_range: str              # "25-30" instead of exact age
    gender_category: str        # Normalized category
    interests: list[str]        # Extracted from bio, no PII
    dating_mode: str            # SOCIAL/DATING/MARRIAGE
    region: Optional[str]       # Country only, not city
    verification_level: str     # "verified" / "basic" / "none"


class Anonymizer:
    """Strips PII from data before LLM calls."""

    # Patterns to detect and remove
    EMAIL_PATTERN = re.compile(r'[\w\.-]+@[\w\.-]+\.\w+')
    PHONE_PATTERN = re.compile(r'\+?\d[\d\s\-]{8,}')
    URL_PATTERN = re.compile(r'https?://\S+')
    SOCIAL_PATTERN = re.compile(r'@[\w]+')  # Social media handles

    def __init__(self, session_salt: str):
        self.session_salt = session_salt

    def anonymize_profile(self, profile: dict) -> AnonymizedProfile:
        """Convert real profile to anonymized version."""
        return AnonymizedProfile(
            session_token=self._tokenize_id(profile['id']),
            age_range=self._age_to_range(profile.get('age', 0)),
            gender_category=self._normalize_gender(profile.get('gender')),
            interests=self._extract_interests(profile.get('bio', '')),
            dating_mode=profile.get('dating_mode', 'DATING'),
            region=self._location_to_region(profile.get('latitude'), profile.get('longitude')),
            verification_level=self._get_verification_level(profile),
        )

    def scrub_text(self, text: str) -> str:
        """Remove all PII patterns from text."""
        text = self.EMAIL_PATTERN.sub('[email]', text)
        text = self.PHONE_PATTERN.sub('[phone]', text)
        text = self.URL_PATTERN.sub('[link]', text)
        text = self.SOCIAL_PATTERN.sub('[social]', text)
        return text

    def _tokenize_id(self, user_id: str) -> str:
        """Create session-specific token for user ID."""
        combined = f"{user_id}:{self.session_salt}"
        return f"user_{hashlib.sha256(combined.encode()).hexdigest()[:12]}"

    def _age_to_range(self, age: int) -> str:
        """Convert exact age to privacy-safe range."""
        if age < 25: return "18-24"
        elif age < 30: return "25-29"
        elif age < 35: return "30-34"
        elif age < 40: return "35-39"
        elif age < 50: return "40-49"
        else: return "50+"

    def _normalize_gender(self, gender: Optional[str]) -> str:
        """Normalize gender to standard categories."""
        if not gender:
            return "not_specified"
        gender_lower = gender.lower()
        # Map to standard categories for matching
        if gender_lower in ['male', 'man', 'm']:
            return 'male'
        elif gender_lower in ['female', 'woman', 'f']:
            return 'female'
        else:
            return 'other'

    def _extract_interests(self, bio: str) -> list[str]:
        """Extract interest keywords from bio, scrubbed of PII."""
        # Scrub PII first
        clean_bio = self.scrub_text(bio)
        # Extract meaningful words (would use NLP in production)
        words = clean_bio.lower().split()
        # Filter to interest-related words
        interest_keywords = {
            'hiking', 'travel', 'music', 'coffee', 'cooking', 'reading',
            'fitness', 'yoga', 'photography', 'art', 'movies', 'gaming',
            'sports', 'nature', 'food', 'wine', 'dancing', 'adventure'
        }
        return [w for w in words if w in interest_keywords]

    def _location_to_region(self, lat: Optional[float], lon: Optional[float]) -> Optional[str]:
        """Convert coordinates to country/region only."""
        if lat is None or lon is None:
            return None
        # Simplified - would use reverse geocoding in production
        if 50 < lat < 54 and 3 < lon < 8:
            return "Netherlands"
        elif 47 < lat < 55 and 5 < lon < 15:
            return "Germany"
        else:
            return "Europe"

    def _get_verification_level(self, profile: dict) -> str:
        """Determine verification status without exposing details."""
        if profile.get('photo_verified') and profile.get('email_verified'):
            return "verified"
        elif profile.get('email_verified'):
            return "basic"
        return "none"
```

### 2.4 Consent Management

```python
# ai-service/src/common/privacy/consent.py

from enum import Enum
from typing import Optional

class AIFeatureConsent(str, Enum):
    """AI features that require explicit consent."""
    ICE_BREAKERS = "ai_ice_breakers"
    BIO_ENHANCEMENT = "ai_bio_enhancement"
    CONVERSATION_HELP = "ai_conversation_help"
    MATCH_EXPLANATIONS = "ai_match_explanations"


class ConsentManager:
    """Manages user consent for AI features."""

    def __init__(self, redis_client):
        self.redis = redis_client

    async def has_consent(self, user_id: str, feature: AIFeatureConsent) -> bool:
        """Check if user has consented to specific AI feature."""
        key = f"consent:{user_id}:{feature.value}"
        return await self.redis.get(key) == "1"

    async def grant_consent(self, user_id: str, feature: AIFeatureConsent):
        """Record user consent for AI feature."""
        key = f"consent:{user_id}:{feature.value}"
        await self.redis.set(key, "1")

    async def revoke_consent(self, user_id: str, feature: AIFeatureConsent):
        """Revoke user consent for AI feature."""
        key = f"consent:{user_id}:{feature.value}"
        await self.redis.delete(key)

    async def get_all_consents(self, user_id: str) -> dict[str, bool]:
        """Get all consent statuses for a user."""
        return {
            feature.value: await self.has_consent(user_id, feature)
            for feature in AIFeatureConsent
        }
```

### 2.5 Data Retention Policy

| Data Type            | Retention        | Reason                     |
| :------------------- | :--------------- | :------------------------- |
| LLM Request Logs     | 30 days          | Debugging, abuse detection |
| Anonymized Prompts   | 30 days          | Quality improvement        |
| User Consent Records | Until revoked    | Legal requirement          |
| Response Cache       | 24 hours         | Performance                |
| Raw PII              | **NEVER stored** | Privacy                    |

---

## 3. LLM Provider Strategy

### 3.1 Provider Selection Matrix

| Use Case                 | Primary                       | Fallback    | Reasoning                   |
| :----------------------- | :---------------------------- | :---------- | :-------------------------- |
| **Ice Breakers**         | Gemini Flash                  | GPT-4o-mini | High volume, cost-sensitive |
| **Bio Enhancement**      | Gemini Flash                  | GPT-4o-mini | Creative but simple         |
| **Match Explanations**   | Gemini Flash                  | -           | Structured output           |
| **Conversation Revival** | Gemini Flash                  | GPT-4o-mini | Quick responses             |
| **Complex Moderation**   | GPT-4o                        | Claude 3.5  | Nuanced judgment            |
| **Scam Detection**       | GPT-4o                        | Claude 3.5  | High stakes accuracy        |
| **Embeddings**           | Local (sentence-transformers) | -           | No external calls           |

### 3.2 Cost Optimization Strategy

```
┌─────────────────────────────────────────────────────────────────┐
│                    COST OPTIMIZATION LAYERS                     │
│                                                                  │
│  Layer 1: CACHE                                                 │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  • Cache common responses (ice breakers, explanations)  │    │
│  │  • TTL: 24 hours                                        │    │
│  │  • Cache hit = $0 LLM cost                              │    │
│  └─────────────────────────────────────────────────────────┘    │
│                           ▼                                      │
│  Layer 2: ROUTING                                               │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  • Simple tasks → Gemini Flash (cheapest)               │    │
│  │  • Complex tasks → GPT-4o (best quality)               │    │
│  │  • Escalation based on confidence scores               │    │
│  └─────────────────────────────────────────────────────────┘    │
│                           ▼                                      │
│  Layer 3: BATCHING                                              │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  • Batch similar requests when possible                 │    │
│  │  • Background processing for non-urgent tasks          │    │
│  └─────────────────────────────────────────────────────────┘    │
│                           ▼                                      │
│  Layer 4: FALLBACK                                              │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │  • Local models for embeddings                          │    │
│  │  • Rule-based fallback if LLMs unavailable             │    │
│  └─────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
```

### 3.3 Cost Projections

| Scale      | Daily Calls | Monthly Cost (Gemini) | Monthly Cost (OpenAI) |
| :--------- | :---------: | :-------------------: | :-------------------: |
| 1K users   |   ~3,500    |        **$21**        |          $42          |
| 10K users  |   ~35,000   |       **$210**        |         $420          |
| 50K users  |  ~175,000   |      **$1,050**       |        $2,100         |
| 100K users |  ~350,000   |      **$2,100**       |        $4,200         |

### 3.4 LLM Router Implementation

```python
# ai-service/src/common/llm/router.py

from enum import Enum
from dataclasses import dataclass
from typing import Optional
import asyncio

class LLMProvider(str, Enum):
    GEMINI_FLASH = "gemini-1.5-flash"
    GEMINI_PRO = "gemini-1.5-pro"
    GPT_4O = "gpt-4o"
    GPT_4O_MINI = "gpt-4o-mini"
    CLAUDE_SONNET = "claude-3.5-sonnet"
    LOCAL = "local"


class TaskComplexity(str, Enum):
    LOW = "low"       # Ice breakers, simple suggestions
    MEDIUM = "medium" # Bio enhancement, explanations
    HIGH = "high"     # Moderation, complex reasoning


@dataclass
class LLMConfig:
    provider: LLMProvider
    temperature: float = 0.7
    max_tokens: int = 500
    timeout_seconds: int = 30


class LLMRouter:
    """Routes requests to appropriate LLM provider based on task."""

    # Provider selection based on complexity
    ROUTING_TABLE = {
        TaskComplexity.LOW: [LLMProvider.GEMINI_FLASH, LLMProvider.GPT_4O_MINI],
        TaskComplexity.MEDIUM: [LLMProvider.GEMINI_FLASH, LLMProvider.GPT_4O_MINI],
        TaskComplexity.HIGH: [LLMProvider.GPT_4O, LLMProvider.CLAUDE_SONNET],
    }

    def __init__(self, gemini_client, openai_client, cache):
        self.gemini = gemini_client
        self.openai = openai_client
        self.cache = cache

    async def complete(
        self,
        prompt: str,
        complexity: TaskComplexity,
        cache_key: Optional[str] = None,
        config_override: Optional[LLMConfig] = None,
    ) -> str:
        """Route completion request to appropriate provider."""

        # Check cache first
        if cache_key:
            cached = await self.cache.get(cache_key)
            if cached:
                return cached

        # Get provider chain
        providers = self.ROUTING_TABLE[complexity]

        # Try primary, fallback if needed
        last_error = None
        for provider in providers:
            try:
                config = config_override or self._get_config(provider)
                result = await self._call_provider(provider, prompt, config)

                # Cache successful response
                if cache_key:
                    await self.cache.set(cache_key, result, ttl=86400)

                return result
            except Exception as e:
                last_error = e
                continue

        raise last_error or Exception("All providers failed")

    def _get_config(self, provider: LLMProvider) -> LLMConfig:
        """Get default config for provider."""
        return LLMConfig(provider=provider)

    async def _call_provider(
        self,
        provider: LLMProvider,
        prompt: str,
        config: LLMConfig,
    ) -> str:
        """Call specific LLM provider."""
        if provider in [LLMProvider.GEMINI_FLASH, LLMProvider.GEMINI_PRO]:
            return await self.gemini.complete(prompt, config)
        elif provider in [LLMProvider.GPT_4O, LLMProvider.GPT_4O_MINI]:
            return await self.openai.complete(prompt, config)
        else:
            raise ValueError(f"Unknown provider: {provider}")
```

---

## 4. Prompt Templates

### 4.1 Ice Breaker Generation

```python
# ai-service/src/concierge/prompts/ice_breaker.py

ICE_BREAKER_PROMPT = """
You are a friendly dating coach helping two people start a conversation.

MATCH CONTEXT:
- Person A: {person_a_age_range}, interests: {person_a_interests}
- Person B: {person_b_age_range}, interests: {person_b_interests}
- Shared interests: {shared_interests}
- Compatibility: {compatibility_level}

TASK:
Generate 3 conversation starters that:
1. Reference a shared interest naturally
2. Are warm and inviting, not generic
3. Encourage a response (ask a question)
4. Are appropriate for a dating context

OUTPUT FORMAT (JSON):
{{
  "starters": [
    {{"text": "...", "category": "shared_interest"}},
    {{"text": "...", "category": "curiosity"}},
    {{"text": "...", "category": "playful"}}
  ]
}}

CONSTRAINTS:
- Keep each starter under 150 characters
- No generic greetings like "Hey, how are you?"
- No references to physical appearance
- Be inclusive and respectful
"""
```

### 4.2 Bio Enhancement

```python
# ai-service/src/enhancement/prompts/bio_enhancement.py

BIO_ENHANCEMENT_PROMPT = """
You are helping someone improve their dating profile bio.

ORIGINAL BIO:
"{original_bio}"

USER PREFERENCES:
- Dating mode: {dating_mode}
- Tone preference: {tone} (casual/professional/playful/sincere)

TASK:
Enhance this bio to be more engaging while keeping the person's authentic voice.

ENHANCEMENT GUIDELINES:
1. Expand on specific interests with details
2. Add personality through word choice
3. Include a conversation hook
4. Keep it concise (under 500 characters)
5. Preserve any unique personal details

OUTPUT FORMAT (JSON):
{{
  "enhanced_bio": "...",
  "changes_summary": ["Added detail about...", "Included hook about..."],
  "character_count": 123
}}

CONSTRAINTS:
- Don't invent hobbies/interests not in the original
- Maintain authenticity - enhance, don't replace
- Avoid clichés like "love to laugh" or "looking for my partner in crime"
"""
```

### 4.3 Match Explanation

```python
# ai-service/src/matching/prompts/match_explanation.py

MATCH_EXPLANATION_PROMPT = """
Explain why two people might be a good match based on their profiles.

ALIGNMENT FACTORS:
- Dating intentions: {dating_mode_score}% aligned ({dating_mode_details})
- Interests overlap: {interests_score}% ({shared_interests})
- Location: {location_score}% ({distance_info})
- Verification: Both are {verification_status}

OVERALL ALIGNMENT: {overall_score}% - "{compatibility_level}"

TASK:
Write a 2-3 sentence explanation of why these profiles complement each other.
Focus on shared values and compatible goals, not just matching interests.

OUTPUT FORMAT (JSON):
{{
  "explanation": "...",
  "highlight": "Most notable connection point"
}}

CONSTRAINTS:
- Be genuine, not salesy
- Don't overpromise ("you're perfect for each other")
- Focus on potential, not certainty
- Keep under 200 characters
"""
```

### 4.4 Conversation Revival

```python
# ai-service/src/concierge/prompts/conversation_revival.py

CONVERSATION_REVIVAL_PROMPT = """
A conversation between two matched users has stalled. Help restart it.

CONVERSATION CONTEXT:
- Last message: "{last_message}" (from {sender})
- Time since last message: {hours_since} hours
- Previous topics discussed: {previous_topics}
- Shared interests not yet discussed: {untapped_interests}

TASK:
Suggest a natural way to revive this conversation.

OUTPUT FORMAT (JSON):
{{
  "suggestion_for_sender": {{
    "text": "...",
    "approach": "follow-up" | "new_topic" | "check_in"
  }},
  "alternative": {{
    "text": "...",
    "approach": "..."
  }}
}}

CONSTRAINTS:
- Don't be pushy or guilt-inducing
- Reference earlier conversation naturally
- Keep suggestions under 100 characters
- Respect if people naturally drift apart
"""
```

### 4.5 Content Moderation

```python
# ai-service/src/moderation/prompts/toxicity.py

MODERATION_PROMPT = """
Analyze this dating app message for safety concerns.

MESSAGE:
"{message_content}"

CONTEXT:
- Conversation stage: {stage} (first_message/ongoing/established)
- User verification level: {verification_level}
- Previous warnings: {warning_count}

EVALUATE FOR:
1. Harassment or abusive language
2. Sexual content (unwanted/explicit)
3. Personal information requests
4. Scam indicators (money, links, moving off-platform)
5. Manipulation or pressure tactics

OUTPUT FORMAT (JSON):
{{
  "safe": true/false,
  "confidence": 0.0-1.0,
  "concerns": [
    {{
      "category": "...",
      "severity": "low" | "medium" | "high",
      "evidence": "quote from message"
    }}
  ],
  "action": "allow" | "warn" | "block" | "human_review"
}}

IMPORTANT:
- Err on the side of user safety
- Consider context (established couples may be more explicit)
- Flag for human review if uncertain
"""
```

---

## 5. Cost Monitoring

### 5.1 Budget Alerts

```yaml
# ai-service/config/budget_alerts.yaml

budgets:
  daily:
    soft_limit: 50 # USD - Send alert
    hard_limit: 100 # USD - Rate limit new requests

  monthly:
    soft_limit: 1000 # USD - Send alert
    hard_limit: 2000 # USD - Emergency mode

alerts:
  channels:
    - email: ops@besync.app
    - slack: '#ai-costs'

  thresholds:
    - at: 50% # of soft limit
    - at: 80%
    - at: 100%

emergency_mode:
  # When hard limit hit:
  - disable: ice_breakers
  - disable: bio_enhancement
  - keep: moderation # Safety critical
  - fallback: local_models
```

### 5.2 Cost Tracking Implementation

```python
# ai-service/src/common/monitoring/cost_tracker.py

from datetime import date
from decimal import Decimal

class CostTracker:
    """Track LLM API costs in real-time."""

    # Cost per 1M tokens (as of Jan 2026)
    COSTS = {
        "gemini-1.5-flash": {"input": Decimal("0.075"), "output": Decimal("0.30")},
        "gemini-1.5-pro": {"input": Decimal("1.25"), "output": Decimal("5.00")},
        "gpt-4o": {"input": Decimal("2.50"), "output": Decimal("10.00")},
        "gpt-4o-mini": {"input": Decimal("0.15"), "output": Decimal("0.60")},
    }

    def __init__(self, redis_client, alerter):
        self.redis = redis_client
        self.alerter = alerter

    async def record_usage(
        self,
        provider: str,
        input_tokens: int,
        output_tokens: int,
    ):
        """Record API usage and check budgets."""
        cost = self._calculate_cost(provider, input_tokens, output_tokens)

        # Increment daily counter
        daily_key = f"llm_cost:{date.today()}"
        daily_total = await self.redis.incrbyfloat(daily_key, float(cost))
        await self.redis.expire(daily_key, 86400 * 7)  # Keep 7 days

        # Check alerts
        await self._check_budget_alerts(Decimal(str(daily_total)))

        return cost

    def _calculate_cost(
        self,
        provider: str,
        input_tokens: int,
        output_tokens: int,
    ) -> Decimal:
        """Calculate cost for API call."""
        rates = self.COSTS.get(provider, self.COSTS["gemini-1.5-flash"])
        input_cost = (Decimal(input_tokens) / 1_000_000) * rates["input"]
        output_cost = (Decimal(output_tokens) / 1_000_000) * rates["output"]
        return input_cost + output_cost

    async def _check_budget_alerts(self, daily_total: Decimal):
        """Check if budget thresholds exceeded."""
        soft_limit = Decimal("50")
        hard_limit = Decimal("100")

        if daily_total >= hard_limit:
            await self.alerter.send_critical("Daily LLM budget exceeded!")
        elif daily_total >= soft_limit:
            await self.alerter.send_warning(f"Daily LLM cost: ${daily_total}")
```

---

## 6. UX Specifications

### 6.1 AI Intervention Principles

Following **Anthropic's Responsible AI Guidelines** and **Google's People + AI Guidebook**:

| Principle          | Implementation                                         |
| :----------------- | :----------------------------------------------------- |
| **User Agency**    | AI suggests, user decides. Never auto-send messages.   |
| **Transparency**   | All AI content clearly labeled with "✨ AI Suggestion" |
| **Predictability** | Same triggers always produce similar interventions     |
| **Consent**        | Opt-in for each AI feature category                    |
| **Undo-ability**   | All AI suggestions dismissible, preferences changeable |

### 6.2 Intervention Triggers

```
┌─────────────────────────────────────────────────────────────────┐
│                   AI INTERVENTION TRIGGERS                       │
│                                                                  │
│  PROACTIVE (AI initiates):                                      │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Trigger                    │  Intervention               │  │
│  ├────────────────────────────┼────────────────────────────┤  │
│  │  New match created         │  Offer ice breaker options  │  │
│  │  Conversation stall (24h)  │  Gentle topic suggestions   │  │
│  │  Profile incomplete        │  Bio enhancement prompt     │  │
│  │  First match ever          │  Welcome + tips             │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  REACTIVE (User requests):                                      │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  User Action               │  AI Response                │  │
│  ├────────────────────────────┼────────────────────────────┤  │
│  │  Taps "Help me reply"      │  Response suggestions       │  │
│  │  Views match explanation   │  Why you're compatible      │  │
│  │  Clicks "Improve bio"      │  Bio enhancement options    │  │
│  └───────────────────────────────────────────────────────────┘  │
│                                                                  │
│  SILENT (No user visibility):                                   │
│  ┌───────────────────────────────────────────────────────────┐  │
│  │  Trigger                    │  Action                     │  │
│  ├────────────────────────────┼────────────────────────────┤  │
│  │  Message contains harm      │  Block + log for review    │  │
│  │  Scam pattern detected     │  Flag to moderation queue  │  │
│  └───────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

### 6.3 UI Patterns

#### Ice Breaker Suggestions

```
┌────────────────────────────────────────────────┐
│  ✨ Need help starting?                         │
│                                                 │
│  You both love hiking! Try:                     │
│                                                 │
│  ┌─────────────────────────────────────────┐   │
│  │ "What's the best trail you've          │   │
│  │  discovered recently?"                  │   │
│  │                          [Use] [Modify] │   │
│  └─────────────────────────────────────────┘   │
│                                                 │
│  ┌─────────────────────────────────────────┐   │
│  │ "I see you're into nature too!          │   │
│  │  Mountains or beaches?"                 │   │
│  │                          [Use] [Modify] │   │
│  └─────────────────────────────────────────┘   │
│                                                 │
│  [Write my own instead]                        │
└────────────────────────────────────────────────┘
```

#### Match Explanation

```
┌────────────────────────────────────────────────┐
│  Why You're 78% Aligned                        │
│                                                 │
│  ✨ "You're both looking for something          │
│     serious and share a passion for outdoor    │
│     adventures. Your calm energy matches       │
│     well together."                            │
│                                                 │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐       │
│  │ 🎯 Same  │ │ 🥾 Hiking │ │ ✓ Verified│       │
│  │ Goals    │ │          │ │          │       │
│  └──────────┘ └──────────┘ └──────────┘       │
└────────────────────────────────────────────────┘
```

#### Conversation Revival

```
┌────────────────────────────────────────────────┐
│  💬 It's been a day...                         │
│                                                 │
│  Want to pick things back up?                  │
│                                                 │
│  ┌─────────────────────────────────────────┐   │
│  │ "Hey! Got caught up yesterday.          │   │
│  │  Still curious about that concert       │   │
│  │  you mentioned - did you go?"           │   │
│  │                          [Send] [Edit]  │   │
│  └─────────────────────────────────────────┘   │
│                                                 │
│  [Not now]  [Don't show again for this chat]   │
└────────────────────────────────────────────────┘
```

### 6.4 Consent Flow

```
┌────────────────────────────────────────────────┐
│  ✨ AI-Powered Features                        │
│                                                 │
│  BeSync uses AI to help you connect better.   │
│  Choose what you'd like:                       │
│                                                 │
│  ┌─────────────────────────────────────────┐   │
│  │ 💬 Ice Breaker Suggestions       [ON]   │   │
│  │    Get help starting conversations      │   │
│  └─────────────────────────────────────────┘   │
│                                                 │
│  ┌─────────────────────────────────────────┐   │
│  │ ✍️ Bio Enhancement              [OFF]   │   │
│  │    AI suggestions to improve your bio   │   │
│  └─────────────────────────────────────────┘   │
│                                                 │
│  ┌─────────────────────────────────────────┐   │
│  │ 💡 Match Explanations           [ON]    │   │
│  │    Understand why you're compatible     │   │
│  └─────────────────────────────────────────┘   │
│                                                 │
│  You can change these anytime in Settings.    │
│                                                 │
│                    [Save Preferences]          │
└────────────────────────────────────────────────┘
```

---

## 7. Implementation Roadmap

### Phase 1: Foundation (Week 1-2)

- [ ] Privacy layer (Anonymizer, Consent Manager)
- [ ] LLM Router with Gemini integration
- [ ] Cost tracking and monitoring
- [ ] Basic API endpoints in AI Service

### Phase 2: Concierge Module (Week 3-4)

- [ ] Ice breaker generation
- [ ] Match explanations
- [ ] UI integration in frontend

### Phase 3: Enhancement Module (Week 5)

- [ ] Bio enhancement
- [ ] Prompt refinement based on user feedback

### Phase 4: Moderation (Week 6)

- [ ] Content safety scoring
- [ ] Scam detection
- [ ] Human review queue

### Phase 5: Advanced Matching (Week 7-8)

- [ ] Semantic embeddings for bio matching
- [ ] Behavioral signal integration
- [ ] A/B testing framework

---

## 8. Security Considerations

| Threat                   | Mitigation                            |
| :----------------------- | :------------------------------------ |
| **Prompt Injection**     | Input sanitization, output validation |
| **Data Exfiltration**    | PII never in prompts, anonymization   |
| **API Key Exposure**     | Secrets in Vault, key rotation        |
| **Abuse of AI Features** | Rate limiting, cost caps              |
| **Bias in Suggestions**  | Regular audits, diverse test cases    |

---

## Appendix A: Environment Variables

```bash
# AI Service Configuration
GEMINI_API_KEY=your-gemini-api-key
OPENAI_API_KEY=your-openai-api-key

# LLM Settings
LLM_DEFAULT_PROVIDER=gemini-1.5-flash
LLM_TIMEOUT_SECONDS=30
LLM_MAX_RETRIES=3

# Privacy
ANONYMIZER_SESSION_SALT=random-salt-value
PII_RETENTION_DAYS=30

# Cost Monitoring
DAILY_COST_SOFT_LIMIT=50
DAILY_COST_HARD_LIMIT=100
ALERT_SLACK_WEBHOOK=https://hooks.slack.com/...

# Cache
REDIS_URL=redis://localhost:6379
RESPONSE_CACHE_TTL_SECONDS=86400
```

---

## Appendix B: API Endpoints

| Endpoint                      | Method  | Description                          |
| :---------------------------- | :------ | :----------------------------------- |
| `/api/ai/ice-breakers`        | POST    | Generate ice breaker suggestions     |
| `/api/ai/enhance-bio`         | POST    | Enhance user bio                     |
| `/api/ai/explain-match`       | POST    | Explain match compatibility          |
| `/api/ai/revive-conversation` | POST    | Get conversation revival suggestions |
| `/api/ai/consent`             | GET/PUT | Manage AI feature consent            |
| `/api/ai/moderate`            | POST    | Check message for safety             |
| `/internal/metrics`           | GET     | Cost and usage metrics               |

---

_This document serves as the authoritative blueprint for BeSync's AI integration. All implementation should follow these specifications._
