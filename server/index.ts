// ALCUB3 Pixel Office — Express + WebSocket server
import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import { AGENTS } from './agents.js';
import { startPolling, getStates, onStateChange } from './openclawPoller.js';
import { getAgentSessionMirrors, getIntercomHistory, getLiveSessionSnapshot, getOpsSnapshot, isValidAgentId, sendA2ATask, sendIntercomMessage } from './runtimeOps.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = parseInt(process.env.PORT || '3456', 10);
const HOST = process.env.PIXEL_OFFICE_HOST || process.env.HOST || '127.0.0.1';
const AUTH_TOKEN = process.env.PIXEL_OFFICE_AUTH_TOKEN?.trim() || '';
const PUBLIC_URL = process.env.PIXEL_OFFICE_PUBLIC_URL || 'https://pixel-office.alcub3.com';
const WS_PUBLIC_URL = `${PUBLIC_URL.replace(/^http/, 'ws')}/ws`;

const app = express();
app.use(express.json());

function isAuthorizedRequest(authHeader: string | undefined): boolean {
  if (!AUTH_TOKEN) return true;
  return authHeader === `Bearer ${AUTH_TOKEN}`;
}

app.use('/api', (req, res, next) => {
  if (!isAuthorizedRequest(req.headers.authorization)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  next();
});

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

app.get('/api/ops', async (_req, res) => {
  try {
    const snapshot = await getOpsSnapshot(AGENTS);
    res.json(snapshot);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'ops snapshot failed' });
  }
});

app.get('/api/intercom/history', async (req, res) => {
  const agentId = typeof req.query.agent === 'string' ? req.query.agent.trim() : '';
  const limitRaw = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 12;
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(limitRaw, 30)) : 12;
  if (!agentId) {
    res.status(400).json({ error: 'agent query param is required' });
    return;
  }
  if (!isValidAgentId(agentId)) {
    res.status(400).json({ error: 'invalid agent id' });
    return;
  }
  try {
    const history = await getIntercomHistory(agentId, limit);
    res.json({ agentId, history });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'intercom history failed' });
  }
});

app.get('/api/agent/transcript', async (req, res) => {
  const agentId = typeof req.query.agent === 'string' ? req.query.agent.trim() : '';
  const limitRaw = typeof req.query.limit === 'string' ? parseInt(req.query.limit, 10) : 3;
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(limitRaw, 8)) : 3;
  if (!agentId) {
    res.status(400).json({ error: 'agent query param is required' });
    return;
  }
  if (!isValidAgentId(agentId)) {
    res.status(400).json({ error: 'invalid agent id' });
    return;
  }
  try {
    const sessions = await getAgentSessionMirrors(agentId, limit);
    res.json({ agentId, sessions });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'agent transcript failed' });
  }
});

app.get('/api/agent/live', async (req, res) => {
  const agentId = typeof req.query.agent === 'string' ? req.query.agent.trim() : '';
  if (!agentId) {
    res.status(400).json({ error: 'agent query param is required' });
    return;
  }
  if (!isValidAgentId(agentId)) {
    res.status(400).json({ error: 'invalid agent id' });
    return;
  }
  try {
    const snapshot = await getLiveSessionSnapshot(agentId);
    res.json({ agentId, snapshot });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'live session failed' });
  }
});

app.post('/api/intercom/send', async (req, res) => {
  const { toAgent, subject, summary, body, priority } = req.body ?? {};
  if (!toAgent || !subject || !summary) {
    res.status(400).json({ error: 'toAgent, subject, and summary are required' });
    return;
  }
  if (!isValidAgentId(String(toAgent))) {
    res.status(400).json({ error: 'invalid toAgent id' });
    return;
  }
  try {
    const result = await sendIntercomMessage(String(toAgent), String(subject), String(summary), String(body ?? ''), String(priority ?? 'normal'));
    res.status(201).json({ ok: true, ...result });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : 'send failed' });
  }
});

app.post('/api/a2a/task', async (req, res) => {
  const { toAgent, taskDescription, context, priority } = req.body ?? {};
  if (!toAgent || !taskDescription) {
    res.status(400).json({ error: 'toAgent and taskDescription are required' });
    return;
  }
  if (!isValidAgentId(String(toAgent))) {
    res.status(400).json({ error: 'invalid toAgent id' });
    return;
  }
  try {
    const result = await sendA2ATask(String(toAgent), String(taskDescription), String(context ?? ''), String(priority ?? 'normal'));
    res.status(201).json({ ok: true, ...result });
  } catch (error) {
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : 'a2a task failed' });
  }
});

// WebSocket: push state updates to connected clients
wss.on('connection', (ws: WebSocket, req) => {
  if (!isAuthorizedRequest(req.headers.authorization)) {
    ws.close(1008, 'unauthorized');
    return;
  }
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
server.listen(PORT, HOST, () => {
  console.log(`\n🏢 ALCUB3 Pixel Office running at http://${HOST}:${PORT}\n`);
  console.log(`   Public URL: ${PUBLIC_URL}`);
  console.log(`   ${AGENTS.length} agents configured`);
  console.log(`   Local WebSocket: ws://${HOST}:${PORT}/ws`);
  console.log(`   Public WebSocket: ${WS_PUBLIC_URL}`);
  console.log(`   Polling OpenClaw gateway every 5s\n`);
});
