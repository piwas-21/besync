# Session End Checklist

> Complete this checklist before ending any work session.

---

## Context Preservation

- [ ] **session-context.md** updated with:
  - What was accomplished
  - Open items / blockers
  - Next priority

- [ ] **session-state.json** updated with:
  - Last commit hash
  - Current branch
  - Updated task statuses

---

## Progress Tracking

- [ ] **PROGRESS.md** updated with:
  - Session log entry
  - Sprint task status changes
  - Any new backlog items

---

## Decision Documentation

- [ ] **New ADRs created** for significant decisions
- [ ] **Existing ADRs updated** if decisions changed

---

## Git Status

- [ ] **All changes committed**
- [ ] **Pushed to remote**
- [ ] **Branches synced** (develop and main if needed)

```bash
# Verify clean state
git status
# Should show: "nothing to commit, working tree clean"
```

---

## Final Commit

```bash
git add .
git commit -m "chore(session): end session #X - [summary]"
git push origin develop
```

---

## Handoff Notes

If another session will continue this work:
- [ ] Clear "Next Steps" documented
- [ ] Blockers clearly identified
- [ ] Required context files listed
