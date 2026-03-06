import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE } from '../office/types.js'

interface ObjectInteractionMarkersProps {
  officeState: OfficeState
  visibleAgents: number[]
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

export function ObjectInteractionMarkers({
  officeState,
  visibleAgents,
  containerRef,
  zoom,
  panRef,
}: ObjectInteractionMarkersProps) {
  const [, setTick] = useState(0)

  useEffect(() => {
    let rafId = 0
    const tick = () => {
      setTick((n) => n + 1)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [])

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

  const occupancy = new Map<string, { col: number; row: number; label: string; count: number }>()
  for (const agentId of visibleAgents) {
    const ch = officeState.characters.get(agentId)
    if (!ch || typeof ch.destinationCol !== 'number' || typeof ch.destinationRow !== 'number' || !ch.destinationLabel) continue
    const key = `${ch.destinationCol},${ch.destinationRow}:${ch.destinationLabel}`
    const current = occupancy.get(key)
    if (current) {
      current.count += 1
    } else {
      occupancy.set(key, {
        col: ch.destinationCol,
        row: ch.destinationRow,
        label: ch.destinationLabel,
        count: 1,
      })
    }
  }

  return (
    <>
      {Array.from(occupancy.values()).map((item) => {
        const left = (deviceOffsetX + (item.col * TILE_SIZE + TILE_SIZE / 2) * zoom) / dpr
        const top = (deviceOffsetY + (item.row * TILE_SIZE - 10) * zoom) / dpr
        return (
          <div
            key={`${item.col}-${item.row}-${item.label}`}
            style={{
              position: 'absolute',
              left,
              top,
              transform: 'translate(-50%, -50%)',
              zIndex: 48,
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 7px',
              background: 'rgba(7, 11, 19, 0.88)',
              border: '1px solid rgba(246,196,99,0.55)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.28)',
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#f6c463', display: 'inline-block' }} />
            <span style={{ fontSize: 10, color: '#eef4ff' }}>
              {item.label} · {item.count}
            </span>
          </div>
        )
      })}
    </>
  )
}
