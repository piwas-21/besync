---
description: Database schema design and migration planning with relationship modeling and optimization suggestions.
agent: architect
---

# /db Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Database schema design and migration assistance  
> **Updated**: February 4, 2026

Design database schemas, plan migrations, and optimize data models with relationship modeling.

## Usage

```
/db [operation] [details]
/db design User profile schema
/db migrate Add MFA fields to User
/db analyze Current schema performance
/db diagram Generate ERD
```

## Operations

### Schema Design

```
/db design [entity description]
/db design User preferences with privacy settings
/db design Matching history with scores
/db design Notification system schema
```

### Migration Planning

```
/db migrate [change description]
/db migrate Add phone verification fields
/db migrate Rename createdAt to created_at
/db migrate Split User into User and Profile
```

### Analysis

```
/db analyze                      # Full schema analysis
/db analyze User                 # Specific table
/db analyze --indexes            # Index optimization
/db analyze --relations          # Relationship review
```

### Visualization

```
/db diagram                      # Full ERD
/db diagram --focus User         # User-centric view
/db diagram --module matching    # Module-specific
```

## What This Command Does

1. **Analyze Requirements** — Understand data needs
2. **Design Schema** — Create normalized schema
3. **Model Relationships** — Define foreign keys and joins
4. **Plan Indexes** — Suggest optimal indexes
5. **Generate Migration** — Create migration files
6. **Validate Safety** — Check for data loss risks

## Output Format (Design)

````markdown
# Database Design: User Preferences

## Requirements Analysis

**Entity**: UserPreference
**Purpose**: Store user matching preferences and privacy settings
**Relations**: 1:1 with User

## Schema Design

```prisma
model UserPreference {
  id        String   @id @default(cuid())
  userId    String   @unique
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  // Matching Preferences
  ageMin    Int      @default(18)
  ageMax    Int      @default(99)
  distance  Int      @default(50)  // kilometers
  genders   String[] @default([])

  // Privacy Settings
  showOnline    Boolean @default(true)
  showDistance  Boolean @default(true)
  showAge       Boolean @default(true)

  // Timestamps
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([userId])
}
```
````

## Relationships

```
User (1) ──────── (1) UserPreference
 │
 ├── userId (FK) → User.id
 └── onDelete: Cascade
```

## Indexes Recommended

| Index   | Columns  | Purpose           |
| :------ | :------- | :---------------- |
| Primary | `id`     | Unique identifier |
| Unique  | `userId` | 1:1 relationship  |

## Migration Safety

| Check             | Status              |
| :---------------- | :------------------ |
| Data loss risk    | ✅ None (new table) |
| Downtime required | ✅ No               |
| Rollback plan     | ✅ Drop table       |

## Generated Migration

```sql
-- CreateTable
CREATE TABLE "UserPreference" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "ageMin" INTEGER NOT NULL DEFAULT 18,
    "ageMax" INTEGER NOT NULL DEFAULT 99,
    "distance" INTEGER NOT NULL DEFAULT 50,
    "genders" TEXT[],
    "showOnline" BOOLEAN NOT NULL DEFAULT true,
    "showDistance" BOOLEAN NOT NULL DEFAULT true,
    "showAge" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserPreference_userId_key" ON "UserPreference"("userId");

-- AddForeignKey
ALTER TABLE "UserPreference" ADD CONSTRAINT "UserPreference_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
```

```

## Architectural Principles

| Principle | Application |
|:----------|:------------|
| **Trust > Optimization** | Always check for data loss risks |
| **Safety > Growth** | Require confirmation for destructive changes |
| **Explainability > Performance** | Clear migration plans with rollback |
| **Consistency > Speed** | Follow naming conventions |

## Naming Conventions

| Type | Convention | Example |
|:-----|:-----------|:--------|
| Tables | PascalCase | `UserPreference` |
| Columns | camelCase | `createdAt` |
| Foreign Keys | `{table}Id` | `userId` |
| Indexes | `{table}_{columns}` | `UserPreference_userId` |

## Safety Checks

Before any migration:

- ✅ Backup verification
- ✅ Rollback plan documented
- ✅ Data loss assessment
- ✅ Downtime estimation
- ✅ Index impact analysis

## Related

- [/integrate](./integrate.md) — Third-party integrations
- [/plan](./plan.md) — Implementation planning
- [Architect Agent](../agents/architect.md)
```
