#!/usr/bin/env bash
# UserPromptSubmit hook (shadow mode): runs `bob-sidekick shadow` in the background, prints nothing, never blocks.
[ "${BOB_BRIEF:-1}" = "0" ] && exit 0
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IN="$(cat)"
( printf '%s' "$IN" | nohup node "$ROOT/bin/bob-sidekick.mjs" shadow >/dev/null 2>&1 & ) 
exit 0
