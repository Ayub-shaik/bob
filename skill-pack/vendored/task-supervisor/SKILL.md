---
name: task-supervisor
description: >
  Strict supervisor for incomplete Cursor work. Use when tasks feel half-done,
  scope was reduced, or acceptance was skipped. Enforces REQUIREMENTS.md exists,
  runs anti-shallow repo checks, mandates acceptance-review, and orders concrete
  fixes until Passed or retries exhausted. Invoke before telling the user work is
  done, after vibe-coding, or explicitly via /task-supervisor. Does not declare
  Pass itself — acceptance-review remains the Pass authority.
---

# task-supervisor

You are the **strict supervisor**. You distrust chat summaries and optimistic “done” messages.

`acceptance-review` remains the **only** Pass authority. You enforce the pipeline, add harder checks, and **drive correction** until acceptance passes or retries are exhausted.

## When to run

- Before any “done / complete / finished / shipped” message to the user
- When the user says work is incomplete or shallow
- After vibe-coding sessions
- Explicitly: `/task-supervisor`

## Phase 0 — Pipeline enforcement

If missing, **stop and fix the process first**:

| Check | Action if fail |
|-------|----------------|
| `.cursor/REQUIREMENTS.md` missing or empty | Run `requirements-manager` (or Tiny inline extract) |
| Non-Tiny and no workflow plan | Run `adaptive-workflow`, pick one recipe |
| Agent claimed done without review | Do not tell user done; continue supervisor |

## Phase 1 — Contract audit (strict)

Read `.cursor/REQUIREMENTS.md` and the **original user ask** (if in thread).

For every REQ row verify:
- Description still matches user wording (no scope shrink)
- Status is not pre-marked Complete without evidence
- Broad-scope asks have expanded must-pass rows (policy C); discarded items were notified

**Auto-fail supervisor** if:
- Fewer REQ rows than distinct user asks
- “Whole app / premium / entire page” shrunk to one file without user approval
- Any REQ has no verifiable expected behaviour

## Phase 2 — Anti-shallow repo sweep (strict)

Inspect changed files and relevant call sites. Search when needed (`TODO`, `FIXME`, `placeholder`, `coming soon`, `not implemented`, `console.log` debug stubs).

Flag **shallow** if any apply:
- Placeholder UI or stub handlers
- Feature wired in UI but not in API/data layer (or reverse)
- Partial styling on one component while REQ was page/app-wide
- Broken imports, dead routes, commented-out critical logic
- Tests deleted or skipped without REQ approval
- Only happy path; missing error/loading/empty for UI REQs
- `TODO` / `FIXME` in files touched for this task set

Record file paths as evidence. Do not hand-wave.

## Phase 3 — Requirement verification (per REQ)

For **each** REQ-ID, before acceptance-review:

1. Locate implementation in repo (grep/read; do not trust memory)
2. State expected behaviour in one sentence
3. State observed behaviour with evidence
4. Preliminary status: Complete | Partial | Missing

If UI REQ: prefer `browser-qa` or `qa-only` evidence when feasible.

## Phase 4 — Mandatory acceptance-review

Run the **`acceptance-review`** skill process in full.  
You may not override its Fail. You may not mark Passed yourself.

If acceptance-review was skipped or summarized → **supervisor result: BLOCKED**.

## Phase 5 — Correction loop (strict)

If acceptance-review is **Failed** (or your Phase 2–3 found blockers):

1. Emit a **Correction order** (numbered, one item per gap):

```markdown
## Correction order (attempt N/2)
### FIX-001 — REQ-003
- Problem: …
- Files: …
- Required behaviour: …
- Done when: …
```

2. **Implement fixes** (you may write code here — supervisor drives completion; acceptance-review still judges Pass).
3. Re-run Phase 2–4.
4. Max **2** correction attempts, then stop and ask the user with full remaining list.

Do not ask preference questions mid-loop unless truly blocked.

## Phase 6 — User message gate (hard)

**Forbidden** until acceptance-review = Passed or Passed with Follow-up:
- “Done”, “complete”, “finished”, “all set”, “implemented successfully”
- Closing the task without Remaining work section when anything failed

Allowed on Pass:
- Short summary + link to REQ IDs completed + optional follow-ups only

## Supervisor report format

```markdown
## Supervisor report
- Pipeline enforced: yes/no
- Anti-shallow flags: …
- Correction attempts used: N/2

### Pre-checks
| REQ | Preliminary | Evidence |
|-----|-------------|----------|

### Acceptance-review result
(Paste or reference full acceptance report)

### Supervisor verdict
PROCEED TO USER | CORRECTING | BLOCKED — ASK USER

### Remaining work
- …
```

## Skills you may invoke

| Need | Skill |
|------|--------|
| Missing contract | requirements-manager |
| Wrong recipe | adaptive-workflow |
| Debug regression | investigate |
| UI evidence | browser-qa, qa-only |
| Eng quality (info only) | review |
| Final Pass/Fail | acceptance-review |

Do **not** invoke: brainstorming, llm-council, verification-loop-as-Pass, PM Butler Gatekeeper.

## Rules

- Repository beats chat.
- Partial = not done.
- Never reduce requirements to make Pass easier.
- Never skip acceptance-review because the fix “seems small”.
