# Antigravity AI Kit — Indexing Protocol

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Define when and how content is indexed into the knowledge base  
> **Updated**: February 4, 2026

---

## 🔄 Indexing Triggers

### Automatic Triggers

| Trigger               | Action                | Collection    |
| --------------------- | --------------------- | ------------- |
| Session start         | Check for stale index | All           |
| Git commit            | Index changed files   | codebase      |
| ADR created/modified  | Update decision index | decisions     |
| Session end           | Index session summary | sessions      |
| Documentation changed | Update doc index      | documentation |

### Manual Triggers

| Command                        | Scope                               |
| ------------------------------ | ----------------------------------- |
| `/index`                       | Full reindex of all collections     |
| `/index --collection codebase` | Reindex only codebase               |
| `/index --incremental`         | Index only changes since last index |

---

## 📊 Indexing Pipeline

```
┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐    ┌──────────┐
│  Detect  │───▶│  Parse   │───▶│  Chunk   │───▶│  Embed   │───▶│  Store   │
│  Changes │    │  Content │    │  Content │    │  Chunks  │    │  Vectors │
└──────────┘    └──────────┘    └──────────┘    └──────────┘    └──────────┘
```

---

## 📝 Chunking Strategies

### 1. Code Files (`.ts`, `.tsx`, `.py`)

```yaml
strategy: semantic_code
settings:
  chunk_by: function_or_class
  max_tokens: 512
  include_context: true # Include imports and comments
  preserve_structure: true
```

**Output Metadata**:

```json
{
  "file_path": "src/auth/auth.service.ts",
  "chunk_type": "function",
  "function_name": "validateUser",
  "class_name": "AuthService",
  "module": "auth",
  "language": "typescript"
}
```

### 2. Markdown Files (`.md`)

```yaml
strategy: markdown_headers
settings:
  split_on: ['h1', 'h2', 'h3']
  max_tokens: 1024
  include_parent_headers: true
```

**Output Metadata**:

```json
{
  "file_path": "docs/product_requirements.md",
  "section": "Authentication > Phone Verification",
  "doc_type": "prd"
}
```

### 3. JSON/Config Files

```yaml
strategy: key_value
settings:
  extract_descriptions: true
  max_tokens: 256
```

---

## 🔍 Change Detection

### Git-Based Detection

```bash
# Get changed files since last index
git diff --name-only $LAST_INDEXED_COMMIT HEAD

# Track last indexed state
.agent/knowledge/data/index_state.json
```

### Index State Format

```json
{
  "last_indexed_commit": "abc123def",
  "last_indexed_at": "2026-01-23T16:00:00Z",
  "collections": {
    "codebase": {
      "document_count": 342,
      "last_updated": "2026-01-23T16:00:00Z"
    },
    "documentation": {
      "document_count": 48,
      "last_updated": "2026-01-23T16:00:00Z"
    }
  }
}
```

---

## ⚡ Incremental vs Full Index

### Incremental Index (Default)

- Index only changed files since last commit
- ~10 seconds for typical changes
- Use for routine updates

### Full Index

- Reindex everything from scratch
- ~2-5 minutes for full codebase
- Use when:
  - First-time setup
  - Index corruption suspected
  - Major restructuring

---

## 🚫 Exclusion Patterns

Files excluded from indexing:

```yaml
exclude:
  patterns:
    - '*.min.js'
    - '*.min.css'
    - '*.map'
    - 'node_modules/**'
    - 'dist/**'
    - '.git/**'
    - '*.lock'
    - '*.log'

  sensitive:
    - '.env*'
    - '**/secrets/**'
    - '**/*secret*'
    - '**/*password*'
    - '**/*credential*'

  generated:
    - 'prisma/migrations/**'
    - 'coverage/**'
    - '.next/**'
```

---

## 📊 Indexing Metrics

Track indexing performance:

| Metric                            | Target       |
| --------------------------------- | ------------ |
| Full index time                   | < 5 minutes  |
| Incremental index time            | < 30 seconds |
| Embedding cost per index          | < $0.10      |
| Freshness (time since last index) | < 1 hour     |

---

## ✅ Post-Index Verification

After indexing:

1. **Count Check** — Verify document count is reasonable
2. **Sample Query** — Run test query to verify retrieval works
3. **Freshness Update** — Update `index_state.json`
4. **Report** — Log indexing summary
