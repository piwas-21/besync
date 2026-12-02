# Antigravity AI Kit — /eval Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Run evaluation benchmarks  
> **Updated**: February 4, 2026

---

## Usage

```
/eval
/eval --category [category]
/eval --benchmark [name]
/eval --report
```

---

## Arguments

| Argument             | Description                                                               |
| -------------------- | ------------------------------------------------------------------------- |
| (none)               | Run all benchmarks                                                        |
| `--category [cat]`   | Run benchmarks in category (planning, implementation, review, governance) |
| `--benchmark [name]` | Run specific benchmark                                                    |
| `--report`           | Generate evaluation report                                                |

---

## Examples

### Run All Benchmarks

```
/eval
```

**Output**:

```markdown
## Evaluation Run: 2026-01-23

### Summary

| Category       | Passed | Total | Rate |
| -------------- | ------ | ----- | ---- |
| Planning       | 2      | 2     | 100% |
| Implementation | 1      | 2     | 50%  |
| Review         | 2      | 2     | 100% |
| Governance     | 2      | 2     | 100% |

**Overall**: 7/8 (87.5%) ✅
```

### Run Category

```
/eval --category implementation
```

### Generate Report

```
/eval --report
```

Generates detailed report in `.agent/metrics/reports/eval-YYYY-MM-DD.md`

---

## Best Practices

1. Run `/eval` before major releases
2. Use for regression testing
3. Track trends over time
4. Address failed benchmarks immediately
