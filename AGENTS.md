# `alcub3-pixel-office` — Repository Guidelines (`AGENTS.md`)

> **Corporate Engineering Spine (`3-Model Blueprint`):** Reports into **Ravi Anand (`L11 CTO`) → Kai Nakamura (`L10 SVP Platform`)** in `aaron-life-os` (security escalation to **Neris `L10 Red-Team`**). Strictly isolated from Microsoft repos.

## Repository Map
- `server/` — Express/WebSocket telemetry bridge (`index.ts`, `agents.ts`, `openclawPoller.ts`, `runtimeOps.ts`).
- `webview-ui/` — React/Canvas FSM sprite renderer, asset loader, and Vite build (`src/office/`, `src/hq/`).
- `scripts/` & `esbuild.js` — VS Code extension bundling and tileset/character export tools.

## Agent Roster (`.github/agents/` — `1` Consolidated `L8` Core Picker + `2` Hidden `L6` Workers)
- **Core Picker (`user-invocable: true`, 2-file `.github/agent-resources/profiles/`):**
  - `takumi-sato-pixel-office` (`L8` Staff Engineer — Telemetry Bridge, Canvas FSM, VS Code Extension & Path/Localhost Security)
- **Hidden Playbook Workers (`user-invocable: false`, `mai-code-2.1`; review seats `asset-sprite-audit-worker` use `gemini-4-hydrogen`):** `webview-build-worker`, `asset-sprite-audit-worker`.

## Guardrails
- Preserve active `fix/neris-localhost-and-path-traversal` worktree untouched.
- Never read arbitrary host paths or expose non-loopback endpoints without explicit Aaron approval.

## Blueprint v2.0 Grounded Reference Charter (Layer 1 Pointer)

*2-Tier Reference Pattern: apply synthetic diagnostic lenses + verified anchors + counter-balances without bio bloat or fake impersonation. Full playbooks live in `.github/agent-resources/profiles/<role>.md` (Layer 5).*

| Seat (`.github/agent-resources/profiles/`) | Reference Anchors | Key Multi-Question Focus |
|---|---|---|
| `takumi-sato-pixel-office.md` | **Christopher Nolan** + **Tim Cook (Apple)** + **Elon Musk (SpaceX)** | World-outside-the-frame visual clarity, non-negotiable localhost/path-traversal security floor, minimal bundle/bridge subtraction. |
