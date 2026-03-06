import { useState, useEffect } from 'react'
import type { RefObject } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import { TILE_SIZE, CharacterState } from '../office/types.js'
import type { WorkMode } from '../hq/types.js'
import { modeColor } from '../hq/workModes.js'

interface AgentLabelInfo {
  name: string
  title: string
  division: string
  status: string
  mode: WorkMode
  task?: string
  activeWorkstreams?: string[]
}

interface AgentLabelsProps {
  officeState: OfficeState
  visibleAgents: number[]
  agentInfo: Record<number, AgentLabelInfo>
  containerRef: RefObject<HTMLDivElement | null>
  zoom: number
  panRef: RefObject<{ x: number; y: number }>
}

export function AgentLabels({
  officeState,
  visibleAgents,
  agentInfo,
  containerRef,
  zoom,
  panRef,
}: AgentLabelsProps) {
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

  return (
    <>
      {visibleAgents.map((id) => {
        const ch = officeState.characters.get(id)
        const info = agentInfo[id]
        if (!ch || !info) return null

        const sittingOffset = ch.state === CharacterState.TYPE ? 6 : 0
        const screenX = (deviceOffsetX + ch.x * zoom) / dpr
        const screenY = (deviceOffsetY + (ch.y + sittingOffset - 24) * zoom) / dpr
        const isActive = info.mode !== 'idle'
        const accent = modeColor(info.mode)

        return (
          <div
            key={id}
            style={{
              position: 'absolute',
              left: screenX,
              top: screenY - 16,
              transform: 'translateX(-50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2,
              pointerEvents: 'none',
              zIndex: 44,
            }}
          >
            <div
              style={{
                padding: '2px 6px',
                background: 'rgba(5, 9, 18, 0.86)',
                border: `1px solid ${isActive ? accent : 'rgba(255,255,255,0.12)'}`,
                color: '#edf3ff',
                fontSize: 12,
                lineHeight: 1.2,
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 16px rgba(0,0,0,0.28)',
              }}
            >
              {info.name}
            </div>
            {isActive && (
              <div
                style={{
                  maxWidth: 160,
                  padding: '1px 5px',
                  background: 'rgba(5, 9, 18, 0.72)',
                  border: `1px solid ${accent}`,
                  color: '#b9cae6',
                  fontSize: 10,
                  lineHeight: 1.2,
                  textAlign: 'center',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {(info.activeWorkstreams && info.activeWorkstreams.length > 0 ? info.activeWorkstreams[0] : info.task) || info.title}
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}
