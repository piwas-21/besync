---
name: eval-harness
description: Evaluation framework for measuring agent and system performance. Provides metrics for continuous improvement.
trigger: periodic assessment, /eval command
---

# Eval Harness Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Objective metrics for agent and system performance evaluation  
> **Updated**: February 5, 2026

---

## Overview

Provide objective metrics for evaluating agent performance, code quality trends, and system health. Supports the continuous improvement mandate of the Trust-Grade Cognitive Excellence System with measurable benchmarks and actionable insights.

---

## 🎯 Purpose

Provide objective metrics for evaluating agent performance, code quality trends, and system health. Supports the continuous improvement mandate of the Trust-Grade Cognitive Excellence System.

---

## 📊 Evaluation Dimensions

### 1. Agent Performance

| Metric                | Description                       | Target  |
| --------------------- | --------------------------------- | ------- |
| Task Completion Rate  | % of tasks completed successfully | > 95%   |
| First-Attempt Success | % correct on first try            | > 80%   |
| Error Recovery Time   | How fast errors are fixed         | < 5 min |
| User Correction Rate  | How often user corrects agent     | < 10%   |

### 2. Code Quality Trends

| Metric          | Description                  | Target     |
| --------------- | ---------------------------- | ---------- |
| Test Coverage   | Overall test coverage        | > 80%      |
| Type Safety     | TypeScript strict compliance | 100%       |
| Lint Violations | ESLint errors per session    | 0          |
| Security Issues | Vulnerabilities found        | 0 CRITICAL |

### 3. Development Velocity

| Metric              | Description            | Target   |
| ------------------- | ---------------------- | -------- |
| Features per Sprint | Completed features     | By plan  |
| Bug Fix Time        | Time to resolve bugs   | < 1 day  |
| Build Success Rate  | % of successful builds | > 95%    |
| PR Merge Time       | Time from PR to merge  | < 2 days |

### 4. Operating Constraint Compliance

| Constraint              | Measurement                | Target |
| ----------------------- | -------------------------- | ------ |
| Trust > Optimization    | Trust violations           | 0      |
| Safety > Growth         | Safety overrides           | 100%   |
| Completion > Suggestion | Task completion before new | 100%   |
| Consistency > Speed     | Cascade updates complete   | 100%   |

---

## 🔄 Evaluation Process

### 1. Data Collection

Collect from:

- Session logs
- Git history
- Test results
- Build logs
- User feedback

### 2. Metric Calculation

```
Task Completion Rate = (Completed Tasks / Total Tasks) × 100
First-Attempt Success = (No-Correction Tasks / Total Tasks) × 100
Coverage Trend = Current Coverage - Previous Coverage
```

### 3. Trend Analysis

Track metrics over:

- Per session
- Per week
- Per sprint

### 4. Report Generation

Produce actionable insights and improvement recommendations.

---

## 📝 Evaluation Report Format

```markdown
# BeSync System Evaluation Report

## Report Metadata

- **Period**: Week 4, 2026
- **Sessions Evaluated**: 5
- **Total Tasks**: 23

---

## Agent Performance

| Metric                | Current | Previous | Trend       |
| --------------------- | ------- | -------- | ----------- |
| Task Completion       | 96%     | 92%      | 📈 +4%      |
| First-Attempt Success | 85%     | 80%      | 📈 +5%      |
| Error Recovery Time   | 3.2 min | 4.5 min  | 📈 Improved |
| User Correction Rate  | 8%      | 12%      | 📈 -4%      |

**Assessment**: ✅ Improving

---

## Code Quality Trends

| Metric          | Current | Previous | Trend         |
| --------------- | ------- | -------- | ------------- |
| Test Coverage   | 85%     | 82%      | 📈 +3%        |
| Type Safety     | 100%    | 100%     | ➡️ Maintained |
| Lint Violations | 0       | 2        | 📈 Improved   |
| Security Issues | 0       | 0        | ➡️ Maintained |

**Assessment**: ✅ Strong

---

## Operating Constraint Compliance

| Constraint              | Violations | Status |
| ----------------------- | ---------- | ------ |
| Trust > Optimization    | 0          | ✅     |
| Safety > Growth         | 0          | ✅     |
| Completion > Suggestion | 0          | ✅     |
| Consistency > Speed     | 0          | ✅     |

**Assessment**: ✅ Full Compliance

---

## Improvement Recommendations

### High Priority

1. **Increase test coverage for Alignment Engine** (currently 78%)
2. **Reduce error recovery time on Prisma issues**

### Medium Priority

1. Document common error patterns
2. Add more edge case tests

### Low Priority

1. Optimize build time (currently 12s)

---

## Session Highlights

### Best Practices Observed

- Consistent use of TDD for auth modules
- Thorough security reviews before commits

### Areas for Improvement

- More frequent /verify runs mid-development
- Better checkpoint discipline

---

## Overall Score

| Dimension         | Score      |
| ----------------- | ---------- |
| Agent Performance | 92/100     |
| Code Quality      | 95/100     |
| Velocity          | 88/100     |
| Compliance        | 100/100    |
| **Overall**       | **94/100** |

**Status**: 🏆 Trust-Grade Excellence Maintained
```

---

## 🎯 Benchmarks

### Pass@K Metrics (from Everything Claude Code)

| Metric | Description               | BeSync Target |
| ------ | ------------------------- | ------------- |
| Pass@1 | Success on first attempt  | > 80%         |
| Pass@3 | Success within 3 attempts | > 95%         |
| Pass@5 | Success within 5 attempts | > 99%         |

### Quality Gates

| Gate     | Threshold    | Action if Failed |
| -------- | ------------ | ---------------- |
| Coverage | < 80%        | Block PR         |
| Security | Any CRITICAL | Block deploy     |
| Tests    | Any failing  | Block commit     |
| Lint     | Errors       | Block commit     |

---

## 🔗 Integration

| Component          | Integration                   |
| ------------------ | ----------------------------- |
| Audit Layer        | Feeds evaluation data         |
| Intelligence Layer | Receives improvement insights |
| PROGRESS.md        | Records metrics over time     |
| Weekly Audit       | Scheduled evaluation trigger  |

---

## 📌 Best Practices

1. **Evaluate regularly** — At least weekly
2. **Track trends** — Point-in-time metrics are less valuable
3. **Act on insights** — Evaluations should drive improvements
4. **Celebrate wins** — Acknowledge improvements
5. **Stay humble** — One good week doesn't mean perfection

---

## Quick Reference

| Metric | Target |
|:-------|:-------|
| Task Completion | > 95% |
| First-Attempt Success | > 80% |
| Test Coverage | > 80% |
| Security Issues | 0 CRITICAL |

### Evaluation Frequency
- Per session: Quick metrics
- Weekly: Full evaluation
- Per sprint: Trend analysis

### Code Example
```typescript
// Performance logging
this.logger.log({
  metric: 'task_completion',
  value: completedTasks / totalTasks,
  timestamp: new Date(),
});
```
