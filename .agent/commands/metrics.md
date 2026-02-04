---
description: Performance metrics dashboard with code quality, test coverage, and system health visualization.
agent: system
---

# /metrics Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Performance metrics dashboard and trend analysis  
> **Updated**: February 4, 2026

Display comprehensive performance metrics including code quality, test coverage, build times, and system health.

## Usage

```
/metrics                        # Full dashboard
/metrics coverage               # Test coverage only
/metrics performance            # Build/runtime metrics
/metrics quality                # Code quality metrics
/metrics --trend 7d             # 7-day trend analysis
```

## Metric Categories

### Code Quality

- Lines of code (LOC)
- Cyclomatic complexity
- Code duplication
- Technical debt ratio
- Lint errors/warnings

### Test Coverage

- Line coverage %
- Branch coverage %
- Function coverage %
- Uncovered files
- Coverage trend

### Performance

- Build time
- Test execution time
- Bundle size
- API response times
- Memory usage

### Health

- Dependency freshness
- Security vulnerabilities
- Breaking changes pending
- Documentation coverage

## Output Format

```markdown
# 📊 Metrics Dashboard

**Project**: BeSync
**Generated**: February 4, 2026 15:45 UTC
**Period**: Last 7 days

---

## Code Quality

| Metric           | Current | Target | Trend    |
| :--------------- | :------ | :----- | :------- |
| Lines of Code    | 24,350  | —      | ↑ +1,200 |
| Complexity (avg) | 4.2     | < 10   | ✅ ↓     |
| Duplication      | 2.1%    | < 3%   | ✅ →     |
| Tech Debt        | 3.2h    | < 8h   | ✅ ↓     |
| Lint Issues      | 0       | 0      | ✅ →     |

## Test Coverage

| Type      | Coverage | Target | Status  |
| :-------- | :------- | :----- | :------ |
| Lines     | 87.3%    | 80%    | ✅ Pass |
| Branches  | 72.1%    | 70%    | ✅ Pass |
| Functions | 91.2%    | 85%    | ✅ Pass |

### Uncovered Files (Top 5)

| File                 | Coverage | Lines Missing |
| :------------------- | :------- | :------------ |
| `MatchingService.ts` | 65%      | 42            |
| `AlignmentEngine.ts` | 71%      | 28            |
| `EventEmitter.ts`    | 74%      | 19            |

## Performance

| Metric      | Value | Baseline | Status  |
| :---------- | :---- | :------- | :------ |
| Build Time  | 42s   | 60s      | ✅ -30% |
| Test Suite  | 28s   | 45s      | ✅ -38% |
| Bundle Size | 245KB | 300KB    | ✅ -18% |
| Cold Start  | 1.2s  | 2.0s     | ✅ -40% |

## Dependency Health

| Status            | Count | Action   |
| :---------------- | :---- | :------- |
| ✅ Up to date     | 45    | None     |
| ⚠️ Minor update   | 12    | Optional |
| ⚠️ Major update   | 3     | Review   |
| 🔴 Security issue | 0     | Critical |

## 7-Day Trend
```

Coverage: ████████████████████ 87.3% (+2.1%)
Build Time: ████████░░░░░░░░░░░░ 42s (-8s)
Bundle Size: ██████████████░░░░░░ 245KB (-12KB)

```

## Recommendations

1. 🎯 **Increase coverage** in `MatchingService.ts` (+15%)
2. ⚡ **Update** `lodash` to v4.18.0 (security patch)
3. 📦 **Consider** tree-shaking unused `date-fns` functions
```

## Architectural Principles

| Principle                        | Application                      |
| :------------------------------- | :------------------------------- |
| **Trust > Optimization**         | Honest metrics, no gaming        |
| **Explainability > Performance** | Clear visualization of trends    |
| **Consistency > Speed**          | Standardized metric definitions  |
| **Completion > Suggestion**      | Full dashboard, not partial data |

## Thresholds & Targets

| Metric         | Target  | Warning | Critical |
| :------------- | :------ | :------ | :------- |
| Line Coverage  | ≥ 80%   | < 80%   | < 60%    |
| Build Time     | < 60s   | > 90s   | > 120s   |
| Complexity     | < 10    | > 15    | > 20     |
| Bundle Size    | < 300KB | > 400KB | > 500KB  |
| Security Vulns | 0       | 1-2 low | Any high |

## Automated Alerts

When thresholds are breached:

```
/notify all --template metrics-alert
```

## Data Sources

- Jest coverage reports
- ESLint output
- Webpack bundle analyzer
- GitHub Actions timing
- npm audit

## Related

- [/verify](./verify.md) — Trigger full verification
- [/notify](./notify.md) — Send metric alerts
- [/code-review](./code-review.md) — Quality analysis
