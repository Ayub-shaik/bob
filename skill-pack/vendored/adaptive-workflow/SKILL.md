---
name: adaptive-workflow
description: >
  After requirements exist, choose the smallest recipe (R1–R12) and skill set
  to finish the work with minimal tokens, agents, and planning. Use for any
  non-Tiny implementation, debug, UI, or API task. Skip on Tiny work. Does not
  implement features or declare Pass — only orchestrates.
---

# adaptive-workflow

Orchestration only. Input: `.cursor/REQUIREMENTS.md` (+ handoff). Output: one recipe + skill plan.

## Classify

| Class | Signals |
|-------|---------|
| Tiny | One logical change; 1–2 files; label/padding/colour/icon/small BE equivalent |
| Small | One feature; simple |
| Medium | Multi-file; planning helps |
| Large | Multi-feature / multi-specialist |
| Massive | Many unrelated groups / redesign phases |

## Pick exactly one recipe

Canon recipes live in skill-compatibility guide. Defaults:

| Class | Recipe |
|-------|--------|
| Tiny | **Skip this skill** (R1 handled by rules) |
| Small | R2 |
| Medium UI | R3 |
| Medium API/BE | R4 |
| Debug | R5 |
| Broad premium UI | R7 |
| Security-sensitive | R8 |

Also: R6 after acceptance Fail; R9 under token pressure; R10 after Pass; R11 eng-review-only; R12 meta.

## Skill selection rules

- Prefer canon skills only (see global skill set).
- Skip planning/explore on Small unless blocked.
- Medium+: `writing-plans` (± `plan-eng-review`); `fable-workflow` only if approaches unclear.
- `autoplan` = Massive only.
- UI verify: `browser-qa` or `qa-only` for acceptance evidence; `qa`/`design-review` only in impl/rework.
- Debug: `investigate` (not competing debuggers).
- Tests: `tdd-workflow` when tests change.
- Never select: brainstorming, llm-council (default), verification-loop-as-Pass, PM Butler gates, OpenCastle always-on, forge-all.

## Agents & cost

- Default 1 implementation agent; max **5**; report why if >1 or near 5.
- Cheap-capable-first for any model/agent choice.
- Each specialist gets only relevant REQ IDs + files + decisions — not the full prompt.

## Output (required before impl)

```markdown
## Workflow plan
- Class: …
- Recipe: R…
- Skills to invoke: …
- Skills skipped: …
- Agents: N (reason if N>1)
- Context routing: …
- Browser QC: yes/no
```

Then implementation may begin. Do not implement inside this skill. Do not declare Pass.
