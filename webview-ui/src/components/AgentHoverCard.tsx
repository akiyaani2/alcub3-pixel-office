import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE } from '../office/types.js'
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
  pendingInboxCount?: number
  recentSubagentCount?: number
  recentSubagentFailedCount?: number
  recentTimeoutCount?: number
  teamMembers?: string[]
}

interface AgentHoverCardProps {
  officeState: OfficeState
  agentInfo: Record<number, AgentInfo>
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

export function AgentHoverCard({ officeState, agentInfo, containerRef, zoom, panRef }: AgentHoverCardProps) {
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

  const activeId = officeState.hoveredAgentId
  if (!activeId) return null

  const character = officeState.characters.get(activeId)
  const info = agentInfo[activeId]
  const el = containerRef.current
  if (!character || !info || !el) return null

  const rect = el.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const layout = officeState.getLayout()
  const mapW = layout.cols * TILE_SIZE * zoom
  const mapH = layout.rows * TILE_SIZE * zoom
  const offsetX = Math.floor((rect.width * dpr - mapW) / 2) + Math.round(panRef.current.x)
  const offsetY = Math.floor((rect.height * dpr - mapH) / 2) + Math.round(panRef.current.y)
  const left = (offsetX + character.x * zoom) / dpr + 18
  const top = (offsetY + (character.y - 20) * zoom) / dpr - 10
  const stationLabel = character.destinationLabel

  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        zIndex: 70,
        width: 290,
        padding: 10,
        background: 'rgba(8, 12, 22, 0.94)',
        border: `2px solid ${modeColor(info.mode)}`,
        boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
        pointerEvents: 'none',
      }}
    >
      <div style={{ fontSize: 20, color: '#f4f8ff' }}>{info.name}</div>
      <div style={{ fontSize: 16, color: '#b6c6df', marginTop: 2 }}>{info.title}</div>
      <div style={{ fontSize: 14, color: '#7fe1ff', marginTop: 6 }}>{info.division}</div>
      {stationLabel && (
        <div style={{ fontSize: 12, color: '#f6c463', marginTop: 6 }}>
          Station · {stationLabel}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
        <span style={{
          padding: '2px 6px',
          fontSize: 12,
          color: '#09111f',
          background: modeColor(info.mode),
          border: '1px solid rgba(255,255,255,0.3)',
        }}>
          {modeLabel(info.mode)}
        </span>
        <span style={{ fontSize: 12, color: 'rgba(219,228,243,0.8)' }}>{info.status.toUpperCase()}</span>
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
      <div style={{ fontSize: 13, color: 'rgba(229,236,247,0.9)', marginTop: 8, lineHeight: 1.4 }}>
        {info.task || 'Standing by on assigned floor.'}
      </div>
      {info.activeWorkstreams && info.activeWorkstreams.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: '#8fb0de', marginBottom: 6 }}>Active workstreams</div>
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
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: '#8fb0de', marginBottom: 6 }}>Active team</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {info.supportingAgents.slice(0, 4).map((support) => (
              <div key={`${support.name}:${support.task}`} style={{ fontSize: 12, color: '#dfe8f7' }}>
                {support.name} · {support.task}
              </div>
            ))}
          </div>
        </div>
      )}
      {info.teamMembers && info.teamMembers.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 12, color: '#8fb0de', marginBottom: 6 }}>Core team</div>
          <div style={{ fontSize: 12, color: '#dfe8f7', lineHeight: 1.5 }}>
            {info.teamMembers.slice(0, 6).join(' • ')}
          </div>
        </div>
      )}
    </div>
  )
}
