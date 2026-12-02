---
description: Intelligent codebase exploration and discovery with dependency mapping and pattern recognition.
agent: architect
---

# /scout Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Intelligent codebase exploration and architecture discovery  
> **Updated**: February 4, 2026

Explore and understand codebase structure, dependencies, patterns, and architecture.

## Usage

```
/scout [path or component]
/scout src/services              # Explore services directory
/scout AuthService               # Find and analyze AuthService
/scout --deps UserController     # Show dependency graph
/scout --patterns                # Identify design patterns
```

## Examples

```
/scout                           # Full codebase overview
/scout src/services              # Service layer analysis
/scout --deps AlignmentService   # Dependencies of specific service
/scout --unused                  # Find dead code
/scout --entry                   # Trace from entry points
```

## What This Command Does

1. **Map Structure** — Build directory and module structure
2. **Analyze Dependencies** — Create import/export graphs
3. **Identify Patterns** — Recognize design patterns in use
4. **Find Entry Points** — Locate public APIs and exports
5. **Detect Issues** — Flag circular deps, unused code
6. **Generate Report** — Visual and text summary

## Output Format

```markdown
# Scout Report: src/services

## Structure Overview
```

src/services/
├── auth/
│ ├── AuthService.ts # Core authentication
│ ├── TokenService.ts # JWT management
│ └── OtpService.ts # OTP verification
├── matching/
│ ├── MatchingService.ts # Algorithm orchestration
│ ├── CompatibilityEngine.ts # Score calculation
│ └── FilterService.ts # User filtering
├── user/
│ ├── UserService.ts # User CRUD
│ ├── ProfileService.ts # Profile management
│ └── PreferenceService.ts # User preferences
└── index.ts # Public exports

```

## Dependency Graph

```

AuthService
├── TokenService (internal)
├── OtpService (internal)
├── UserService (cross-domain)
└── PrismaClient (external)

MatchingService
├── CompatibilityEngine (internal)
├── FilterService (internal)
├── UserService (cross-domain)
├── PreferenceService (cross-domain)
└── AlignmentService (cross-domain)

```

## Patterns Identified

| Pattern | Location | Assessment |
|:--------|:---------|:-----------|
| Repository | `*Service.ts` | ✅ Consistent |
| Dependency Injection | All services | ✅ Well implemented |
| Strategy | `CompatibilityEngine` | ✅ Good use |
| Observer | `EventEmitter` usage | ⚠️ Inconsistent |

## Metrics

| Metric | Value | Status |
|:-------|:------|:-------|
| Total Files | 12 | — |
| Total Lines | 2,450 | — |
| Avg File Size | 204 lines | ✅ Good |
| Max File Size | 380 lines | ⚠️ Consider split |
| Circular Dependencies | 0 | ✅ Clean |
| Unused Exports | 3 | ⚠️ Review |

## Issues Found

### ⚠️ Large File
**File**: `MatchingService.ts` (380 lines)
**Suggestion**: Consider extracting scoring logic to separate module

### ⚠️ Unused Exports
- `src/services/auth/OtpService.ts` → `generateBackupCodes()`
- `src/services/user/UserService.ts` → `bulkUpdate()`
- `src/services/matching/FilterService.ts` → `applyAdvancedFilters()`

## Entry Points

Public API surface (exported from `index.ts`):
- `AuthService` — Authentication operations
- `MatchingService` — User matching
- `UserService` — User management

## Navigation Suggestions

Based on your recent work, you might want to explore:
- `src/services/matching/CompatibilityEngine.ts` — Core algorithm
- `src/controllers/` — How services are consumed
```

## Architectural Principles

| Principle                        | Application                     |
| :------------------------------- | :------------------------------ |
| **Explainability > Performance** | Visual graphs for understanding |
| **Consistency > Speed**          | Check pattern adherence         |
| **Completion > Suggestion**      | Full analysis, not partial      |

## Scout Modes

| Flag         | Purpose                      |
| :----------- | :--------------------------- |
| `--deps`     | Focus on dependency analysis |
| `--patterns` | Focus on design patterns     |
| `--unused`   | Find dead code               |
| `--entry`    | Trace from entry points      |
| `--metrics`  | Code metrics only            |
| `--visual`   | Generate visual diagrams     |

## Integration

Works with:

- TypeScript/JavaScript projects
- Prisma schema analysis
- Test file mapping
- Documentation cross-reference

## Related

- [/research](./research.md) — Research specific patterns
- [/code-review](./code-review.md) — Review specific files
- [Architect Agent](../agents/architect.md)
