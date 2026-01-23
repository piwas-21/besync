# Git Workflow Guidelines

> **Priority**: MEDIUM  
> **Enforcement**: Should follow, document exceptions

---

## 🌿 Branch Strategy

```
main (production) ← PROTECTED, merge from develop only
  │
  └── develop (integration) ← Default working branch
        │
        ├── feature/[name] ← New features
        ├── bugfix/[name]  ← Bug fixes
        └── hotfix/[name]  ← Critical production fixes
```

---

## 📝 Commit Format

### Conventional Commits (MANDATORY)

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

### Types

| Type       | When to Use                 |
| ---------- | --------------------------- |
| `feat`     | New feature                 |
| `fix`      | Bug fix                     |
| `docs`     | Documentation only          |
| `style`    | Formatting, no code change  |
| `refactor` | Code change, no feature/fix |
| `test`     | Adding tests                |
| `chore`    | Maintenance tasks           |

### Examples

```bash
feat(auth): add phone verification endpoint
fix(alignment): correct score calculation for edge case
docs(readme): update installation instructions
refactor(identity): extract profile validation logic
test(auth): add JWT refresh token tests
chore(deps): update prisma to 7.2.0
chore(session): end session #33 - v9.0 implementation
```

---

## 🔄 Workflow Steps

### Starting New Feature

```bash
# 1. Ensure develop is up to date
git checkout develop
git pull origin develop

# 2. Create feature branch
git checkout -b feature/phone-verification

# 3. Work on feature, commit regularly
git add .
git commit -m "feat(auth): add phone verification service"

# 4. Push feature branch
git push origin feature/phone-verification

# 5. Create PR to develop (via GitHub)

# 6. After PR merged, cleanup
git checkout develop
git pull origin develop
git branch -d feature/phone-verification
```

### Session End Commit

```bash
# Standard session end commit
git add .
git commit -m "chore(session): end session #33 - [summary]"
git push origin develop
```

---

## ✅ Pre-Commit Checklist

Before every commit:

- [ ] TypeScript compiles (`npm run build`)
- [ ] Linting passes (`npm run lint`)
- [ ] Tests pass (`npm run test`)
- [ ] No console.log statements
- [ ] No hardcoded secrets
- [ ] Meaningful commit message
- [ ] Correct branch

---

## 🔒 Protected Branches

### main (Production)

- ❌ No direct commits
- ✅ Merge from develop only
- ✅ Requires PR approval
- ✅ Requires all checks passing

### develop (Integration)

- ❌ No force push
- ✅ Feature branches merge here
- ✅ Requires PR for features

---

## 📋 PR Guidelines

### PR Title Format

```
<type>(<scope>): <description>
```

### PR Description Template

```markdown
## Summary

[Brief description of changes]

## Changes

- [Change 1]
- [Change 2]

## Testing

- [ ] Unit tests added/updated
- [ ] Integration tests pass
- [ ] Manual testing completed

## BeSync Alignment

- [ ] No Core Promise violations
- [ ] Terminology correct
- [ ] No anti-patterns

## Screenshots (if UI changes)

[Screenshots here]
```

---

## 🚨 Emergency Hotfix

For critical production issues:

```bash
# 1. Create hotfix from main
git checkout main
git checkout -b hotfix/critical-security-fix

# 2. Fix and commit
git commit -m "fix(security): patch XSS vulnerability"

# 3. Merge to main
git checkout main
git merge hotfix/critical-security-fix
git push origin main

# 4. Merge to develop
git checkout develop
git merge main
git push origin develop

# 5. Cleanup
git branch -d hotfix/critical-security-fix
```
