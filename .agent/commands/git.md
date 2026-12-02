---
description: Smart git operations with semantic commit messages, branch management, and conflict resolution assistance.
agent: system
---

# /git Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Intelligent git operations with semantic commits  
> **Updated**: February 4, 2026

Execute smart git operations with semantic commit message generation, branch management, and conflict resolution.

## Usage

```
/git [operation] [options]
/git commit "message"           # Commit with message
/git commit                     # Auto-generate message
/git branch feature/auth        # Create and switch branch
/git sync                       # Sync with remote
/git resolve                    # Assist with conflicts
```

## Operations

### Commit Operations

```
/git commit                     # Auto-generate semantic message
/git commit "feat: add auth"    # Use provided message
/git commit --amend             # Amend last commit
/git commit --fixup HEAD~1      # Create fixup commit
```

### Branch Operations

```
/git branch feature/auth        # Create and switch
/git branch --list              # List branches with status
/git branch --delete old-feat   # Delete branch safely
/git branch --rename new-name   # Rename current branch
```

### Sync Operations

```
/git sync                       # Pull + rebase + push
/git sync --force               # Force sync (requires confirmation)
/git fetch                      # Fetch all remotes
/git merge develop              # Merge branch
```

### Conflict Resolution

```
/git resolve                    # Interactive conflict resolution
/git resolve --ours             # Keep our changes
/git resolve --theirs           # Keep their changes
/git resolve --manual           # Show conflict details
```

## Auto-Generated Commit Messages

When using `/git commit` without a message, the system analyzes changes:

```
Analyzing changes...

Detected changes:
- src/services/AuthService.ts [MODIFIED] - Added MFA support
- src/models/User.ts [MODIFIED] - Added mfaEnabled field
- tests/auth.spec.ts [NEW] - MFA test suite

Suggested commit message:
feat(auth): add multi-factor authentication support

- Add MFA service with TOTP generation
- Add mfaEnabled field to User model
- Add comprehensive test suite (15 tests)

Use this message? (yes/no/edit)
```

## Architectural Principles

| Principle                        | Application                              |
| :------------------------------- | :--------------------------------------- |
| **Trust > Optimization**         | Always confirm destructive operations    |
| **Safety > Growth**              | Prevent force-push to protected branches |
| **Explainability > Performance** | Clear commit messages explain intent     |
| **Consistency > Speed**          | Conventional commit format enforced      |

## Conventional Commit Types

| Type       | Description                  |
| :--------- | :--------------------------- |
| `feat`     | New feature                  |
| `fix`      | Bug fix                      |
| `docs`     | Documentation only           |
| `style`    | Code style (no logic change) |
| `refactor` | Code refactoring             |
| `perf`     | Performance improvement      |
| `test`     | Adding/updating tests        |
| `chore`    | Maintenance tasks            |

## Safety Guards

- ❌ Cannot force-push to `main` or `develop` without explicit confirmation
- ❌ Cannot delete branches with unmerged changes without warning
- ✅ Always shows diff summary before commit
- ✅ Validates commit message format

## Configuration

```json
{
  "git": {
    "protectedBranches": ["main", "develop", "release/*"],
    "conventionalCommits": true,
    "autoStage": false,
    "signCommits": false
  }
}
```

## Related

- [/pr](./pr.md) — Create pull request
- [/review-pr](./review-pr.md) — Review existing PR
