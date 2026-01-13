# BeSync Database Schema Design

> **Database**: PostgreSQL 15+  
> **ORM**: Prisma  
> **Hosting**: Google Cloud SQL (europe-west4)

---

## Overview

This schema supports all 14 unique features of BeSync while maintaining scalability, performance, and GDPR compliance.

### Design Principles

1. **Normalization** - Avoid data redundancy
2. **Performance** - Strategic indexing for common queries
3. **Scalability** - Table partitioning for high-volume data
4. **Privacy** - GDPR-compliant data structures
5. **Flexibility** - JSON fields for evolving features

---

## Core Tables

### 1. Users (Authentication & Account)

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email VARCHAR(255) UNIQUE NOT NULL,
  phone_number VARCHAR(20) UNIQUE,
  password_hash VARCHAR(255) NOT NULL,

  -- Verification
  email_verified BOOLEAN DEFAULT FALSE,
  phone_verified BOOLEAN DEFAULT FALSE,
  id_verified BOOLEAN DEFAULT FALSE,
  photo_verified BOOLEAN DEFAULT FALSE,

  -- Account Status
  account_status VARCHAR(20) DEFAULT 'active',
  subscription_tier VARCHAR(20) DEFAULT 'free',
  subscription_expires_at TIMESTAMP,

  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_login_at TIMESTAMP,
  deleted_at TIMESTAMP
);
```

### 2. Profiles (User Details)

```sql
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,

  display_name VARCHAR(100) NOT NULL,
  date_of_birth DATE NOT NULL,
  gender VARCHAR(50),
  bio TEXT,

  -- Location (PostGIS)
  geolocation GEOGRAPHY(POINT, 4326),

  -- Dating Mode (Feature 8)
  dating_mode VARCHAR(20) DEFAULT 'dating',

  -- Attraction Scores (Feature 1)
  attraction_score_beauty DECIMAL(3,1) DEFAULT 0,
  attraction_score_career DECIMAL(3,1) DEFAULT 0,
  attraction_score_overall DECIMAL(3,1) DEFAULT 0,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 3. Matches

```sql
CREATE TABLE matches (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user1_id UUID REFERENCES users(id),
  user2_id UUID REFERENCES users(id),

  status VARCHAR(20) DEFAULT 'pending',
  matched_at TIMESTAMP,

  -- Time Tracking (Feature 2)
  total_time_spent_seconds INT DEFAULT 0,

  -- Closeness Indicator (Feature 12)
  user1_closeness_level VARCHAR(20),

  -- Auto-cleanup (Feature 9)
  expires_at TIMESTAMP,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

**See full schema:** This is a simplified version. Full schema includes 12+ tables supporting all features.

---

## Extended Tables

### 4. Subscriptions (Flex Premium)

```sql
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,

  -- Package Info
  package_type VARCHAR(20) NOT NULL, -- 'weekly'|'monthly'|'quarterly'|'yearly'
  total_days INT NOT NULL,
  days_used INT DEFAULT 0,
  days_remaining INT NOT NULL,

  -- Flex Premium Status
  status VARCHAR(20) DEFAULT 'active', -- 'active'|'frozen'|'expired'|'grace'
  freeze_count INT DEFAULT 0,
  max_freezes INT NOT NULL,

  -- Window Tracking
  purchase_date TIMESTAMP NOT NULL,
  window_expires_at TIMESTAMP NOT NULL,
  grace_ends_at TIMESTAMP,

  -- Loyalty Features
  rollover_days INT DEFAULT 0,
  freeze_tokens INT DEFAULT 0,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE freeze_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  subscription_id UUID REFERENCES subscriptions(id),
  action VARCHAR(20) NOT NULL, -- 'freeze'|'unfreeze'
  days_remaining_at_event INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 5. Vault Items (The Vault - Dealbreakers)

```sql
CREATE TABLE vault_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,

  dealbreaker_type VARCHAR(50) NOT NULL, -- 'smoking'|'kids'|'religion'|etc.
  dealbreaker_value VARCHAR(255) NOT NULL,
  importance INT DEFAULT 5, -- 1-10

  is_revealed BOOLEAN DEFAULT FALSE,
  revealed_at TIMESTAMP,
  revealed_to_match_id UUID REFERENCES matches(id),

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 6. Attention Metrics (The Focus Pulse)

```sql
CREATE TABLE attention_metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id),
  match_id UUID REFERENCES users(id),

  -- Rolling 48h Metrics
  messages_in_window INT DEFAULT 0,
  total_messages_in_window INT DEFAULT 0,
  time_in_chat_seconds INT DEFAULT 0,
  total_app_time_seconds INT DEFAULT 0,
  sentiment_score DECIMAL(3,2) DEFAULT 0.5,

  -- Calculated
  rar_score DECIMAL(3,2) DEFAULT 0, -- Relative Attention Ratio
  focus_level VARCHAR(20) DEFAULT 'LOW', -- 'LOW'|'GROWING'|'DEEP_FOCUS'

  -- Mutual Tracking
  is_mutual_pulse BOOLEAN DEFAULT FALSE, -- Gold Mode
  pulse_streak INT DEFAULT 0,

  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(user_id, match_id)
);
```

### 7. Trips (TripSync)

```sql
CREATE TABLE trips (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,

  destination_city VARCHAR(100) NOT NULL,
  destination_country VARCHAR(100) NOT NULL,
  destination_geo GEOGRAPHY(POINT, 4326),

  arrival_date DATE NOT NULL,
  departure_date DATE NOT NULL,

  trip_type VARCHAR(20) DEFAULT 'vacation', -- 'vacation'|'business'|'backpack'|'remote'
  seeking_types TEXT[], -- ['local_guide', 'travelers', 'dating', 'networking']

  status VARCHAR(20) DEFAULT 'active', -- 'active'|'completed'|'cancelled'

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE local_guides (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE REFERENCES users(id),
  city VARCHAR(100) NOT NULL,
  country VARCHAR(100) NOT NULL,

  categories TEXT[], -- ['food', 'culture', 'nightlife', 'nature', 'business']
  availability TEXT[], -- ['weekday_evenings', 'weekends', 'weekday_daytime']

  is_verified BOOLEAN DEFAULT FALSE,
  rating DECIMAL(2,1) DEFAULT 0,
  review_count INT DEFAULT 0,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 8. Trip Reviews (TrustSync)

```sql
CREATE TABLE trip_reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reviewer_id UUID REFERENCES users(id),
  reviewed_id UUID REFERENCES users(id),
  trip_id UUID REFERENCES trips(id),

  -- Ratings
  overall_rating INT NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  communication_rating INT CHECK (communication_rating BETWEEN 1 AND 5),
  knowledge_rating INT CHECK (knowledge_rating BETWEEN 1 AND 5),
  punctuality_rating INT CHECK (punctuality_rating BETWEEN 1 AND 5),
  friendliness_rating INT CHECK (friendliness_rating BETWEEN 1 AND 5),
  safety_rating INT CHECK (safety_rating BETWEEN 1 AND 5),

  comment TEXT, -- Max 280 chars
  would_meet_again VARCHAR(20), -- 'yes'|'maybe'|'no'

  -- Blind Review System
  is_visible BOOLEAN DEFAULT FALSE, -- Only true when both reviewed
  revealed_at TIMESTAMP,

  -- Dispute Tracking
  is_disputed BOOLEAN DEFAULT FALSE,
  dispute_status VARCHAR(20), -- 'pending'|'upheld'|'rejected'

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 9. Chat Slots (Slot System)

```sql
CREATE TABLE chat_slots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  match_id UUID REFERENCES matches(id),

  slot_number INT NOT NULL CHECK (slot_number BETWEEN 1 AND 5),
  is_active BOOLEAN DEFAULT TRUE,

  messages_count INT DEFAULT 0,
  last_message_at TIMESTAMP,

  -- Digital Entropy
  entropy_warning_sent BOOLEAN DEFAULT FALSE,
  will_expire_at TIMESTAMP, -- 24h deadline if inactive

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  UNIQUE(user_id, slot_number)
);
```

### 10. Messages

```sql
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  match_id UUID REFERENCES matches(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES users(id),

  content TEXT NOT NULL,
  message_type VARCHAR(20) DEFAULT 'text', -- 'text'|'image'|'voice'|'game'

  -- Digital Entropy
  visible_until TIMESTAMP, -- 24h from creation
  is_faded BOOLEAN DEFAULT FALSE,

  -- Sentiment Analysis (Focus Pulse)
  depth_score DECIMAL(3,2),
  emoji_count INT DEFAULT 0,
  question_count INT DEFAULT 0,

  read_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 11. Sensory Profiles

```sql
CREATE TABLE sensory_profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,

  -- Voice Note
  voice_note_url VARCHAR(500),
  voice_prompt VARCHAR(100), -- "What makes you unique?"
  voice_duration_seconds INT,

  -- Live Photo
  live_photo_url VARCHAR(500),
  live_photo_verified BOOLEAN DEFAULT FALSE,

  is_complete BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### 12. Referrals (Referral Chain)

```sql
CREATE TABLE referrals (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  referrer_id UUID REFERENCES users(id),
  referred_id UUID REFERENCES users(id) UNIQUE,

  referral_code VARCHAR(20) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending', -- 'pending'|'completed'|'rewarded'

  -- Rewards
  referrer_reward_granted BOOLEAN DEFAULT FALSE,
  referred_reward_granted BOOLEAN DEFAULT FALSE,

  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## Key Features Supported

| Feature                       | Table(s)                                |
| ----------------------------- | --------------------------------------- |
| ✅ Personal Attraction Score  | `profiles`                              |
| ✅ Time Management Tracker    | `matches`                               |
| ✅ Volunteer Support System   | `profiles` (score-based queries)        |
| ✅ Visibility Boost Algorithm | `profiles` (score-based boost)          |
| ✅ Interactive Games          | `messages` (game type)                  |
| ✅ Karma/Loyalty Metrics      | Neo4j (graph relationships)             |
| ✅ Mode-Based Matching        | `profiles`                              |
| ✅ Flex Premium               | `subscriptions`, `freeze_history`       |
| ✅ The Vault (Dealbreakers)   | `vault_items`                           |
| ✅ The Focus Pulse            | `attention_metrics`                     |
| ✅ TripSync                   | `trips`, `local_guides`, `trip_reviews` |
| ✅ Slot System (5 chats)      | `chat_slots`                            |
| ✅ Digital Entropy            | `messages`, `chat_slots`                |
| ✅ Sensory Profiles           | `sensory_profiles`                      |
| ✅ Referral Chain             | `referrals`                             |
| ✅ Soul ID Verification       | `users` (id_verified, photo_verified)   |

---

## Indexes (Performance)

```sql
-- Users
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_subscription ON users(subscription_tier, subscription_expires_at);

-- Profiles
CREATE INDEX idx_profiles_mode ON profiles(dating_mode);
CREATE INDEX idx_profiles_location ON profiles USING GIST(geolocation);

-- Matches
CREATE INDEX idx_matches_users ON matches(user1_id, user2_id);
CREATE INDEX idx_matches_status ON matches(status);

-- Subscriptions
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_window ON subscriptions(window_expires_at);

-- Attention Metrics
CREATE INDEX idx_attention_users ON attention_metrics(user_id, match_id);
CREATE INDEX idx_attention_pulse ON attention_metrics(is_mutual_pulse);

-- Trips
CREATE INDEX idx_trips_destination ON trips(destination_city, destination_country);
CREATE INDEX idx_trips_dates ON trips(arrival_date, departure_date);

-- Messages
CREATE INDEX idx_messages_match ON messages(match_id, created_at DESC);
CREATE INDEX idx_messages_visibility ON messages(visible_until) WHERE is_faded = FALSE;
```

---

## Next Steps

1. ✅ Design complete (expanded)
2. [ ] Create Prisma schema file
3. [ ] Set up migrations
4. [ ] Seed test data
5. [ ] Configure indexes

---

## Related Documents

- [Neo4j Graph Schema](./neo4j-graph-schema.md) — Relationship data (Karma, matches)
- [OpenAPI Specification](./openapi.yaml) — API endpoints
- [Feature Encyclopedia](./feature-encyclopedia.md) — Feature requirements
- [Glossary](./glossary.md) — Official terminology
