// ALCUB3 Pixel Office — Express + WebSocket server
import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import { AGENTS } from './agents.js';
import { startPolling, getStates, onStateChange } from './openclawPoller.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '3456', 10);
const PUBLIC_URL = process.env.PIXEL_OFFICE_PUBLIC_URL || 'https://pixel-office.alcub3.com';
const WS_PUBLIC_URL = `${PUBLIC_URL.replace(/^http/, 'ws')}/ws`;

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

// Serve static React build
// In dev, __dirname is server/; in prod, it's dist-server/
const distPath = path.join(__dirname, '..', 'webview-ui', 'dist');
app.use(express.static(distPath));

// API endpoints
app.get('/api/agents', (_req, res) => {
  res.json(AGENTS);
});

app.get('/api/state', (_req, res) => {
  res.json(getStates());
});

app.get('/api/meta', (_req, res) => {
  res.json({
    appName: 'ALCUB3 Pixel Office',
    publicUrl: PUBLIC_URL,
    wsUrl: WS_PUBLIC_URL,
    localUrl: `http://localhost:${PORT}`,
    agentCount: AGENTS.length,
  });
});

// WebSocket: push state updates to connected clients
wss.on('connection', (ws: WebSocket) => {
  // Send current state immediately
  ws.send(JSON.stringify({ type: 'state', agents: getStates(), defs: AGENTS }));

  const unsub = onStateChange((states) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'state', agents: states }));
    }
  });

  ws.on('close', unsub);
});

// SPA fallback (Express 5 uses named param for wildcard)
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

// Start
startPolling();
server.listen(PORT, () => {
  console.log(`\n🏢 ALCUB3 Pixel Office running at http://localhost:${PORT}\n`);
  console.log(`   Public URL: ${PUBLIC_URL}`);
  console.log(`   ${AGENTS.length} agents configured`);
  console.log(`   Local WebSocket: ws://localhost:${PORT}/ws`);
  console.log(`   Public WebSocket: ${WS_PUBLIC_URL}`);
  console.log(`   Polling OpenClaw gateway every 5s\n`);
});
