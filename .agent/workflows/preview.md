---
description: Preview changes before committing or deploying
---

# /preview Workflow

> **Purpose**: Review and preview changes before finalizing  
> **Triggers**: Before PR creation, before deployment, after major changes

---

## Workflow Steps

### Step 1: Change Summary

Generate a summary of changes:

```bash
# View changed files
git status

# View diff summary
git diff --stat

# View detailed changes
git diff
```

```markdown
## Changes Summary

**Files Changed**: X
**Insertions**: +X
**Deletions**: -X

### Modified Files

| File                 | Type     | Lines   |
| :------------------- | :------- | :------ |
| `src/module/file.ts` | Modified | +20, -5 |
| `src/module/new.ts`  | New      | +100    |
```

### Step 2: Visual Preview (Web)

For web changes, preview in browser:

```bash
# Start development server
pnpm dev

# Open in browser
# http://localhost:3000 (web)
# http://localhost:8081 (Expo)
```

**Pages to Check**:

- [ ] [Page 1 - e.g., /login]
- [ ] [Page 2 - e.g., /profile]
- [ ] [Page 3 - affected pages]

### Step 3: Code Quality Preview

Check code quality metrics:

```bash
# Type checking
pnpm typecheck

# Linting
pnpm lint

# Test preview
pnpm test --coverage
```

**Quality Metrics**:
| Metric | Before | After | Status |
|:-------|:-------|:------|:-------|
| TypeScript errors | 0 | 0 | ✅ |
| Lint errors | 0 | 0 | ✅ |
| Test coverage | 80% | 82% | ✅ |

### Step 4: Database Preview (if applicable)

Preview database changes:

```bash
# Preview migration SQL
pnpm prisma migrate dev --create-only

# Review generated SQL
cat prisma/migrations/[timestamp]_name/migration.sql
```

### Step 5: Build Preview

Preview production build:

```bash
# Build for production
pnpm build

# Analyze bundle (web)
npx source-map-explorer dist/main.js

# Check build output
ls -la dist/
```

**Build Metrics**:
| Metric | Value | Threshold | Status |
|:-------|:------|:----------|:-------|
| Bundle size | X KB | < 500 KB | ✅ |
| Build time | X s | < 60 s | ✅ |

### Step 6: Deployment Preview (Optional)

For Vercel/staging preview:

```bash
# Push to feature branch for preview
git push origin feature/my-feature

# Vercel will auto-generate preview URL
# Preview URL: https://project-hash.vercel.app
```

---

## Preview Checklist

### Functionality

- [ ] Feature works as expected
- [ ] Edge cases handled
- [ ] Error states display correctly
- [ ] Loading states display correctly

### Visual

- [ ] Responsive on mobile
- [ ] Responsive on desktop
- [ ] Consistent with design system
- [ ] No visual regressions

### Technical

- [ ] No TypeScript errors
- [ ] No lint errors
- [ ] Tests pass
- [ ] No console errors in browser

### Accessibility

- [ ] Keyboard navigation works
- [ ] Screen reader friendly
- [ ] Color contrast sufficient
- [ ] Focus indicators visible

---

## Preview Screenshot Template

```markdown
## Visual Preview

### Desktop View

![Desktop preview](screenshot-desktop.png)

### Mobile View

![Mobile preview](screenshot-mobile.png)

### Before/After Comparison

| Before                | After               |
| :-------------------- | :------------------ |
| ![Before](before.png) | ![After](after.png) |
```

---

## Related Resources

- See also: `/verify` command for full verification
- See also: `/deploy` command for deployment
- See also: `/code-review` command for review
