import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { OfficeState } from './office/engine/officeState.js'
import { OfficeCanvas } from './office/components/OfficeCanvas.js'
import { ToolOverlay } from './office/components/ToolOverlay.js'
import { EditorToolbar } from './office/editor/EditorToolbar.js'
import { EditorState } from './office/editor/editorState.js'
import { EditTool, type OfficeLayout } from './office/types.js'
import { isRotatable } from './office/layout/furnitureCatalog.js'
import { useExtensionMessages } from './hooks/useExtensionMessages.js'
import { PULSE_ANIMATION_DURATION_SEC } from './constants.js'
import { useEditorActions } from './hooks/useEditorActions.js'
import { useEditorKeyboard } from './hooks/useEditorKeyboard.js'
import { ZoomControls } from './components/ZoomControls.js'
import { BottomToolbar } from './components/BottomToolbar.js'
import { DebugView } from './components/DebugView.js'
import { FloorNavigator } from './components/FloorNavigator.js'
import { RoomLabels } from './components/RoomLabels.js'
import { AgentModeBadges } from './components/AgentModeBadges.js'
import { AgentLabels } from './components/AgentLabels.js'
import { AgentHoverCard } from './components/AgentHoverCard.js'
import { CommandHud } from './components/CommandHud.js'
import { LeaderFocusPanel } from './components/LeaderFocusPanel.js'
import { LeaderPods } from './components/LeaderPods.js'
import { DivisionSupportPods } from './components/DivisionSupportPods.js'
import { EscalationTrails } from './components/EscalationTrails.js'
import { AgentCommandConsole } from './components/AgentCommandConsole.js'
import { SubagentLifecycleBeacons } from './components/SubagentLifecycleBeacons.js'
import { ActivityZoneMarkers } from './components/ActivityZoneMarkers.js'
import { ObjectInteractionMarkers } from './components/ObjectInteractionMarkers.js'
import { pickFocusAgentId } from './components/focusAgent.js'
import { DEFAULT_FLOOR_ID, getFloorById, HQ_FLOORS } from './hq/floors.js'
import { deriveWorkMode } from './hq/workModes.js'
import type { ActivityZone, RenderMode, WorkMode } from './hq/types.js'
import { getCatalogEntry } from './office/layout/furnitureCatalog.js'
import { isWalkable } from './office/layout/tileMap.js'

const officeStateRef = { current: null as OfficeState | null }
const editorState = new EditorState()

interface AgentInfo {
  name: string
  title: string
  division: string
  task?: string
  status: string
  mode: WorkMode
  activeWorkstreams?: string[]
  supportingAgents?: Array<{ name: string; task: string; kind: 'cron' | 'event' | 'blocked' }>
  pendingInboxCount?: number
  recentSubagentCount?: number
  recentSubagentFailedCount?: number
  recentTimeoutCount?: number
  teamMembers?: string[]
}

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

interface UiPrefs {
  hudCollapsed: boolean
  floorRosterCollapsed: boolean
  workstreamsCollapsed: boolean
  hoverCardsEnabled: boolean
  focusPanelEnabled: boolean
  focusPanelCollapsed: boolean
  consoleEnabled: boolean
  consoleCollapsed: boolean
  renderMode: RenderMode
}

const UI_PREFS_KEY = 'alcub3-pixel-office-ui-prefs'
const DEFAULT_UI_PREFS: UiPrefs = {
  hudCollapsed: false,
  floorRosterCollapsed: false,
  workstreamsCollapsed: false,
  hoverCardsEnabled: true,
  focusPanelEnabled: true,
  focusPanelCollapsed: false,
  consoleEnabled: true,
  consoleCollapsed: false,
  renderMode: 'flat',
}

const MODE_PRIORITY: Record<WorkMode, number> = {
  blocked: 0,
  conversation: 1,
  event: 2,
  cron: 3,
  background: 4,
  idle: 5,
}

const PENTHOUSE_SURFACE_LIMIT = 6
const PENTHOUSE_SURFACE_WINDOW_MS = 6 * 60 * 60 * 1000

function inferSupportingAgents(
  activeWorkstreams: string[] | undefined,
  teamMembers: string[] | undefined,
): Array<{ name: string; task: string; kind: 'cron' | 'event' | 'blocked' }> {
  if (!activeWorkstreams || activeWorkstreams.length === 0 || !teamMembers || teamMembers.length === 0) {
    return []
  }

  const derived: Array<{ name: string; task: string; kind: 'cron' | 'event' | 'blocked' }> = []
  const seen = new Set<string>()

  for (const workstream of activeWorkstreams) {
    for (const member of teamMembers) {
      if (workstream.startsWith(`${member} · `) || workstream.startsWith(`${member} `)) {
        const task = workstream
          .replace(new RegExp(`^${member}\\s*[· ]\\s*`), '')
          .trim()
        if (seen.has(member)) continue
        seen.add(member)
        derived.push({ name: member, task, kind: 'cron' })
      }
    }
  }

  return derived
}

function getOfficeState(): OfficeState {
  if (!officeStateRef.current) {
    officeStateRef.current = new OfficeState()
  }
  return officeStateRef.current
}

function cloneLayout(layout: OfficeLayout): OfficeLayout {
  return {
    version: layout.version,
    cols: layout.cols,
    rows: layout.rows,
    tiles: [...layout.tiles],
    tileColors: layout.tileColors?.map((color) => (color ? { ...color } : null)),
    furniture: layout.furniture.map((item) => ({ ...item, color: item.color ? { ...item.color } : undefined })),
  }
}

function loadUiPrefs(): UiPrefs {
  if (typeof window === 'undefined') return DEFAULT_UI_PREFS
  try {
    const raw = window.localStorage.getItem(UI_PREFS_KEY)
    if (!raw) return DEFAULT_UI_PREFS
    return { ...DEFAULT_UI_PREFS, ...(JSON.parse(raw) as Partial<UiPrefs>) }
  } catch {
    return DEFAULT_UI_PREFS
  }
}

function matchesZone(zone: ActivityZone, info: AgentInfo): boolean {
  if (zone.modes && !zone.modes.includes(info.mode)) return false
  const haystack = [
    info.task,
    info.title,
    ...(info.activeWorkstreams ?? []),
    ...(info.supportingAgents?.map((support) => `${support.name} ${support.task}`) ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()

  if (!zone.keywords || zone.keywords.length === 0) {
    return true
  }
  return zone.keywords.some((keyword) => haystack.includes(keyword))
}

function pickActivityZone(currentFloor: ReturnType<typeof getFloorById>, info: AgentInfo): ActivityZone | null {
  const zones = currentFloor.activityZones
  if (zones.length === 0 || info.mode === 'idle') return null

  if ((info.mode === 'conversation' || (info.supportingAgents?.length ?? 0) > 0) && zones.length > 1) {
    const meetingZone = zones.find((zone) => /brief|review|coordination|planning|command/i.test(`${zone.label} ${zone.id}`))
    if (meetingZone) return meetingZone
  }

  const exact = zones.find((zone) => matchesZone(zone, info))
  if (exact) return exact

  const byMode = zones.find((zone) => !zone.modes || zone.modes.includes(info.mode))
  return byMode ?? zones[0] ?? null
}

function pickDestinationTile(
  officeState: OfficeState,
  currentFloor: ReturnType<typeof getFloorById>,
  zone: ActivityZone,
  _info: AgentInfo,
): { col: number; row: number; label: string } {
  const preferWhiteboard = /risk|brief|review|plan|intel|map|coordination|command/i.test(`${zone.label} ${zone.id}`)
  const preferCooler = /lounge|refresh/i.test(`${zone.label} ${zone.id}`)
  const preferDesk = !preferWhiteboard && !preferCooler

  const layout = currentFloor.layout
  const candidates = layout.furniture
    .map((item) => ({ item, entry: getCatalogEntry(item.type) }))
    .filter((candidate) => candidate.entry)
    .filter(({ item, entry }) => {
      const label = `${entry?.label ?? ''} ${item.type}`.toLowerCase()
      if (preferWhiteboard) return label.includes('whiteboard')
      if (preferCooler) return label.includes('cooler')
      if (preferDesk) return Boolean(entry?.isDesk || label.includes('pc') || label.includes('desk'))
      return true
    })
    .sort((left, right) => {
      const leftDistance = Math.abs(left.item.col - zone.col) + Math.abs(left.item.row - zone.row)
      const rightDistance = Math.abs(right.item.col - zone.col) + Math.abs(right.item.row - zone.row)
      return leftDistance - rightDistance
    })

  for (const { item, entry } of candidates) {
    if (!entry) continue
    const options: Array<{ col: number; row: number }> = []
    for (let dr = -1; dr <= entry.footprintH; dr++) {
      for (let dc = -1; dc <= entry.footprintW; dc++) {
        const col = item.col + dc
        const row = item.row + dr
        const onPerimeter = dr === -1 || dc === -1 || dr === entry.footprintH || dc === entry.footprintW
        if (!onPerimeter) continue
        if (!isWalkable(col, row, officeState.tileMap, officeState.blockedTiles)) continue
        options.push({ col, row })
      }
    }

    if (options.length > 0) {
      options.sort((left, right) => {
        const leftDistance = Math.abs(left.col - zone.col) + Math.abs(left.row - zone.row)
        const rightDistance = Math.abs(right.col - zone.col) + Math.abs(right.row - zone.row)
        return leftDistance - rightDistance
      })
      return { ...options[0], label: `${zone.label} · ${entry.label}` }
    }
  }

  return { col: zone.col, row: zone.row, label: zone.label }
}

const actionBarBtnStyle: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: '22px',
  background: 'var(--pixel-btn-bg)',
  color: 'var(--pixel-text-dim)',
  border: '2px solid transparent',
  borderRadius: 0,
  cursor: 'pointer',
}

const actionBarBtnDisabled: React.CSSProperties = {
  ...actionBarBtnStyle,
  opacity: 'var(--pixel-btn-disabled-opacity)',
  cursor: 'default',
}

function EditActionBar({ editor, editorState: es }: { editor: ReturnType<typeof useEditorActions>; editorState: EditorState }) {
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const undoDisabled = es.undoStack.length === 0
  const redoDisabled = es.redoStack.length === 0

  return (
    <div style={{
      position: 'absolute', top: 8, left: '50%', transform: 'translateX(-50%)',
      zIndex: 'var(--pixel-controls-z)', display: 'flex', gap: 4, alignItems: 'center',
      background: 'var(--pixel-bg)', border: '2px solid var(--pixel-border)',
      borderRadius: 0, padding: '4px 8px', boxShadow: 'var(--pixel-shadow)',
    }}>
      <button style={undoDisabled ? actionBarBtnDisabled : actionBarBtnStyle}
        onClick={undoDisabled ? undefined : editor.handleUndo} title="Undo (Ctrl+Z)">Undo</button>
      <button style={redoDisabled ? actionBarBtnDisabled : actionBarBtnStyle}
        onClick={redoDisabled ? undefined : editor.handleRedo} title="Redo (Ctrl+Y)">Redo</button>
      <button style={actionBarBtnStyle} onClick={editor.handleSave} title="Save layout">Save</button>
      {!showResetConfirm ? (
        <button style={actionBarBtnStyle} onClick={() => setShowResetConfirm(true)} title="Reset to last saved">Reset</button>
      ) : (
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <span style={{ fontSize: '22px', color: 'var(--pixel-reset-text)' }}>Reset?</span>
          <button style={{ ...actionBarBtnStyle, background: 'var(--pixel-danger-bg)', color: '#fff' }}
            onClick={() => { setShowResetConfirm(false); editor.handleReset() }}>Yes</button>
          <button style={actionBarBtnStyle} onClick={() => setShowResetConfirm(false)}>No</button>
        </div>
      )}
    </div>
  )
}

function App() {
  const editor = useEditorActions(getOfficeState, editorState)
  const isEditDirty = useCallback(() => editor.isEditMode && editor.isDirty, [editor.isEditMode, editor.isDirty])
  const officeState = getOfficeState()

  const {
    agents, selectedAgent, agentTools, agentStatuses,
    subagentTools, subagentCharacters, layoutReady, loadedAssets,
    workspaceFolders, agentDefs, agentStates, serverMeta,
    opsSnapshot,
  } = useExtensionMessages(getOfficeState, editor.setLastSavedLayout, isEditDirty)

  const [isDebugMode, setIsDebugMode] = useState(false)
  const [currentFloorId, setCurrentFloorId] = useState(DEFAULT_FLOOR_ID)
  const [sceneTick, setSceneTick] = useState(0)
  const [uiPrefs, setUiPrefs] = useState<UiPrefs>(() => loadUiPrefs())
  const handleToggleDebugMode = useCallback(() => setIsDebugMode((prev) => !prev), [])
  const updateUiPref = useCallback(<K extends Exclude<keyof UiPrefs, 'renderMode'>>(key: K) => {
    setUiPrefs((prev) => ({ ...prev, [key]: !prev[key] }))
  }, [])
  const toggleRenderMode = useCallback(() => {
    setUiPrefs((prev) => ({ ...prev, renderMode: prev.renderMode === 'flat' ? 'sim' : 'flat' }))
  }, [])

  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.localStorage.setItem(UI_PREFS_KEY, JSON.stringify(uiPrefs))
  }, [uiPrefs])

  const worldStyle = useMemo<React.CSSProperties>(() => {
    if (uiPrefs.renderMode === 'flat') {
      return {
        position: 'absolute',
        inset: 0,
      }
    }
    return {
      position: 'absolute',
      inset: 0,
      transform: 'perspective(1800px) rotateX(56deg) rotateZ(-32deg) scale(0.88)',
      transformOrigin: '50% 54%',
      filter: 'drop-shadow(0 32px 40px rgba(0,0,0,0.38)) saturate(1.04)',
    }
  }, [uiPrefs.renderMode])

  const [editorTickForKeyboard, setEditorTickForKeyboard] = useState(0)
  useEditorKeyboard(
    editor.isEditMode, editorState,
    editor.handleDeleteSelected, editor.handleRotateSelected,
    editor.handleToggleState, editor.handleUndo, editor.handleRedo,
    useCallback(() => setEditorTickForKeyboard((n) => n + 1), []),
    editor.handleToggleEditMode,
  )

  const currentFloor = useMemo(() => getFloorById(currentFloorId), [currentFloorId])

  const numericIdByAgentId = useMemo(() => {
    const map: Record<string, number> = {}
    agentDefs.forEach((def, index) => {
      map[def.id] = index + 1
    })
    return map
  }, [agentDefs])

  const agentInfo = useMemo(() => {
    const info: Record<number, AgentInfo> = {}
    agentDefs.forEach((def, index) => {
      const numericId = index + 1
      const state = agentStates.find((candidate) => candidate.id === def.id)
      const mode = deriveWorkMode(state ?? { id: def.id, status: 'idle', model: def.model })
      const supportingAgents = (state?.supportingAgents && state.supportingAgents.length > 0)
        ? state.supportingAgents
        : inferSupportingAgents(state?.activeWorkstreams, def.teamMembers)
      const ops = opsSnapshot?.byAgent?.[def.id]
      info[numericId] = {
        name: def.name,
        title: def.title,
        division: def.division,
        task: state?.currentTask,
        status: state?.status ?? 'idle',
        mode,
        activeWorkstreams: state?.activeWorkstreams,
        supportingAgents,
        pendingInboxCount: ops?.pendingInboxCount ?? 0,
        recentSubagentCount: ops?.recentSubagentCount ?? 0,
        recentSubagentFailedCount: ops?.recentSubagentFailedCount ?? 0,
        recentTimeoutCount: ops?.recentTimeoutCount ?? 0,
        teamMembers: def.teamMembers,
      }
    })
    return info
  }, [agentDefs, agentStates, opsSnapshot])

  const stateByAgentId = useMemo(() => {
    const map: Record<string, { lastSeen?: string }> = {}
    agentStates.forEach((state) => {
      map[state.id] = { lastSeen: state.lastSeen }
    })
    return map
  }, [agentStates])

  const workModes = useMemo(() => {
    const modes: Record<number, WorkMode> = {}
    Object.entries(agentInfo).forEach(([numericId, info]) => {
      modes[Number(numericId)] = info.mode
    })
    return modes
  }, [agentInfo])

  const visibleAgentIds = useMemo(() => {
    const base = new Set(currentFloor.residentAgents)
    if (currentFloor.id === 'penthouse') {
      const surfaced = agentDefs
        .map((def) => {
          const numericId = numericIdByAgentId[def.id]
          const mode = numericId ? workModes[numericId] : 'idle'
          const lastSeen = stateByAgentId[def.id]?.lastSeen
          return { id: def.id, mode, lastSeen: lastSeen ? Date.parse(lastSeen) : 0 }
        })
        .filter((candidate) => !currentFloor.residentAgents.includes(candidate.id))
        .filter((candidate) => candidate.mode === 'conversation' || candidate.mode === 'event' || candidate.mode === 'blocked')
        .filter((candidate) => candidate.lastSeen && Date.now() - candidate.lastSeen <= PENTHOUSE_SURFACE_WINDOW_MS)
        .sort((left, right) => {
          const modeDelta = MODE_PRIORITY[left.mode] - MODE_PRIORITY[right.mode]
          if (modeDelta !== 0) return modeDelta
          return right.lastSeen - left.lastSeen
        })
        .slice(0, PENTHOUSE_SURFACE_LIMIT)

      surfaced.forEach((candidate) => base.add(candidate.id))
    }
    return Array.from(base)
      .map((agentId) => numericIdByAgentId[agentId])
      .filter((numericId): numericId is number => typeof numericId === 'number')
  }, [currentFloor, agentDefs, numericIdByAgentId, stateByAgentId, workModes])

  const visibleSignature = useMemo(
    () => `${currentFloor.id}:${visibleAgentIds.join('|')}`,
    [currentFloor.id, visibleAgentIds],
  )

  const floorStats = useMemo(() => {
    const stats: Record<string, { residents: number; active: number }> = {}
    HQ_FLOORS.forEach((floor) => {
      const residentAgentIds = new Set(floor.residentAgents)
      if (floor.id === 'penthouse') {
        agentDefs
          .map((def) => {
            const numericId = numericIdByAgentId[def.id]
            const mode = numericId ? workModes[numericId] : 'idle'
            const lastSeen = stateByAgentId[def.id]?.lastSeen
            return { id: def.id, mode, lastSeen: lastSeen ? Date.parse(lastSeen) : 0 }
          })
          .filter((candidate) => !floor.residentAgents.includes(candidate.id))
          .filter((candidate) => candidate.mode === 'conversation' || candidate.mode === 'event' || candidate.mode === 'blocked')
          .filter((candidate) => candidate.lastSeen && Date.now() - candidate.lastSeen <= PENTHOUSE_SURFACE_WINDOW_MS)
          .sort((left, right) => {
            const modeDelta = MODE_PRIORITY[left.mode] - MODE_PRIORITY[right.mode]
            if (modeDelta !== 0) return modeDelta
            return right.lastSeen - left.lastSeen
          })
          .slice(0, PENTHOUSE_SURFACE_LIMIT)
          .forEach((candidate) => residentAgentIds.add(candidate.id))
      }

      const residentNumericIds = Array.from(residentAgentIds)
        .map((agentId) => numericIdByAgentId[agentId])
        .filter((numericId): numericId is number => typeof numericId === 'number')
      const active = residentNumericIds.reduce((count, numericId) => {
        const mode = workModes[numericId]
        return count + (mode && mode !== 'idle' ? 1 : 0)
      }, 0)
      stats[floor.id] = { residents: residentNumericIds.length, active }
    })
    return stats
  }, [agentDefs, numericIdByAgentId, stateByAgentId, workModes])

  const allAgentSummaries = useMemo<AgentSummary[]>(() => {
    const summaries: AgentSummary[] = []
    agentDefs.forEach((def, index) => {
      const numericId = index + 1
      const info = agentInfo[numericId]
      if (!info) return
      summaries.push({
        id: def.id,
        name: info.name,
        title: info.title,
        division: info.division,
        mode: info.mode,
        task: info.task,
        activeWorkstreams: info.activeWorkstreams,
        supportingAgents: info.supportingAgents,
        pendingInboxCount: info.pendingInboxCount,
        recentSubagentCount: info.recentSubagentCount,
        recentSubagentFailedCount: info.recentSubagentFailedCount,
        recentTimeoutCount: info.recentTimeoutCount,
      })
    })
    return summaries
  }, [agentDefs, agentInfo])

  const activeAgents = useMemo<AgentSummary[]>(() => {
    return [...allAgentSummaries]
      .filter((agent) => agent.mode !== 'idle' || (agent.activeWorkstreams && agent.activeWorkstreams.length > 0))
      .sort((left, right) => {
        const modeDelta = MODE_PRIORITY[left.mode] - MODE_PRIORITY[right.mode]
        if (modeDelta !== 0) return modeDelta
        return left.name.localeCompare(right.name)
      })
  }, [allAgentSummaries])

  const floorAgents = useMemo<AgentSummary[]>(() => {
    const summaries: AgentSummary[] = []
    visibleAgentIds.forEach((numericId) => {
      const def = agentDefs[numericId - 1]
      const info = agentInfo[numericId]
      if (!def || !info) return
      summaries.push({
        id: def.id,
        name: info.name,
        title: info.title,
        division: info.division,
        mode: info.mode,
        task: info.task,
        activeWorkstreams: info.activeWorkstreams,
        supportingAgents: info.supportingAgents,
        pendingInboxCount: info.pendingInboxCount,
        recentSubagentCount: info.recentSubagentCount,
        recentSubagentFailedCount: info.recentSubagentFailedCount,
        recentTimeoutCount: info.recentTimeoutCount,
      })
    })
    return summaries.sort((left, right) => {
      const modeDelta = MODE_PRIORITY[left.mode] - MODE_PRIORITY[right.mode]
      if (modeDelta !== 0) return modeDelta
      return left.name.localeCompare(right.name)
    })
  }, [visibleAgentIds, agentDefs, agentInfo])

  const focusAgentId = useMemo(
    () => pickFocusAgentId(officeState, agentInfo, visibleAgentIds),
    [officeState, agentInfo, visibleAgentIds],
  )

  const handoffTargets = useMemo(() => {
    if (!focusAgentId) return {}
    const info = agentInfo[focusAgentId]
    if (!info?.supportingAgents || info.supportingAgents.length === 0) return {}
    const counts: Record<string, number> = {}
    for (const support of info.supportingAgents) {
      const def = agentDefs.find((candidate) => {
        if (candidate.name === support.name) return true
        return (candidate.teamMembers ?? []).includes(support.name)
      })
      if (!def) continue
      const floor = HQ_FLOORS.find((candidate) => candidate.residentAgents.includes(def.id))
      if (!floor || floor.id === currentFloor.id) continue
      counts[floor.id] = (counts[floor.id] ?? 0) + 1
    }
    return counts
  }, [focusAgentId, agentInfo, agentDefs, currentFloor.id])

  const handoffTargetList = useMemo(() => {
    return Object.entries(handoffTargets)
      .map(([floorId, count]) => ({ floor: getFloorById(floorId).title, count }))
      .sort((left, right) => right.count - left.count)
  }, [handoffTargets])

  const travelRoutes = useMemo(() => {
    return Object.entries(handoffTargets)
      .map(([floorId, count]) => ({
        from: currentFloor.title,
        to: getFloorById(floorId).title,
        count,
      }))
      .sort((left, right) => right.count - left.count)
  }, [handoffTargets, currentFloor.title])

  const currentZoneAssignments = useMemo(() => {
    const counts: Record<string, number> = {}
    visibleAgentIds.forEach((numericId) => {
      const info = agentInfo[numericId]
      if (!info) return
      const zone = pickActivityZone(currentFloor, info)
      if (!zone) return
      counts[zone.id] = (counts[zone.id] ?? 0) + 1
    })
    return counts
  }, [visibleAgentIds, agentInfo, currentFloor])

  useEffect(() => {
    if (!layoutReady || agentDefs.length === 0) return

    const nextLayout = cloneLayout(currentFloor.layout)
    officeState.rebuildFromLayout(nextLayout)
    editor.setLastSavedLayout(nextLayout)
    officeState.loadRoster(
      visibleAgentIds.map((numericId) => {
        const def = agentDefs[numericId - 1]
        return {
          id: numericId,
          preferredSeatId: def ? currentFloor.seatAssignments[def.id] : undefined,
          folderName: def?.division,
        }
      }),
    )
    setSceneTick((tick) => tick + 1)
  }, [layoutReady, visibleSignature, currentFloor, officeState, agentDefs, visibleAgentIds, editor])

  useEffect(() => {
    if (!layoutReady) return
    visibleAgentIds.forEach((numericId) => {
      const info = agentInfo[numericId]
      if (!info) return
      const zone = pickActivityZone(currentFloor, info)
      if (zone) {
        const destination = pickDestinationTile(officeState, currentFloor, zone, info)
        officeState.setAgentDestination(numericId, destination.col, destination.row, destination.label)
      } else {
        officeState.clearAgentDestination(numericId)
      }
    })
  }, [layoutReady, visibleAgentIds, agentInfo, currentFloor, officeState])

  const handleClick = useCallback((agentId: number) => {
    const meta = officeState.subagentMeta.get(agentId)
    const focusId = meta ? meta.parentAgentId : agentId
    const def = agentDefs.find((_, i) => i + 1 === focusId)
    if (def) {
      console.log(`[Click] ${def.name} (${def.title})`)
    }
  }, [agentDefs, officeState])

  const handleCloseAgent = useCallback((_id: number) => {
    // No-op in standalone mode — agents are persistent
  }, [])

  const showRotateHint = editor.isEditMode && (() => {
    if (editorState.selectedFurnitureUid) {
      const item = officeState.getLayout().furniture.find((f) => f.uid === editorState.selectedFurnitureUid)
      if (item && isRotatable(item.type)) return true
    }
    if (editorState.activeTool === EditTool.FURNITURE_PLACE && isRotatable(editorState.selectedFurnitureType)) {
      return true
    }
    return false
  })()

  const onlineCount = agentStates.filter((agent) => agent.status !== 'offline').length
  const modeSummary = useMemo(() => {
    const counts: Record<WorkMode, number> = {
      conversation: 0,
      cron: 0,
      event: 0,
      background: 0,
      idle: 0,
      blocked: 0,
    }
    Object.values(workModes).forEach((mode) => { counts[mode] += 1 })
    return counts
  }, [workModes])

  void editorTickForKeyboard
  void sceneTick

  if (!layoutReady) {
    return (
      <div style={{
        width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
        background: '#1e1e2e', color: '#cdd6f4', fontFamily: 'monospace',
      }}>
        <div style={{ fontSize: '32px', marginBottom: 16 }}>🏢</div>
        <div style={{ fontSize: '16px' }}>Loading ALCUB3 Pixel Office...</div>
        <div style={{ fontSize: '12px', color: '#6c7086', marginTop: 8 }}>
          Connecting to OpenClaw gateway...
        </div>
      </div>
    )
  }

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden', background: 'radial-gradient(circle at top, rgba(246,196,99,0.12), transparent 18%), radial-gradient(circle at 20% 24%, rgba(97,211,255,0.13), transparent 22%), radial-gradient(circle at 80% 22%, rgba(127,227,178,0.10), transparent 20%), linear-gradient(180deg, #07101d 0%, #050912 44%, #03070d 100%)' }}>
      <style>{`
        @keyframes pixel-agents-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
        @keyframes pixel-office-trail-flow {
          from { stroke-dashoffset: 0; opacity: 0.28; }
          to { stroke-dashoffset: -24; opacity: 0.58; }
        }
        @keyframes pixel-office-beacon {
          0%, 100% { transform: scale(1); opacity: 0.9; }
          50% { transform: scale(1.45); opacity: 0.45; }
        }
        .pixel-agents-pulse { animation: pixel-agents-pulse ${PULSE_ANIMATION_DURATION_SEC}s ease-in-out infinite; }
        .pixel-office-trail-flow { animation: pixel-office-trail-flow 1.8s linear infinite; }
        .pixel-office-beacon { animation: pixel-office-beacon 1.6s ease-in-out infinite; transform-origin: center; }
      `}</style>
      <div style={{
        position: 'absolute',
        inset: 0,
        background: 'linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(180deg, rgba(255,255,255,0.015) 1px, transparent 1px)',
        backgroundSize: '84px 84px',
        opacity: 0.18,
        pointerEvents: 'none',
        zIndex: 2,
      }} />
      <div style={{
        position: 'absolute',
        inset: 0,
        background: 'linear-gradient(135deg, rgba(246,196,99,0.06), transparent 24%, transparent 76%, rgba(97,211,255,0.05))',
        mixBlendMode: 'screen',
        pointerEvents: 'none',
        zIndex: 3,
      }} />

      <CommandHud
        currentFloor={currentFloor}
        onlineCount={onlineCount}
        totalAgents={agentDefs.length}
        modeSummary={modeSummary}
        floorAgents={floorAgents}
        activeAgents={activeAgents}
        serverMeta={serverMeta}
        currentOrigin={window.location.origin}
        opsSnapshot={opsSnapshot}
        collapsed={uiPrefs.hudCollapsed}
        floorRosterCollapsed={uiPrefs.floorRosterCollapsed}
        workstreamsCollapsed={uiPrefs.workstreamsCollapsed}
        hoverCardsEnabled={uiPrefs.hoverCardsEnabled}
        focusPanelEnabled={uiPrefs.focusPanelEnabled}
        focusPanelCollapsed={uiPrefs.focusPanelCollapsed}
        consoleEnabled={uiPrefs.consoleEnabled}
        consoleCollapsed={uiPrefs.consoleCollapsed}
        onToggleCollapsed={() => updateUiPref('hudCollapsed')}
        onToggleFloorRoster={() => updateUiPref('floorRosterCollapsed')}
        onToggleWorkstreams={() => updateUiPref('workstreamsCollapsed')}
        onToggleHoverCards={() => updateUiPref('hoverCardsEnabled')}
        onToggleFocusPanel={() => updateUiPref('focusPanelEnabled')}
        onToggleFocusPanelCollapsed={() => updateUiPref('focusPanelCollapsed')}
        onToggleConsole={() => updateUiPref('consoleEnabled')}
        onToggleConsoleCollapsed={() => updateUiPref('consoleCollapsed')}
        renderMode={uiPrefs.renderMode}
        onToggleRenderMode={toggleRenderMode}
      />

      <FloorNavigator
        floors={HQ_FLOORS}
        currentFloorId={currentFloorId}
        onSelectFloor={setCurrentFloorId}
        floorStats={floorStats}
        handoffTargets={handoffTargets}
        travelRoutes={travelRoutes}
      />

      <div style={worldStyle}>
        <OfficeCanvas
          officeState={officeState}
          onClick={handleClick}
          isEditMode={editor.isEditMode}
          editorState={editorState}
          onEditorTileAction={editor.handleEditorTileAction}
          onEditorEraseAction={editor.handleEditorEraseAction}
          onEditorSelectionChange={editor.handleEditorSelectionChange}
          onDeleteSelected={editor.handleDeleteSelected}
          onRotateSelected={editor.handleRotateSelected}
          onDragMove={editor.handleDragMove}
          editorTick={editor.editorTick}
          zoom={editor.zoom}
          onZoomChange={editor.handleZoomChange}
          panRef={editor.panRef}
          interactive
        />

        <EscalationTrails
          officeState={officeState}
          currentFloor={currentFloor}
          visibleAgents={visibleAgentIds}
          workModes={workModes}
          containerRef={containerRef}
          zoom={editor.zoom}
          panRef={editor.panRef}
        />
        <ActivityZoneMarkers
          officeState={officeState}
          zones={currentFloor.activityZones}
          zoneCounts={currentZoneAssignments}
          containerRef={containerRef}
          zoom={editor.zoom}
          panRef={editor.panRef}
        />
        {uiPrefs.renderMode === 'sim' && (
          <ObjectInteractionMarkers
            officeState={officeState}
            visibleAgents={visibleAgentIds}
            containerRef={containerRef}
            zoom={editor.zoom}
            panRef={editor.panRef}
          />
        )}
        <RoomLabels officeState={officeState} roomLabels={currentFloor.roomLabels} containerRef={containerRef} zoom={editor.zoom} panRef={editor.panRef} />
        <DivisionSupportPods officeState={officeState} visibleAgents={visibleAgentIds} agentInfo={agentInfo} containerRef={containerRef} zoom={editor.zoom} panRef={editor.panRef} />
        <LeaderPods officeState={officeState} visibleAgents={visibleAgentIds} agentInfo={agentInfo} containerRef={containerRef} zoom={editor.zoom} panRef={editor.panRef} />
        <SubagentLifecycleBeacons officeState={officeState} visibleAgents={visibleAgentIds} agentInfo={agentInfo} containerRef={containerRef} zoom={editor.zoom} panRef={editor.panRef} />
        <AgentModeBadges officeState={officeState} visibleAgents={visibleAgentIds} workModes={workModes} containerRef={containerRef} zoom={editor.zoom} panRef={editor.panRef} />
        <AgentLabels officeState={officeState} visibleAgents={visibleAgentIds} agentInfo={agentInfo} containerRef={containerRef} zoom={editor.zoom} panRef={editor.panRef} />
        {uiPrefs.renderMode === 'flat' && uiPrefs.hoverCardsEnabled && (
          <AgentHoverCard officeState={officeState} agentInfo={agentInfo} containerRef={containerRef} zoom={editor.zoom} panRef={editor.panRef} />
        )}
      </div>
      {uiPrefs.focusPanelEnabled && (
        <LeaderFocusPanel
          officeState={officeState}
          agentInfo={agentInfo}
          visibleAgents={visibleAgentIds}
          containerRef={containerRef}
          handoffTargets={handoffTargetList}
          collapsed={uiPrefs.focusPanelCollapsed}
          onToggleCollapse={() => updateUiPref('focusPanelCollapsed')}
          onHide={() => setUiPrefs((prev) => ({ ...prev, focusPanelEnabled: false }))}
        />
      )}
      {uiPrefs.consoleEnabled && (
        <AgentCommandConsole
          officeState={officeState}
          agentInfo={agentInfo}
          visibleAgents={visibleAgentIds}
          collapsed={uiPrefs.consoleCollapsed}
          onToggleCollapse={() => updateUiPref('consoleCollapsed')}
          onHide={() => setUiPrefs((prev) => ({ ...prev, consoleEnabled: false }))}
        />
      )}

      <ZoomControls zoom={editor.zoom} onZoomChange={editor.handleZoomChange} />

      <div style={{
        position: 'absolute', inset: 0,
        background: 'var(--pixel-vignette)',
        pointerEvents: 'none', zIndex: 40,
      }} />

      <BottomToolbar
        isEditMode={editor.isEditMode}
        onOpenClaude={editor.handleOpenClaude}
        onToggleEditMode={editor.handleToggleEditMode}
        isDebugMode={isDebugMode}
        onToggleDebugMode={handleToggleDebugMode}
        workspaceFolders={workspaceFolders}
        serverMeta={serverMeta}
      />

      {editor.isEditMode && editor.isDirty && (
        <EditActionBar editor={editor} editorState={editorState} />
      )}

      {showRotateHint && (
        <div style={{
          position: 'absolute', top: 8, left: '50%',
          transform: editor.isDirty ? 'translateX(calc(-50% + 100px))' : 'translateX(-50%)',
          zIndex: 49, background: 'var(--pixel-hint-bg)', color: '#fff',
          fontSize: '20px', padding: '3px 8px', borderRadius: 0,
          border: '2px solid var(--pixel-accent)', boxShadow: 'var(--pixel-shadow)',
          pointerEvents: 'none', whiteSpace: 'nowrap',
        }}>
          Press <b>R</b> to rotate
        </div>
      )}

      {editor.isEditMode && (() => {
        const selUid = editorState.selectedFurnitureUid
        const selColor = selUid
          ? officeState.getLayout().furniture.find((f) => f.uid === selUid)?.color ?? null
          : null
        return (
          <EditorToolbar
            activeTool={editorState.activeTool}
            selectedTileType={editorState.selectedTileType}
            selectedFurnitureType={editorState.selectedFurnitureType}
            selectedFurnitureUid={selUid}
            selectedFurnitureColor={selColor}
            floorColor={editorState.floorColor}
            wallColor={editorState.wallColor}
            onToolChange={editor.handleToolChange}
            onTileTypeChange={editor.handleTileTypeChange}
            onFloorColorChange={editor.handleFloorColorChange}
            onWallColorChange={editor.handleWallColorChange}
            onSelectedFurnitureColorChange={editor.handleSelectedFurnitureColorChange}
            onFurnitureTypeChange={editor.handleFurnitureTypeChange}
            loadedAssets={loadedAssets}
          />
        )
      })()}

      <ToolOverlay
        officeState={officeState}
        agents={visibleAgentIds}
        agentTools={agentTools}
        subagentCharacters={subagentCharacters}
        containerRef={containerRef}
        zoom={editor.zoom}
        panRef={editor.panRef}
        onCloseAgent={handleCloseAgent}
      />

      {isDebugMode && (
        <DebugView
          agents={agents}
          selectedAgent={selectedAgent}
          agentTools={agentTools}
          agentStatuses={agentStatuses}
          subagentTools={subagentTools}
          onSelectAgent={() => {}}
        />
      )}
    </div>
  )
}

export default App
