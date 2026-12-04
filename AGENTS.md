# ALCUB3 Pixel Office — Repository Guidelines (`AGENTS.md`)

Interactive React/Canvas pixel-art office visualizing live AI agents (`webview-ui/src/`) backed by a local TypeScript Express + WebSocket telemetry server (`server/`).

## Architecture Map
- `server/` — `index.ts`, `agents.ts`, `openclawPoller.ts`, `runtimeOps.ts` (Express 5 + WS local bridge)
- `webview-ui/src/` — React/Vite canvas engine (`office/engine/characters.ts`, `officeState.ts`, `gameLoop.ts`, `renderer.ts`, `editor/`, `layout/`)

## Security & Localhost Rules (Non-Negotiable)
1. **Loopback-Only Binding & Strict CORS:** Never bind dev/local telemetry bridges to `0.0.0.0` without explicit authentication.
2. **Path-Traversal Guard:** Validate all layout/JSONL/transcript file paths strictly inside approved base directories (`neris-red-team-audit`).
3. **Copilot-First Decoupling:** Support Copilot session/agent telemetry cleanly alongside legacy OpenClaw file polling, aligned with canonical `aaron-life-os` leadership identities.

## Build & Verification Commands
```bash
npm run build:server
npm run build:webview
npm run build
```

## Shared Skills (`~/.copilot/skills/`)
Composes `neris-red-team-audit`, `repo-bloat-hygiene`, `aaron-executive-style`, and `agent-os-refactor`.
