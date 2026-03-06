import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE } from '../office/types.js'
import type { ActivityZone } from '../hq/types.js'

interface ActivityZoneMarkersProps {
  officeState: OfficeState
  zones: ActivityZone[]
  zoneCounts: Record<string, number>
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

export function ActivityZoneMarkers({
  officeState,
  zones,
  zoneCounts,
  containerRef,
  zoom,
  panRef,
}: ActivityZoneMarkersProps) {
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
  if (!el || zones.length === 0) return null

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
      {zones.map((zone) => {
        const count = zoneCounts[zone.id] ?? 0
        const screenX = (deviceOffsetX + (zone.col * TILE_SIZE + TILE_SIZE / 2) * zoom) / dpr
        const screenY = (deviceOffsetY + (zone.row * TILE_SIZE + TILE_SIZE / 2) * zoom) / dpr

        return (
          <div
            key={zone.id}
            style={{
              position: 'absolute',
              left: screenX,
              top: screenY,
              transform: 'translate(-50%, -50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 4,
              pointerEvents: 'none',
              zIndex: 43,
            }}
          >
            <div
              className={count > 0 ? 'pixel-office-beacon' : undefined}
              style={{
                width: count > 0 ? 16 : 10,
                height: count > 0 ? 16 : 10,
                borderRadius: '999px',
                background: count > 0 ? 'rgba(97,211,255,0.78)' : 'rgba(255,255,255,0.18)',
                border: `1px solid ${count > 0 ? 'rgba(97,211,255,0.95)' : 'rgba(255,255,255,0.18)'}`,
                boxShadow: count > 0 ? '0 0 18px rgba(97,211,255,0.55)' : 'none',
              }}
            />
            <div
              style={{
                padding: '2px 6px',
                background: 'rgba(6,10,18,0.72)',
                border: '1px solid rgba(255,255,255,0.08)',
                color: count > 0 ? '#eef5ff' : '#a7b8d4',
                fontSize: 10,
                whiteSpace: 'nowrap',
              }}
            >
              {zone.label}{count > 0 ? ` · ${count}` : ''}
            </div>
          </div>
        )
      })}
    </>
  )
}
