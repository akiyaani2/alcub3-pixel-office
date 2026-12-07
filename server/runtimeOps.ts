import { execFile } from 'child_process';
import { promisify } from 'util';
import { readFile } from 'fs/promises';
import path from 'path';
import { AGENTS, type AgentDef } from './agents.js';

const execFileAsync = promisify(execFile);
const WORKSPACE_ROOT = path.resolve(process.cwd(), '..');
const AGENTS_BASE_DIR = path.resolve(WORKSPACE_ROOT, 'agents');
const INTERCOM_DB_PATH = path.join(WORKSPACE_ROOT, 'data', 'intercom.db');
const A2A_HEALTH_URL = 'http://localhost:18790/a2a/v1/health';
const RECENT_WINDOW_MS = 6 * 60 * 60 * 1000;
const AGENT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const ALLOWED_AGENT_IDS = new Set(AGENTS.map((a) => a.id));

export function isValidAgentId(agentId: string): boolean {
  return typeof agentId === 'string' && AGENT_ID_RE.test(agentId) && ALLOWED_AGENT_IDS.has(agentId);
}

export function resolveSafeAgentPath(agentId: string, ...segments: string[]): string {
  if (!isValidAgentId(agentId)) {
    throw new Error(`Invalid agentId: ${agentId}`);
  }
  const agentRoot = path.resolve(AGENTS_BASE_DIR, agentId);
  if (!agentRoot.startsWith(AGENTS_BASE_DIR + path.sep)) {
    throw new Error('Path traversal rejected');
  }
  const resolved = path.resolve(agentRoot, ...segments);
  if (resolved !== agentRoot && !resolved.startsWith(agentRoot + path.sep)) {
    throw new Error('Path traversal rejected');
  }
  return resolved;
}

export function resolveSafeSessionFile(agentId: string, sessionFile: string): string | null {
  if (!isValidAgentId(agentId) || typeof sessionFile !== 'string' || !sessionFile.trim()) {
    return null;
  }
  const sessionsDir = resolveSafeAgentPath(agentId, 'sessions');
  const resolved = path.resolve(sessionsDir, sessionFile);
  if (!resolved.startsWith(sessionsDir + path.sep)) {
    return null;
  }
  return resolved;
}

export interface AgentOpsMetrics {
  pendingInboxCount: number;
  recentSubagentCount: number;
  recentSubagentFailedCount: number;
  recentTimeoutCount: number;
}

export interface IntercomHistoryItem {
  id: number;
  threadId: string;
  fromAgent: string;
  toAgent: string;
  status: string;
  msgType: string;
  createdAt: string;
  subject: string;
  summary: string;
  body: string;
}

export interface OpsSnapshot {
  generatedAt: string;
  a2a: {
    available: boolean;
    agentsRegistered: number;
    tasksTotal: number;
  };
  byAgent: Record<string, AgentOpsMetrics>;
}

export interface SessionTranscriptItem {
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface AgentSessionMirror {
  sessionKey: string;
  provider: string;
  surface: string;
  chatType: string;
  label: string;
  updatedAt?: string;
  sessionFile?: string | null;
  transcript: SessionTranscriptItem[];
}

export interface LiveSessionSnapshot {
  agentId: string;
  sessionKey: string;
  provider: string;
  chatType: string;
  updatedAt?: string;
  label: string;
  text: string;
  role: 'assistant' | 'user' | 'none';
  isLive: boolean;
}

async function loadPendingInboxCounts(): Promise<Record<string, number>> {
  try {
    const script = `
import json, sqlite3
conn = sqlite3.connect(${JSON.stringify(INTERCOM_DB_PATH)})
conn.row_factory = sqlite3.Row
rows = conn.execute("SELECT to_agent, COUNT(*) c FROM messages WHERE status='pending' GROUP BY to_agent").fetchall()
print(json.dumps({row["to_agent"]: row["c"] for row in rows}))
`;
    const { stdout } = await execFileAsync('python3', ['-c', script], { timeout: 4000 });
    return JSON.parse(stdout || '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

async function readSessions(agentId: string): Promise<Record<string, { updatedAt?: number; abortedLastRun?: boolean | null }> | null> {
  try {
    const filePath = resolveSafeAgentPath(agentId, 'sessions', 'sessions.json');
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw) as Record<string, { updatedAt?: number; abortedLastRun?: boolean | null }>;
  } catch {
    return null;
  }
}

interface StoredSessionMeta {
  updatedAt?: number;
  chatType?: string;
  label?: string | null;
  lastTo?: string | null;
  sessionFile?: string | null;
  origin?: { provider?: string; label?: string; from?: string; to?: string; surface?: string; chatType?: string; accountId?: string } | null;
  deliveryContext?: { channel?: string; to?: string; accountId?: string } | null;
}

async function readSessionIndex(agentId: string): Promise<Record<string, StoredSessionMeta>> {
  try {
    const filePath = resolveSafeAgentPath(agentId, 'sessions', 'sessions.json');
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw) as Record<string, StoredSessionMeta>;
  } catch {
    return {};
  }
}

function isRelevantSession(meta: StoredSessionMeta, key: string): boolean {
  const provider = meta.origin?.provider ?? meta.deliveryContext?.channel ?? '';
  const target = meta.lastTo ?? meta.deliveryContext?.to ?? meta.origin?.to ?? '';
  const label = (meta.label ?? meta.origin?.label ?? '').toLowerCase();
  const lowerKey = key.toLowerCase();
  if (provider === 'heartbeat' || target === 'heartbeat') return false;
  if (label.startsWith('cron: wake-')) return false;
  if (lowerKey.includes(':cron:')) return false;
  return Boolean(meta.sessionFile);
}

function extractTextBlocks(content: unknown): string[] {
  if (!Array.isArray(content)) return [];
  const blocks: string[] = [];
  for (const block of content as Array<Record<string, unknown>>) {
    if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
      blocks.push(block.text.trim());
    }
  }
  return blocks;
}

async function readTranscriptFromJsonl(sessionFile: string, limit = 24): Promise<SessionTranscriptItem[]> {
  try {
    const raw = await readFile(sessionFile, 'utf8');
    const lines = raw.split('\n').filter(Boolean);
    const transcript: SessionTranscriptItem[] = [];
    for (const line of lines) {
      let record: any;
      try {
        record = JSON.parse(line);
      } catch {
        continue;
      }
      if (record?.type !== 'message' || !record.message) continue;
      const role = record.message.role;
      if (role !== 'user' && role !== 'assistant') continue;
      const texts = extractTextBlocks(record.message.content);
      if (texts.length === 0) continue;
      transcript.push({
        role,
        text: texts.join('\n\n'),
        timestamp: record.timestamp ?? record.message.timestamp ?? new Date().toISOString(),
      });
    }
    return transcript.slice(-limit);
  } catch {
    return [];
  }
}

async function latestLiveMessage(sessionFile: string): Promise<Pick<LiveSessionSnapshot, 'text' | 'role'>> {
  try {
    const raw = await readFile(sessionFile, 'utf8');
    const lines = raw.split('\n').filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      let record: any;
      try {
        record = JSON.parse(lines[i]);
      } catch {
        continue;
      }
      if (record?.type !== 'message' || !record.message) continue;
      const role = record.message.role;
      if (role !== 'user' && role !== 'assistant') continue;
      const texts = extractTextBlocks(record.message.content);
      if (texts.length === 0) continue;
      return { text: texts.join('\n\n'), role };
    }
    return { text: '', role: 'none' };
  } catch {
    return { text: '', role: 'none' };
  }
}

async function loadA2AHealth(): Promise<OpsSnapshot['a2a']> {
  try {
    const response = await fetch(A2A_HEALTH_URL);
    if (!response.ok) throw new Error(`A2A health ${response.status}`);
    const payload = await response.json() as { agents_registered?: number; tasks_total?: number; status?: string };
    return {
      available: payload.status === 'ok',
      agentsRegistered: payload.agents_registered ?? 0,
      tasksTotal: payload.tasks_total ?? 0,
    };
  } catch {
    return {
      available: false,
      agentsRegistered: 0,
      tasksTotal: 0,
    };
  }
}

export async function getOpsSnapshot(agentDefs: AgentDef[]): Promise<OpsSnapshot> {
  const [pendingInbox, a2a] = await Promise.all([
    loadPendingInboxCounts(),
    loadA2AHealth(),
  ]);

  const byAgent: Record<string, AgentOpsMetrics> = {};
  const now = Date.now();

  for (const agent of agentDefs) {
    const sessions = await readSessions(agent.id);
    const entries = sessions ? Object.entries(sessions) : [];
    byAgent[agent.id] = {
      pendingInboxCount: pendingInbox[agent.id] ?? 0,
      recentSubagentCount: entries.filter(([key, meta]) => key.includes(':subagent:') && Boolean(meta?.updatedAt) && now - (meta?.updatedAt ?? 0) <= RECENT_WINDOW_MS).length,
      recentSubagentFailedCount: entries.filter(([key, meta]) => key.includes(':subagent:') && Boolean(meta?.abortedLastRun) && Boolean(meta?.updatedAt) && now - (meta?.updatedAt ?? 0) <= RECENT_WINDOW_MS).length,
      recentTimeoutCount: entries.filter(([, meta]) => Boolean(meta?.abortedLastRun) && Boolean(meta?.updatedAt) && now - (meta?.updatedAt ?? 0) <= RECENT_WINDOW_MS).length,
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    a2a,
    byAgent,
  };
}

export async function sendIntercomMessage(toAgent: string, subject: string, summary: string, body = '', priority = 'normal'): Promise<{ id: number }> {
  if (!isValidAgentId(toAgent)) {
    throw new Error(`Invalid target agent: ${toAgent}`);
  }
  const script = `
import json, sys
sys.path.insert(0, ${JSON.stringify(WORKSPACE_ROOT)})
from scripts.intercom import Intercom
ic = Intercom()
msg_id = ic.send("chairman", ${JSON.stringify(toAgent)}, "request", {
  "subject": ${JSON.stringify(subject)},
  "summary": ${JSON.stringify(summary)},
  "body": ${JSON.stringify(body)},
  "priority": ${JSON.stringify(priority)}
})
print(json.dumps({"id": msg_id}))
`;
  const { stdout } = await execFileAsync('python3', ['-c', script], { timeout: 10000 });
  const lines = stdout.trim().split('\n');
  return JSON.parse(lines[lines.length - 1] || '{}') as { id: number };
}

export async function sendA2ATask(toAgent: string, taskDescription: string, context = '', priority = 'normal'): Promise<{ task_id: string; status: string }> {
  if (!isValidAgentId(toAgent)) {
    throw new Error(`Invalid target agent: ${toAgent}`);
  }
  const response = await fetch('http://localhost:18790/a2a/v1/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from_agent: 'chairman',
      to_agent: toAgent,
      task_description: taskDescription,
      context,
      priority,
    }),
  });
  if (!response.ok) {
    throw new Error(`A2A request failed: ${response.status}`);
  }
  return await response.json() as { task_id: string; status: string };
}

export async function getIntercomHistory(agentId: string, limit = 12): Promise<IntercomHistoryItem[]> {
  if (!isValidAgentId(agentId)) {
    return [];
  }
  try {
    const script = `
import json, sqlite3
conn = sqlite3.connect(${JSON.stringify(INTERCOM_DB_PATH)})
conn.row_factory = sqlite3.Row
rows = conn.execute(
  "SELECT id, thread_id, from_agent, to_agent, status, msg_type, created_at, payload FROM messages WHERE from_agent=? OR to_agent=? ORDER BY id DESC LIMIT ?",
  (${JSON.stringify(agentId)}, ${JSON.stringify(agentId)}, ${Math.max(1, limit)})
).fetchall()
items = []
for row in rows:
  payload = json.loads(row["payload"]) if row["payload"] else {}
  items.append({
    "id": row["id"],
    "threadId": row["thread_id"],
    "fromAgent": row["from_agent"],
    "toAgent": row["to_agent"],
    "status": row["status"],
    "msgType": row["msg_type"],
    "createdAt": row["created_at"],
    "subject": payload.get("subject", ""),
    "summary": payload.get("summary", ""),
    "body": payload.get("body", ""),
  })
print(json.dumps(items))
`;
    const { stdout } = await execFileAsync('python3', ['-c', script], { timeout: 5000 });
    return JSON.parse(stdout || '[]') as IntercomHistoryItem[];
  } catch {
    return [];
  }
}

export async function getAgentSessionMirrors(agentId: string, limit = 3): Promise<AgentSessionMirror[]> {
  if (!isValidAgentId(agentId)) {
    return [];
  }
  const sessions = await readSessionIndex(agentId);
  const candidates = Object.entries(sessions)
    .filter(([key, meta]) => isRelevantSession(meta, key))
    .sort((left, right) => (right[1].updatedAt ?? 0) - (left[1].updatedAt ?? 0))
    .slice(0, limit);

  const mirrors: AgentSessionMirror[] = [];
  for (const [sessionKey, meta] of candidates) {
    const safeFile = meta.sessionFile ? resolveSafeSessionFile(agentId, meta.sessionFile) : null;
    const transcript = safeFile ? await readTranscriptFromJsonl(safeFile, 30) : [];
    mirrors.push({
      sessionKey,
      provider: meta.origin?.provider ?? meta.deliveryContext?.channel ?? 'session',
      surface: meta.origin?.surface ?? meta.deliveryContext?.channel ?? 'session',
      chatType: meta.chatType ?? meta.origin?.chatType ?? 'direct',
      label: meta.label ?? meta.origin?.label ?? sessionKey,
      updatedAt: meta.updatedAt ? new Date(meta.updatedAt).toISOString() : undefined,
      sessionFile: safeFile,
      transcript,
    });
  }

  return mirrors;
}

export async function getLiveSessionSnapshot(agentId: string): Promise<LiveSessionSnapshot | null> {
  if (!isValidAgentId(agentId)) {
    return null;
  }
  const sessions = await readSessionIndex(agentId);
  const candidate = Object.entries(sessions)
    .filter(([key, meta]) => isRelevantSession(meta, key))
    .sort((left, right) => (right[1].updatedAt ?? 0) - (left[1].updatedAt ?? 0))[0];

  if (!candidate) return null;

  const [sessionKey, meta] = candidate;
  if (!meta.sessionFile) return null;
  const safeFile = resolveSafeSessionFile(agentId, meta.sessionFile);
  if (!safeFile) return null;
  const latest = await latestLiveMessage(safeFile);
  const updatedAt = meta.updatedAt ? new Date(meta.updatedAt).toISOString() : undefined;
  return {
    agentId,
    sessionKey,
    provider: meta.origin?.provider ?? meta.deliveryContext?.channel ?? 'session',
    chatType: meta.chatType ?? meta.origin?.chatType ?? 'direct',
    updatedAt,
    label: meta.label ?? meta.origin?.label ?? sessionKey,
    text: latest.text,
    role: latest.role,
    isLive: Boolean(meta.updatedAt && Date.now() - meta.updatedAt <= 5 * 60 * 1000),
  };
}
