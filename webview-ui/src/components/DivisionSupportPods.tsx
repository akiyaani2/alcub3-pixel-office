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

interface DivisionSupportPodsProps {
  officeState: OfficeState
  agentInfo: Record<number, AgentInfo>
  visibleAgents: number[]
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

const POD_OFFSETS = [
  { x: -46, y: -34 },
  { x: 46, y: -34 },
]

export function DivisionSupportPods({
  officeState,
  agentInfo,
  visibleAgents,
  containerRef,
  zoom,
  panRef,
}: DivisionSupportPodsProps) {
  const el = containerRef.current
  if (!el) return null

  const rect = el.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const canvasW = Math.round(rect.width * dpr)
  const canvasH = Math.round(rect.height * dpr)
  const layout = officeState.getLayout()
  const mapW = layout.cols * TILE_SIZE * zoom
  const mapH = layout.rows * TILE_SIZE * zoom
  const deviceOffsetX = Math.floor((canvasW - mapW) / 2) + Math.round(panRef.current.x)
  const deviceOffsetY = Math.floor((canvasH - mapH) / 2) + Math.round(panRef.current.y)

  return (
    <>
      {visibleAgents.map((agentId) => {
        const info = agentInfo[agentId]
        const character = officeState.characters.get(agentId)
        if (!info || !character) return null

        const podNames = info.supportingAgents?.map((support) => support.name).slice(0, 2)
          ?? info.teamMembers?.slice(0, 2)
          ?? []
        if (podNames.length === 0) return null

        const sittingOffset = character.state === CharacterState.TYPE ? 6 : 0
        const baseX = (deviceOffsetX + character.x * zoom) / dpr
        const baseY = (deviceOffsetY + (character.y + sittingOffset - 26) * zoom) / dpr
        const accent = modeColor(info.mode)

        return podNames.map((member, index) => {
          const offset = POD_OFFSETS[index] ?? POD_OFFSETS[0]
          return (
            <div
              key={`${agentId}:${member}`}
              style={{
                position: 'absolute',
                left: baseX + offset.x,
                top: baseY + offset.y,
                transform: 'translate(-50%, -50%)',
                zIndex: 44,
                pointerEvents: 'none',
                padding: '2px 6px',
                fontSize: 10,
                color: '#dce7f7',
                background: 'rgba(6, 10, 18, 0.72)',
                border: `1px solid ${accent}77`,
                boxShadow: '0 4px 14px rgba(0,0,0,0.22)',
                whiteSpace: 'nowrap',
              }}
            >
              {member}
            </div>
          )
        })
      })}
    </>
  )
}
