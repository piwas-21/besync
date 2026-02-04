# Antigravity AI Kit — Cross-Platform Scripts

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Cross-platform Node.js utilities for hooks and automation  
> **Updated**: February 4, 2026

---

## 🎯 Overview

Cross-platform scripts provide consistent behavior across Windows, macOS, and Linux, implementing hook actions and utility functions.

---

## 📁 Directory Structure

```
scripts/
├── README.md               # This file
├── lib/                    # Shared libraries
│   ├── utils.js            # File/path utilities
│   ├── package-manager.js  # Package manager detection
│   └── platform.js         # OS detection
├── hooks/                  # Hook implementations
│   ├── session-start.js    # Load context on session start
│   ├── session-end.js      # Save state on session end
│   ├── pre-compact.js      # Pre-compaction state saving
│   ├── validate-secrets.js # Security validation
│   └── audit-log.js        # Audit logging
└── tests/                  # Test suite
    └── run-all.js          # Run all tests
```

---

## 🔧 Usage

### From Hooks

Scripts are invoked by the hooks system:

```json
{
  "action": {
    "type": "script",
    "script": "scripts/hooks/session-start.js"
  }
}
```

### Direct Execution

```bash
node .agent/scripts/hooks/session-start.js
```

---

## 📋 Available Scripts

| Script                | Purpose                                 |
| --------------------- | --------------------------------------- |
| `session-start.js`    | Load context, check freshness           |
| `session-end.js`      | Save state, update progress             |
| `pre-compact.js`      | Save critical context before compaction |
| `validate-secrets.js` | Check for secrets in code               |
| `audit-log.js`        | Log actions for audit trail             |
| `utils.js`            | Cross-platform file operations          |
| `package-manager.js`  | Detect npm/yarn/pnpm/bun                |
| `platform.js`         | Detect OS and paths                     |

---

## ⚙️ Requirements

- Node.js >= 18.0.0
- No external dependencies (uses built-in modules only)

---

## ⚖️ Trust-Grade Integration

Scripts operate under Operating Constraints:

- Security checks cannot be bypassed
- Audit logging is mandatory
- State saves are atomic
