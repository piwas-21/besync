# Sensory Profile Design Specification

> **Feature**: Sensory Profile (Umbrella Feature)  
> **Status**: Gate ✅ Passed (after this spec)  
> **Last Updated**: January 22, 2026  
> **Consolidated Features**: Voice Profile Bio, Voice Notes

---

## Executive Summary

The Sensory Profile is BeSync's multi-sensory approach to profile presentation. Instead of leading with photos (visual-only, easily manipulated), BeSync leads with **voice** and **living motion** — elements that reveal authentic personality.

---

## Meta-Directive G Maturity Criteria

### 1. Problem Definition ✅

**User Pain Points**:

- Photos are easily manipulated and don't convey personality
- "Is this person who they appear to be?" uncertainty
- Lack of genuine connection cues before matching
- Voice and energy are impossibly important but invisible in photos

**Evidence**:

- Hinge research shows voice notes increase response rates 3x
- Bumble found 40% of users want to hear matches before seeing them
- User research: "I matched with their photo, not their personality"

---

### 2. Value Proposition ✅

**BeSync Differentiation**:

- **Voice-first by default**: Users hear before they see (opt-in)
- **Living Aura**: 3-second micro-videos replace static profile pictures
- **Music DNA**: Spotify/Apple Music integration shows listening patterns

**Alignment with BeSync Philosophy**:

- Anti-Dopamine: Voice requires actual listening, not rapid swiping
- Trust: Harder to fake voice than photos
- Synchronization: Music DNA alignment = lifestyle alignment

---

### 3. Technical Specification ✅

#### Data Models

```prisma
model Profile {
  // --- Sensory Profile Fields ---
  voiceNoteUrl       String?    // Primary 5s voice clip (S3 URL)
  voiceSignature     String?    // Audio fingerprint hash for matching
  voiceTranscript    String?    // AI-generated transcript (accessibility)

  livingAuraUrl      String?    // 3s micro-video (S3 URL)
  livingAuraStatus   MediaStatus @default(PENDING)

  musicDnaHash       String?    // Spotify analysis fingerprint
  musicTopGenres     String[]   // Top 5 genres
  musicListeningMode Json?      // { morning: "jazz", evening: "techno" }

  spotifyConnected   Boolean    @default(false)
  appleMusicConnected Boolean   @default(false)

  sensoryPrimary     Boolean    @default(false)  // Voice-first profile mode
  sensoryEnabled     Boolean    @default(true)   // Allow sensory features
}

enum MediaStatus {
  PENDING
  PROCESSING
  APPROVED
  REJECTED
}
```

#### API Endpoints

| Method  | Endpoint                         | Description                           |
| :------ | :------------------------------- | :------------------------------------ |
| `POST`  | `/api/profiles/voice`            | Upload voice note (max 5s, .m4a/.mp3) |
| `GET`   | `/api/profiles/:id/voice`        | Stream voice note                     |
| `POST`  | `/api/profiles/living-aura`      | Upload micro-video (max 3s)           |
| `GET`   | `/api/profiles/:id/living-aura`  | Stream micro-video                    |
| `POST`  | `/api/profiles/connect-spotify`  | OAuth for Spotify                     |
| `GET`   | `/api/profiles/:id/music-dna`    | Get music compatibility               |
| `PATCH` | `/api/profiles/sensory-settings` | Toggle sensory mode                   |

#### Integration Points

- **AWS S3**: Voice/video storage with CDN
- **AWS MediaConvert**: Video transcoding
- **Spotify Web API**: OAuth + listening history
- **Apple Music API**: OAuth + library analysis
- **Whisper API**: Voice-to-text for accessibility

#### Voice Signature Algorithm

```python
# Simplified voice fingerprint for matching
def calculate_voice_signature(audio_bytes: bytes) -> str:
    """
    Generates a voice fingerprint for similarity matching.
    NOT for identity verification - just personality matching.
    """
    # Extract audio features (pitch, tempo, energy)
    features = extract_audio_features(audio_bytes)

    # Normalize and hash
    normalized = normalize_features(features)
    return hashlib.sha256(json.dumps(normalized).encode()).hexdigest()
```

---

### 4. Success Metrics ✅

| Metric                    | Target                 | Measurement                        |
| :------------------------ | :--------------------- | :--------------------------------- |
| Voice adoption            | >60% of profiles       | % profiles with voice note         |
| Living Aura adoption      | >40% of profiles       | % profiles with micro-video        |
| Music DNA connections     | >25% of matches        | Matches with music overlap         |
| Voice-first conversion    | >30% enable            | % users enabling sensory mode      |
| Match quality improvement | +15% conversation rate | Matches with voice → conversations |

**Acceptance Criteria**:

- [ ] Users can upload 5s voice note
- [ ] Users can view/hear voice before photos (sensory mode)
- [ ] Voice notes have accessibility transcripts
- [ ] Spotify OAuth flow works end-to-end
- [ ] Music DNA shows in compatibility score

---

### 5. Edge Cases & Risks ✅

| Risk                           | Severity | Mitigation                                            |
| :----------------------------- | :------: | :---------------------------------------------------- |
| Harassment via voice           |   High   | AI moderation, report capability                      |
| Privacy (voice identification) |   High   | Voice signature hash only, no storage of raw analysis |
| Audio quality issues           |  Medium  | Min quality requirements, rejection workflow          |
| Spotify API rate limits        |  Medium  | Caching, background sync                              |
| Accessibility (deaf users)     |   High   | Auto-transcription, visual alternatives               |

**Edge Cases**:

- **User has no Spotify/Apple Music**: Music DNA optional, profile still works
- **Device lacks microphone**: Living Aura (video) becomes primary
- **Low bandwidth**: Progressive loading, audio-first (smaller files)

---

### 6. Privacy & Security Assessment ✅

| Question                       | Answer                           |
| :----------------------------- | :------------------------------- |
| Does this feature collect PII? | Yes (voice biometric)            |
| Is explicit consent required?  | Yes - opt-in for voice recording |
| Does data leave EU?            | No - EU S3 region enforced       |
| Retention period?              | Voice: Until profile deletion    |
| Can user delete their data?    | Yes - instant deletion           |

**GDPR Compliance**:

- Voice recording requires explicit consent modal
- Users can delete voice/video at any time
- Voice signature is one-way hash (cannot reconstruct audio)
- Spotify data = OAuth token only, not stored listening history

---

## Implementation Roadmap

### Phase 1: Voice Notes (Sprint 3)

- Voice upload/playback
- Basic AI moderation
- Accessibility transcripts

### Phase 2: Living Aura (Sprint 4)

- Micro-video upload
- MediaConvert transcoding
- Gallery integration

### Phase 3: Music DNA (Sprint 5)

- Spotify OAuth
- Listening pattern analysis
- Compatibility scoring

---

## Related Documentation

- [feature-encyclopedia.md#2.1](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/feature-encyclopedia.md) - Original concept
- [Blind Voice Lounge](file:///d:/ProfesionalDevelopment/AntigravityProjects/besync/docs/feature-encyclopedia.md#3.3) - Related feature (separate, not merged)

---

## Gate Review

| Criteria                | Status |
| :---------------------- | :----: |
| Problem Definition      |   ✅   |
| Value Proposition       |   ✅   |
| Technical Specification |   ✅   |
| Success Metrics         |   ✅   |
| Edge Cases & Risks      |   ✅   |
| Privacy & Security      |   ✅   |

**Gate Status**: ✅ **PASSED**
