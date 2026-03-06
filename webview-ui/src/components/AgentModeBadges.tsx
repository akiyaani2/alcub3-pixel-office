import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { WorkMode } from '../hq/types.js'
import { modeColor, modeIcon } from '../hq/workModes.js'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE } from '../office/types.js'

interface AgentModeBadgesProps {
  officeState: OfficeState
  visibleAgents: number[]
  workModes: Record<number, WorkMode>
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

export function AgentModeBadges({ officeState, visibleAgents, workModes, containerRef, zoom, panRef }: AgentModeBadgesProps) {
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
  const rect = el.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const layout = officeState.getLayout()
  const mapW = layout.cols * TILE_SIZE * zoom
  const mapH = layout.rows * TILE_SIZE * zoom
  const offsetX = Math.floor((rect.width * dpr - mapW) / 2) + Math.round(panRef.current.x)
  const offsetY = Math.floor((rect.height * dpr - mapH) / 2) + Math.round(panRef.current.y)

  return (
    <>
      {visibleAgents.map((agentId) => {
        const character = officeState.characters.get(agentId)
        if (!character) return null
        const mode = workModes[agentId] || 'idle'
        const left = (offsetX + character.x * zoom) / dpr
        const top = (offsetY + (character.y - 34) * zoom) / dpr
        return (
          <div
            key={agentId}
            style={{
              position: 'absolute',
              left,
              top,
              transform: 'translate(-50%, -50%)',
              zIndex: 45,
              pointerEvents: 'none',
              padding: '1px 5px',
              fontSize: 12,
              color: '#09111f',
              background: modeColor(mode),
              border: '1px solid rgba(255,255,255,0.35)',
              whiteSpace: 'nowrap',
              opacity: mode === 'idle' ? 0.65 : 1,
            }}
          >
            {modeIcon(mode)}
          </div>
        )
      })}
    </>
  )
}
