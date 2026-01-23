# Documentation Standards

> **Priority**: MEDIUM  
> **Enforcement**: Should follow, document exceptions

---

## 📝 Code Documentation

### JSDoc for Public APIs (REQUIRED)

```typescript
/**
 * Calculate alignment score between two users based on their profiles.
 *
 * Uses weighted factors including interests, values, and behavioral patterns
 * to produce a compatibility score.
 *
 * @param user1 - First user profile with complete data
 * @param user2 - Second user profile with complete data
 * @returns Alignment score between 0 (no alignment) and 1 (perfect alignment)
 * @throws {BadRequestException} If either profile is incomplete
 * @throws {HttpException} If alignment engine is unavailable
 *
 * @example
 * const score = await calculateAlignment(profileA, profileB);
 * console.log(`Alignment: ${score * 100}%`);
 */
async function calculateAlignment(user1: UserProfile, user2: UserProfile): Promise<number>;
```

### When to Document

| Scenario              | JSDoc Required? |
| --------------------- | --------------- |
| Public API methods    | ✅ Yes          |
| Exported functions    | ✅ Yes          |
| Complex logic         | ✅ Yes          |
| Private helpers       | ⚠️ If complex   |
| Self-explanatory code | ❌ No           |

---

## 📄 File-Level Documentation

### Each Module Should Have

```typescript
/**
 * @fileoverview Alignment Engine integration service
 *
 * Provides HTTP client for the Python-based AI service that calculates
 * user compatibility scores. Handles retries, caching, and error mapping.
 *
 * @module AlignmentService
 * @requires HttpModule
 * @see {@link AlignmentController} for API endpoints
 */
```

---

## 📁 README Requirements

### Every Package/Service Needs

````markdown
# Service Name

Brief description of what this service does.

## Installation

```bash
npm install
```
````

## Configuration

| Variable     | Description           | Required |
| ------------ | --------------------- | -------- |
| DATABASE_URL | PostgreSQL connection | Yes      |

## Usage

[How to use this service]

## API Reference

[Link to API docs or summary]

## Testing

```bash
npm run test
```

```

---

## 📋 Architecture Documentation

### ADRs for Significant Decisions

Location: `.agent/decisions/`

When to create:
- Choosing between approaches
- Making trade-offs
- Establishing patterns
- Changing previous decisions

---

## 🔄 Keep Docs in Sync

### Cascade Update Protocol

When code changes:
1. Update JSDoc if API changed
2. Update README if usage changed
3. Update ADR if decision changed
4. Update PROGRESS.md for session log

---

## ✅ Documentation Checklist

- [ ] Public APIs have JSDoc
- [ ] Complex functions explained
- [ ] README is current
- [ ] Environment variables documented
- [ ] ADRs for key decisions
- [ ] Session logged in PROGRESS.md
```
