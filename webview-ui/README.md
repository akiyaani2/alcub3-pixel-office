# ALCUB3 Pixel Office Webview

React + TypeScript + Vite frontend for the standalone ALCUB3 Pixel Office.

## Purpose

This client renders the penthouse-first headquarters view for ALCUB3:

- Penthouse Command Nexus default landing floor
- Division-specific floors for Markets, Intelligence, Data & AI, Engineering, Infrastructure, and Operations
- Live OpenClaw agent telemetry over WebSocket
- Hover cards, work-mode badges, and room labels

## Local Development

```bash
cd webview-ui
npm install
npm run build
```

The standalone server is expected to run at:

- Local: `http://localhost:3456`
- Public: `https://pixel-office.alcub3.com`

WebSocket endpoint is derived from the current origin at `/ws`.
