# Database Design Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Database schema design and optimization patterns  
> **Updated**: February 5, 2026

---

## Overview

This skill provides database design patterns, Prisma best practices, and optimization strategies for PostgreSQL with PostGIS. Aligned with BeSync's data architecture requirements.

---

## Schema Design Principles

### 1. Normalize First, Denormalize for Performance

```sql
-- Normalized (correct for writes)
users (id, email, password_hash)
profiles (user_id, display_name, bio)
photos (profile_id, url, is_primary)

-- Denormalized (for read-heavy queries)
profile_cards (user_id, display_name, bio, primary_photo_url, ...)
```

### 2. Use Appropriate Data Types

| Data       | Type            | Notes                           |
| :--------- | :-------------- | :------------------------------ |
| IDs        | `UUID`          | Not auto-increment for security |
| Email      | `CITEXT`        | Case-insensitive text           |
| Timestamps | `TIMESTAMPTZ`   | Always with timezone            |
| Location   | `GEOGRAPHY`     | PostGIS for geo queries         |
| JSON       | `JSONB`         | Searchable, indexed             |
| Enums      | `TEXT`          | Or native ENUM                  |
| Money      | `DECIMAL(19,4)` | Never float                     |

### 3. Consistent Naming Conventions

```prisma
// Tables: snake_case, plural
model users { ... }
model profile_photos { ... }

// Columns: snake_case
model users {
  id             String   @id @default(uuid())
  email          String   @unique
  password_hash  String
  email_verified Boolean  @default(false)
  created_at     DateTime @default(now())
  updated_at     DateTime @updatedAt
}
```

---

## Prisma Schema Patterns

### Base Model Template

```prisma
model User {
  id        String   @id @default(uuid())
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt @map("updated_at")

  // Fields
  email        String  @unique
  passwordHash String  @map("password_hash")

  // Relations
  profile Profile?
  sessions Session[]

  @@map("users")
}
```

### One-to-One Relationship

```prisma
model User {
  id      String   @id @default(uuid())
  profile Profile? // Optional one-to-one
}

model Profile {
  id     String @id @default(uuid())
  userId String @unique @map("user_id")
  user   User   @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("profiles")
}
```

### One-to-Many Relationship

```prisma
model Profile {
  id     String  @id @default(uuid())
  photos Photo[]
}

model Photo {
  id        String  @id @default(uuid())
  profileId String  @map("profile_id")
  profile   Profile @relation(fields: [profileId], references: [id], onDelete: Cascade)

  url       String
  isPrimary Boolean @default(false) @map("is_primary")
  order     Int     @default(0)

  @@map("photos")
}
```

### Many-to-Many Relationship

```prisma
model User {
  id        String  @id @default(uuid())
  likedBy   Like[]  @relation("likedUser")
  likes     Like[]  @relation("likingUser")
}

model Like {
  id          String   @id @default(uuid())
  createdAt   DateTime @default(now()) @map("created_at")

  likingUserId String @map("liking_user_id")
  likedUserId  String @map("liked_user_id")

  likingUser User @relation("likingUser", fields: [likingUserId], references: [id], onDelete: Cascade)
  likedUser  User @relation("likedUser", fields: [likedUserId], references: [id], onDelete: Cascade)

  @@unique([likingUserId, likedUserId])
  @@map("likes")
}
```

### Self-Referencing (Blocks)

```prisma
model Block {
  id        String   @id @default(uuid())
  createdAt DateTime @default(now()) @map("created_at")

  blockerId String @map("blocker_id")
  blockedId String @map("blocked_id")

  blocker User @relation("blocker", fields: [blockerId], references: [id], onDelete: Cascade)
  blocked User @relation("blocked", fields: [blockedId], references: [id], onDelete: Cascade)

  @@unique([blockerId, blockedId])
  @@map("blocks")
}
```

---

## PostGIS Geospatial Queries

### Schema Setup

```prisma
// Enable PostGIS extension
datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  extensions = [postgis]
}

model Profile {
  id       String                              @id @default(uuid())
  location Unsupported("geography(Point,4326)")?

  @@map("profiles")
}
```

### Location Queries

```sql
-- Find users within 10km
SELECT u.id, u.display_name,
  ST_Distance(p.location::geography, ST_MakePoint(:lon, :lat)::geography) / 1000 AS distance_km
FROM profiles p
JOIN users u ON u.id = p.user_id
WHERE ST_DWithin(
  p.location::geography,
  ST_MakePoint(:lon, :lat)::geography,
  10000  -- 10km in meters
)
ORDER BY distance_km;
```

### Prisma Raw Query for Geo

```typescript
const nearbyUsers = await prisma.$queryRaw<NearbyUser[]>`
  SELECT 
    u.id,
    p.display_name as "displayName",
    ST_Distance(
      p.location::geography,
      ST_MakePoint(${longitude}, ${latitude})::geography
    ) / 1000 as "distanceKm"
  FROM profiles p
  JOIN users u ON u.id = p.user_id
  WHERE ST_DWithin(
    p.location::geography,
    ST_MakePoint(${longitude}, ${latitude})::geography,
    ${radiusMeters}
  )
  AND u.id != ${currentUserId}
  ORDER BY ST_Distance(p.location::geography, ST_MakePoint(${longitude}, ${latitude})::geography)
  LIMIT ${limit}
`;
```

---

## Indexing Strategies

### Primary Index Types

| Index Type | Use Case           | Example               |
| :--------- | :----------------- | :-------------------- |
| B-tree     | Equality, range    | `email`, `created_at` |
| Hash       | Exact match only   | lookups               |
| GiST       | Spatial, full-text | PostGIS, tsvector     |
| GIN        | Arrays, JSONB      | Tags, preferences     |

### Common Index Patterns

```prisma
model User {
  id    String @id @default(uuid())
  email String @unique              // Unique B-tree index

  @@index([createdAt])              // For sorting/filtering
}

model Profile {
  id       String @id @default(uuid())
  userId   String @unique @map("user_id")

  // For discovery queries
  @@index([gender, ageMin, ageMax])

  // For location queries (raw SQL required)
  // CREATE INDEX idx_profiles_location ON profiles USING GIST(location);
}

model Like {
  id           String @id @default(uuid())
  likingUserId String @map("liking_user_id")
  likedUserId  String @map("liked_user_id")

  // Composite index for mutual match queries
  @@unique([likingUserId, likedUserId])
  @@index([likedUserId, likingUserId])
}
```

### Partial Indexes

```sql
-- Only index active users for discovery
CREATE INDEX idx_active_profiles ON profiles(user_id)
WHERE is_visible = true AND is_verified = true;
```

---

## Migration Best Practices

### Migration Workflow

```bash
# Development: Create and apply migration
pnpm prisma migrate dev --name add_user_preferences

# Production: Deploy pending migrations
pnpm prisma migrate deploy

# Check migration status
pnpm prisma migrate status
```

### Safe Migration Patterns

#### Adding Column (Safe)

```prisma
model User {
  // Existing fields...
  preferences Json? // Nullable, no default needed
}
```

#### Adding Required Column (Requires Migration Script)

```sql
-- 1. Add as nullable
ALTER TABLE users ADD COLUMN verification_level VARCHAR(20);

-- 2. Backfill data
UPDATE users SET verification_level = 'none' WHERE verification_level IS NULL;

-- 3. Make NOT NULL
ALTER TABLE users ALTER COLUMN verification_level SET NOT NULL;
```

#### Renaming Column (Zero-Downtime)

```sql
-- 1. Add new column
ALTER TABLE users ADD COLUMN display_name VARCHAR(100);

-- 2. Copy data
UPDATE users SET display_name = name;

-- 3. Deploy code that writes to both
-- 4. Deploy code that reads from new
-- 5. Remove old column
ALTER TABLE users DROP COLUMN name;
```

---

## Query Optimization

### Efficient Querying Patterns

```typescript
// ✅ Select only needed fields
const user = await prisma.user.findUnique({
  where: { id },
  select: {
    id: true,
    email: true,
    profile: {
      select: { displayName: true },
    },
  },
});

// ❌ Avoid N+1 queries
const users = await prisma.user.findMany(); // Gets users
for (const user of users) {
  const profile = await prisma.profile.findUnique({ where: { userId: user.id } }); // N queries!
}

// ✅ Use includes for relations
const users = await prisma.user.findMany({
  include: { profile: true }, // 1 query with JOIN
});
```

### Pagination

```typescript
// Cursor-based (recommended for large datasets)
const nextPage = await prisma.user.findMany({
  take: 20,
  skip: 1, // Skip cursor
  cursor: { id: lastUserId },
  orderBy: { createdAt: 'desc' },
});

// Offset-based (simple but slower for deep pages)
const page = await prisma.user.findMany({
  take: 20,
  skip: (pageNumber - 1) * 20,
  orderBy: { createdAt: 'desc' },
});
```

---

## Data Integrity

### Soft Deletes

```prisma
model User {
  id        String    @id @default(uuid())
  deletedAt DateTime? @map("deleted_at")

  @@index([deletedAt])
}

// Query non-deleted only
const activeUsers = await prisma.user.findMany({
  where: { deletedAt: null },
});
```

### Audit Trail

```prisma
model AuditLog {
  id        String   @id @default(uuid())
  createdAt DateTime @default(now()) @map("created_at")

  userId    String   @map("user_id")
  action    String   // e.g., "user.updated", "profile.deleted"
  entityType String  @map("entity_type")
  entityId   String  @map("entity_id")
  oldValue   Json?   @map("old_value")
  newValue   Json?   @map("new_value")
  ipAddress  String? @map("ip_address")

  @@index([userId])
  @@index([entityType, entityId])
  @@index([createdAt])
  @@map("audit_logs")
}
```

---

## BeSync-Specific Patterns

### Trust-Grade Data Requirements

- [ ] All PII encrypted at rest (database encryption)
- [ ] Deletion cascades properly configured
- [ ] Audit log for sensitive operations
- [ ] No data shared without explicit consent

### Connection/Match Storage

```prisma
model Match {
  id        String   @id @default(uuid())
  createdAt DateTime @default(now()) @map("created_at")

  user1Id String @map("user_1_id")
  user2Id String @map("user_2_id")

  alignmentScore Decimal @map("alignment_score") @db.Decimal(5, 2)
  status         String  @default("pending") // pending, active, expired

  user1 User @relation("user1", fields: [user1Id], references: [id], onDelete: Cascade)
  user2 User @relation("user2", fields: [user2Id], references: [id], onDelete: Cascade)

  @@unique([user1Id, user2Id])
  @@map("matches")
}
```

---

## Quick Reference

| Command | Purpose |
|:--------|:--------|
| `pnpm prisma migrate dev` | Create/apply migration |
| `pnpm prisma generate` | Regenerate client |
| `pnpm prisma db push` | Push schema (dev only) |
| `pnpm prisma studio` | Visual database browser |

### Index Patterns
```prisma
@@index([field1])                    // Single field
@@index([field1, field2])            // Composite
@@index([location], type: Gist)      // Geospatial
```
