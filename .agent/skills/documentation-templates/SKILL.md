# Documentation Templates Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Documentation standards and templates  
> **Updated**: February 5, 2026

---

## Overview

This skill provides documentation templates and standards for code documentation, API docs, README files, and technical writing.

---

## README Template

```markdown
# Project Name

> Brief description of the project

[![Build Status](badge-url)](build-url)
[![Coverage](badge-url)](coverage-url)
[![License](badge-url)](license-url)

## Features

- ✅ Feature one
- ✅ Feature two
- 🚧 Feature in progress

## Quick Start

\`\`\`bash

# Install dependencies

pnpm install

# Start development server

pnpm dev
\`\`\`

## Documentation

- [Getting Started](docs/getting-started.md)
- [API Reference](docs/api-reference.md)
- [Contributing](CONTRIBUTING.md)

## Tech Stack

| Category       | Technology         |
| :------------- | :----------------- |
| Backend        | NestJS, PostgreSQL |
| Frontend       | React Native, Expo |
| Infrastructure | Docker, Vercel     |

## License

MIT © Project Author
```

---

## API Documentation

### OpenAPI/Swagger Description

```typescript
// NestJS Swagger decorators
@ApiTags('users')
@Controller('users')
export class UsersController {
  @Get(':id')
  @ApiOperation({ summary: 'Get user by ID' })
  @ApiParam({ name: 'id', description: 'User ID', example: 'user_abc123' })
  @ApiResponse({ status: 200, description: 'User found', type: UserDto })
  @ApiResponse({ status: 404, description: 'User not found' })
  getUser(@Param('id') id: string) {
    return this.usersService.findById(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create new user' })
  @ApiBody({ type: CreateUserDto })
  @ApiResponse({ status: 201, description: 'User created', type: UserDto })
  @ApiResponse({ status: 400, description: 'Validation error' })
  createUser(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }
}
```

### DTO Documentation

```typescript
export class CreateUserDto {
  @ApiProperty({
    description: 'User email address',
    example: 'user@example.com',
    format: 'email',
  })
  @IsEmail()
  email: string;

  @ApiProperty({
    description: 'User password (min 8 chars)',
    example: 'SecurePass123!',
    minLength: 8,
  })
  @IsString()
  @MinLength(8)
  password: string;
}
```

---

## Code Documentation

### JSDoc/TSDoc Standards

````typescript
/**
 * Calculate the distance between two geographic points using Haversine formula.
 *
 * @param point1 - First geographic point
 * @param point2 - Second geographic point
 * @returns Distance in meters
 *
 * @example
 * ```typescript
 * const distance = calculateDistance(
 *   { lat: 40.7128, lng: -74.0060 },
 *   { lat: 34.0522, lng: -118.2437 }
 * );
 * console.log(distance); // ~3940000 meters
 * ```
 *
 * @see https://en.wikipedia.org/wiki/Haversine_formula
 */
export function calculateDistance(point1: GeoPoint, point2: GeoPoint): number {
  // Implementation
}
````

### Interface Documentation

```typescript
/**
 * User profile configuration for matching algorithm.
 */
export interface MatchingConfig {
  /** Maximum distance in kilometers for potential matches */
  maxDistance: number;

  /** Minimum age for potential matches */
  minAge: number;

  /** Maximum age for potential matches */
  maxAge: number;

  /** Gender preferences for matching */
  genderPreference: GenderPreference;

  /**
   * Weight factor for location proximity.
   * Higher values prioritize nearby matches.
   * @default 0.5
   */
  locationWeight?: number;
}
```

---

## ADR Template

```markdown
# ADR-001: Use NestJS for Backend

## Status

Accepted

## Context

We need to choose a backend framework for the BeSync API. Options considered:

- Express.js (minimal, flexible)
- NestJS (opinionated, TypeScript-first)
- Fastify (performance-focused)

## Decision

We will use **NestJS** as our backend framework.

## Rationale

1. **TypeScript-first**: Native TypeScript support aligns with our stack
2. **Modular architecture**: DI and module system supports scaling
3. **Enterprise patterns**: Built-in support for testing, validation
4. **Active ecosystem**: Large community, good documentation

## Consequences

### Positive

- Consistent architecture across team
- Built-in testing utilities
- Easy to onboard developers familiar with Angular

### Negative

- Steeper learning curve than Express
- More boilerplate for simple endpoints
- Framework lock-in

## Related ADRs

- ADR-002: Use Prisma for ORM
- ADR-003: Use PostgreSQL with PostGIS
```

---

## CHANGELOG Format

```markdown
# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- New matching algorithm with location weighting
- Photo verification review queue

### Changed

- Updated authentication to use refresh tokens

### Fixed

- Race condition in concurrent profile updates

## [1.2.0] - 2026-02-01

### Added

- Phone verification feature
- Rate limiting on authentication endpoints

### Security

- Fixed JWT token exposure in error messages

## [1.1.0] - 2026-01-15

### Added

- Initial release with core matching functionality
```

---

## Pull Request Template

```markdown
## Description

<!-- Brief description of changes -->

## Type of Change

- [ ] Bug fix (non-breaking change fixing an issue)
- [ ] New feature (non-breaking change adding functionality)
- [ ] Breaking change (fix or feature causing existing functionality to change)
- [ ] Documentation update

## Related Issues

Closes #123

## Checklist

- [ ] My code follows the project's style guidelines
- [ ] I have performed a self-review of my code
- [ ] I have added tests that prove my fix/feature works
- [ ] New and existing tests pass locally
- [ ] I have updated documentation accordingly

## Screenshots (if applicable)

<!-- Add screenshots for UI changes -->

## Testing Instructions

<!-- How can reviewers test this change? -->
```

---

## Issue Template

```markdown
## Bug Report

### Description

<!-- Clear description of the bug -->

### Steps to Reproduce

1. Go to '...'
2. Click on '...'
3. Scroll down to '...'
4. See error

### Expected Behavior

<!-- What should happen? -->

### Actual Behavior

<!-- What actually happens? -->

### Environment

- OS: [e.g., iOS 17.2]
- App Version: [e.g., 1.2.0]
- Device: [e.g., iPhone 15]

### Additional Context

<!-- Add any other context, logs, or screenshots -->
```

---

## Function/Module Documentation

````typescript
/**
 * @module MatchingService
 * @description
 * Core matching engine for BeSync. Handles user matching based on
 * location, preferences, and engagement signals.
 *
 * ## Algorithm Overview
 * 1. Filter by geographic proximity
 * 2. Apply preference filters (age, gender)
 * 3. Score by engagement signals
 * 4. Rank and return top matches
 *
 * ## Usage
 * ```typescript
 * const service = new MatchingService(prisma, config);
 * const matches = await service.findMatches(userId, { limit: 10 });
 * ```
 *
 * @see {@link MatchingConfig} for configuration options
 * @see ADR-007 for algorithm design decisions
 */
````

---

## BeSync Documentation Standards

### Required Documentation

- [ ] All public APIs have Swagger decorators
- [ ] All exported functions have JSDoc
- [ ] All ADRs documented for major decisions
- [ ] README updated for new features
- [ ] CHANGELOG updated before release
