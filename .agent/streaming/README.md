# Antigravity AI Kit — Streaming Configuration

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Configure streaming response behavior  
> **Updated**: February 4, 2026

---

## 🎯 Overview

Streaming configuration enables real-time token-by-token output, providing immediate feedback during long-running operations.

---

## 📋 Configuration

See [config.json](./config.json) for full configuration options.

### Key Settings

| Setting             | Default | Description                                |
| ------------------- | ------- | ------------------------------------------ |
| `enabled`           | true    | Enable streaming responses                 |
| `mode`              | "token" | Streaming granularity (token, line, chunk) |
| `buffer_size`       | 10      | Tokens to buffer before flush              |
| `flush_interval_ms` | 100     | Max time before flush                      |

---

## 🔄 Streaming Modes

### Token Mode (Default)

Stream individual tokens as generated:

- Best for natural conversation
- Immediate feedback
- Higher overhead

### Line Mode

Stream complete lines:

- Good for code output
- Lower overhead
- Slight delay

### Chunk Mode

Stream in larger chunks:

- Best for long outputs
- Lowest overhead
- Most delay

---

## 📊 Display Options

| Option               | Description                        |
| -------------------- | ---------------------------------- |
| `show_thinking`      | Show thinking/reasoning process    |
| `show_tool_calls`    | Display tool invocations in stream |
| `progressive_render` | Render markdown progressively      |

---

## ⚖️ Trust-Grade Integration

Streaming respects Operating Constraints:

- Security checks complete before streaming starts
- Audit logging occurs per-stream
- Error handling is immediate
