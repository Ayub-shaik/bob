---
name: camofox-browser
description: Use when high-stealth browsing or bot-detection bypass is required. Routes requests through the self-hosted Camofox server.
---

# Camofox Browser

This skill provides an advanced browsing capability using a self-hosted Camofox instance.

## Configuration
- **Endpoint**: http://localhost:9377
- **API Key**: 7535d1fe5b8cc3455fa238b10d1e5f7601ec86cf9c7ccc5eb80b78d126539612 (Stored in .env)

## Procedure
1. **Authentication**: Ensure the `CAMOFOX_API_KEY` is passed in the headers of all requests.
2. **Execution**: Use the browser tool set to `camofox` provider.
3. **Stealth Mode**: Leverage residential proxy settings if configured in the Camofox server.

## Invariants
- Always verify the server is healthy via `http://localhost:9377/health` before long sessions.
- If 403 Forbidden is encountered, rotate the API key in `.env` and restart the Docker container.
