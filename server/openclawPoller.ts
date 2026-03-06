// Polls OpenClaw gateway status via CLI for agent health
import { exec } from 'child_process';
import { promisify } from 'util';
import { readFile } from 'fs/promises';
import path from 'path';
import type { AgentState, AgentStatus } from './agents.js';
import { AGENTS } from './agents.js';

const execAsync = promisify(exec);
const POLL_INTERVAL = 5000;
const WORKSPACE_ROOT = path.resolve(process.cwd(), '..');
const CRON_JOBS_PATH = path.join(process.env.HOME || '', '.openclaw', 'cron', 'jobs.json');
const ACTIVE_WINDOW_MS = 45 * 60 * 1000;
const RECENT_JOB_WINDOW_MS = 30 * 60 * 1000;

export type StateCallback = (states: AgentState[]) => void;

interface SessionMeta {
  sessionId?: string;
  updatedAt?: number;
  chatType?: string;
  label?: string;
  abortedLastRun?: boolean;
  lastTo?: string;
  sessionFile?: string;
  deliveryContext?: { channel?: string; to?: string };
  origin?: { provider?: string; label?: string; from?: string; to?: string };
}

interface CronJob {
  agentId?: string;
  name?: string;
  payload?: { kind?: string };
  state?: { lastRunAtMs?: number; lastStatus?: string };
  delivery?: { mode?: string; channel?: string; to?: string };
}

let currentStates: AgentState[] = AGENTS.map(a => ({
  id: a.id,
  status: 'idle' as AgentStatus,
  model: a.model,
}));

let listeners: StateCallback[] = [];

export function getStates(): AgentState[] {
  return currentStates;
}

export function onStateChange(cb: StateCallback): () => void {
  listeners.push(cb);
  return () => { listeners = listeners.filter(l => l !== cb); };
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function loadLatestSession(agentId: string): Promise<SessionMeta | null> {
  const filePath = path.join(WORKSPACE_ROOT, 'agents', agentId, 'sessions', 'sessions.json');
  const sessions = await readJson<Record<string, SessionMeta>>(filePath);
  if (!sessions) return null;

  let latest: SessionMeta | null = null;
  for (const meta of Object.values(sessions)) {
    if (!latest || (meta.updatedAt ?? 0) > (latest.updatedAt ?? 0)) {
      latest = meta;
    }
  }
  return latest;
}

async function loadLatestCronJobs(): Promise<Record<string, CronJob>> {
  const jobs = await readJson<CronJob[]>(CRON_JOBS_PATH);
  if (!jobs) return {};
  const latestByAgent: Record<string, CronJob> = {};
  for (const job of jobs) {
    if (!job.agentId) continue;
    const prev = latestByAgent[job.agentId];
    const jobTs = job.state?.lastRunAtMs ?? 0;
    const prevTs = prev?.state?.lastRunAtMs ?? 0;
    if (!prev || jobTs > prevTs) {
      latestByAgent[job.agentId] = job;
    }
  }
  return latestByAgent;
}

function inferFromSession(agentId: string, meta: SessionMeta | null): Partial<AgentState> {
  if (!meta) {
    return {
      id: agentId,
      status: 'idle',
      currentTask: 'Background monitoring',
    };
  }

  const now = Date.now();
  const updatedAt = meta.updatedAt ?? 0;
  const ageMs = now - updatedAt;
  const recent = ageMs <= ACTIVE_WINDOW_MS;
  const provider = meta.origin?.provider ?? meta.deliveryContext?.channel ?? 'session';
  const target = meta.lastTo ?? meta.deliveryContext?.to ?? meta.origin?.to ?? '';
  const label = meta.label ?? meta.origin?.label ?? '';

  if (meta.abortedLastRun) {
    return {
      id: agentId,
      status: 'waiting',
      lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
      currentTask: `Blocked: ${label || 'awaiting input after interrupted run'}`,
    };
  }

  if (provider === 'heartbeat' || target === 'heartbeat') {
    return {
      id: agentId,
      status: recent ? 'working' : 'idle',
      lastSeen: new Date(updatedAt).toISOString(),
      currentTask: 'Cron: heartbeat cycle',
    };
  }

  if (label.toLowerCase().startsWith('cron:')) {
    return {
      id: agentId,
      status: recent ? 'working' : 'idle',
      lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
      currentTask: label,
    };
  }

  if (meta.chatType === 'direct' || provider === 'discord' || provider === 'slack' || provider === 'webchat') {
    return {
      id: agentId,
      status: recent ? 'working' : 'idle',
      lastSeen: new Date(updatedAt).toISOString(),
      currentTask: `Conversation: ${provider}`,
    };
  }

  if (provider === 'event' || provider === 'webhook' || target === 'briefings' || target === 'global-investments') {
    return {
      id: agentId,
      status: recent ? 'working' : 'idle',
      lastSeen: new Date(updatedAt).toISOString(),
      currentTask: `Event: ${label || provider}`,
    };
  }

  return {
    id: agentId,
    status: recent ? 'working' : 'idle',
    lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
    currentTask: 'Autonomous background work',
  };
}

function inferFromCron(agentId: string, cronJob: CronJob | undefined): Partial<AgentState> | null {
  if (!cronJob?.state?.lastRunAtMs) return null;
  const ageMs = Date.now() - cronJob.state.lastRunAtMs;
  if (ageMs > RECENT_JOB_WINDOW_MS) return null;

  const isEvent = cronJob.payload?.kind === 'systemEvent';
  const failed = cronJob.state.lastStatus === 'error';
  const destination = cronJob.delivery?.channel ? ` -> ${cronJob.delivery.channel}` : '';
  return {
    id: agentId,
    status: failed ? 'waiting' : 'working',
    lastSeen: new Date(cronJob.state.lastRunAtMs).toISOString(),
    currentTask: `${failed ? 'Blocked' : isEvent ? 'Event' : 'Cron'}: ${cronJob.name || 'scheduled job'}${destination}`,
  };
}

async function buildStates(): Promise<AgentState[]> {
  const cronByAgent = await loadLatestCronJobs();

  return Promise.all(AGENTS.map(async (agent) => {
    const sessionMeta = await loadLatestSession(agent.id);
    const sessionState = inferFromSession(agent.id, sessionMeta);
    const cronState = inferFromCron(agent.id, cronByAgent[agent.id]);

    const preferred = cronState ?? sessionState;

    return {
      id: agent.id,
      status: preferred.status ?? 'idle',
      model: agent.model,
      lastSeen: preferred.lastSeen,
      currentTask: preferred.currentTask,
    } satisfies AgentState;
  }));
}

async function poll() {
  try {
    const { stdout } = await execAsync('/opt/homebrew/bin/openclaw gateway status 2>&1', {
      timeout: 8000,
      env: { ...process.env, PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin' },
    });

    const isHealthy = stdout.includes('RPC probe: ok') || stdout.includes('pid=');

    if (isHealthy) {
      currentStates = await buildStates();
    } else {
      currentStates = AGENTS.map(a => ({
        id: a.id,
        status: 'error' as AgentStatus,
        model: a.model,
        currentTask: 'Gateway unhealthy',
      }));
    }

    notify();
  } catch {
    currentStates = AGENTS.map(a => ({
      id: a.id,
      status: 'offline' as AgentStatus,
      model: a.model,
      currentTask: 'Gateway unreachable',
    }));
    notify();
  }
}

function notify() {
  for (const cb of listeners) {
    try { cb(currentStates); } catch {}
  }
}

let timer: ReturnType<typeof setInterval> | null = null;

export function startPolling() {
  poll();
  timer = setInterval(poll, POLL_INTERVAL);
  console.log(`[poller] Polling OpenClaw gateway every ${POLL_INTERVAL / 1000}s via CLI`);
}

export function stopPolling() {
  if (timer) { clearInterval(timer); timer = null; }
}
