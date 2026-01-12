# Session End Checklist

> **Version**: 5.0 (Core Intelligence System)
> **Mandatory**: Complete this checklist before ending any work session.

---

## Governance & Alignment Check (NEW)

- [ ] **Explainability Logged**: All significant decisions documented?
- [ ] **Safety Verified**: No protocols bypassed?
- [ ] **Policies Respected**: Alignment, Ethics, and Bias policies upheld?

---

## Context Preservation

- [ ] **session-context.md** updated with:
  - Accomplishments & Open items
  - Next priority for Alignment Engine
- [ ] **session-state.json** updated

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
