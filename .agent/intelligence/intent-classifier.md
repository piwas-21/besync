# Antigravity AI Kit — Intent Classifier

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Classify user intent for intelligent agent routing  
> **Updated**: February 4, 2026

---

## 🎯 Intent Categories

| Category         | Description              | Example Inputs                                      |
| ---------------- | ------------------------ | --------------------------------------------------- |
| `PLANNING`       | Feature planning, design | "Plan a new feature", "How should we implement X?"  |
| `IMPLEMENTATION` | Writing code             | "Implement the login flow", "Create a new endpoint" |
| `TESTING`        | Test creation, TDD       | "Write tests for auth", "Run the test suite"        |
| `REVIEW`         | Code review, quality     | "Review my changes", "Check for issues"             |
| `DEBUGGING`      | Bug fixes, errors        | "Fix this error", "Why is this failing?"            |
| `SECURITY`       | Security analysis        | "Scan for vulnerabilities", "Is this secure?"       |
| `DOCUMENTATION`  | Doc updates              | "Update the README", "Document this API"            |
| `KNOWLEDGE`      | Information retrieval    | "How does X work?", "What was decided about Y?"     |
| `REFACTORING`    | Code cleanup             | "Clean up dead code", "Refactor this module"        |
| `DEPLOYMENT`     | CI/CD, releases          | "Prepare for release", "Deploy to staging"          |

---

## 🔄 Classification Algorithm

### Step 1: Pattern Matching (Fast Path)

```python
INTENT_PATTERNS = {
    "PLANNING": ["plan", "design", "architect", "how should we", "propose"],
    "IMPLEMENTATION": ["implement", "create", "build", "add", "make"],
    "TESTING": ["test", "tdd", "coverage", "spec", "verify"],
    "REVIEW": ["review", "check", "look at", "examine", "inspect"],
    "DEBUGGING": ["fix", "error", "bug", "failing", "broken", "debug"],
    "SECURITY": ["security", "vulnerability", "secure", "scan", "audit"],
    "DOCUMENTATION": ["document", "readme", "docs", "update docs"],
    "KNOWLEDGE": ["how does", "what is", "where is", "find", "explain"],
    "REFACTORING": ["refactor", "clean", "remove", "consolidate", "simplify"],
}

def pattern_match(input: str) -> Optional[Intent]:
    for category, patterns in INTENT_PATTERNS.items():
        if any(p in input.lower() for p in patterns):
            return Intent(category, confidence=0.8)
    return None
```

### Step 2: LLM Classification (Fallback)

If pattern matching fails or confidence is low:

```markdown
Given the user input: "[input]"

Classify the intent into one of:

- PLANNING: Feature planning, design discussions
- IMPLEMENTATION: Writing or modifying code
- TESTING: Test creation, TDD workflows
- REVIEW: Code review, quality checks
- DEBUGGING: Fixing bugs, resolving errors
- SECURITY: Security analysis, vulnerability checks
- DOCUMENTATION: Documentation updates
- KNOWLEDGE: Information retrieval, questions
- REFACTORING: Code cleanup, optimization

Respond with: {"category": "...", "confidence": 0.0-1.0}
```

---

## 📊 Confidence Thresholds

| Confidence | Action                                 |
| ---------- | -------------------------------------- |
| ≥ 0.9      | Direct routing to agent                |
| 0.7 - 0.9  | Route with confirmation                |
| 0.5 - 0.7  | Ask for clarification                  |
| < 0.5      | Default to Knowledge Agent for context |

---

## 🎯 Context Enhancement

Classification improves with context:

| Context Signal       | Adjustment           |
| -------------------- | -------------------- |
| Recent error message | Boost DEBUGGING      |
| Test file open       | Boost TESTING        |
| PR in progress       | Boost REVIEW         |
| ADR being created    | Boost PLANNING       |
| New file created     | Boost IMPLEMENTATION |

---

## 📝 Output Format

```python
@dataclass
class Intent:
    category: str          # One of the categories above
    confidence: float      # 0.0 to 1.0
    sub_intent: Optional[str]  # More specific intent
    context_signals: List[str]  # What influenced classification

# Example
Intent(
    category="DEBUGGING",
    confidence=0.92,
    sub_intent="build_error",
    context_signals=["error_message_in_input", "build_failed_recently"]
)
```

---

## 🔗 Integration

| Consumer                 | Usage                        |
| ------------------------ | ---------------------------- |
| **Agent Router**         | Uses intent to select agents |
| **Orchestration Engine** | Determines execution mode    |
| **Learning Loop**        | Records for improvement      |
