---
name: compact-custome
description: >-
  Intelligent session compact for Cursor workspaces. Merges Goal/Status/Done/Next/Gotchas/Open
  decisions into .cursor/SESSION_HANDOFF.md from REQUIREMENTS, DEVELOPMENT_LOG, discussion notes,
  git, and Mnemosyne — without blind overwrite or "last few messages only". Use when the user
  runs /compact, /compact-custome, asks to compact, or context is near the limit.
---

# compact-custome

Smart handoff compact. **Do not** only summarize the last few chat turns. **Do not** wipe durable plan sections that still apply.

## Goal

Write `{workspace}/.cursor/SESSION_HANDOFF.md` so a **new chat** can resume correctly: what matters, why, how far we got, and what to do next.

## Gather (read before write)

In order, collect signals (skip missing quietly):

1. **Existing** `{workspace}/.cursor/SESSION_HANDOFF.md` — prior Goal, Done, Next, Gotchas, Open decisions, any Why/How sections.
2. **`{workspace}/.cursor/REQUIREMENTS.md`** — task set, Pending vs Complete REQs, discarded, branch/deploy constraints. Prefer REQ IDs over prose.
3. **`{workspace}/.cursor/UI_REVAMP_DISCUSSION.md`** or other `.cursor/*DISCUSSION*.md` / `*PLAN*.md` — why/how narrative if present.
4. **Tail of** `{workspace}/.cursor/DEVELOPMENT_LOG.md` — last ~5–15 dated entries (facts, not the whole file).
5. **Git (lightweight):** `git status -sb`, branch name, last 3–5 commit subjects. No full diffs.
6. **Mnemosyne** (if available): `mnemosyne recall` with project name + active topic (e.g. `salahtime UI revamp`).
7. **This chat:** only the **current durable decisions** and corrections since the last handoff — merge them in; do not treat chat as the sole source.

## Merge rules (intelligent)

| Field | Rule |
|-------|------|
| **Goal** | Keep unless user clearly changed goal; then replace with the new one. |
| **Status** | Update to match reality (`in progress` / `blocked` / `done-for-now`). |
| **Done** | **Union** prior Done + newly completed work. Drop items that are wrong or obsolete. Deduplicate. |
| **Next steps** | Rebuild ordered list from Open REQs + handoff Next + latest user asks. Remove finished steps. |
| **Gotchas** | Union; prefer specific paths/ports/flags; remove fixed gotchas. |
| **Open decisions** | Only unresolved. Remove decided items; add new undecided ones from chat/REQs. |
| **Why / How / Discussion** | Keep short pointers to canonical files (`REQUIREMENTS.md`, `UI_REVAMP_DISCUSSION.md`). Do not delete the pointer files. |
| **Secrets** | Never write tokens, keys, passwords, phone numbers, raw locations. |

Conflict resolution: **REQUIREMENTS.md** wins for acceptance scope; **newer DEVELOPMENT_LOG / explicit user decision** wins over stale handoff bullets; chat wins only when it clearly supersedes a prior decision.

## Write

1. Ensure `{workspace}/.cursor/` exists.
2. Write **full** `SESSION_HANDOFF.md` (replace file contents) using the merged model — not an append-only dump, not a transcript paste.
3. Append one entry to `{workspace}/.cursor/DEVELOPMENT_LOG.md` noting compact-custome ran (ISO time, what was merged).
4. Optionally `mnemosyne remember` a one-line project-prefixed resume hint.

## Required handoff sections

```markdown
# Cursor session handoff

## Updated
ISO-8601 timestamp

## Goal
…

## Status
in progress | blocked | done-for-now

## Why / How (short)
- Bullets or pointers to discussion files

## Done
- …

## Next steps
1. …

## Gotchas
- …

## Open decisions
- …

## Canonical refs
- REQUIREMENTS.md, discussion notes, key code paths (no secrets)
```

Keep under ~150 lines when possible; put long narrative in discussion files, not the handoff.

## vs stock `/compact`

| Stock `compact` | `compact-custome` |
|-----------------|-------------------|
| Overwrite from recent chat summary | Merge multi-source state |
| Easy to drop older plan | Preserves frozen REQs / why-how |
| Single-pass | Explicit gather → merge → write → log |

## Afterward

Tell the user: handoff path written; top 3 next steps; they may open a **new chat** (that chat must read SESSION_HANDOFF first).
