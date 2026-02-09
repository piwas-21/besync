---
description: Generate changelog from git commits
---

# /changelog Command

Generate or update changelog from git history using conventional commits.

## Usage

```
/changelog                    # Generate from recent commits
/changelog <version>          # Changelog for specific version
/changelog since <commit>     # Since specific commit
```

## Examples

```
/changelog
/changelog v1.0.0
/changelog since last session
/changelog since a693ff4
```

## Process

1. Read git log with conventional commit parsing
2. Group by commit type (feat, fix, docs, etc.)
3. Generate formatted changelog
4. Optionally append to CHANGELOG.md

## Output Format

```markdown
## [1.0.0] - 2026-02-10

### ✨ Added

- feat(auth): add JWT refresh token support
- feat(vault): implement AES-256-GCM encryption

### 🐛 Fixed

- fix(chat): handle WebSocket reconnection
- fix(profile): validate email uniqueness

### 📝 Documentation

- docs(api): update Swagger endpoint descriptions

### ♻️ Changed

- refactor(discovery): optimize anti-dopamine feed query
```

## Conventional Commit Types

| Type       | Emoji | Section       |
| :--------- | :---- | :------------ |
| `feat`     | ✨    | Added         |
| `fix`      | 🐛    | Fixed         |
| `docs`     | 📝    | Documentation |
| `style`    | 💄    | Styling       |
| `refactor` | ♻️    | Changed       |
| `test`     | ✅    | Testing       |
| `chore`    | 🔧    | Maintenance   |
| `perf`     | ⚡    | Performance   |
| `ci`       | 🔄    | CI/CD         |

## Agent

Invokes: **Doc Updater**
