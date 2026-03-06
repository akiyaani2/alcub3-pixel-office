import type { RefObject } from 'react'
import type { RoomLabel } from '../hq/types.js'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE } from '../office/types.js'

interface RoomLabelsProps {
  officeState: OfficeState
  roomLabels: RoomLabel[]
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

function toneColor(tone: RoomLabel['tone']): string {
  switch (tone) {
    case 'executive': return '#f6c463'
    case 'market': return '#61d3ff'
    case 'intel': return '#7fe3b2'
    case 'data': return '#63d9ff'
    case 'engineering': return '#ffb062'
    case 'infra': return '#a07cff'
    case 'studio': return '#ff8cb9'
    case 'neutral':
    default:
      return '#d9e5ff'
  }
}

export function RoomLabels({ officeState, roomLabels, containerRef, zoom, panRef }: RoomLabelsProps) {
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
      {roomLabels.map((room) => {
        const left = (offsetX + room.col * TILE_SIZE * zoom) / dpr
        const top = (offsetY + room.row * TILE_SIZE * zoom) / dpr
        return (
          <div
            key={room.id}
            style={{
              position: 'absolute',
              left,
              top,
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
              zIndex: 30,
              padding: '3px 10px',
              fontSize: 15,
              color: toneColor(room.tone),
              background: 'linear-gradient(90deg, rgba(5, 8, 16, 0.84), rgba(9, 16, 28, 0.58))',
              border: `1px solid ${toneColor(room.tone)}66`,
              boxShadow: `0 0 18px ${toneColor(room.tone)}22, inset 0 0 0 1px rgba(255,255,255,0.04)`,
              textTransform: 'uppercase',
              letterSpacing: 1.4,
              whiteSpace: 'nowrap',
            }}
          >
            {room.label}
          </div>
        )
      })}
    </>
  )
}
