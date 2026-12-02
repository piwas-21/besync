---
description: Pattern recognition reports with trend analysis, recommendations, and actionable improvement suggestions.
agent: intelligence-layer
---

# /insights Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Pattern recognition and trend-based improvement recommendations  
> **Updated**: February 4, 2026

Generate aggregated insights from session history, learnings, and metrics to identify trends and improvement opportunities.

## Usage

```
/insights                       # Full insights report
/insights --focus productivity  # Focus on productivity patterns
/insights --focus quality       # Focus on code quality trends
/insights --period 30d          # Last 30 days analysis
/insights --export              # Export to markdown file
```

## What This Command Does

1. **Aggregate Data** — Collect metrics, learnings, and session history
2. **Identify Trends** — Detect patterns over time
3. **Calculate Statistics** — Compute productivity and quality metrics
4. **Generate Recommendations** — Actionable improvement suggestions
5. **Visualize Progress** — Charts and trend indicators

## Output Format

```markdown
# 💡 Insights Report

**Period**: January 4 - February 4, 2026
**Sessions Analyzed**: 24
**Total Development Time**: 86h

---

## 📈 Productivity Trends

### Development Velocity
```

Jan W1: ████████████░░░░░░░░ 12 tasks
Jan W2: ██████████████░░░░░░ 14 tasks
Jan W3: ████████████████░░░░ 16 tasks
Jan W4: ██████████████████░░ 18 tasks
Feb W1: ████████████████████ 20 tasks (+67%)

```

### Time Distribution

| Activity | Hours | Percentage |
|:---------|:------|:-----------|
| Feature Development | 42h | 49% |
| Bug Fixes | 12h | 14% |
| Documentation | 18h | 21% |
| Planning | 8h | 9% |
| Review | 6h | 7% |

---

## 🎯 Quality Trends

### Test Coverage Over Time
```

Jan 1: ████████████████░░░░ 78%
Jan 15: █████████████████░░░ 82%
Feb 1: ██████████████████░░ 87%
Target: ████████████████████ 90%

```

### Code Quality Metrics

| Metric | Start | Current | Trend |
|:-------|:------|:--------|:------|
| Avg Complexity | 6.2 | 4.2 | ✅ ↓ 32% |
| Duplication | 4.1% | 2.1% | ✅ ↓ 49% |
| Tech Debt | 8.5h | 3.2h | ✅ ↓ 62% |

---

## 🔍 Pattern Recognition

### Most Frequent Activities
1. **Schema Design** (12 occurrences) — Consider creating templates
2. **API Integration** (8 occurrences) — Standardize integration pattern
3. **Test Writing** (24 occurrences) — TDD approach effective

### Common Challenges
1. **Build Errors** (5 occurrences) — Usually TS config issues
2. **Merge Conflicts** (3 occurrences) — In schema files

### Peak Productivity
- **Best Days**: Tuesday, Wednesday
- **Best Time**: 10:00-12:00 UTC
- **Session Length Sweet Spot**: 45-90 minutes

---

## 💎 Recommendations

### High Impact
| Recommendation | Expected Benefit | Effort |
|:---------------|:-----------------|:-------|
| Create schema templates | -30% design time | Low |
| Add integration base class | -40% integration time | Medium |
| Pre-commit hooks | -50% build errors | Low |

### Quick Wins
1. ⚡ **Add build error auto-fix** — 5 occurrences could be automated
2. 📝 **Create PR template** — Standardize PR descriptions
3. 🔧 **Upgrade TypeScript** — Better error messages

### Strategic Improvements
1. 🏗️ **Modularize AlignmentService** — Growing complexity (380 lines)
2. 📊 **Add performance monitoring** — No visibility into prod performance
3. 🔒 **Implement rate limiting** — Missing on 3 endpoints

---

## 📊 Comparison with Industry

| Metric | Your Value | Industry Avg | Status |
|:-------|:-----------|:-------------|:-------|
| Test Coverage | 87% | 75% | ✅ Above |
| Build Time | 42s | 60s | ✅ Better |
| PR Merge Time | 4h | 24h | ✅ Faster |
| Bug Rate | 0.5/week | 2/week | ✅ Lower |
```

## Architectural Principles

| Principle                        | Application                                  |
| :------------------------------- | :------------------------------------------- |
| **Trust > Optimization**         | Insights based on real data, not assumptions |
| **Explainability > Performance** | Clear reasoning for recommendations          |
| **Safety > Growth**              | Highlight technical debt before it grows     |
| **Completion > Suggestion**      | Actionable recommendations, not vague ideas  |

## Data Sources

| Source           | Data Type                      |
| :--------------- | :----------------------------- |
| Session logs     | Activity patterns              |
| Git history      | Commit frequency, file changes |
| Test reports     | Coverage trends                |
| Build logs       | Performance metrics            |
| Learned patterns | User preferences               |

## Insight Categories

| Category            | Focus Areas                             |
| :------------------ | :-------------------------------------- |
| **Productivity**    | Velocity, time distribution, efficiency |
| **Quality**         | Coverage, complexity, tech debt         |
| **Patterns**        | Recurring activities, challenges        |
| **Recommendations** | Improvements, optimizations             |

## Related

- [/learn](./learn.md) — Pattern extraction from sessions
- [/metrics](./metrics.md) — Current metrics dashboard
- [/status](./status.md) — Session status
