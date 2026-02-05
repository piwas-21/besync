---
name: knowledge-indexing
description: Skill for indexing BeSync codebase and documentation into the knowledge base vector store. Handles chunking, embedding, and storage.
---

# Knowledge Indexing Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Index codebase and documentation for RAG retrieval  
> **Updated**: February 5, 2026

---

## Overview

Indexes the BeSync codebase and documentation into a vector store for semantic retrieval. Enables knowledge queries using embeddings for accurate, context-aware responses. Handles change detection, chunking strategies, and incremental indexing.

---

## 🎯 When to Activate

- Session start (check freshness)
- After git commits
- Explicit `/index` command
- When `/knowledge` returns stale results

---

## 🔄 Indexing Workflow

### Step 1: Detect Changes

```bash
# Get last indexed commit from state
LAST_COMMIT=$(cat .agent/knowledge/data/index_state.json | jq -r '.last_indexed_commit')

# Get changed files
git diff --name-only $LAST_COMMIT HEAD > changed_files.txt
```

### Step 2: Filter Files

Apply exclusion patterns:

- Skip `node_modules/`, `dist/`, `.git/`
- Skip sensitive files (`.env`, secrets)
- Skip generated files

### Step 3: Parse and Chunk

For each file:

```yaml
code_files:
  strategy: semantic_code
  chunk_by: function_or_class
  max_tokens: 512

markdown_files:
  strategy: markdown_headers
  split_on: [h1, h2, h3]
  max_tokens: 1024
```

### Step 4: Generate Embeddings

```python
# Pseudo-code
from openai import OpenAI

client = OpenAI()

def embed_chunks(chunks):
    response = client.embeddings.create(
        model="text-embedding-3-small",
        input=[chunk.text for chunk in chunks]
    )
    return response.data
```

### Step 5: Store in Vector DB

```python
# Pseudo-code
import chromadb

collection = client.get_collection("codebase")

collection.add(
    ids=[chunk.id for chunk in chunks],
    embeddings=[chunk.embedding for chunk in chunks],
    documents=[chunk.text for chunk in chunks],
    metadatas=[chunk.metadata for chunk in chunks]
)
```

### Step 6: Update State

```json
{
  "last_indexed_commit": "new_commit_hash",
  "last_indexed_at": "2026-01-23T17:00:00Z",
  "collections": {
    "codebase": {
      "document_count": 352,
      "last_updated": "2026-01-23T17:00:00Z"
    }
  }
}
```

---

## 📊 Chunking Strategies

### Code Files

```typescript
// Example: This function becomes one chunk
async function validateUser(email: string): Promise<User> {
  // Implementation...
}
```

**Metadata**:

```json
{
  "file_path": "src/auth/auth.service.ts",
  "chunk_type": "function",
  "function_name": "validateUser",
  "language": "typescript"
}
```

### Markdown Files

```markdown
# Authentication ← Chunk 1 starts

This section covers...

## Phone Verification ← Chunk 2 starts

Users verify via SMS...
```

---

## ✅ Success Criteria

| Metric                   | Target                         |
| ------------------------ | ------------------------------ |
| Index time (incremental) | < 30 seconds                   |
| Index time (full)        | < 5 minutes                    |
| Chunk coverage           | > 95% of source files          |
| Embedding accuracy       | text-embedding-3-small quality |

---

## 🚨 Error Handling

| Error                 | Recovery                             |
| --------------------- | ------------------------------------ |
| OpenAI API rate limit | Exponential backoff, batch reduction |
| ChromaDB connection   | Retry, fallback to in-memory         |
| Git state mismatch    | Fall back to full reindex            |
| Out of memory         | Reduce batch size, stream processing |

---

## Quick Reference

| Step | Action |
|:-----|:-------|
| 1 | Detect changed files |
| 2 | Filter by patterns |
| 3 | Chunk semantically |
| 4 | Generate embeddings |
| 5 | Store in vector DB |

### Chunking Strategies
- Code files: By function/class
- Markdown: By headers
- Max tokens: 512 (code), 1024 (docs)
