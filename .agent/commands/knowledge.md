# Antigravity AI Kit — /knowledge Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Query the BeSync knowledge base for relevant context  
> **Updated**: February 4, 2026

---

## Usage

```
/knowledge [query]
/knowledge --collection [name] [query]
/knowledge --top [k] [query]
```

---

## Arguments

| Argument       | Description                               | Default  |
| -------------- | ----------------------------------------- | -------- |
| `query`        | Natural language question or search terms | Required |
| `--collection` | Limit search to specific collection       | All      |
| `--top`        | Number of results to return               | 5        |

---

## Collections

| Name            | Content                                  |
| --------------- | ---------------------------------------- |
| `codebase`      | Source code patterns and implementations |
| `documentation` | PRD, design docs, guides                 |
| `decisions`     | ADRs, policies, architectural decisions  |
| `sessions`      | Past session summaries and learnings     |

---

## Examples

### General Query

```
/knowledge How does the authentication flow work?
```

**Output**:

```markdown
## Knowledge Query: "How does the authentication flow work?"

### Summary

BeSync uses phone number verification via MessageBird API for authentication.
The flow includes: phone input → SMS OTP → verification → JWT issuance.

### Sources

1. **docs/product_requirements.md** (Section: Authentication)

   > Users authenticate via phone number verification...

2. **services/core-api/src/auth/auth.service.ts** (Function: verifyOtp)
   > async verifyOtp(phone: string, code: string): Promise<AuthResult>...
```

### Collection-Specific Query

```
/knowledge --collection decisions What was decided about payment processing?
```

### Targeted Results

```
/knowledge --top 3 Alignment Engine scoring algorithm
```

---

## When to Use

| Scenario                    | Example Query                                 |
| --------------------------- | --------------------------------------------- |
| Understanding existing code | "How is the profile service structured?"      |
| Finding past decisions      | "Why did we choose NestJS?"                   |
| Locating documentation      | "Where is photo verification documented?"     |
| Learning patterns           | "How are API endpoints typically structured?" |

---

## Output Format

```markdown
## Knowledge Query: "[query]"

### Summary

[Synthesized answer]

### Sources

1. **[Path]** (Relevance: X.XX)
   > [Excerpt]

### Related

- [Links to related topics]
```

---

## Notes

- Results are ranked by relevance and source authority
- Always includes source citations for verification
- Run `/index` first if results seem stale
