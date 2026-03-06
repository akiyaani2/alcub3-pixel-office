import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import type { WorkMode } from '../hq/types.js'
import { modeColor, modeLabel } from '../hq/workModes.js'

interface AgentInfo {
  name: string
  title: string
  division: string
  task?: string
  status: string
  mode: WorkMode
  activeWorkstreams?: string[]
  supportingAgents?: Array<{ name: string; task: string; kind: 'cron' | 'event' | 'blocked' }>
  teamMembers?: string[]
}

interface LeaderFocusPanelProps {
  officeState: OfficeState
  agentInfo: Record<number, AgentInfo>
  visibleAgents: number[]
  containerRef: RefObject<HTMLDivElement | null>
}

function pickFocusAgentId(officeState: OfficeState, agentInfo: Record<number, AgentInfo>, visibleAgents: number[]): number | undefined {
  if (officeState.hoveredAgentId) return officeState.hoveredAgentId
  if (officeState.selectedAgentId) return officeState.selectedAgentId

  const candidates = [...visibleAgents].sort((left, right) => {
    const leftInfo = agentInfo[left]
    const rightInfo = agentInfo[right]
    const leftWeight = leftInfo?.mode === 'conversation' ? 0
      : leftInfo?.mode === 'event' ? 1
      : leftInfo?.mode === 'cron' ? 2
      : leftInfo?.mode === 'background' ? 3
      : leftInfo?.mode === 'blocked' ? 4
      : 5
    const rightWeight = rightInfo?.mode === 'conversation' ? 0
      : rightInfo?.mode === 'event' ? 1
      : rightInfo?.mode === 'cron' ? 2
      : rightInfo?.mode === 'background' ? 3
      : rightInfo?.mode === 'blocked' ? 4
      : 5
    return leftWeight - rightWeight
  })

  return candidates.find((id) => {
    const info = agentInfo[id]
    return info && info.name !== 'F.R.I.D.A.Y.' && (info.mode !== 'idle' || (info.activeWorkstreams?.length ?? 0) > 0)
  }) ?? candidates.find((id) => agentInfo[id]?.name !== 'F.R.I.D.A.Y.') ?? candidates[0]
}

export function LeaderFocusPanel({ officeState, agentInfo, visibleAgents, containerRef }: LeaderFocusPanelProps) {
  const [, forceTick] = useState(0)

  useEffect(() => {
    let rafId = 0
    const tick = () => {
      forceTick((n) => n + 1)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [])

  const el = containerRef.current
  if (!el) return null

  const activeId = pickFocusAgentId(officeState, agentInfo, visibleAgents)
  if (!activeId) return null

  const info = agentInfo[activeId]
  if (!info) return null

  return (
    <div
      style={{
        position: 'absolute',
        right: 16,
        bottom: 78,
        zIndex: 62,
        width: 320,
        background: 'rgba(7, 11, 19, 0.92)',
        border: `1px solid ${modeColor(info.mode)}`,
        boxShadow: '0 14px 32px rgba(0,0,0,0.38)',
        padding: 12,
        backdropFilter: 'blur(14px)',
      }}
    >
      <div style={{ fontSize: 12, color: '#8ca6d4', letterSpacing: 0.4 }}>Focus Panel</div>
      <div style={{ marginTop: 4, fontSize: 20, color: '#f5f8ff' }}>{info.name}</div>
      <div style={{ fontSize: 14, color: '#b7c6de', marginTop: 2 }}>{info.title}</div>
      <div style={{ fontSize: 13, color: '#7fe1ff', marginTop: 6 }}>{info.division}</div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
        <span style={{
          padding: '2px 6px',
          fontSize: 11,
          color: '#08101b',
          background: modeColor(info.mode),
          border: '1px solid rgba(255,255,255,0.2)',
        }}>
          {modeLabel(info.mode)}
        </span>
        <span style={{ fontSize: 11, color: '#9db4d7' }}>{info.status.toUpperCase()}</span>
      </div>

      <div style={{ marginTop: 10, fontSize: 13, color: '#e2eaf7', lineHeight: 1.45 }}>
        {info.task || 'Standing by on assigned floor'}
      </div>

      {info.activeWorkstreams && info.activeWorkstreams.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, color: '#8ca6d4', marginBottom: 6 }}>Support Rails</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {info.activeWorkstreams.slice(0, 4).map((workstream) => (
              <div
                key={workstream}
                style={{
                  fontSize: 12,
                  color: '#dfe8f7',
                  background: 'rgba(255,255,255,0.04)',
                  borderLeft: `2px solid ${modeColor(info.mode)}`,
                  padding: '4px 6px',
                }}
              >
                {workstream}
              </div>
            ))}
          </div>
        </div>
      )}

      {info.supportingAgents && info.supportingAgents.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, color: '#8ca6d4', marginBottom: 6 }}>Active Team</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {info.supportingAgents.slice(0, 4).map((support) => (
              <div
                key={`${support.name}:${support.task}`}
                style={{
                  fontSize: 12,
                  color: '#dfe8f7',
                  background: 'rgba(255,255,255,0.04)',
                  borderLeft: '2px solid rgba(97,211,255,0.7)',
                  padding: '4px 6px',
                }}
              >
                {support.name} · {support.task}
              </div>
            ))}
          </div>
        </div>
      )}

      {info.teamMembers && info.teamMembers.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, color: '#8ca6d4', marginBottom: 6 }}>Core Team</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {info.teamMembers.slice(0, 8).map((member) => (
              <span
                key={member}
                style={{
                  fontSize: 11,
                  color: '#d7e3f6',
                  padding: '4px 6px',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                {member}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
