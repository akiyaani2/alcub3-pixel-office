import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE, CharacterState } from '../office/types.js'
import type { WorkMode } from '../hq/types.js'
import { modeColor } from '../hq/workModes.js'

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

interface LeaderPodsProps {
  officeState: OfficeState
  agentInfo: Record<number, AgentInfo>
  visibleAgents: number[]
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

const OFFSETS = [
  { x: -74, y: -62 },
  { x: 74, y: -62 },
  { x: -92, y: -20 },
  { x: 92, y: -20 },
]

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

export function LeaderPods({ officeState, agentInfo, visibleAgents, containerRef, zoom, panRef }: LeaderPodsProps) {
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
  const focusInfo = focusId ? agentInfo[focusId] : null
  const character = focusId ? officeState.characters.get(focusId) : null
  const el = containerRef.current
  const podNames = focusInfo?.supportingAgents?.map((support) => support.name)
    .filter((name, index, list) => list.indexOf(name) === index)
    .slice(0, 4)
    ?? focusInfo?.teamMembers?.slice(0, 4)
    ?? []
  if (!el || !focusInfo || !character || podNames.length === 0) return null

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
  const accent = modeColor(focusInfo.mode)

  return (
    <>
      {podNames.map((member, index) => {
        const offset = OFFSETS[index] ?? OFFSETS[OFFSETS.length - 1]
        return (
          <div
            key={member}
            style={{
              position: 'absolute',
              left: baseX + offset.x,
              top: baseY + offset.y,
              transform: 'translate(-50%, -50%)',
              zIndex: 46,
              pointerEvents: 'none',
              padding: '3px 7px',
              fontSize: 11,
              color: '#e6eefb',
              background: 'rgba(5, 9, 18, 0.88)',
              border: `1px solid ${accent}`,
              boxShadow: '0 6px 18px rgba(0,0,0,0.28)',
              whiteSpace: 'nowrap',
            }}
          >
            {member}
          </div>
        )
      })}
    </>
  )
}
