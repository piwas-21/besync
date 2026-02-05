# API Patterns Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: API design and implementation best practices  
> **Updated**: February 5, 2026

---

## Overview

This skill provides comprehensive guidance for designing and implementing APIs following industry best practices. It covers REST, GraphQL, tRPC, authentication, rate limiting, and documentation standards.

---

## Core Principles

### 1. Design First

- Define OpenAPI/Swagger specification before implementation
- Use contract-first development
- Document all endpoints with examples

### 2. Consistency

- Use consistent naming conventions across all endpoints
- Apply uniform error handling
- Maintain versioning strategy

### 3. Security by Default

- All endpoints require authentication unless explicitly public
- Implement rate limiting on all public endpoints
- Validate all input with strict schemas (Zod/class-validator)

---

## REST API Standards

### URL Structure

```
/api/v{version}/{resource}/{id?}/{sub-resource?}

Examples:
GET    /api/v1/users              # List users
POST   /api/v1/users              # Create user
GET    /api/v1/users/:id          # Get user
PATCH  /api/v1/users/:id          # Update user
DELETE /api/v1/users/:id          # Delete user
GET    /api/v1/users/:id/profiles # Get user profiles
```

### HTTP Methods

| Method | Purpose              | Idempotent | Safe |
| :----- | :------------------- | :--------- | :--- |
| GET    | Retrieve resource(s) | Yes        | Yes  |
| POST   | Create resource      | No         | No   |
| PUT    | Replace resource     | Yes        | No   |
| PATCH  | Partial update       | No         | No   |
| DELETE | Remove resource      | Yes        | No   |

### Response Format

```typescript
// Success Response
{
  "success": true,
  "data": T | T[],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}

// Error Response
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": [{ field, message }],
    "requestId": "uuid"
  }
}
```

### HTTP Status Codes

| Code | Meaning               | When to Use                          |
| :--- | :-------------------- | :----------------------------------- |
| 200  | OK                    | Successful GET, PATCH, PUT           |
| 201  | Created               | Successful POST                      |
| 204  | No Content            | Successful DELETE                    |
| 400  | Bad Request           | Validation errors                    |
| 401  | Unauthorized          | Missing/invalid auth                 |
| 403  | Forbidden             | Valid auth, insufficient permissions |
| 404  | Not Found             | Resource doesn't exist               |
| 409  | Conflict              | Duplicate resource                   |
| 422  | Unprocessable Entity  | Business logic error                 |
| 429  | Too Many Requests     | Rate limit exceeded                  |
| 500  | Internal Server Error | Unexpected server error              |

---

## Authentication Patterns

### JWT Authentication

```typescript
// Token Structure
{
  "sub": "user-uuid",        // Subject (user ID)
  "jti": "token-uuid",       // JWT ID (for blacklisting)
  "iat": 1707148149,         // Issued at
  "exp": 1707151749,         // Expires at (1 hour)
  "type": "access"           // or "refresh"
}

// Authorization Header
Authorization: Bearer <access_token>
```

### Refresh Token Flow

1. Access token expires (1 hour)
2. Client calls `/auth/refresh` with refresh token
3. Server validates refresh token, issues new pair
4. Old refresh token is blacklisted

### Token Blacklisting (Redis)

```typescript
// Blacklist structure
SETEX token:blacklist:{jti} {ttl} "revoked"

// Check on every authenticated request
const isBlacklisted = await redis.exists(`token:blacklist:${jti}`);
```

---

## Rate Limiting

### Configuration

| Endpoint Type      | Limit | Window   |
| :----------------- | :---- | :------- |
| Public APIs        | 100   | 1 minute |
| Authenticated APIs | 1000  | 1 minute |
| Auth endpoints     | 10    | 1 minute |
| File upload        | 20    | 1 hour   |

### Response Headers

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1707148200
Retry-After: 60  # Only when 429
```

---

## Versioning Strategy

### URL Versioning (Recommended for BeSync)

```
/api/v1/users
/api/v2/users  # New version with breaking changes
```

### Deprecation Process

1. Announce deprecation 6 months in advance
2. Add `Sunset` header to responses
3. Log usage of deprecated endpoints
4. Remove after sunset date

```
Sunset: Sat, 01 Jun 2026 00:00:00 GMT
Deprecation: true
Link: </api/v2/users>; rel="successor-version"
```

---

## Documentation Standards

### OpenAPI 3.1 Requirements

- All endpoints documented with examples
- Request/response schemas defined
- Authentication requirements specified
- Error responses documented

### Swagger UI

- Available at `/docs` in development
- Protected or disabled in production
- Include example values for all fields

---

## BeSync-Specific Guidelines

### Trust-Grade Compliance

- ✅ All user data endpoints require authentication
- ✅ Sensitive operations require email verification
- ✅ Rate limiting enforced on all public endpoints
- ✅ Request IDs in all responses for traceability

### Anti-Dopamine Engineering

- ❌ No infinite scroll pagination
- ✅ Fixed page sizes (max 50)
- ✅ Explicit pagination controls
- ✅ Connection limits enforced at API level

---

## Quick Reference

```bash
# Health check
GET /api/v1/health

# Authentication
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/refresh
POST /api/v1/auth/logout

# Profile
GET  /api/v1/profile
PATCH /api/v1/profile
POST /api/v1/profile/photo

# Verification
POST /api/v1/verification/phone/send
POST /api/v1/verification/phone/verify
POST /api/v1/verification/photo/initiate
POST /api/v1/verification/photo/upload
```
