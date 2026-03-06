import type { CSSProperties } from 'react'
import type { OpsSnapshot, ServerMeta } from '../hooks/useExtensionMessages.js'
import type { FloorDefinition, RenderMode, WorkMode } from '../hq/types.js'
import { modeColor, modeLabel } from '../hq/workModes.js'

interface AgentSummary {
  id: string
  name: string
  title: string
  division: string
  mode: WorkMode
  task?: string
  activeWorkstreams?: string[]
  supportingAgents?: Array<{ name: string; task: string; kind: 'cron' | 'event' | 'blocked' }>
  pendingInboxCount?: number
  recentSubagentCount?: number
  recentSubagentFailedCount?: number
  recentTimeoutCount?: number
}

interface CommandHudProps {
  currentFloor: FloorDefinition
  onlineCount: number
  totalAgents: number
  modeSummary: Record<WorkMode, number>
  floorAgents: AgentSummary[]
  activeAgents: AgentSummary[]
  serverMeta?: ServerMeta
  currentOrigin: string
  opsSnapshot?: OpsSnapshot
  collapsed?: boolean
  floorRosterCollapsed?: boolean
  workstreamsCollapsed?: boolean
  hoverCardsEnabled?: boolean
  focusPanelEnabled?: boolean
  focusPanelCollapsed?: boolean
  consoleEnabled?: boolean
  consoleCollapsed?: boolean
  onToggleCollapsed?: () => void
  onToggleFloorRoster?: () => void
  onToggleWorkstreams?: () => void
  onToggleHoverCards?: () => void
  onToggleFocusPanel?: () => void
  onToggleFocusPanelCollapsed?: () => void
  onToggleConsole?: () => void
  onToggleConsoleCollapsed?: () => void
  renderMode?: RenderMode
  onToggleRenderMode?: () => void
}

function actionButtonStyle(accent: string): CSSProperties {
  return {
    padding: '6px 10px',
    fontSize: 14,
    color: '#eef4ff',
    background: 'rgba(255,255,255,0.06)',
    border: `1px solid ${accent}`,
    cursor: 'pointer',
  }
}

function openExternal(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer')
}

function renderAgentCard(agent: AgentSummary, compact = false) {
  return (
    <div
      key={agent.id}
      style={{
        display: 'grid',
        gridTemplateColumns: compact ? '84px 1fr' : '92px 1fr',
        gap: 8,
        padding: compact ? '5px 7px' : '6px 8px',
        background: 'rgba(255,255,255,0.04)',
        borderLeft: `3px solid ${modeColor(agent.mode)}`,
      }}
    >
      <div style={{ fontSize: 11, color: modeColor(agent.mode) }}>{modeLabel(agent.mode)}</div>
      <div>
        <div style={{ fontSize: compact ? 13 : 14, color: '#f3f7ff' }}>
          {agent.name} <span style={{ color: '#94a7c9' }}>· {agent.division}</span>
        </div>
        <div style={{ fontSize: 12, color: '#b7c6de', marginTop: 2 }}>{agent.task || agent.title}</div>
        {agent.activeWorkstreams && agent.activeWorkstreams.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 5 }}>
            {agent.activeWorkstreams.slice(0, compact ? 2 : 3).map((workstream) => (
              <div key={workstream} style={{ fontSize: 11, color: '#dce5f5' }}>
                • {workstream}
              </div>
            ))}
          </div>
        )}
        {agent.supportingAgents && agent.supportingAgents.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 5 }}>
            {agent.supportingAgents.slice(0, compact ? 1 : 2).map((support) => (
              <div key={`${support.name}:${support.task}`} style={{ fontSize: 11, color: '#8fd7ff' }}>
                ↳ {support.name}: {support.task}
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 5 }}>
          <div style={{ fontSize: 10, color: '#9fb2d0' }}>Inbox {agent.pendingInboxCount ?? 0}</div>
          <div style={{ fontSize: 10, color: '#9fb2d0' }}>Subagents {agent.recentSubagentCount ?? 0}</div>
          <div style={{ fontSize: 10, color: '#ffb7c0' }}>Failed {agent.recentSubagentFailedCount ?? 0}</div>
          <div style={{ fontSize: 10, color: '#9fb2d0' }}>Timeouts {agent.recentTimeoutCount ?? 0}</div>
        </div>
      </div>
    </div>
  )
}

export function CommandHud({
  currentFloor,
  onlineCount,
  totalAgents,
  modeSummary,
  floorAgents,
  activeAgents,
  serverMeta,
  currentOrigin,
  opsSnapshot,
  collapsed = false,
  floorRosterCollapsed = false,
  workstreamsCollapsed = false,
  hoverCardsEnabled = true,
  focusPanelEnabled = true,
  focusPanelCollapsed = false,
  consoleEnabled = true,
  consoleCollapsed = false,
  onToggleCollapsed,
  onToggleFloorRoster,
  onToggleWorkstreams,
  onToggleHoverCards,
  onToggleFocusPanel,
  onToggleFocusPanelCollapsed,
  onToggleConsole,
  onToggleConsoleCollapsed,
  renderMode = 'flat',
  onToggleRenderMode,
}: CommandHudProps) {
  const publicUrl = serverMeta?.publicUrl || 'https://pixel-office.alcub3.com'
  const localUrl = serverMeta?.localUrl
  const primaryOrigin = currentOrigin.replace(/\/$/, '')
  const publicOrigin = publicUrl.replace(/\/$/, '')
  const localOrigin = localUrl?.replace(/\/$/, '')

  return (
    <div
      style={{
        position: 'absolute',
        top: 10,
        left: 12,
        zIndex: 60,
        width: 560,
        maxHeight: 'calc(100vh - 24px)',
        overflowY: 'auto',
        background: 'rgba(6, 10, 18, 0.9)',
        border: '1px solid rgba(129, 159, 214, 0.4)',
        boxShadow: '0 18px 48px rgba(0, 0, 0, 0.42)',
        padding: 14,
        backdropFilter: 'blur(14px)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ color: '#f6c463', fontWeight: 700, fontSize: 24 }}>ALCUB3</span>
        <span style={{ color: '#dfe9fb', fontSize: 20 }}>Pixel Office</span>
        <span style={{ marginLeft: 'auto', color: '#91a9d2', fontSize: 14 }}>
          {onlineCount}/{totalAgents} online
        </span>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
        <button type="button" style={actionButtonStyle('#8ca6d4')} onClick={onToggleCollapsed}>
          {collapsed ? 'Expand HUD' : 'Collapse HUD'}
        </button>
        <button type="button" style={actionButtonStyle(hoverCardsEnabled ? '#61d3ff' : '#6d7f9f')} onClick={onToggleHoverCards}>
          Hover {hoverCardsEnabled ? 'On' : 'Off'}
        </button>
        <button type="button" style={actionButtonStyle(focusPanelEnabled ? '#61d3ff' : '#6d7f9f')} onClick={onToggleFocusPanel}>
          Focus {focusPanelEnabled ? (focusPanelCollapsed ? 'Collapsed' : 'On') : 'Off'}
        </button>
        {focusPanelEnabled && (
          <button type="button" style={actionButtonStyle('#7fe3b2')} onClick={onToggleFocusPanelCollapsed}>
            {focusPanelCollapsed ? 'Expand Focus' : 'Collapse Focus'}
          </button>
        )}
        <button type="button" style={actionButtonStyle(consoleEnabled ? '#61d3ff' : '#6d7f9f')} onClick={onToggleConsole}>
          Console {consoleEnabled ? (consoleCollapsed ? 'Collapsed' : 'On') : 'Off'}
        </button>
        {consoleEnabled && (
          <button type="button" style={actionButtonStyle('#7fe3b2')} onClick={onToggleConsoleCollapsed}>
            {consoleCollapsed ? 'Expand Console' : 'Collapse Console'}
          </button>
        )}
        <button type="button" style={actionButtonStyle(renderMode === 'sim' ? '#f6c463' : '#8ca6d4')} onClick={onToggleRenderMode}>
          View {renderMode === 'sim' ? 'Sim' : 'Flat'}
        </button>
      </div>

      {collapsed ? null : (
        <>

      <div style={{ marginTop: 6, fontSize: 24, color: currentFloor.accent }}>{currentFloor.title}</div>
      <div style={{ marginTop: 4, fontSize: 14, color: 'rgba(217, 229, 248, 0.78)', lineHeight: 1.4 }}>
        {currentFloor.subtitle}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6, marginTop: 10 }}>
        {(['conversation', 'cron', 'event', 'background', 'blocked'] as WorkMode[]).map((mode) => (
          <div
            key={mode}
            style={{
              padding: '5px 6px',
              background: 'rgba(255,255,255,0.04)',
              border: `1px solid ${modeColor(mode)}`,
              color: '#ecf4ff',
            }}
          >
            <div style={{ fontSize: 11, color: modeColor(mode) }}>{modeLabel(mode)}</div>
            <div style={{ fontSize: 18 }}>{modeSummary[mode]}</div>
          </div>
        ))}
      </div>

      {opsSnapshot && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, marginTop: 10 }}>
          <div style={{ padding: '5px 6px', background: 'rgba(255,255,255,0.04)', border: `1px solid ${opsSnapshot.a2a.available ? '#5ac88c' : '#ff6b7a'}` }}>
            <div style={{ fontSize: 11, color: opsSnapshot.a2a.available ? '#5ac88c' : '#ff6b7a' }}>A2A</div>
            <div style={{ fontSize: 18 }}>{opsSnapshot.a2a.available ? 'Online' : 'Offline'}</div>
          </div>
          <div style={{ padding: '5px 6px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(129, 159, 214, 0.4)' }}>
            <div style={{ fontSize: 11, color: '#8ca6d4' }}>A2A Agents</div>
            <div style={{ fontSize: 18 }}>{opsSnapshot.a2a.agentsRegistered}</div>
          </div>
          <div style={{ padding: '5px 6px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(129, 159, 214, 0.4)' }}>
            <div style={{ fontSize: 11, color: '#8ca6d4' }}>A2A Tasks</div>
            <div style={{ fontSize: 18 }}>{opsSnapshot.a2a.tasksTotal}</div>
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        {primaryOrigin !== publicOrigin && (
          <button type="button" style={actionButtonStyle('#61d3ff')} onClick={() => openExternal(publicUrl)}>
            Open Live
          </button>
        )}
        {localUrl && localOrigin && primaryOrigin !== localOrigin && (
          <button type="button" style={actionButtonStyle('#7fe3b2')} onClick={() => openExternal(localUrl)}>
            Open Local
          </button>
        )}
        <div style={{ padding: '6px 10px', fontSize: 13, color: '#9ab2d9', border: '1px solid rgba(255,255,255,0.08)' }}>
          {publicUrl}
        </div>
      </div>

      <div style={{ marginTop: 12, fontSize: 13, color: '#8ca6d4', letterSpacing: 0.2 }}>
        <button
          type="button"
          onClick={onToggleFloorRoster}
          style={{ fontSize: 13, color: '#8ca6d4', letterSpacing: 0.2, background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}
        >
          Current Floor Roster {floorRosterCollapsed ? '▸' : '▾'}
        </button>
      </div>
      {!floorRosterCollapsed && (
        <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {floorAgents.length > 0 ? floorAgents.map((agent) => renderAgentCard(agent, true)) : (
            <div style={{ padding: '8px 10px', background: 'rgba(255,255,255,0.04)', color: '#a9bad7', fontSize: 13 }}>
              No visible leaders on this floor.
            </div>
          )}
        </div>
      )}

      <div style={{ marginTop: 12, fontSize: 13, color: '#8ca6d4', letterSpacing: 0.2 }}>
        <button
          type="button"
          onClick={onToggleWorkstreams}
          style={{ fontSize: 13, color: '#8ca6d4', letterSpacing: 0.2, background: 'transparent', border: 'none', padding: 0, cursor: 'pointer' }}
        >
          Org-Wide Active Workstreams {workstreamsCollapsed ? '▸' : '▾'}
        </button>
      </div>
      {!workstreamsCollapsed && (
        <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {activeAgents.length > 0 ? activeAgents.map((agent) => renderAgentCard(agent)) : (
            <div style={{ padding: '8px 10px', background: 'rgba(255,255,255,0.04)', color: '#a9bad7', fontSize: 13 }}>
              No active workstreams. Leaders are holding their assigned stations.
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  )
}
