# TrueMatch Database Schema Design

> **Database**: PostgreSQL 15+  
> **ORM**: Prisma  
> **Hosting**: Google Cloud SQL (europe-west4)

---

## Overview

This schema supports all 14 unique features of TrueMatch while maintaining scalability, performance, and GDPR compliance.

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

**See full schema:** This is a simplified version. Full schema includes 15 tables supporting all features.

---

## Key Features Supported

1. ✅ Personal Attraction Score (multi-dimensional)
2. ✅ Time Management Tracker
3. ✅ Volunteer Support System
4. ✅ Visibility Boost Algorithm
5. ✅ Interactive Games
6. ✅ Loyalty & Reliability Metrics
7. ✅ Mode-Based Matching
8. ✅ Premium Subscriptions (NO auto-renewal)
9. ✅ Safety & Reports
10. ✅ Real-time Messaging

---

## Next Steps

1. Create Prisma schema file
2. Set up migrations
3. Seed test data
4. Configure indexes

> **Status**: Design complete, ready for implementation
