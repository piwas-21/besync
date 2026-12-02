# Antigravity AI Kit — Retrieval Strategy

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Define how knowledge is retrieved and injected into agent context  
> **Updated**: February 4, 2026

---

## 🔄 RAG Pipeline

```
┌─────────┐    ┌─────────┐    ┌─────────┐    ┌─────────┐    ┌─────────┐
│  Query  │───▶│  Embed  │───▶│ Search  │───▶│ Rerank  │───▶│ Inject  │
└─────────┘    └─────────┘    └─────────┘    └─────────┘    └─────────┘
     │              │              │              │              │
     ▼              ▼              ▼              ▼              ▼
  User question   Vector      Top-k chunks   Filtered &    Context-ready
  or context    embedding    from store    prioritized     with citations
```

---

## 📋 Retrieval Modes

### 1. **Explicit Query** (`/knowledge` command)

User explicitly asks for knowledge:

```
/knowledge How does the authentication flow work?
```

**Pipeline**:

1. Embed query
2. Search all relevant collections
3. Return top 5 results with sources
4. Format as readable response

### 2. **Implicit Context** (Automatic)

Agent automatically retrieves relevant context:

**Triggers**:

- New file opened → retrieve related code patterns
- Error message → retrieve similar past fixes
- Feature request → retrieve related ADRs and PRD sections

**Pipeline**:

1. Extract key terms from current context
2. Generate embedding
3. Retrieve top 3 most relevant chunks
4. Inject silently into system context

### 3. **Focused Search** (Collection-specific)

Query specific knowledge domain:

```
/knowledge --collection decisions What was decided about auth?
```

---

## 🎯 Retrieval Strategies

### Strategy 1: Semantic Similarity

```yaml
type: semantic
description: Find chunks with similar meaning
use_case: General queries, concept lookup
settings:
  top_k: 5
  threshold: 0.7
```

### Strategy 2: Hybrid (Semantic + Keyword)

```yaml
type: hybrid
description: Combine semantic and keyword matching
use_case: Technical queries with specific terms
settings:
  semantic_weight: 0.7
  keyword_weight: 0.3
  top_k: 5
```

### Strategy 3: Multi-Query Expansion

```yaml
type: multi_query
description: Generate multiple query variations
use_case: Complex or ambiguous queries
settings:
  query_count: 3
  fusion_method: reciprocal_rank
```

---

## 📊 Reranking

After initial retrieval, apply reranking for better relevance:

### Reranking Factors

| Factor              | Weight | Description                          |
| ------------------- | ------ | ------------------------------------ |
| Semantic similarity | 0.4    | Embedding distance                   |
| Recency             | 0.2    | More recent = higher score           |
| Source authority    | 0.2    | PRD > comments, ADRs > session notes |
| Query term overlap  | 0.2    | Exact keyword matches                |

### Reranking Formula

```
final_score = (
  0.4 * semantic_similarity +
  0.2 * recency_score +
  0.2 * source_authority +
  0.2 * keyword_overlap
)
```

---

## 📝 Context Injection Format

### With Sources (Explicit)

```markdown
## Retrieved Knowledge

### Source: docs/product_requirements.md (Section: Authentication)

> Users authenticate via phone number verification using MessageBird API.
> Two-factor authentication is required for sensitive operations.

### Source: .agent/decisions/003-auth-strategy.md

> Decision: Use JWT with refresh tokens. Access tokens expire in 15 minutes.
```

### Silent Context (Implicit)

```markdown
[CONTEXT: Based on codebase patterns, NestJS guards are used for auth]
```

---

## ⚙️ Configuration

```yaml
retrieval:
  default_strategy: semantic
  max_context_tokens: 4000
  citation_style: inline
  deduplicate: true
  rerank: true
```

---

## 📌 Best Practices

1. **Be specific** — More specific queries yield better results
2. **Use collections** — Target the right knowledge domain
3. **Check sources** — Always verify retrieved information
4. **Update regularly** — Keep index fresh with `/index` command
5. **Trust citations** — Retrieved knowledge includes source attribution
