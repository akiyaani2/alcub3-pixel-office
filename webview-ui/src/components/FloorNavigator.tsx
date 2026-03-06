import type { FloorDefinition } from '../hq/types.js'

interface FloorNavigatorProps {
  floors: FloorDefinition[]
  currentFloorId: string
  onSelectFloor: (floorId: string) => void
  floorStats?: Record<string, { residents: number; active: number }>
  handoffTargets?: Record<string, number>
  travelRoutes?: Array<{ from: string; to: string; count: number }>
}

export function FloorNavigator({
  floors,
  currentFloorId,
  onSelectFloor,
  floorStats = {},
  handoffTargets = {},
  travelRoutes = [],
}: FloorNavigatorProps) {
  return (
    <div style={{
      position: 'absolute',
      top: 70,
      right: 12,
      zIndex: 55,
      width: 250,
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      background: 'rgba(12, 16, 28, 0.88)',
      border: '2px solid rgba(120, 146, 196, 0.45)',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
      padding: 8,
      backdropFilter: 'blur(10px)',
    }}>
      <div style={{ fontSize: 20, color: '#d8e6ff', marginBottom: 2 }}>Tower Index</div>
      {travelRoutes.length > 0 && (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          marginBottom: 6,
          padding: 8,
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(97,211,255,0.22)',
        }}>
          <div style={{ fontSize: 12, color: '#8fcff5', letterSpacing: 0.3 }}>Transit Queue</div>
          {travelRoutes.slice(0, 4).map((route) => (
            <div
              key={`${route.from}:${route.to}`}
              style={{ fontSize: 11, color: '#e8f3ff', display: 'flex', justifyContent: 'space-between', gap: 8 }}
            >
              <span>{route.from} → {route.to}</span>
              <span style={{ color: '#7fe1ff' }}>{route.count}</span>
            </div>
          ))}
        </div>
      )}
      {floors.map((floor) => {
        const active = floor.id === currentFloorId
        const stats = floorStats[floor.id] || { residents: floor.residentAgents.length, active: 0 }
        const handoffs = handoffTargets[floor.id] ?? 0
        return (
          <button
            key={floor.id}
            onClick={() => onSelectFloor(floor.id)}
            style={{
              display: 'grid',
              gridTemplateColumns: '44px 1fr',
              gap: 10,
              alignItems: 'start',
              padding: '8px 10px',
              cursor: 'pointer',
              textAlign: 'left',
              background: active ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.04)',
              border: active ? `2px solid ${floor.accent}` : handoffs > 0 ? '2px solid rgba(97,211,255,0.7)' : '2px solid rgba(255,255,255,0.08)',
              color: '#edf4ff',
              boxShadow: handoffs > 0 ? 'inset 0 0 0 1px rgba(97,211,255,0.18), 0 0 22px rgba(97,211,255,0.15)' : 'none',
            }}
            title={floor.subtitle}
          >
            <div style={{
              minHeight: 40,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#0d1321',
              background: floor.accent,
              fontSize: 18,
              fontWeight: 700,
            }}>
              {floor.level}
            </div>
            <div>
              <div style={{ fontSize: 18, color: '#f6fbff' }}>{floor.title}</div>
              <div style={{ fontSize: 14, color: 'rgba(214, 226, 245, 0.72)', marginTop: 2 }}>
                {floor.subtitle}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 5, fontSize: 11, color: 'rgba(214, 226, 245, 0.66)' }}>
                <span>{stats.residents} assigned</span>
                <span>{stats.active} active</span>
                {handoffs > 0 && <span style={{ color: '#7fe1ff' }}>{handoffs} inbound</span>}
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}
