# Requirements checklist

## Updated
2026-10-06T06:40:00Z

## Task set
Local-first Telegram stack with visible routing, Bob + Agent Reach + Graft + Mnemosyne unity with Commander and DSH.

## REQ-001
- Status: Complete
- Description: User can see whether OmniRoute or local Ollama is in use without guessing from silence.
- Verification: Bridge `/v1/stack` and first line of each Telegram reply show Commander / Ollama / OmniRoute. `/status` in Telegram returns the same.

## REQ-002
- Status: Complete
- Description: Tool-calling turns prefer local Ollama before OmniRoute.
- Verification: `openai_facade.py` `_pick_tools_upstream` probes Ollama `/v1/models` first when `COMMANDER_TOOLS_LOCAL_FIRST=1`. Docker env defaults set in `docker-compose.yml`.

## REQ-003
- Status: Complete
- Description: Bridge runs Bob, Mnemosyne, Graft, and Agent Reach before the harness turn on relevant queries.
- Verification: `runUnityPrep` in `commander-hermes-bridge.mjs`.

## REQ-004
- Status: Complete
- Description: Commander + DSH documented and skill text as one application path.
- Verification: `HERMES.md` and `commander-brain` skill updated.

## Notes
- OmniRoute may still be slow to start; local path avoids blocking on it when Ollama is up.
- Rebuild backend image on next deploy so facade patch is not only `docker cp`.
