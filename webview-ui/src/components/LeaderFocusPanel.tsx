import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import type { WorkMode } from '../hq/types.js'
import { modeColor, modeLabel } from '../hq/workModes.js'
import { pickFocusAgentId } from './focusAgent.js'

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

interface LeaderFocusPanelProps {
  officeState: OfficeState
  agentInfo: Record<number, AgentInfo>
  visibleAgents: number[]
  containerRef: RefObject<HTMLDivElement | null>
  handoffTargets?: Array<{ floor: string; count: number }>
  collapsed?: boolean
  onToggleCollapse?: () => void
  onHide?: () => void
}

export function LeaderFocusPanel({
  officeState,
  agentInfo,
  visibleAgents,
  containerRef,
  handoffTargets = [],
  collapsed = false,
  onToggleCollapse,
  onHide,
}: LeaderFocusPanelProps) {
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
  const stationLabel = officeState.characters.get(activeId)?.destinationLabel

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        style={{
          position: 'absolute',
          right: 16,
          bottom: 78,
          zIndex: 62,
          width: 220,
          background: 'rgba(7, 11, 19, 0.92)',
          border: `1px solid ${modeColor(info.mode)}`,
          boxShadow: '0 14px 32px rgba(0,0,0,0.38)',
          padding: '10px 12px',
          backdropFilter: 'blur(14px)',
          cursor: 'pointer',
          textAlign: 'left',
        }}
      >
        <div style={{ fontSize: 11, color: '#8ca6d4', letterSpacing: 0.4 }}>Focus Panel</div>
        <div style={{ marginTop: 4, fontSize: 15, color: '#f5f8ff' }}>{info.name}</div>
        <div style={{ marginTop: 4, fontSize: 12, color: '#b7c6de' }}>
          {modeLabel(info.mode)} · {info.task || info.title}
        </div>
      </button>
    )
  }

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
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ fontSize: 12, color: '#8ca6d4', letterSpacing: 0.4 }}>Focus Panel</div>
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
      <div style={{ marginTop: 4, fontSize: 20, color: '#f5f8ff' }}>{info.name}</div>
      <div style={{ fontSize: 14, color: '#b7c6de', marginTop: 2 }}>{info.title}</div>
      <div style={{ fontSize: 13, color: '#7fe1ff', marginTop: 6 }}>{info.division}</div>
      {stationLabel && (
        <div style={{ fontSize: 12, color: '#f6c463', marginTop: 6 }}>
          Station · {stationLabel}
        </div>
      )}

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

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <span style={{ fontSize: 11, color: '#dce7f7', background: 'rgba(255,255,255,0.05)', padding: '3px 6px' }}>
          Inbox {info.pendingInboxCount ?? 0}
        </span>
        <span style={{ fontSize: 11, color: '#dce7f7', background: 'rgba(255,255,255,0.05)', padding: '3px 6px' }}>
          Subagents {info.recentSubagentCount ?? 0}
        </span>
        <span style={{ fontSize: 11, color: '#ffd1d6', background: 'rgba(255,255,255,0.05)', padding: '3px 6px' }}>
          Failed {info.recentSubagentFailedCount ?? 0}
        </span>
        <span style={{ fontSize: 11, color: '#dce7f7', background: 'rgba(255,255,255,0.05)', padding: '3px 6px' }}>
          Timeouts {info.recentTimeoutCount ?? 0}
        </span>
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

      {handoffTargets.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, color: '#8ca6d4', marginBottom: 6 }}>Cross-Floor Handoffs</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {handoffTargets.map((handoff) => (
              <div
                key={handoff.floor}
                style={{
                  fontSize: 12,
                  color: '#dfe8f7',
                  background: 'rgba(255,255,255,0.04)',
                  borderLeft: '2px solid rgba(97,211,255,0.7)',
                  padding: '4px 6px',
                }}
              >
                {handoff.floor} · {handoff.count} handoff{handoff.count === 1 ? '' : 's'}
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
