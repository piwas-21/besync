# Antigravity AI Kit — Agent Router

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Select appropriate agent(s) based on classified intent  
> **Updated**: February 4, 2026

---

## 🎯 Routing Table

| Intent Category  | Primary Agent        | Supporting Agents          |
| ---------------- | -------------------- | -------------------------- |
| `PLANNING`       | Planner              | Architect, Knowledge Agent |
| `IMPLEMENTATION` | TDD Guide            | Planner, Code Reviewer     |
| `TESTING`        | TDD Guide            | E2E Runner                 |
| `REVIEW`         | Code Reviewer        | Security Reviewer          |
| `DEBUGGING`      | Build Error Resolver | TDD Guide, Knowledge Agent |
| `SECURITY`       | Security Reviewer    | Safety Agent               |
| `DOCUMENTATION`  | Doc Updater          | Knowledge Agent            |
| `KNOWLEDGE`      | Knowledge Agent      | —                          |
| `REFACTORING`    | Refactor Cleaner     | Code Reviewer              |
| `DEPLOYMENT`     | Planner              | Security Reviewer          |

---

## 🔄 Routing Algorithm

```python
def select_agents(intent: Intent) -> Tuple[Agent, List[Agent]]:
    # Get base routing from table
    primary = ROUTING_TABLE[intent.category]["primary"]
    supporting = ROUTING_TABLE[intent.category]["supporting"]

    # Apply complexity modifier
    if intent.complexity > 0.7:
        supporting = expand_support(supporting, intent)

    # Apply safety check
    if requires_safety_review(intent):
        supporting.insert(0, safety_agent)

    # Apply BeSync domain rules
    primary, supporting = apply_domain_rules(primary, supporting, intent)

    return primary, supporting
```

---

## 🏗️ BeSync Domain Rules

Special routing for BeSync-specific domains:

| Domain                 | Rule                                         |
| ---------------------- | -------------------------------------------- |
| **Authentication**     | Always include Security Reviewer             |
| **Subscription**       | Always include Safety Agent (payment safety) |
| **Alignment Engine**   | Include Knowledge Agent for context          |
| **Photo Verification** | Include Vision Agent                         |
| **User Safety**        | Safety Agent is primary, not supporting      |

```python
def apply_domain_rules(primary, supporting, intent):
    if "auth" in intent.context or "login" in intent.context:
        if security_reviewer not in supporting:
            supporting.append(security_reviewer)

    if "payment" in intent.context or "subscription" in intent.context:
        if safety_agent not in supporting:
            supporting.insert(0, safety_agent)

    if "photo" in intent.context or "image" in intent.context:
        if vision_agent not in supporting:
            supporting.append(vision_agent)

    return primary, supporting
```

---

## 📊 Agent Capability Matrix

| Agent                | Planning | Coding | Testing | Review | Debug  | Security |
| -------------------- | -------- | ------ | ------- | ------ | ------ | -------- |
| Planner              | ⭐⭐⭐   | ⭐     | ⭐      | ⭐     | ⭐     | ⭐       |
| Architect            | ⭐⭐⭐   | ⭐⭐   | ⭐      | ⭐⭐   | ⭐     | ⭐⭐     |
| TDD Guide            | ⭐       | ⭐⭐⭐ | ⭐⭐⭐  | ⭐⭐   | ⭐⭐   | ⭐       |
| Code Reviewer        | ⭐       | ⭐⭐   | ⭐⭐    | ⭐⭐⭐ | ⭐⭐   | ⭐⭐     |
| Build Error Resolver | ⭐       | ⭐⭐   | ⭐      | ⭐     | ⭐⭐⭐ | ⭐       |
| Security Reviewer    | ⭐       | ⭐     | ⭐⭐    | ⭐⭐   | ⭐     | ⭐⭐⭐   |
| E2E Runner           | ⭐       | ⭐     | ⭐⭐⭐  | ⭐     | ⭐⭐   | ⭐       |
| Knowledge Agent      | ⭐⭐     | ⭐     | ⭐      | ⭐     | ⭐⭐   | ⭐       |
| Vision Agent         | ⭐       | ⭐     | ⭐      | ⭐⭐   | ⭐⭐   | ⭐       |

---

## 🔀 Multi-Agent Coordination

### Sequential Handoff

```
Intent: "Implement and review a new feature"

1. Planner → Creates implementation plan
2. TDD Guide → Implements with tests
3. Code Reviewer → Reviews changes
```

### Parallel Execution

```
Intent: "Full quality and security review"

    ┌──▶ Code Reviewer ──┐
    │                    │
────┤                    ├──▶ Merged Report
    │                    │
    └──▶ Security Reviewer ─┘
```

---

## ⚙️ Configuration

```yaml
routing:
  default_mode: sequential
  max_supporting_agents: 3
  timeout_per_agent: 60s
  fallback_agent: knowledge-agent
```

---

## 📈 Routing Metrics

Track for continuous improvement:

| Metric               | Purpose                                 |
| -------------------- | --------------------------------------- |
| Agent accuracy       | Did primary agent complete task?        |
| Support utilization  | How often are supporting agents needed? |
| Routing overrides    | How often do users correct routing?     |
| Task completion time | Time to complete by agent               |
