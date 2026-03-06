import { useEffect, useMemo, useState } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import type { WorkMode } from '../hq/types.js'
import type { IntercomHistoryItem } from '../hooks/useExtensionMessages.js'
import { pickFocusAgentId } from './focusAgent.js'

interface SessionTranscriptItem {
  role: 'user' | 'assistant'
  text: string
  timestamp: string
}

interface AgentSessionMirror {
  sessionKey: string
  provider: string
  surface: string
  chatType: string
  label: string
  updatedAt?: string
  sessionFile?: string | null
  transcript: SessionTranscriptItem[]
}

interface LiveSessionSnapshot {
  agentId: string
  sessionKey: string
  provider: string
  chatType: string
  updatedAt?: string
  label: string
  text: string
  role: 'assistant' | 'user' | 'none'
  isLive: boolean
}

interface AgentInfo {
  name: string
  title: string
  division: string
  task?: string
  status: string
  mode: WorkMode
  activeWorkstreams?: string[]
  supportingAgents?: Array<{ name: string; task: string; kind: 'cron' | 'event' | 'blocked' }>
  pendingInboxCount?: number
  recentSubagentCount?: number
  recentSubagentFailedCount?: number
  recentTimeoutCount?: number
  teamMembers?: string[]
}

interface AgentCommandConsoleProps {
  officeState: OfficeState
  agentInfo: Record<number, AgentInfo>
  visibleAgents: number[]
  collapsed?: boolean
  onToggleCollapse?: () => void
  onHide?: () => void
}

export function AgentCommandConsole({
  officeState,
  agentInfo,
  visibleAgents,
  collapsed = false,
  onToggleCollapse,
  onHide,
}: AgentCommandConsoleProps) {
  const focusId = pickFocusAgentId(officeState, agentInfo, visibleAgents)
  const focusInfo = focusId ? agentInfo[focusId] : null

  const [mode, setMode] = useState<'intercom' | 'a2a' | 'history' | 'thread' | 'live'>('intercom')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [result, setResult] = useState<string>('')
  const [sending, setSending] = useState(false)
  const [history, setHistory] = useState<IntercomHistoryItem[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [threadSessions, setThreadSessions] = useState<AgentSessionMirror[]>([])
  const [threadLoading, setThreadLoading] = useState(false)
  const [liveSnapshot, setLiveSnapshot] = useState<LiveSessionSnapshot | null>(null)
  const [liveLoading, setLiveLoading] = useState(false)

  const agentSlug = useMemo(() => {
    if (!focusInfo) return ''
    return focusInfo.name
      .replace(/^Dr\.\s+/i, '')
      .replace(/F\.R\.I\.D\.A\.Y\./g, 'friday')
      .split(' ')[0]
      .toLowerCase()
  }, [focusInfo])

  useEffect(() => {
    if (!agentSlug) {
      setHistory([])
      return
    }
    let cancelled = false
    const loadHistory = async () => {
      setHistoryLoading(true)
      try {
        const response = await fetch(`/api/intercom/history?agent=${encodeURIComponent(agentSlug)}&limit=10`)
        const payload = await response.json()
        if (!cancelled) {
          setHistory(Array.isArray(payload.history) ? payload.history : [])
        }
      } catch {
        if (!cancelled) setHistory([])
      } finally {
        if (!cancelled) setHistoryLoading(false)
      }
    }
    loadHistory()
    return () => {
      cancelled = true
    }
  }, [agentSlug, result])

  useEffect(() => {
    if (!agentSlug) {
      setThreadSessions([])
      return
    }
    let cancelled = false
    const loadThreads = async () => {
      setThreadLoading(true)
      try {
        const response = await fetch(`/api/agent/transcript?agent=${encodeURIComponent(agentSlug)}&limit=3`)
        const payload = await response.json()
        if (!cancelled) {
          setThreadSessions(Array.isArray(payload.sessions) ? payload.sessions : [])
        }
      } catch {
        if (!cancelled) setThreadSessions([])
      } finally {
        if (!cancelled) setThreadLoading(false)
      }
    }
    loadThreads()
    const timer = window.setInterval(loadThreads, 5000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [agentSlug])

  useEffect(() => {
    if (!agentSlug) {
      setLiveSnapshot(null)
      return
    }
    let cancelled = false
    const loadLive = async () => {
      setLiveLoading(true)
      try {
        const response = await fetch(`/api/agent/live?agent=${encodeURIComponent(agentSlug)}`)
        const payload = await response.json()
        if (!cancelled) {
          setLiveSnapshot(payload.snapshot ?? null)
        }
      } catch {
        if (!cancelled) setLiveSnapshot(null)
      } finally {
        if (!cancelled) setLiveLoading(false)
      }
    }
    loadLive()
    const timer = window.setInterval(loadLive, 2000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [agentSlug])

  if (!focusInfo || !agentSlug) return null

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        style={{
          position: 'absolute',
          right: 352,
          bottom: 78,
          zIndex: 61,
          width: 240,
          background: 'rgba(7, 11, 19, 0.92)',
          border: '1px solid rgba(97, 211, 255, 0.45)',
          boxShadow: '0 14px 32px rgba(0,0,0,0.38)',
          padding: '10px 12px',
          backdropFilter: 'blur(14px)',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <div style={{ fontSize: 11, color: '#8ca6d4', letterSpacing: 0.4 }}>Agent Console</div>
        <div style={{ marginTop: 4, fontSize: 15, color: '#f5f8ff' }}>{focusInfo.name}</div>
        <div style={{ marginTop: 4, fontSize: 12, color: '#b7c6de' }}>
          {mode === 'history' ? `${history.length} recent messages`
            : mode === 'thread' ? `${threadSessions.length} mirrored sessions`
              : mode === 'live' ? (liveSnapshot?.isLive ? 'Live session detected' : 'No live session')
                : mode === 'intercom' ? 'Intercom ready' : 'A2A ready'}
        </div>
      </button>
    )
  }

  const handleSend = async () => {
    if (!subject.trim() || !body.trim()) {
      setResult('Subject and body are required.')
      return
    }

    setSending(true)
    setResult('')
    try {
      const response = await fetch(mode === 'intercom' ? '/api/intercom/send' : '/api/a2a/task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'intercom'
            ? {
                toAgent: agentSlug,
                subject: subject.trim(),
                summary: body.trim(),
                body: body.trim(),
              }
            : {
                toAgent: agentSlug,
                taskDescription: subject.trim(),
                context: body.trim(),
              },
        ),
      })
      const payload = await response.json()
      if (!response.ok || payload.ok === false) {
        throw new Error(payload.error || `Request failed (${response.status})`)
      }
      setResult(mode === 'intercom'
        ? `Intercom sent to ${focusInfo.name} (#${payload.id}).`
        : `A2A task queued for ${focusInfo.name} (${payload.task_id}).`)
      setSubject('')
      setBody('')
    } catch (error) {
      setResult(error instanceof Error ? error.message : 'Request failed')
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      style={{
        position: 'absolute',
        right: 352,
        bottom: 78,
        zIndex: 61,
        width: 340,
        background: 'rgba(7, 11, 19, 0.92)',
        border: '1px solid rgba(97, 211, 255, 0.45)',
        boxShadow: '0 14px 32px rgba(0,0,0,0.38)',
        padding: 12,
        backdropFilter: 'blur(14px)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ fontSize: 12, color: '#8ca6d4', letterSpacing: 0.4 }}>Agent Console</div>
        <button
          type="button"
          onClick={onToggleCollapse}
          style={{ marginLeft: 'auto', fontSize: 11, padding: '4px 6px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)', color: '#dfe8f7', cursor: 'pointer' }}
        >
          Collapse
        </button>
        <button
          type="button"
          onClick={onHide}
          style={{ fontSize: 11, padding: '4px 6px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)', color: '#dfe8f7', cursor: 'pointer' }}
        >
          Hide
        </button>
      </div>
      <div style={{ marginTop: 4, fontSize: 17, color: '#f5f8ff' }}>{focusInfo.name}</div>
      <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
        {(['intercom', 'a2a', 'history', 'thread', 'live'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setMode(item)}
            style={{
              border: `1px solid ${mode === item ? '#61d3ff' : 'rgba(255,255,255,0.12)'}`,
              background: mode === item ? 'rgba(97,211,255,0.16)' : 'rgba(255,255,255,0.04)',
              color: '#e8f0ff',
              fontSize: 12,
              padding: '5px 8px',
              cursor: 'pointer',
            }}
          >
            {item === 'intercom' ? 'Intercom'
              : item === 'a2a' ? 'A2A'
                : item === 'history' ? 'History'
                  : item === 'thread' ? 'Mirror'
                    : 'Live'}
          </button>
        ))}
      </div>

      {mode === 'history' ? (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 330, overflowY: 'auto' }}>
          {historyLoading && <div style={{ fontSize: 12, color: '#9db4d7' }}>Loading recent thread history…</div>}
          {!historyLoading && history.length === 0 && (
            <div style={{ fontSize: 12, color: '#9db4d7' }}>No recent intercom traffic for this agent.</div>
          )}
          {history.map((item) => (
            <div
              key={item.id}
              style={{
                background: 'rgba(255,255,255,0.04)',
                borderLeft: `2px solid ${item.status === 'pending' ? '#f6c463' : item.status === 'done' ? '#7fe3b2' : '#61d3ff'}`,
                padding: '7px 8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 12, color: '#eef4ff' }}>{item.subject || item.msgType}</div>
                <div style={{ fontSize: 10, color: '#8ca6d4' }}>{new Date(item.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</div>
              </div>
              <div style={{ fontSize: 11, color: '#8fd7ff', marginTop: 3 }}>
                {item.fromAgent} → {item.toAgent} · {item.status}
              </div>
              <div style={{ fontSize: 11, color: '#d9e5f7', marginTop: 4, lineHeight: 1.45 }}>
                {item.summary || item.body || 'No summary'}
              </div>
            </div>
          ))}
        </div>
      ) : mode === 'thread' ? (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 360, overflowY: 'auto' }}>
          {threadLoading && <div style={{ fontSize: 12, color: '#9db4d7' }}>Loading mirrored session threads…</div>}
          {!threadLoading && threadSessions.length === 0 && (
            <div style={{ fontSize: 12, color: '#9db4d7' }}>No mirrored direct/channel session found for this agent.</div>
          )}
          {threadSessions.map((session) => (
            <div key={session.sessionKey} style={{ background: 'rgba(255,255,255,0.04)', borderLeft: '2px solid #61d3ff', padding: '7px 8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 12, color: '#eef4ff' }}>
                  {session.provider} · {session.chatType}
                </div>
                <div style={{ fontSize: 10, color: '#8ca6d4' }}>
                  {session.updatedAt ? new Date(session.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''}
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#8fd7ff', marginTop: 3 }}>{session.label}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                {session.transcript.slice(-6).map((item, index) => (
                  <div key={`${session.sessionKey}:${index}`} style={{ fontSize: 11, color: '#dfe8f7', lineHeight: 1.4 }}>
                    <span style={{ color: item.role === 'assistant' ? '#7fe3b2' : '#f6c463' }}>
                      {item.role === 'assistant' ? 'Agent' : 'User'}
                    </span>
                    {' · '}
                    {item.text}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : mode === 'live' ? (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {liveLoading && !liveSnapshot && <div style={{ fontSize: 12, color: '#9db4d7' }}>Checking live session stream…</div>}
          {!liveSnapshot && !liveLoading && (
            <div style={{ fontSize: 12, color: '#9db4d7' }}>No live direct/channel session detected.</div>
          )}
          {liveSnapshot && (
            <div style={{ background: 'rgba(255,255,255,0.04)', borderLeft: `2px solid ${liveSnapshot.isLive ? '#7fe3b2' : '#8ca6d4'}`, padding: '8px 9px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ fontSize: 12, color: '#eef4ff' }}>
                  {liveSnapshot.provider} · {liveSnapshot.chatType}
                </div>
                <div style={{ fontSize: 10, color: liveSnapshot.isLive ? '#7fe3b2' : '#8ca6d4' }}>
                  {liveSnapshot.isLive ? 'LIVE' : 'RECENT'}
                </div>
              </div>
              <div style={{ fontSize: 11, color: '#8fd7ff', marginTop: 3 }}>{liveSnapshot.label}</div>
              <div style={{ marginTop: 8, fontSize: 12, color: '#dfe8f7', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                <span style={{ color: liveSnapshot.role === 'assistant' ? '#7fe3b2' : '#f6c463' }}>
                  {liveSnapshot.role === 'assistant' ? 'Agent' : liveSnapshot.role === 'user' ? 'User' : 'Stream'}
                </span>
                {' · '}
                {liveSnapshot.text || 'No text block captured yet.'}
              </div>
              {liveSnapshot.updatedAt && (
                <div style={{ fontSize: 10, color: '#8ca6d4', marginTop: 6 }}>
                  Updated {new Date(liveSnapshot.updatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder={mode === 'intercom' ? 'Subject' : 'Task title'}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#eef4ff',
              padding: '8px 9px',
              fontSize: 12,
            }}
          />
          <textarea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder={mode === 'intercom' ? 'What do you want this agent to do?' : 'Context for the delegation'}
            rows={5}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#eef4ff',
              padding: '8px 9px',
              fontSize: 12,
              resize: 'vertical',
            }}
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={sending}
            style={{
              background: sending ? 'rgba(255,255,255,0.08)' : 'rgba(97,211,255,0.16)',
              border: '1px solid rgba(97,211,255,0.5)',
              color: '#eef4ff',
              fontSize: 12,
              padding: '8px 10px',
              cursor: sending ? 'default' : 'pointer',
            }}
          >
            {sending ? 'Sending…' : mode === 'intercom' ? 'Send + Wake' : 'Queue A2A Task'}
          </button>
          {result && (
            <div style={{ fontSize: 11, color: result.includes('failed') || result.includes('required') ? '#ff9aa5' : '#9ce3b5' }}>
              {result}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
