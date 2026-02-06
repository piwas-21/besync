---
description: Display project and progress status. Current state overview.
---

# /status Workflow

> **Purpose**: Show current project status, capabilities, and health  
> **Trigger**: `/status`  
> **Agents**: system

---

## Overview

This workflow displays a comprehensive status dashboard showing project information, component inventory, skill breakdown, available workflows, and Trust-Grade governance status.

---

## Workflow Steps

### Step 1: Run Status Script

```bash
node .agent/scripts/status.mjs
```

### Step 2: Review Output

The status dashboard displays:

1. **Component Inventory**
   - Skills (operational + orchestration + domain)
   - Workflows
   - Agents
   - Commands
   - Policies

2. **Skills Breakdown**
   - Operational skills
   - Orchestration skills
   - Domain skills

3. **Workflows List**
   - All available workflow commands

4. **Trust-Grade Governance**
   - Governance status
   - Meta-Directives count
   - Routing status
   - Validation availability

5. **Version Info**
   - Current version
   - Last updated date

---

## Output Format

```
╔════════════════════════════════════════════════════╗
║      Antigravity AI Kit — Status Dashboard         ║
╚════════════════════════════════════════════════════╝

┌─────────────────────────────────────────────────────┐
│ Component Inventory                                 │
├─────────────────────────────────────────────────────┤
  Skills    │ 26 (6 operational + 3 orchestration + 17 domain)
  Workflows │ 11
  Agents    │ embedded
  Commands  │ 32
  Policies  │ governance layer
└─────────────────────────────────────────────────────┘

📦 Version: 2.0.0
📅 Updated: 2026-02-06
```

---

## Usage Examples

```
/status           # Full status dashboard
/status brief     # Compact version (planned)
/status health    # Health check only (planned)
```

---

## Status Checklist

- [ ] Status script executed successfully
- [ ] Component counts verified
- [ ] Skills breakdown displayed
- [ ] Workflows listed
- [ ] Trust-Grade governance confirmed
- [ ] Version information correct
