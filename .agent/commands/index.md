# Antigravity AI Kit — /index Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Trigger knowledge base indexing  
> **Updated**: February 4, 2026

---

## Usage

```
/index
/index --incremental
/index --collection [name]
/index --status
```

---

## Arguments

| Argument              | Description                         |
| --------------------- | ----------------------------------- |
| (none)                | Full reindex of all collections     |
| `--incremental`       | Index only changes since last index |
| `--collection [name]` | Index only specified collection     |
| `--status`            | Show current index status           |

---

## Indexing Modes

### Full Index

```
/index
```

Reindexes everything from scratch:

- All source code files
- All documentation
- All ADRs and policies
- Session history

**Duration**: ~2-5 minutes  
**Use when**: First-time setup, suspected corruption, major restructuring

### Incremental Index

```
/index --incremental
```

Indexes only files changed since last index:

- Uses git diff to detect changes
- Much faster than full index

**Duration**: ~10-30 seconds  
**Use when**: Regular updates, start of session

### Collection Index

```
/index --collection codebase
```

Reindex only the specified collection.

---

## Output

### Indexing Progress

```
🔄 Starting incremental index...

📁 Detecting changes since commit abc123...
   - 5 files added
   - 3 files modified
   - 1 file deleted

📊 Indexing codebase collection...
   ✓ 8 chunks processed

📊 Indexing documentation collection...
   ✓ 2 chunks processed

✅ Index complete!
   Total chunks: 352 (+10)
   Duration: 12.3 seconds
   Last indexed: 2026-01-23T17:00:00Z
```

### Index Status

```
/index --status
```

```
📊 Knowledge Base Status

| Collection    | Documents | Last Updated        | Status |
|---------------|-----------|---------------------|--------|
| codebase      | 342       | 2026-01-23 16:30:00 | Fresh  |
| documentation | 48        | 2026-01-23 16:30:00 | Fresh  |
| decisions     | 12        | 2026-01-23 16:30:00 | Fresh  |
| sessions      | 25        | 2026-01-23 16:00:00 | Stale  |

Last indexed commit: abc123def
Current commit: def456ghi
⚠️ 3 commits behind - recommend running /index --incremental
```

---

## When to Run

| Trigger                       | Action                               |
| ----------------------------- | ------------------------------------ |
| Session start                 | `/index --status` to check freshness |
| After git pull                | `/index --incremental`               |
| After major refactor          | `/index` (full)                      |
| Stale results from /knowledge | `/index --incremental`               |

---

## Best Practices

1. **Check status first** — Run `/index --status` before full reindex
2. **Use incremental** — Faster and sufficient for most cases
3. **Run at session start** — Keep knowledge fresh
4. **Full index sparingly** — Only when necessary
