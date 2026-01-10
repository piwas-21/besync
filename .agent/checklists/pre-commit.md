# Pre-Commit Checklist

> Run through this checklist before every commit.

---

## Code Quality

- [ ] **TypeScript compiles** without errors
- [ ] **Linting passes** (`npm run lint`)
- [ ] **No console.log** statements (except intentional logging)
- [ ] **No commented-out code** without explanation
- [ ] **No TODO comments** without linked issue

---

## Tests

- [ ] **Unit tests pass** (`npm run test`)
- [ ] **New code has tests** (if applicable)
- [ ] **No skipped tests** without reason

---

## Security

- [ ] **No secrets** in code (API keys, passwords)
- [ ] **No hardcoded URLs** (use environment variables)
- [ ] **Input validation** implemented (if user input)

---

## BeSync-Specific

- [ ] **Terminology correct** (Sync, not Match; Pulse, not Swipe)
- [ ] **Core Promises** not violated
- [ ] **No dark patterns** introduced

---

## Git

- [ ] **Correct branch** (`git branch` to verify)
- [ ] **Meaningful commit message** following convention
- [ ] **Related files only** (no unintended changes)

---

## Commit Message Format

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

**Types**: feat, fix, docs, style, refactor, test, chore

**Example**:
```
feat(identity): add email verification flow

- Implement OTP generation
- Add verification endpoint
- Create email template

Closes: #123
```
