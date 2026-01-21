# BeSync Alignment Engine - Matching Module

## Purpose

Multi-factor compatibility scoring and profile recommendation system.

## Alignment Factors

| Factor          | Weight | Description                                     |
| :-------------- | :----: | :---------------------------------------------- |
| Dating Mode     |  0.25  | Same mode (SOCIAL/DATING/MARRIAGE) = high score |
| Location        |  0.20  | Distance-based, closer = higher                 |
| Interests (Bio) |  0.20  | NLP similarity on bio text                      |
| Karma Score     |  0.15  | Reputation compatibility                        |
| Activity Level  |  0.10  | Both active = bonus                             |
| Verification    |  0.10  | Verified profiles prioritized                   |

## API Endpoints

- `POST /api/matching/alignment` - Calculate score between two profiles
- `GET /api/matching/recommendations/{user_id}` - Get top matches
- `GET /api/matching/mutual/{user_id}` - Get mutual high alignments
