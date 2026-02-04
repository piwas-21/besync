# Antigravity AI Kit — Knowledge Layer

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: RAG-based knowledge retrieval for enhanced context awareness  
> **Updated**: February 4, 2026

---

## 🎯 Overview

The Knowledge Layer provides **Retrieval-Augmented Generation (RAG)** capabilities, enabling agents to access and leverage a persistent knowledge base built from:

- Codebase structure and patterns
- Documentation (PRD, ADRs, design docs)
- Past session summaries and decisions
- Domain-specific knowledge

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                   KNOWLEDGE LAYER                        │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌───────────┐  │
│  │   Indexing   │───▶│ Vector Store │◀───│ Retrieval │  │
│  │   Pipeline   │    │  (ChromaDB)  │    │  Engine   │  │
│  └──────────────┘    └──────────────┘    └───────────┘  │
│         │                   │                   │        │
│         ▼                   ▼                   ▼        │
│  ┌──────────────┐    ┌──────────────┐    ┌───────────┐  │
│  │   Chunking   │    │  Embeddings  │    │  Reranker │  │
│  │   Strategy   │    │   (OpenAI)   │    │           │  │
│  └──────────────┘    └──────────────┘    └───────────┘  │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

---

## 📁 Directory Contents

| File                                             | Purpose                       |
| ------------------------------------------------ | ----------------------------- |
| [vector-store.md](./vector-store.md)             | Vector database configuration |
| [retrieval-strategy.md](./retrieval-strategy.md) | RAG retrieval patterns        |
| [indexing-protocol.md](./indexing-protocol.md)   | When and how to index         |
| [knowledge-sources.md](./knowledge-sources.md)   | What content to index         |

---

## 🔗 Related Components

| Component                                                         | Relationship                  |
| ----------------------------------------------------------------- | ----------------------------- |
| [Knowledge Agent](../agents/knowledge-agent.md)                   | Primary consumer of knowledge |
| [/knowledge command](../commands/knowledge.md)                    | Query interface               |
| [/index command](../commands/index.md)                            | Indexing trigger              |
| [knowledge-indexing skill](../skills/knowledge-indexing/SKILL.md) | Indexing workflow             |

---

## 🎯 Key Capabilities

1. **Semantic Search** — Find relevant context by meaning, not just keywords
2. **Multi-Collection** — Separate indexes for code, docs, decisions, sessions
3. **Source Attribution** — Every retrieval includes source file and location
4. **Incremental Updates** — Index only changed content
5. **Privacy-Aware** — Respects `.gitignore` and sensitive file patterns

---

## ⚖️ Operating Constraints

The Knowledge Layer operates under Trust-Grade governance:

| Constraint                       | Application                      |
| -------------------------------- | -------------------------------- |
| **Trust > Optimization**         | Never index user PII or secrets  |
| **Explainability > Performance** | Always cite sources in responses |
| **Consistency > Speed**          | Keep index in sync with codebase |
