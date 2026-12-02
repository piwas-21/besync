# Antigravity AI Kit — MCP Connector

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Anthropic Model Context Protocol compatibility layer  
> **Updated**: February 4, 2026

---

## 🎯 Overview

The MCP Connector provides compatibility with Anthropic's **Model Context Protocol**, enabling standardized tool discovery, invocation, and result handling.

---

## 📋 MCP Compliance

| Feature         | Status         | Notes                 |
| --------------- | -------------- | --------------------- |
| Tool Discovery  | ✅ Implemented | Via registry.md       |
| Tool Invocation | ✅ Implemented | Structured I/O        |
| Tool Results    | ✅ Implemented | JSON responses        |
| Resources       | 🟡 Partial     | File access via paths |
| Prompts         | 🟡 Partial     | Command-based         |
| Sampling        | ❌ Not needed  | Direct model access   |

---

## 🔄 Protocol Flow

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Agent     │────▶│ MCP Connector│────▶│  Tool       │
│             │◀────│             │◀────│  Executor   │
└─────────────┘     └─────────────┘     └─────────────┘
     │                    │                    │
     │  Tool Request      │  Validate Schema   │
     │  (name, args)      │  Check Permissions │
     │                    │  Route to Tool     │
     │                    │                    │
     │  Tool Result       │  Transform Result  │
     │  (content, type)   │  Handle Errors     │
     │                    │                    │
```

---

## 📝 Request Format

### Tool List Request

```json
{
  "method": "tools/list",
  "params": {}
}
```

### Tool List Response

```json
{
  "tools": [
    {
      "name": "git.status",
      "description": "Get current git repository status",
      "inputSchema": { ... }
    }
  ]
}
```

### Tool Call Request

```json
{
  "method": "tools/call",
  "params": {
    "name": "git.commit",
    "arguments": {
      "message": "feat: add new feature"
    }
  }
}
```

### Tool Call Response

```json
{
  "content": [
    {
      "type": "text",
      "text": "[develop abc1234] feat: add new feature\n 1 file changed, 10 insertions(+)"
    }
  ],
  "isError": false
}
```

---

## 🔐 Security Layer

### Permission Checking

```python
def check_permission(tool: Tool, context: Context) -> bool:
    # Check if tool is allowed in current environment
    if context.environment not in tool.allowed_environments:
        return False

    # Check rate limits
    if rate_limiter.is_exceeded(tool.name, context.session_id):
        return False

    # Check user authorization
    if tool.requires_auth and not context.is_authenticated:
        return False

    return True
```

### Sensitive Data Handling

```python
def sanitize_result(result: ToolResult) -> ToolResult:
    # Remove PII patterns
    result.content = redact_patterns(result.content, PII_PATTERNS)

    # Remove secrets
    result.content = redact_patterns(result.content, SECRET_PATTERNS)

    return result
```

---

## 🚨 Error Handling

| Error Type        | Response                                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| Tool not found    | `{"isError": true, "content": [{"type": "text", "text": "Unknown tool: X"}]}`                              |
| Invalid arguments | `{"isError": true, "content": [{"type": "text", "text": "Invalid arguments: ..."}]}`                       |
| Permission denied | `{"isError": true, "content": [{"type": "text", "text": "Permission denied for tool: X"}]}`                |
| Rate limited      | `{"isError": true, "content": [{"type": "text", "text": "Rate limit exceeded. Try again in X seconds."}]}` |
| Execution failed  | `{"isError": true, "content": [{"type": "text", "text": "Tool execution failed: ..."}]}`                   |

---

## 📊 Logging

All tool invocations are logged:

```json
{
  "timestamp": "2026-01-23T17:00:00Z",
  "tool": "git.commit",
  "arguments": { "message": "..." },
  "result": "success",
  "duration_ms": 150,
  "session_id": "abc123"
}
```
