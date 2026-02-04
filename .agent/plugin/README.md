# Antigravity AI Kit — Plugin System

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Portable, modular framework for AI agent configuration  
> **Updated**: February 4, 2026

---

## 🎯 Overview

The Plugin System provides a **standardized manifest** for BeSync's Trust-Grade Cognitive Excellence System, enabling:

- **Portability** — Framework can be installed in any project
- **Modularity** — Components can be installed individually
- **Compatibility** — Works across AI assistants (Claude, Gemini, Antigravity)

---

## 📁 Contents

| File                                   | Purpose                   |
| -------------------------------------- | ------------------------- |
| [plugin.json](./plugin.json)           | Main plugin manifest      |
| [marketplace.json](./marketplace.json) | Modular component catalog |

---

## 📋 plugin.json

The main manifest describing the complete framework:

```json
{
  "name": "besync-trust-grade-framework",
  "version": "11.0.0",
  "components": { ... },
  "features": { ... },
  "compatibility": { ... }
}
```

### Key Sections

| Section         | Description                                   |
| --------------- | --------------------------------------------- |
| `components`    | All framework directories and their contents  |
| `features`      | Feature flags (governance, RAG, vision, etc.) |
| `compatibility` | Supported AI assistant platforms              |
| `installation`  | How to install the framework                  |

---

## 📋 marketplace.json

Modular component catalog for selective installation:

| Component ID                | Description                            |
| --------------------------- | -------------------------------------- |
| `trust-grade-governance`    | Operating Constraints, Safety Agent    |
| `rag-knowledge-layer`       | Vector search, Knowledge Agent         |
| `multi-modal-vision`        | Vision Agent, image processing         |
| `intelligent-orchestration` | Dynamic routing, intent classification |
| `operational-agents`        | 9 development workflow agents          |
| `event-hooks`               | Hook system for automation             |
| `slash-commands`            | 15 slash commands                      |

---

## 🔧 Installation

### Full Framework

Copy entire `.agent/` directory to your project:

```bash
cp -r path/to/besync/.agent /your-project/.agent
```

### Specific Components

Install only what you need:

```bash
# Example: Install only RAG knowledge layer
cp -r path/to/besync/.agent/knowledge /your-project/.agent/
cp path/to/besync/.agent/agents/knowledge-agent.md /your-project/.agent/agents/
cp -r path/to/besync/.agent/skills/knowledge-indexing /your-project/.agent/skills/
```

---

## 🔗 Compatibility

| Platform    | Status        |
| ----------- | ------------- |
| Claude Code | ✅ Compatible |
| Antigravity | ✅ Compatible |
| Gemini CLI  | ✅ Compatible |
| Custom      | ✅ Adaptable  |

---

## ⚖️ Trust-Grade Integration

The plugin system maintains Trust-Grade governance:

- Operating Constraints travel with the framework
- Safety Agent configuration included
- Regulatory compliance components bundled
