# vendor/needle

Offline Brain payloads for Bob (`bob install-brain`).

Drop platform folders:

- `linux-x64/` — `needle` engine + `needle3.cact` weights
- `linux-arm64/`
- `darwin-arm64/`

Users never run Needle directly. Bob invokes Brain only via `bob route` / `bob brain`.
Unsupported OS → keyword router (Tier 1.5 still works).
