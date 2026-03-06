import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE, CharacterState } from '../office/types.js'
import type { FloorDefinition, WorkMode } from '../hq/types.js'
import { modeColor } from '../hq/workModes.js'

interface EscalationTrailsProps {
  officeState: OfficeState
  currentFloor: FloorDefinition
  visibleAgents: number[]
  workModes: Record<number, WorkMode>
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

export function EscalationTrails({ officeState, currentFloor, visibleAgents, workModes, containerRef, zoom, panRef }: EscalationTrailsProps) {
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

  if (currentFloor.id !== 'penthouse') return null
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

  const friday = Array.from(officeState.characters.values()).find((character) => character.id > 0 && visibleAgents.includes(character.id) && character.folderName === 'Executive')
  if (!friday) return null
  const fridayOffset = friday.state === CharacterState.TYPE ? 6 : 0
  const originX = (deviceOffsetX + friday.x * zoom) / dpr
  const originY = (deviceOffsetY + (friday.y + fridayOffset - 8) * zoom) / dpr

  const trailAgents = visibleAgents
    .filter((id) => id !== friday.id)
    .filter((id) => {
      const mode = workModes[id]
      return mode === 'conversation' || mode === 'event' || mode === 'blocked'
    })
    .map((id) => ({ id, character: officeState.characters.get(id), mode: workModes[id] }))
    .filter((entry): entry is { id: number; character: NonNullable<ReturnType<typeof officeState.characters.get>>; mode: WorkMode } => Boolean(entry.character))

  if (trailAgents.length === 0) return null

  return (
    <svg
      width={rect.width}
      height={rect.height}
      style={{ position: 'absolute', inset: 0, zIndex: 41, pointerEvents: 'none' }}
    >
      {trailAgents.map(({ id, character, mode }) => {
        const sittingOffset = character.state === CharacterState.TYPE ? 6 : 0
        const x2 = (deviceOffsetX + character.x * zoom) / dpr
        const y2 = (deviceOffsetY + (character.y + sittingOffset - 8) * zoom) / dpr
        const stroke = modeColor(mode)
        return (
          <g key={id}>
            <line
              x1={originX}
              y1={originY}
              x2={x2}
              y2={y2}
              stroke={stroke}
              strokeWidth={2}
              strokeOpacity={0.48}
              strokeDasharray="6 6"
              className="pixel-office-trail-flow"
            />
            <circle cx={x2} cy={y2} r={3} fill={stroke} fillOpacity={0.9} className="pixel-office-beacon" />
          </g>
        )
      })}
    </svg>
  )
}
