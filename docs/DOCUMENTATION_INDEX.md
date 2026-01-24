# BeSync Documentation Ecosystem

> **Purpose**: Central index for navigating the BeSync knowledge base  
> **Version**: 11.0 (Full Industry Parity)  
> **Last Updated**: January 24, 2026  
> **Philosophy**: Dynamic information ecosystem — continuously delivering relevant insights

---

## 🎯 Quick Navigation

### Session Essentials (Load Every Session)

| File                                               | Purpose                      | Priority   |
| -------------------------------------------------- | ---------------------------- | ---------- |
| [session-state.json](../.agent/session-state.json) | Machine-readable context     | **FIRST**  |
| [rules.md](../.agent/rules.md)                     | Core governance & identity   | **ALWAYS** |
| [session-context.md](../.agent/session-context.md) | Human-readable session notes | **ALWAYS** |
| [PROGRESS.md](../PROGRESS.md)                      | Sprint status & session logs | **ALWAYS** |

---

## 🧠 AI Agent Architecture (.agent/)

### Governance & Identity

| File                                                             | Purpose                             |
| ---------------------------------------------------------------- | ----------------------------------- |
| [README.md](../.agent/README.md)                                 | Agent ecosystem overview            |
| [rules.md](../.agent/rules.md)                                   | Core principles, 13 Meta-Directives |
| [orchestration-contract.md](../.agent/orchestration-contract.md) | Agent coordination contract         |

### Agent Ecosystem (17+1)

| Resource           | Count | Location                         |
| ------------------ | ----- | -------------------------------- |
| Domain Agents      | 6     | [agents/](../.agent/agents/)     |
| Operational Agents | 11    | [agents/](../.agent/agents/)     |
| Commands           | 15    | [commands/](../.agent/commands/) |
| Skills             | 6     | [skills/](../.agent/skills/)     |

### v11.0 Capabilities

| Capability | Purpose                  | Location                           |
| ---------- | ------------------------ | ---------------------------------- |
| Hooks      | Event-driven automation  | [hooks/](../.agent/hooks/)         |
| Plugin     | Portable manifest system | [plugin/](../.agent/plugin/)       |
| Contexts   | Dynamic mode switching   | [contexts/](../.agent/contexts/)   |
| Scripts    | Cross-platform utilities | [scripts/](../.agent/scripts/)     |
| Streaming  | Real-time output         | [streaming/](../.agent/streaming/) |

### Development Standards

| File                                                                         | When to Use          |
| ---------------------------------------------------------------------------- | -------------------- |
| [code-standards.md](../.agent/code-standards.md)                             | Writing backend code |
| [design-system.md](../.agent/design-system.md)                               | UI/UX work           |
| [workflows/besync-development.md](../.agent/workflows/besync-development.md) | Development workflow |

---

## 📚 Product Documentation (docs/)

### Core Product

| File                                               | Purpose                | Status    |
| -------------------------------------------------- | ---------------------- | --------- |
| [product_requirements.md](product_requirements.md) | Feature specifications | ✅ Active |
| [feature_backlog.md](feature_backlog.md)           | Sprint planning        | ✅ Active |
| [feature-encyclopedia.md](feature-encyclopedia.md) | Feature reference      | ✅ Active |
| [brand-manifesto.md](brand-manifesto.md)           | BeSync philosophy      | ✅ Active |

### Technical Architecture

| File                                             | Purpose             | Status    |
| ------------------------------------------------ | ------------------- | --------- |
| [database-schema.md](database-schema.md)         | PostgreSQL schema   | ✅ Active |
| [neo4j-graph-schema.md](neo4j-graph-schema.md)   | Graph relationships | ✅ Active |
| [infrastructure_plan.md](infrastructure_plan.md) | DevOps & deployment | ✅ Active |
| [openapi.yaml](openapi.yaml)                     | API specification   | ✅ Active |

### Feature Designs

| File                                                           | Purpose           | Sprint |
| -------------------------------------------------------------- | ----------------- | ------ |
| [feature_focus_pulse_design.md](feature_focus_pulse_design.md) | Focus Pulse spec  | S4+    |
| [feature_syncspot_design.md](feature_syncspot_design.md)       | SyncSpot spec     | S6-S7  |
| [feature_tripsync_design.md](feature_tripsync_design.md)       | TripSync spec     | S8+    |
| [premium_freeze_design.md](premium_freeze_design.md)           | Flex Premium spec | S3     |

### Research & Strategy

| File                                                         | Purpose         |
| ------------------------------------------------------------ | --------------- |
| [competitive_analysis.md](competitive_analysis.md)           | Market research |
| [seo_prelaunch_strategy.md](seo_prelaunch_strategy.md)       | SEO strategy    |
| [gdpr_compliance_checklist.md](gdpr_compliance_checklist.md) | GDPR compliance |

### Templates (Reusable)

| File                                                                                                   | Purpose                     |
| ------------------------------------------------------------------------------------------------------ | --------------------------- |
| [templates/ai_development_architecture_template.md](templates/ai_development_architecture_template.md) | v11.0 architecture template |
| [templates/feature_request_template.md](templates/feature_request_template.md)                         | Feature request format      |

---

## ⚠️ Deprecated Files

These files are superseded by newer versions:

| File                           | Superseded By                            | Action           |
| ------------------------------ | ---------------------------------------- | ---------------- |
| `docs/development_workflow.md` | `.agent/workflows/besync-development.md` | Use new location |

---

## 🔄 Ecosystem Principles

1. **Single Source of Truth**: Each topic has ONE authoritative file
2. **Cross-Reference**: Link between related documents
3. **Version Consistency**: All files aligned to v11.0
4. **AI-First**: Structured for both human and AI consumption
5. **Dynamic Updates**: Living documents, not static references

---

> **Navigation Tip**: Start with `/besync-development` command to load session context, then navigate to specific docs as needed.
