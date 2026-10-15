---
name: acceptance-review
description: >
  Final quality gate after implementation. Verify the repo against
  .cursor/REQUIREMENTS.md — not against chat summaries. Use before telling the
  user work is done, after vibe-coding sessions, UI changes, bugs, and features.
  Sole Pass / Passed-with-follow-up / Fail authority. Never modifies code.
---

# acceptance-review

Repository + `.cursor/REQUIREMENTS.md` are the source of truth.

## Do not trust

Implementation summaries, “task completed”, planner output, or assumptions.

## Per requirement

Status exactly one of: `Complete` | `Partial` | `Missing` | `Blocked`  
Include evidence (files, behaviour, browser-qa/qa-only notes). Never merge REQs into one result.

### Complete only if
Implementation exists, integration works, behaviour matches the ask, no major omissions, checks pass.

## Scope check

If ask was app-wide and only one page changed → Fail (scope reduction).

## UX (when UI)

Consistency, spacing, typography, layout, hierarchy, colour, responsive, loading/empty/error, interactions. Prefer `browser-qa` evidence when available.

## Follow-ups

Nice-to-haves / discarded hidden work → report as **Passed with Follow-up** only if every must-pass REQ is Complete.

## Overall

| Result | When |
|--------|------|
| Passed | All must-pass Complete |
| Passed with Follow-up | All Complete + optional nice-to-haves noted |
| Failed | Any Partial/Missing (or Blocked without user accept) |

Incomplete checklist ⇒ Failed / remaining work. Never silently accept partials.

## Fail → rework

Emit remaining REQ IDs. Auto rework up to **2** retries (R6), then stop and ask the user. Do not start a fresh full pipeline loop without approval.

## Forbidden

Modify code · implement missing features · rewrite/reduce requirements · mark missing work Complete · treat eng `review` as Pass.

## Report format

```markdown
## Acceptance report
### REQ-001 — …
- Status: …
- Evidence: …
- Notes: …

## Overall
Passed | Passed with Follow-up | Failed

## Summary
Total / Complete / Partial / Missing / Blocked

## Remaining work
- …

## Suggested follow-up (optional)
- …
```

Implementation is complete only after **Passed** or **Passed with Follow-up**.
