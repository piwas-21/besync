# BeSync — Development Workflow & Schedule

> [!WARNING]
> **DEPRECATED**: This file is superseded by `.agent/workflows/besync-development.md` (v11.0).  
> Please use the new location for the most up-to-date workflow.

> **Last Updated**: January 3, 2026  
> **Developer**: Solo + AI Assistance  
> **Work Schedule**: 5 days/week, 7-9 hours/day

---

## 📅 Weekly Schedule

### Standard Work Week

| Day           | Focus                      | Hours | Primary Activities                          |
| ------------- | -------------------------- | ----- | ------------------------------------------- |
| **Monday**    | 🎯 Planning & Sprint Start | 8h    | Sprint planning, task breakdown, PRs review |
| **Tuesday**   | 💻 Deep Development        | 9h    | Core feature development                    |
| **Wednesday** | 💻 Deep Development        | 9h    | Core feature development                    |
| **Thursday**  | 💻 Development + Testing   | 8h    | Development + unit tests                    |
| **Friday**    | 🔧 Polish & Review         | 7h    | Code review, refactoring, documentation     |
| **Saturday**  | 🛑 OFF                     | 0h    | Rest, recharge                              |
| **Sunday**    | 🛑 OFF                     | 0h    | Rest, recharge                              |

### Daily Routine

| Time Block        | Duration | Activity                                              |
| ----------------- | -------- | ----------------------------------------------------- |
| **09:00 - 09:15** | 15 min   | Daily standup (AI review of yesterday + today's plan) |
| **09:15 - 12:00** | 2h 45m   | Deep work block 1 (most complex tasks)                |
| **12:00 - 13:00** | 1h       | Lunch break (mandatory)                               |
| **13:00 - 15:30** | 2h 30m   | Deep work block 2                                     |
| **15:30 - 15:45** | 15 min   | Break + stretch                                       |
| **15:45 - 18:00** | 2h 15m   | Deep work block 3                                     |
| **18:00**         | -        | Hard stop (protect personal time)                     |

### Total Weekly Hours: **41 hours** (sustainable pace)

---

## 🎯 Sprint Structure

### 2-Week Sprint Cycle

| Week       | Day     | Activity                      |
| ---------- | ------- | ----------------------------- |
| **Week 1** | Monday  | Sprint Planning               |
|            | Tue-Thu | Development                   |
|            | Friday  | Mid-sprint check              |
| **Week 2** | Mon-Thu | Development + Testing         |
|            | Friday  | Sprint Review + Retrospective |

### Sprint Ceremonies

| Ceremony         | Duration | When                  |
| ---------------- | -------- | --------------------- |
| Sprint Planning  | 2 hours  | Monday, Week 1, 09:00 |
| Daily Standup    | 15 min   | Every day, 09:00      |
| Mid-Sprint Check | 30 min   | Friday, Week 1, 17:00 |
| Sprint Review    | 1 hour   | Friday, Week 2, 15:00 |
| Retrospective    | 30 min   | Friday, Week 2, 16:30 |

---

## 🧘 Burnout Prevention

### Warning Signs

| Sign                           | Action                     |
| ------------------------------ | -------------------------- |
| Working >9 hours/day regularly | Hard stop at 18:00         |
| Skipping breaks                | Set timer reminders        |
| Weekend work                   | Postpone to Monday         |
| Stuck >2 hours on same issue   | Take break, switch context |
| Feeling overwhelmed            | Review scope, cut features |

### Prevention Strategies

- [x] **Hard stop at 18:00** — No exceptions
- [x] **2 full days off** — Saturday & Sunday
- [x] **Lunch break mandatory** — 1 hour minimum
- [x] **Pomodoro technique** — 25 min work, 5 min break
- [x] **Weekly exercise** — At least 3x/week
- [x] **Monthly review** — Assess workload and progress

### Recovery Protocol

If feeling burned out:

1. Take a full day off (no guilt)
2. Review and reduce scope
3. Celebrate completed work
4. Focus on small wins
5. Resume at 70% capacity

---

## 💻 Development Best Practices

### Code Quality Standards

| Practice               | Tool/Method       | Frequency   |
| ---------------------- | ----------------- | ----------- |
| TypeScript strict mode | tsconfig.json     | Always      |
| Linting                | ESLint + Prettier | On save     |
| Unit tests             | Jest              | Per feature |
| E2E tests              | Playwright        | Per sprint  |
| Code review            | AI-assisted       | Every PR    |
| Documentation          | JSDoc + README    | Per module  |

### Git Workflow

```
main (production)
  └── develop (integration)
        ├── feature/user-auth
        ├── feature/matching-algorithm
        └── bugfix/chat-scroll
```

### Commit Message Format

```
<type>(<scope>): <description>

Types: feat, fix, docs, style, refactor, test, chore
Example: feat(auth): add phone number verification
```

### "Refactor Friday" Rule

Every Friday, dedicate 2 hours to:

- [ ] Clean up code smells
- [ ] Improve test coverage
- [ ] Update documentation
- [ ] Review TODOs in code
- [ ] Dependency updates

---

## 📊 Progress Tracking

### Daily Check-in Template

```markdown
## [Date] Daily Standup

### Yesterday

- Completed: [list]
- Blockers: [list]

### Today

- Planned: [list]
- Priority: [1 item]

### Notes

- [any context]
```

### Weekly Report Template

```markdown
## Week [N] Summary

### Completed

- [ ] Feature 1
- [ ] Feature 2

### In Progress

- [ ] Feature 3

### Metrics

- Hours worked: XX
- Features completed: X
- Bugs fixed: X

### Next Week

- Priority 1
- Priority 2
```

---

## 🔧 Tools & Environment

### Development Stack

| Tool           | Purpose                |
| -------------- | ---------------------- |
| VS Code        | IDE                    |
| Cursor/Copilot | AI coding assistant    |
| Antigravity    | AI development partner |
| Git            | Version control        |
| GitHub         | Repository + CI/CD     |
| Docker         | Local development      |
| Postman        | API testing            |

### Productivity Tools

| Tool          | Purpose                       |
| ------------- | ----------------------------- |
| Linear        | Task management               |
| Notion        | Documentation                 |
| Figma         | UI/UX design                  |
| Slack/Discord | Communication (if team grows) |

---

## 📈 Milestone Timeline

### Phase 1: Core Foundation (Weeks 1-6)

- Week 1-2: Project setup, auth, database
- Week 3-4: Profiles, photo upload
- Week 5-6: Matching, basic chat

### Phase 2: Trust & Safety (Weeks 7-10)

- Week 7-8: Verification, moderation
- Week 9-10: Report/block, safety features

### Phase 3: Advanced Features (Weeks 11-16)

- Week 11-12: AI matching, video profiles
- Week 13-14: Video calling, premium system
- Week 15-16: Polish, testing

### Phase 4: Launch Prep (Weeks 17-18)

- Beta testing
- Bug fixes
- App store submission

---

## Version History

| Date       | Changes                              |
| ---------- | ------------------------------------ |
| 2026-01-03 | Initial development workflow created |
