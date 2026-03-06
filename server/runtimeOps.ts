import { execFile } from 'child_process';
import { promisify } from 'util';
import { readFile } from 'fs/promises';
import path from 'path';
import type { AgentDef } from './agents.js';

const execFileAsync = promisify(execFile);
const WORKSPACE_ROOT = path.resolve(process.cwd(), '..');
const INTERCOM_DB_PATH = path.join(WORKSPACE_ROOT, 'data', 'intercom.db');
const A2A_HEALTH_URL = 'http://localhost:18790/a2a/v1/health';
const RECENT_WINDOW_MS = 6 * 60 * 60 * 1000;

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
    const filePath = path.join(WORKSPACE_ROOT, 'agents', agentId, 'sessions', 'sessions.json');
    const raw = await readFile(filePath, 'utf8');
    return JSON.parse(raw) as Record<string, { updatedAt?: number; abortedLastRun?: boolean | null }>;
  } catch {
    return null;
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
