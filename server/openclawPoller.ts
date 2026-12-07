// Polls OpenClaw gateway status via CLI for agent health
import { exec } from 'child_process';
import { promisify } from 'util';
import { readFile } from 'fs/promises';
import path from 'path';
import type { AgentDef, AgentModeHint, AgentState, AgentStatus, SupportAgentActivity } from './agents.js';
import { AGENTS } from './agents.js';
import { resolveSafeAgentPath } from './runtimeOps.js';

const execAsync = promisify(exec);
const POLL_INTERVAL = 5000;
const WORKSPACE_ROOT = path.resolve(process.cwd(), '..');
const CRON_JOBS_PATH = path.join(process.env.HOME || '', '.openclaw', 'cron', 'jobs.json');
const ACTIVE_WINDOW_MS = 20 * 60 * 1000;
const RECENT_JOB_WINDOW_MS = 12 * 60 * 1000;
const SUPPORTING_WORKSTREAM_WINDOW_MS = 90 * 60 * 1000;
const CONVERSATION_PRIORITY_BOOST_MS = 60 * 1000;
const ACRONYMS = new Set(['ai', 'api', 'bq', 'ci', 'cicd', 'cto', 'dm', 'eod', 'etl', 'gcs', 'gm', 'gpu', 'iam', 'ml', 'mvp', 'noc', 'ops', 'pnl', 'pr', 'qa', 'q1', 'q2', 'q3', 'q4', 'r&d', 'sdlc', 'sqlite', 'sre', 'svm', 'tpm', 'ui', 'ux']);
const ROLE_PREFIXES = new Set(['vp', 'cvp', 'svp', 'director', 'manager']);

export type StateCallback = (states: AgentState[]) => void;

interface SessionMeta {
  updatedAt?: number;
  chatType?: string;
  label?: string | null;
  abortedLastRun?: boolean | null;
  lastTo?: string | null;
  sessionFile?: string;
  deliveryContext?: { channel?: string; to?: string; accountId?: string } | null;
  origin?: { provider?: string; label?: string; from?: string; to?: string; surface?: string; chatType?: string; accountId?: string } | null;
}

interface LoadedSession {
  key: string;
  meta: SessionMeta;
}

interface CronJob {
  agentId?: string;
  name?: string;
  payload?: { kind?: string };
  state?: { lastRunAtMs?: number; lastStatus?: string };
  delivery?: { mode?: string; channel?: string; to?: string };
}

interface DerivedActivity {
  status: AgentStatus;
  modeHint: AgentModeHint;
  currentTask: string;
  updatedAt: number;
  lastSeen?: string;
}

interface WorkstreamActivity {
  label: string;
  kind: Extract<AgentModeHint, 'cron' | 'event' | 'blocked'>;
  updatedAt: number;
  owner?: string;
}

let currentStates: AgentState[] = AGENTS.map((a) => ({
  id: a.id,
  status: 'idle' as AgentStatus,
  model: a.model,
  modeHint: 'idle' as AgentModeHint,
}));

let listeners: StateCallback[] = [];

export function getStates(): AgentState[] {
  return currentStates;
}

export function onStateChange(cb: StateCallback): () => void {
  listeners.push(cb);
  return () => {
    listeners = listeners.filter((l) => l !== cb);
  };
}

async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function sessionPriority(now: number, key: string, meta: SessionMeta): number {
  const updatedAt = meta.updatedAt ?? 0;
  const recent = now - updatedAt <= ACTIVE_WINDOW_MS;
  const provider = meta.origin?.provider ?? meta.deliveryContext?.channel ?? 'session';
  const target = meta.lastTo ?? meta.deliveryContext?.to ?? meta.origin?.to ?? '';
  const label = meta.label ?? meta.origin?.label ?? '';
  const keyLower = key.toLowerCase();

  if (meta.abortedLastRun) return recent ? 60 : 6;
  if (keyLower.includes(':direct:') || (meta.chatType === 'direct' && target !== 'heartbeat')) return recent ? 50 : 5;
  if (meta.chatType === 'channel' || provider === 'discord' || provider === 'slack' || provider === 'webchat') return recent ? 40 : 4;
  if ((label || '').toLowerCase().startsWith('cron:')) return recent ? 30 : 3;
  if (provider === 'heartbeat' || target === 'heartbeat') return recent ? 10 : 1;
  return recent ? 20 : 2;
}

async function loadSessions(agentId: string): Promise<LoadedSession[]> {
  let filePath: string;
  try {
    filePath = resolveSafeAgentPath(agentId, 'sessions', 'sessions.json');
  } catch {
    return [];
  }
  const sessions = await readJson<Record<string, SessionMeta>>(filePath);
  if (!sessions) return [];

  const now = Date.now();
  return Object.entries(sessions)
    .map(([key, meta]) => ({ key, meta }))
    .sort((left, right) => {
      const leftScore = sessionPriority(now, left.key, left.meta);
      const rightScore = sessionPriority(now, right.key, right.meta);
      if (leftScore !== rightScore) return rightScore - leftScore;
      return (right.meta.updatedAt ?? 0) - (left.meta.updatedAt ?? 0);
    });
}

async function loadRecentCronJobs(): Promise<Record<string, CronJob[]>> {
  const jobs = await readJson<CronJob[]>(CRON_JOBS_PATH);
  if (!jobs) return {};

  const grouped: Record<string, CronJob[]> = {};
  const now = Date.now();

  for (const job of jobs) {
    const agentId = job.agentId;
    const lastRunAtMs = job.state?.lastRunAtMs ?? 0;
    if (!agentId || !lastRunAtMs) continue;
    if (now - lastRunAtMs > RECENT_JOB_WINDOW_MS) continue;
    if (!grouped[agentId]) grouped[agentId] = [];
    grouped[agentId].push(job);
  }

  Object.values(grouped).forEach((agentJobs) => {
    agentJobs.sort((left, right) => (right.state?.lastRunAtMs ?? 0) - (left.state?.lastRunAtMs ?? 0));
  });

  return grouped;
}

function toTitleCase(token: string): string {
  const normalized = token.trim();
  if (!normalized) return '';
  const lowered = normalized.toLowerCase();
  if (ACRONYMS.has(lowered)) return lowered.toUpperCase();
  if (/^\d+[a-z]$/i.test(lowered)) return lowered.toUpperCase();
  return lowered.charAt(0).toUpperCase() + lowered.slice(1);
}

function humanizeWords(raw: string): string {
  return raw
    .replace(/[_:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => toTitleCase(part))
    .join(' ')
    .trim();
}

function normalizeTaskLabel(raw: string): string {
  return humanizeWords(raw)
    .replace(/\bBq\b/g, 'BQ')
    .replace(/\bAi\b/g, 'AI')
    .replace(/\bCi\b/g, 'CI')
    .replace(/\bCicd\b/g, 'CI/CD')
    .replace(/\bEtl\b/g, 'ETL')
    .replace(/\bGm\b/g, 'GM')
    .replace(/\bPnl\b/g, 'PnL')
    .replace(/\bPr\b/g, 'PR')
    .replace(/\bSqlite\b/g, 'SQLite')
    .replace(/\bSQLITE\b/g, 'SQLite')
    .replace(/\bSre\b/g, 'SRE')
    .replace(/\bTpm\b/g, 'TPM');
}

function shortLeaderName(name: string): string {
  if (name === 'F.R.I.D.A.Y.') return name;
  const parts = name.split(' ').filter(Boolean);
  if (parts.length === 0) return name;
  if (/^(dr|mr|mrs|ms)$/i.test(parts[0].replace(/\./g, '')) && parts[1]) return parts[1];
  return parts[0];
}

function isIgnorableCronJob(job: CronJob): boolean {
  const name = (job.name ?? '').toLowerCase();
  if (!name) return true;
  if (name.startsWith('wake-')) return true;
  if (name.includes('duplicate-disabled')) return true;
  return false;
}

function getAliasDisplayName(agent: AgentDef, alias: string): string | null {
  const normalized = alias.toLowerCase();
  if (!normalized) return null;
  if (normalized === agent.id) return shortLeaderName(agent.name);
  const local = agent.teamAliases?.[normalized];
  if (local) return local;
  const leader = AGENTS.find((candidate) => candidate.id === normalized);
  return leader ? shortLeaderName(leader.name) : null;
}

function describeWorkstream(agent: AgentDef, jobName: string): { label: string; owner?: string } {
  const normalized = jobName.replace(/_/g, '-').replace(/^cron:/i, '').trim();
  const parts = normalized.split('-').filter(Boolean);
  if (parts.length === 0) return { label: 'Scheduled Work' };

  let remaining = [...parts];
  const directOwner = getAliasDisplayName(agent, remaining[0]);
  if (directOwner && remaining.length > 1) {
    if (directOwner === shortLeaderName(agent.name)) {
      remaining = remaining.slice(1);
      if (ROLE_PREFIXES.has((remaining[0] ?? '').toLowerCase())) {
        remaining = remaining.slice(1);
      }
      return { label: normalizeTaskLabel(remaining.join(' ')) };
    }
    return { owner: directOwner, label: normalizeTaskLabel(remaining.slice(1).join(' ')) };
  }

  if (remaining[0].toLowerCase() === agent.id && remaining.length > 1) {
    remaining = remaining.slice(1);
  }

  if (ROLE_PREFIXES.has((remaining[0] ?? '').toLowerCase()) && remaining.length > 1) {
    const roleOwner = getAliasDisplayName(agent, remaining[1]);
    if (roleOwner) {
      return { owner: roleOwner, label: normalizeTaskLabel(remaining.slice(2).join(' ')) };
    }
    remaining = remaining.slice(1);
  }

  return { label: normalizeTaskLabel(remaining.join(' ')) };
}

function buildWorkstreamLabel(agent: AgentDef, jobName: string): string {
  const descriptor = describeWorkstream(agent, jobName);
  return descriptor.owner ? `${descriptor.owner} · ${descriptor.label}` : descriptor.label;
}

function inferWorkstreamKind(job: CronJob): Extract<AgentModeHint, 'cron' | 'event' | 'blocked'> {
  const name = (job.name ?? '').toLowerCase();
  if (job.state?.lastStatus === 'error') return 'blocked';
  if (job.payload?.kind === 'systemEvent') return 'event';
  if (/(alert|trigger|incident|listener|risk|signal|feed|watch|breach)/.test(name)) return 'event';
  return 'cron';
}

function inferSupportingAgentFromLabel(agent: AgentDef, label: string): { owner?: string; task: string } {
  const supportNames = [
    ...(agent.teamMembers ?? []),
    ...Object.values(agent.teamAliases ?? {}),
  ].filter((value, index, list) => value && list.indexOf(value) === index);

  for (const supportName of supportNames) {
    if (label.startsWith(`${supportName} · `)) {
      return { owner: supportName, task: label.slice(`${supportName} · `.length).trim() };
    }
    if (label.startsWith(`${supportName} `)) {
      return { owner: supportName, task: label.slice(`${supportName} `.length).trim() };
    }
  }

  return { task: label };
}

function deriveCronActivities(agent: AgentDef, jobs: CronJob[]): WorkstreamActivity[] {
  const seen = new Set<string>();
  const activities: WorkstreamActivity[] = [];

  for (const job of jobs) {
    if (isIgnorableCronJob(job)) continue;
    const descriptor = describeWorkstream(agent, job.name || 'scheduled-job');
    const label = descriptor.owner ? `${descriptor.owner} · ${descriptor.label}` : descriptor.label;
    const dedupeKey = `${inferWorkstreamKind(job)}:${label}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    activities.push({
      label,
      kind: inferWorkstreamKind(job),
      updatedAt: job.state?.lastRunAtMs ?? 0,
      owner: descriptor.owner,
    });
    if (activities.length >= 4) break;
  }

  return activities;
}

function deriveSessionWorkstreams(agent: AgentDef, sessions: LoadedSession[]): WorkstreamActivity[] {
  const seen = new Set<string>();
  const activities: WorkstreamActivity[] = [];
  const now = Date.now();

  for (const session of sessions) {
    const updatedAt = session.meta.updatedAt ?? 0;
    if (!updatedAt || now - updatedAt > SUPPORTING_WORKSTREAM_WINDOW_MS) continue;

    const label = session.meta.label ?? session.meta.origin?.label ?? '';
    if ((label || '').toLowerCase().startsWith('cron:')) {
      const pretty = buildWorkstreamLabel(agent, label.replace(/^cron:/i, ''));
      if (!pretty || seen.has(pretty)) continue;
      seen.add(pretty);
      activities.push({ label: pretty, kind: 'cron', updatedAt, owner: describeWorkstream(agent, label.replace(/^cron:/i, '')).owner });
      continue;
    }

    if (session.key.includes(':subagent:')) {
      const provider = session.meta.origin?.provider ?? session.meta.deliveryContext?.channel ?? '';
      if (!provider || provider === 'discord' || provider === 'webchat' || provider === 'heartbeat') continue;
      const task = provider && provider !== 'webchat' ? `${normalizeTaskLabel(provider)} subagent turn` : 'Subagent turn';
      if (seen.has(task)) continue;
      seen.add(task);
      activities.push({ label: task, kind: 'event', updatedAt });
    }

    if (activities.length >= 4) break;
  }

  return activities;
}

function deriveSessionActivity(agent: AgentDef, loaded: LoadedSession | null): DerivedActivity {
  if (!loaded) {
    return {
      status: 'idle',
      modeHint: 'idle',
      currentTask: 'Standing by on assigned floor',
      updatedAt: 0,
    };
  }

  const { key, meta } = loaded;
  const updatedAt = meta.updatedAt ?? 0;
  const recent = Date.now() - updatedAt <= ACTIVE_WINDOW_MS;
  const provider = meta.origin?.provider ?? meta.deliveryContext?.channel ?? 'session';
  const target = meta.lastTo ?? meta.deliveryContext?.to ?? meta.origin?.to ?? '';
  const label = meta.label ?? meta.origin?.label ?? '';
  const keyLower = key.toLowerCase();
  const descriptor = `${key} ${label} ${meta.origin?.from ?? ''} ${meta.origin?.to ?? ''}`.toLowerCase();

  if (meta.abortedLastRun) {
    return {
      status: 'waiting',
      modeHint: 'blocked',
      currentTask: label ? `Awaiting retry · ${normalizeTaskLabel(label)}` : 'Awaiting retry after interrupted run',
      updatedAt,
      lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
    };
  }

  if (provider === 'heartbeat' || target === 'heartbeat') {
    return {
      status: recent ? 'idle' : 'idle',
      modeHint: 'idle',
      currentTask: 'Heartbeat / monitoring loop',
      updatedAt,
      lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
    };
  }

  const isDirectConversation = keyLower.includes(':direct:') || (meta.chatType === 'direct' && target !== 'heartbeat');
  if (isDirectConversation) {
    const withChairman = /shadowstarrk|chairman|1475480273897652336/.test(descriptor);
    return {
      status: recent ? 'working' : 'idle',
      modeHint: 'conversation',
      currentTask: withChairman ? 'Direct with Chairman' : `Direct conversation${provider ? ` · ${provider}` : ''}`,
      updatedAt,
      lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
    };
  }

  if (meta.chatType === 'channel' || provider === 'discord' || provider === 'slack' || provider === 'webchat') {
    return {
      status: recent ? 'working' : 'idle',
      modeHint: 'conversation',
      currentTask: label ? `Channel response · ${normalizeTaskLabel(label)}` : 'Channel response',
      updatedAt,
      lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
    };
  }

  if ((label || '').toLowerCase().startsWith('cron:')) {
    return {
      status: recent ? 'working' : 'idle',
      modeHint: 'cron',
      currentTask: buildWorkstreamLabel(agent, (label || '').replace(/^cron:/i, '')),
      updatedAt,
      lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
    };
  }

  if (provider === 'event' || provider === 'webhook' || /(alert|trigger|signal|risk|incident)/.test(descriptor)) {
    return {
      status: recent ? 'working' : 'idle',
      modeHint: 'event',
      currentTask: label ? normalizeTaskLabel(label) : 'Event response',
      updatedAt,
      lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
    };
  }

  return {
    status: recent ? 'working' : 'idle',
    modeHint: recent ? 'background' : 'idle',
    currentTask: recent ? 'Autonomous background work' : 'Standing by on assigned floor',
    updatedAt,
    lastSeen: updatedAt ? new Date(updatedAt).toISOString() : undefined,
  };
}

function buildSupportingAgents(agent: AgentDef, activities: WorkstreamActivity[]): SupportAgentActivity[] {
  const byName = new Map<string, SupportAgentActivity>();
  for (const activity of activities) {
    const derived = activity.owner
      ? { owner: activity.owner, task: activity.label.replace(new RegExp(`^${activity.owner}\\s*·\\s*`), '') }
      : inferSupportingAgentFromLabel(agent, activity.label);
    if (!derived.owner) continue;
    if (byName.has(derived.owner)) continue;
    byName.set(derived.owner, {
      name: derived.owner,
      task: derived.task,
      kind: activity.kind,
    });
  }
  return Array.from(byName.values()).slice(0, 4);
}

function buildState(agent: AgentDef, sessionActivity: DerivedActivity, cronActivities: WorkstreamActivity[]): AgentState {
  const latestWorkstream = cronActivities[0];
  const directConversation = sessionActivity.modeHint === 'conversation' && sessionActivity.status === 'working';
  const sessionActive = sessionActivity.status === 'working' || sessionActivity.status === 'waiting';
  const sessionIsMeaningful = sessionActivity.modeHint !== 'idle';

  let primary = sessionActivity;
  if (latestWorkstream) {
    const cronAsState: DerivedActivity = {
      status: latestWorkstream.kind === 'blocked' ? 'waiting' : 'working',
      modeHint: latestWorkstream.kind,
      currentTask: latestWorkstream.label,
      updatedAt: latestWorkstream.updatedAt,
      lastSeen: new Date(latestWorkstream.updatedAt).toISOString(),
    };

    if (!sessionIsMeaningful || !sessionActive) {
      primary = cronAsState;
    } else if (directConversation) {
      primary = sessionActivity;
    } else if (sessionActivity.modeHint === 'blocked' && sessionActivity.updatedAt >= cronAsState.updatedAt) {
      primary = sessionActivity;
    } else if (cronAsState.updatedAt > sessionActivity.updatedAt + CONVERSATION_PRIORITY_BOOST_MS) {
      primary = cronAsState;
    }
  }

  const activeWorkstreams = cronActivities.map((workstream) => workstream.label);
  const collapsedSummary = directConversation && activeWorkstreams.length > 0
    ? `${sessionActivity.currentTask} · ${activeWorkstreams.length} active workstream${activeWorkstreams.length === 1 ? '' : 's'}`
    : primary.currentTask;
  const supportingAgents = buildSupportingAgents(agent, cronActivities);

  return {
    id: agent.id,
    status: primary.status,
    model: agent.model,
    lastSeen: primary.lastSeen,
    currentTask: collapsedSummary,
    modeHint: primary.modeHint,
    activeWorkstreams,
    supportingAgents,
  };
}

async function buildStates(): Promise<AgentState[]> {
  const cronByAgent = await loadRecentCronJobs();

  return Promise.all(
    AGENTS.map(async (agent) => {
      const sessions = await loadSessions(agent.id);
      const sessionActivity = deriveSessionActivity(agent, sessions[0] ?? null);
      const cronActivities = deriveCronActivities(agent, cronByAgent[agent.id] ?? []);
      const sessionWorkstreams = deriveSessionWorkstreams(agent, sessions);
      const merged = [...sessionWorkstreams, ...cronActivities]
        .sort((left, right) => right.updatedAt - left.updatedAt)
        .filter((activity, index, list) => list.findIndex((candidate) => candidate.label === activity.label) === index)
        .slice(0, 4);
      return buildState(agent, sessionActivity, merged);
    }),
  );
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
      currentStates = AGENTS.map((a) => ({
        id: a.id,
        status: 'error' as AgentStatus,
        model: a.model,
        modeHint: 'blocked' as AgentModeHint,
        currentTask: 'Gateway unhealthy',
      }));
    }

    notify();
  } catch {
    currentStates = AGENTS.map((a) => ({
      id: a.id,
      status: 'offline' as AgentStatus,
      model: a.model,
      modeHint: 'blocked' as AgentModeHint,
      currentTask: 'Gateway unreachable',
    }));
    notify();
  }
}

function notify() {
  for (const cb of listeners) {
    try {
      cb(currentStates);
    } catch {
      // Ignore listener failures.
    }
  }
}

let timer: ReturnType<typeof setInterval> | null = null;

export function startPolling() {
  poll();
  timer = setInterval(poll, POLL_INTERVAL);
  console.log(`[poller] Polling OpenClaw gateway every ${POLL_INTERVAL / 1000}s via CLI`);
}

export function stopPolling() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
