# TrueMatch AI Service
# FastAPI service for AI/ML features (Concierge, Matching, Moderation)

## Structure

```
src/
├── concierge/         # AI Wingman - proactive chat suggestions
│   ├── prompts/       # LLM prompt templates
│   ├── service.py     # Core concierge logic
│   └── router.py      # API endpoints
├── matching/          # ML-powered matching engine
│   ├── algorithms/    # Matching algorithms
│   ├── serendipity/   # Routine overlap detection
│   └── router.py      # API endpoints
├── moderation/        # Content moderation
│   ├── text/          # Text moderation
│   ├── image/         # Image moderation
│   └── router.py      # API endpoints
├── common/            # Shared utilities
└── main.py            # FastAPI application entry
```

## Quick Start

```bash
# Create virtual environment
python -m venv venv
source venv/bin/activate  # Linux/Mac
venv\Scripts\activate     # Windows

# Install dependencies
pip install -r requirements.txt

# Run in development mode
uvicorn src.main:app --reload --host 0.0.0.0 --port 8001

# Run tests
pytest
```

## Features

| Feature | Description |
|---------|-------------|
| **AI Wingman** | Proactive chat intervention, topic suggestions |
| **Matching Engine** | ML-powered compatibility scoring |
| **Serendipity Engine** | Routine overlap detection |
| **Content Moderation** | AI-powered text/image moderation |

## Tech Stack

- **Framework**: FastAPI
- **Language**: Python 3.12+
- **ML**: OpenAI API, Gemini Pro
- **Testing**: Pytest, httpx
