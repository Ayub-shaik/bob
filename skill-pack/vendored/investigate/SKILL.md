---
name: investigate
bob_managed: true
description: >
  Bob-managed debug skill. Trace defect → evidence → root cause → FIX orders.
  Invoke only via bob route.
---

# investigate (Bob pack)

1. Reproduce or cite the reported failure (user report = broken).
2. Gather evidence: git diff, runtime logs (tail only), Graft spans — no whole-file dumps.
3. Causal trace for UI: trigger → mutation → reflow → secondary loop.
4. Output: Root cause + FIX-001… surgical steps.
5. Hand off to acceptance-review when fixes land.
