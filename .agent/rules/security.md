# Security Guidelines

> **Priority**: CRITICAL  
> **Enforcement**: Immediate action required, blocks progress

---

## 🔐 Mandatory Security Checks

Before ANY commit, verify:

- [ ] No hardcoded secrets (API keys, passwords, tokens)
- [ ] All user inputs validated
- [ ] SQL injection prevention (parameterized queries)
- [ ] XSS prevention (sanitized HTML)
- [ ] CSRF protection enabled
- [ ] Authentication/authorization verified
- [ ] Rate limiting on all endpoints
- [ ] Error messages don't leak sensitive data

---

## 🔑 Secret Management

### ❌ NEVER: Hardcoded Secrets

```typescript
// BAD - Secret in code
const apiKey = 'sk-proj-xxxxx';
const password = 'admin123';
```

### ✅ ALWAYS: Environment Variables

```typescript
// GOOD - From environment
const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
  throw new Error('OPENAI_API_KEY not configured');
}
```

---

## 🛡️ Input Validation

### Required for ALL User Input

```typescript
import { z } from 'zod';

// Define strict schema
const userInputSchema = z.object({
  email: z.string().email(),
  age: z.number().int().min(18).max(150),
  phone: z.string().regex(/^\+[1-9]\d{1,14}$/),
});

// Validate before use
const validated = userInputSchema.parse(input);
```

---

## 🔒 Authentication Requirements

| Requirement      | Implementation                |
| ---------------- | ----------------------------- |
| Password hashing | bcrypt with 12+ rounds        |
| JWT validation   | Verify on every request       |
| Token expiry     | Access: 15min, Refresh: 7d    |
| Token blacklist  | Redis-based for logout        |
| Rate limiting    | 5 attempts per minute on auth |

---

## 📊 SQL Injection Prevention

### ❌ NEVER: String Concatenation

```typescript
// BAD - SQL injection vulnerability
const user = await prisma.$queryRaw`
  SELECT * FROM users WHERE id = ${userId}
`;
```

### ✅ ALWAYS: Prisma Safe Methods

```typescript
// GOOD - Prisma parameterized
const user = await prisma.user.findUnique({
  where: { id: userId },
});
```

---

## 🚨 Security Response Protocol

If security issue found:

1. **STOP** immediately
2. **Escalate** to Safety Agent / Security Reviewer
3. **Fix** CRITICAL issues before any other work
4. **Rotate** any exposed secrets
5. **Review** entire codebase for similar issues
6. **Document** in ADR if significant

---

## 📋 BeSync-Specific Security

| Feature            | Security Requirement                 |
| ------------------ | ------------------------------------ |
| Photo verification | No unauthorized access to photos     |
| Phone verification | Anti-fraud, rate limiting            |
| Chat messages      | Encrypted in transit                 |
| Location           | Fuzzy location only, no exact coords |
| Profiles           | Access control on sensitive fields   |

---

## 🔍 Security Scan Commands

```bash
# Check for hardcoded secrets
grep -rn "sk-\|api_key\|password.*=" --include="*.ts" src/

# Check for console.log (can leak data)
grep -rn "console.log" --include="*.ts" src/

# Check npm vulnerabilities
npm audit
```
