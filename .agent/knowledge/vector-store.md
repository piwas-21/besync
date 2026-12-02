# Antigravity AI Kit — Vector Store Configuration

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Vector database configuration for knowledge retrieval  
> **Updated**: February 4, 2026

---

## 🗄️ Vector Database Selection

| Environment     | Provider  | Reason                         |
| --------------- | --------- | ------------------------------ |
| **Development** | ChromaDB  | Free, local, no API needed     |
| **Production**  | Pinecone  | Scalable, managed, low latency |
| **Testing**     | In-memory | Fast, disposable               |

---

## 📊 Collections

### 1. `codebase` — Source Code Knowledge

```json
{
  "name": "codebase",
  "description": "BeSync source code chunks",
  "embedding_model": "text-embedding-3-small",
  "metadata_fields": [
    "file_path",
    "language",
    "module",
    "function_name",
    "class_name",
    "chunk_type",
    "last_modified"
  ],
  "chunk_config": {
    "strategy": "semantic",
    "max_tokens": 512,
    "overlap_tokens": 50
  }
}
```

### 2. `documentation` — Project Documentation

```json
{
  "name": "documentation",
  "description": "PRD, ADRs, design docs, guides",
  "embedding_model": "text-embedding-3-small",
  "metadata_fields": ["file_path", "doc_type", "section", "last_modified"],
  "chunk_config": {
    "strategy": "markdown_headers",
    "max_tokens": 1024,
    "overlap_tokens": 100
  }
}
```

### 3. `decisions` — Architecture Decisions

```json
{
  "name": "decisions",
  "description": "ADRs and architectural decisions",
  "embedding_model": "text-embedding-3-small",
  "metadata_fields": ["adr_number", "title", "status", "date", "context", "decision"],
  "chunk_config": {
    "strategy": "document",
    "max_tokens": 2048
  }
}
```

### 4. `sessions` — Session History

```json
{
  "name": "sessions",
  "description": "Past session summaries and learnings",
  "embedding_model": "text-embedding-3-small",
  "metadata_fields": ["session_id", "date", "focus_area", "accomplishments", "learned_patterns"],
  "chunk_config": {
    "strategy": "document",
    "max_tokens": 1024
  }
}
```

---

## ⚙️ Embedding Configuration

```yaml
embedding:
  provider: openai
  model: text-embedding-3-small
  dimensions: 1536
  batch_size: 100
  rate_limit:
    requests_per_minute: 3000
    tokens_per_minute: 1000000
```

---

## 🔍 Similarity Search Settings

```yaml
search:
  default_top_k: 5
  max_top_k: 20
  similarity_threshold: 0.7
  include_distances: true
  include_metadata: true
```

---

## 📁 Local Storage

```
.agent/knowledge/data/
├── chroma.sqlite3          # ChromaDB database
├── embeddings/             # Cached embeddings
└── index_state.json        # Last indexed commit
```

---

## 🔐 Security Considerations

| Concern          | Mitigation                              |
| ---------------- | --------------------------------------- |
| API keys in code | Excluded from indexing (.env, secrets)  |
| PII in docs      | Manual review before indexing user data |
| Embedding costs  | Incremental updates only                |
| Data leakage     | Local-first, no external transmission   |
