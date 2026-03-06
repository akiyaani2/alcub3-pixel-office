import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE, CharacterState } from '../office/types.js'
import type { WorkMode } from '../hq/types.js'
import { pickFocusAgentId } from './focusAgent.js'

interface AgentInfo {
  name: string
  mode: WorkMode
  recentSubagentCount?: number
  recentSubagentFailedCount?: number
  recentTimeoutCount?: number
}

interface SubagentLifecycleBeaconsProps {
  officeState: OfficeState
  agentInfo: Record<number, AgentInfo>
  visibleAgents: number[]
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

const OFFSETS = [
  { x: -48, y: -92 },
  { x: 0, y: -104 },
  { x: 48, y: -92 },
]

export function SubagentLifecycleBeacons({
  officeState,
  agentInfo,
  visibleAgents,
  containerRef,
  zoom,
  panRef,
}: SubagentLifecycleBeaconsProps) {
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

  const focusId = pickFocusAgentId(officeState, agentInfo, visibleAgents)
  const info = focusId ? agentInfo[focusId] : null
  const character = focusId ? officeState.characters.get(focusId) : null
  const el = containerRef.current
  if (!el || !info || !character) return null

  const counts = [
    { label: 'Spawned', value: info.recentSubagentCount ?? 0, color: '#7fe3b2' },
    { label: 'Failed', value: info.recentSubagentFailedCount ?? 0, color: '#ff90a0' },
    { label: 'Timed Out', value: info.recentTimeoutCount ?? 0, color: '#f6c463' },
  ].filter((item) => item.value > 0)

  if (counts.length === 0) return null

  const rect = el.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const canvasW = Math.round(rect.width * dpr)
  const canvasH = Math.round(rect.height * dpr)
  const layout = officeState.getLayout()
  const mapW = layout.cols * TILE_SIZE * zoom
  const mapH = layout.rows * TILE_SIZE * zoom
  const deviceOffsetX = Math.floor((canvasW - mapW) / 2) + Math.round(panRef.current.x)
  const deviceOffsetY = Math.floor((canvasH - mapH) / 2) + Math.round(panRef.current.y)
  const sittingOffset = character.state === CharacterState.TYPE ? 6 : 0
  const baseX = (deviceOffsetX + character.x * zoom) / dpr
  const baseY = (deviceOffsetY + (character.y + sittingOffset - 28) * zoom) / dpr

  return (
    <>
      {counts.map((count, index) => {
        const offset = OFFSETS[index] ?? OFFSETS[OFFSETS.length - 1]
        return (
          <div
            key={count.label}
            style={{
              position: 'absolute',
              left: baseX + offset.x,
              top: baseY + offset.y,
              transform: 'translate(-50%, -50%)',
              zIndex: 47,
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 7px',
              background: 'rgba(5, 9, 18, 0.9)',
              border: `1px solid ${count.color}`,
              boxShadow: '0 6px 18px rgba(0,0,0,0.28)',
              whiteSpace: 'nowrap',
            }}
          >
            <span className="pixel-office-beacon" style={{ width: 7, height: 7, borderRadius: '50%', background: count.color, display: 'inline-block' }} />
            <span style={{ fontSize: 11, color: '#e6eefb' }}>{count.label} {count.value}</span>
          </div>
        )
      })}
    </>
  )
}
