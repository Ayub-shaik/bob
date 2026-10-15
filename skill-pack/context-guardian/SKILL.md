---
name: context-guardian
description: Use when the session context is nearing 100% or after a compaction event. Ensures that the la-id, Bob-teaching, and production state are not lost during semantic distillation.
---

# Context Guardian

The Context Guardian prevents "context drift" during Hermes' automatic compaction process by anchoring the session state to on-disk files.

## Procedure

1. **Pre-Compact Sync (Trigger: Context > 90%)**:
   - Summarize all current active goals, pending tasks, and recent Bob la-ids.
   - Write this high-density state to the project's `Session Handoff` file.
   - Ensure any "Recursive Teaching" progress for Bob is documented in the `Development Log`.

2. **Post-Compact Recovery (Trigger: After compaction event)**:
   - Read the `Session Handoff` file immediately.
   - Re-verify the current project's la-id and the a-priori rules (Production awareness, RAM management).
   - If the distilled chat summary is missing a critical detail found in the Handoff file, explicitly re-state that detail in the chat to re-anchor it.

3. **The Truth Invariant**:
   - If a conflict exists between the compacted chat history and the `Session Handoff` file, the `Session Handoff` file is the absolute source of truth.

## Constraints

- Never rely solely on the chat history for long-term project state.
- Always treat the disk as the "Hard Memory" and the chat as "Working Memory".
