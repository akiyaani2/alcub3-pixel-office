import { useState } from 'react'
import { isSoundEnabled, setSoundEnabled } from '../notificationSound.js'
import type { ServerMeta } from '../hooks/useExtensionMessages.js'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
  isDebugMode: boolean
  onToggleDebugMode: () => void
  serverMeta?: ServerMeta
}

const menuItemBase: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  width: '100%',
  padding: '6px 10px',
  fontSize: '24px',
  color: 'rgba(255, 255, 255, 0.8)',
  background: 'transparent',
  border: 'none',
  borderRadius: 0,
  cursor: 'pointer',
  textAlign: 'left',
}

export function SettingsModal({ isOpen, onClose, isDebugMode, onToggleDebugMode, serverMeta }: SettingsModalProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [soundLocal, setSoundLocal] = useState(isSoundEnabled)

  if (!isOpen) return null

  return (
    <>
      <div onClick={onClose} style={{
        position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
        background: 'rgba(0, 0, 0, 0.5)', zIndex: 49,
      }} />
      <div style={{
        position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
        zIndex: 50, background: 'var(--pixel-bg)', border: '2px solid var(--pixel-border)',
        borderRadius: 0, padding: '4px', boxShadow: 'var(--pixel-shadow)', minWidth: 200,
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '4px 10px', borderBottom: '1px solid var(--pixel-border)', marginBottom: '4px',
        }}>
          <span style={{ fontSize: '24px', color: 'rgba(255, 255, 255, 0.9)' }}>Settings</span>
          <button onClick={onClose}
            onMouseEnter={() => setHovered('close')} onMouseLeave={() => setHovered(null)}
            style={{
              background: hovered === 'close' ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
              border: 'none', borderRadius: 0, color: 'rgba(255, 255, 255, 0.6)',
              fontSize: '24px', cursor: 'pointer', padding: '0 4px', lineHeight: 1,
            }}>X</button>
        </div>
        <button onClick={() => {
          const newVal = !isSoundEnabled()
          setSoundEnabled(newVal)
          setSoundLocal(newVal)
        }}
          onMouseEnter={() => setHovered('sound')} onMouseLeave={() => setHovered(null)}
          style={{
            ...menuItemBase,
            background: hovered === 'sound' ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
          }}>
          <span>Sound Notifications</span>
          <span style={{
            width: 14, height: 14, border: '2px solid rgba(255, 255, 255, 0.5)',
            borderRadius: 0, background: soundLocal ? 'rgba(90, 140, 255, 0.8)' : 'transparent',
            flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '12px', lineHeight: 1, color: '#fff',
          }}>{soundLocal ? 'X' : ''}</span>
        </button>
        <button onClick={onToggleDebugMode}
          onMouseEnter={() => setHovered('debug')} onMouseLeave={() => setHovered(null)}
          style={{
            ...menuItemBase,
            background: hovered === 'debug' ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
          }}>
          <span>Debug View</span>
          {isDebugMode && (
            <span style={{
              width: 6, height: 6, borderRadius: '50%',
              background: 'rgba(90, 140, 255, 0.8)', flexShrink: 0,
            }} />
          )}
        </button>
        <div style={{ marginTop: 6, padding: '8px 10px', borderTop: '1px solid var(--pixel-border)' }}>
          <div style={{ fontSize: 15, color: 'rgba(167, 188, 223, 0.9)' }}>Live URL</div>
          <div style={{ marginTop: 4, fontSize: 14, color: 'rgba(232, 240, 255, 0.9)', wordBreak: 'break-all' }}>
            {serverMeta?.publicUrl || 'https://pixel-office.alcub3.com'}
          </div>
        </div>
      </div>
    </>
  )
}
