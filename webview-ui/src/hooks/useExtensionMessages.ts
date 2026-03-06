// ALCUB3 Pixel Office — WebSocket-based agent state management
// Replaces VS Code extension message handler with OpenClaw gateway data

import { useState, useEffect, useRef } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import type { OfficeLayout, ToolActivity } from '../office/types.js'
import { buildDynamicCatalog } from '../office/layout/furnitureCatalog.js'
import { setFloorSprites } from '../office/floorTiles.js'
import { setWallSprites } from '../office/wallTiles.js'
import { setCharacterTemplates } from '../office/sprites/spriteData.js'
import { migrateLayoutColors } from '../office/layout/layoutSerializer.js'

export interface SubagentCharacter {
  id: number
  parentAgentId: number
  parentToolId: string
  label: string
}

export interface FurnitureAsset {
  id: string
  name: string
  label: string
  category: string
  file: string
  width: number
  height: number
  footprintW: number
  footprintH: number
  isDesk: boolean
  canPlaceOnWalls: boolean
  partOfGroup?: boolean
  groupId?: string
  canPlaceOnSurfaces?: boolean
  backgroundTiles?: number
}

export interface WorkspaceFolder {
  name: string
  path: string
}

export interface AgentDef {
  id: string
  name: string
  title: string
  division: string
  zone: string
  model: string
}

export interface AgentState {
  id: string
  status: 'idle' | 'working' | 'waiting' | 'error' | 'offline'
  lastSeen?: string
  currentTask?: string
  model?: string
}

export interface ServerMeta {
  appName: string
  publicUrl: string
  wsUrl: string
  localUrl: string
  agentCount: number
}

export interface ExtensionMessageState {
  agents: number[]
  selectedAgent: number | null
  agentTools: Record<number, ToolActivity[]>
  agentStatuses: Record<number, string>
  subagentTools: Record<number, Record<string, ToolActivity[]>>
  subagentCharacters: SubagentCharacter[]
  layoutReady: boolean
  loadedAssets?: { catalog: FurnitureAsset[]; sprites: Record<string, string[][]> }
  workspaceFolders: WorkspaceFolder[]
  agentDefs: AgentDef[]
  agentStates: AgentState[]
  serverMeta?: ServerMeta
}

// Map agent string IDs to numeric IDs for the pixel engine
const agentIdMap = new Map<string, number>()
let nextId = 1

function getNumericId(agentId: string): number {
  if (!agentIdMap.has(agentId)) {
    agentIdMap.set(agentId, nextId++)
  }
  return agentIdMap.get(agentId)!
}

export function useExtensionMessages(
  getOfficeState: () => OfficeState,
  onLayoutLoaded?: (layout: OfficeLayout) => void,
  _isEditDirty?: () => boolean,
): ExtensionMessageState {
  const [agents, setAgents] = useState<number[]>([])
  const [selectedAgent] = useState<number | null>(null)
  const [agentTools, setAgentTools] = useState<Record<number, ToolActivity[]>>({})
  const [agentStatuses, setAgentStatuses] = useState<Record<number, string>>({})
  const [subagentTools] = useState<Record<number, Record<string, ToolActivity[]>>>({})
  const [subagentCharacters] = useState<SubagentCharacter[]>([])
  const [layoutReady, setLayoutReady] = useState(false)
  const [loadedAssets, setLoadedAssets] = useState<{ catalog: FurnitureAsset[]; sprites: Record<string, string[][]> } | undefined>()
  const [agentDefs, setAgentDefs] = useState<AgentDef[]>([])
  const [agentStates, setAgentStates] = useState<AgentState[]>([])
  const [serverMeta, setServerMeta] = useState<ServerMeta | undefined>()

  const layoutReadyRef = useRef(false)
  const agentDefsRef = useRef<AgentDef[]>([])

  useEffect(() => {
    fetch('/api/meta')
      .then(async (response) => {
        if (!response.ok) return undefined
        return response.json() as Promise<ServerMeta>
      })
      .then((meta) => {
        if (meta) setServerMeta(meta)
      })
      .catch(() => {
        // Local UI still works without metadata.
      })
  }, [])

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      const msg = e.data
      if (!msg || !msg.type) return
      const os = getOfficeState()

      if (msg.type === 'state') {
        // Main state update from server
        const defs = msg.defs as AgentDef[] | undefined
        const states = msg.agents as AgentState[]

        if (defs && defs.length > 0) {
          agentDefsRef.current = defs
          setAgentDefs(defs)

          // Initialize layout on first defs received
          if (!layoutReadyRef.current) {
            // Load default layout
            onLayoutLoaded?.(os.getLayout())
            layoutReadyRef.current = true
            setLayoutReady(true)

            // Add all agents as characters
            const numericIds: number[] = []
            for (const def of defs) {
              const nid = getNumericId(def.id)
              numericIds.push(nid)
              os.addAgent(nid)
            }
            setAgents(numericIds)
          }
        }

        if (states) {
          setAgentStates(states)

          // Update agent statuses and tool states in the office
          const newStatuses: Record<number, string> = {}
          const newTools: Record<number, ToolActivity[]> = {}

          for (const state of states) {
            const nid = getNumericId(state.id)

            if (state.status === 'working') {
              os.setAgentActive(nid, true)
              os.setAgentTool(nid, 'Write') // typing animation
              newTools[nid] = [{ toolId: 'session', status: state.currentTask || 'Active', done: false }]
            } else if (state.status === 'waiting') {
              os.setAgentActive(nid, false)
              os.setAgentTool(nid, 'Read') // reading animation
              newStatuses[nid] = 'waiting'
            } else if (state.status === 'error') {
              os.setAgentActive(nid, false)
              os.setAgentTool(nid, null)
              os.showPermissionBubble(nid) // amber dots for error
              newStatuses[nid] = 'error'
            } else {
              // idle or offline
              os.setAgentActive(nid, false)
              os.setAgentTool(nid, null)
            }
          }

          setAgentStatuses(newStatuses)
          setAgentTools(newTools)
        }
      } else if (msg.type === 'layoutLoaded') {
        const rawLayout = msg.layout as OfficeLayout | null
        const layout = rawLayout && rawLayout.version === 1 ? migrateLayoutColors(rawLayout) : null
        if (layout) {
          os.rebuildFromLayout(layout)
          onLayoutLoaded?.(layout)
        }
        layoutReadyRef.current = true
        setLayoutReady(true)
      } else if (msg.type === 'characterSpritesLoaded') {
        const characters = msg.characters as Array<{ down: string[][][]; up: string[][][]; right: string[][][] }>
        setCharacterTemplates(characters)
      } else if (msg.type === 'floorTilesLoaded') {
        setFloorSprites(msg.sprites as string[][][])
      } else if (msg.type === 'wallTilesLoaded') {
        setWallSprites(msg.sprites as string[][][])
      } else if (msg.type === 'furnitureAssetsLoaded') {
        try {
          const catalog = msg.catalog as FurnitureAsset[]
          const sprites = msg.sprites as Record<string, string[][]>
          buildDynamicCatalog({ catalog, sprites })
          setLoadedAssets({ catalog, sprites })
        } catch (err) {
          console.error('Error processing furniture assets:', err)
        }
      }
    }

    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [getOfficeState])

  return {
    agents,
    selectedAgent,
    agentTools,
    agentStatuses,
    subagentTools,
    subagentCharacters,
    layoutReady,
    loadedAssets,
    workspaceFolders: [],
    agentDefs,
    agentStates,
    serverMeta,
  }
}
