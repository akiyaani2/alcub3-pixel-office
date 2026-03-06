import type { FloorColor, OfficeLayout, PlacedFurniture } from '../office/types.js'
import { FurnitureType, TileType } from '../office/types.js'
import type { FloorDefinition } from './types.js'

const WALL = TileType.WALL
const FLOOR_A = TileType.FLOOR_1
const FLOOR_B = TileType.FLOOR_2
const FLOOR_C = TileType.FLOOR_3
const FLOOR_D = TileType.FLOOR_4

const GLASS_STEEL: FloorColor = { h: 210, s: 28, b: 8, c: 6 }
const CARBON: FloorColor = { h: 220, s: 18, b: -18, c: 10 }
const AURIC: FloorColor = { h: 38, s: 52, b: 12, c: 8 }
const MARKET_BLUE: FloorColor = { h: 208, s: 42, b: 8, c: 6 }
const MARKET_RED: FloorColor = { h: 8, s: 38, b: 4, c: 8 }
const INTEL_GREEN: FloorColor = { h: 155, s: 34, b: 0, c: 5 }
const DATA_CYAN: FloorColor = { h: 190, s: 40, b: 0, c: 6 }
const ENGINEERING_ORANGE: FloorColor = { h: 28, s: 48, b: 6, c: 10 }
const INFRA_VIOLET: FloorColor = { h: 250, s: 35, b: -10, c: 8 }
const STUDIO_ROSE: FloorColor = { h: 330, s: 28, b: 6, c: 0 }
const NEUTRAL_LIGHT: FloorColor = { h: 42, s: 18, b: 18, c: 2 }
const LOBBY_GOLD: FloorColor = { h: 32, s: 26, b: 22, c: 4 }
const LAB_EMBER: FloorColor = { h: 14, s: 34, b: -6, c: 12 }

interface MutableLayout {
  cols: number
  rows: number
  tiles: number[]
  tileColors: Array<FloorColor | null>
  furniture: PlacedFurniture[]
}

function key(prefix: string, suffix: string): string {
  return `${prefix}-${suffix}`
}

function createEmptyLayout(cols = 34, rows = 22, fill: { tile: number; color: FloorColor }): MutableLayout {
  const tiles: number[] = []
  const tileColors: Array<FloorColor | null> = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const isBorder = r === 0 || c === 0 || r === rows - 1 || c === cols - 1
      tiles.push(isBorder ? WALL : fill.tile)
      tileColors.push(isBorder ? null : fill.color)
    }
  }
  return { cols, rows, tiles, tileColors, furniture: [] }
}

function setTile(layout: MutableLayout, col: number, row: number, tile: number, color: FloorColor | null): void {
  if (col < 0 || row < 0 || col >= layout.cols || row >= layout.rows) return
  const idx = row * layout.cols + col
  layout.tiles[idx] = tile
  layout.tileColors[idx] = color
}

function fillRect(layout: MutableLayout, col: number, row: number, width: number, height: number, tile: number, color: FloorColor): void {
  for (let r = row; r < row + height; r++) {
    for (let c = col; c < col + width; c++) {
      setTile(layout, c, r, tile, color)
    }
  }
}

function verticalWall(layout: MutableLayout, col: number, startRow: number, endRow: number, doorRows: number[] = []): void {
  const doors = new Set(doorRows)
  for (let r = startRow; r <= endRow; r++) {
    setTile(layout, col, r, doors.has(r) ? FLOOR_D : WALL, doors.has(r) ? NEUTRAL_LIGHT : null)
  }
}

function horizontalWall(layout: MutableLayout, row: number, startCol: number, endCol: number, doorCols: number[] = []): void {
  const doors = new Set(doorCols)
  for (let c = startCol; c <= endCol; c++) {
    setTile(layout, c, row, doors.has(c) ? FLOOR_D : WALL, doors.has(c) ? NEUTRAL_LIGHT : null)
  }
}

function add(layout: MutableLayout, item: PlacedFurniture): void {
  layout.furniture.push(item)
}

function addWorkstation(
  layout: MutableLayout,
  prefix: string,
  col: number,
  row: number,
  chairSide: 'south' | 'north' | 'west' | 'east' = 'south',
  includeLamp = true,
): string {
  add(layout, { uid: key(prefix, 'desk'), type: FurnitureType.DESK, col, row })
  add(layout, { uid: key(prefix, 'pc'), type: FurnitureType.PC, col, row })
  if (includeLamp) add(layout, { uid: key(prefix, 'lamp'), type: FurnitureType.LAMP, col: col + 1, row })

  const chairPos = {
    south: { col, row: row + 2 },
    north: { col, row: row - 1 },
    west: { col: col - 1, row },
    east: { col: col + 2, row },
  }[chairSide]

  const chairUid = key(prefix, 'chair')
  add(layout, { uid: chairUid, type: FurnitureType.CHAIR, col: chairPos.col, row: chairPos.row })
  return chairUid
}

function addBookshelfWall(layout: MutableLayout, prefix: string, col: number, row: number, count: number, vertical = false): void {
  for (let i = 0; i < count; i++) {
    add(layout, {
      uid: key(prefix, `shelf-${i + 1}`),
      type: FurnitureType.BOOKSHELF,
      col: vertical ? col : col + i,
      row: vertical ? row + i * 2 : row,
    })
  }
}

function addPlants(layout: MutableLayout, prefix: string, coords: Array<[number, number]>): void {
  coords.forEach(([col, row], i) => add(layout, { uid: key(prefix, `plant-${i + 1}`), type: FurnitureType.PLANT, col, row }))
}

function addWhiteboard(layout: MutableLayout, prefix: string, col: number, row: number): void {
  add(layout, { uid: key(prefix, 'whiteboard'), type: FurnitureType.WHITEBOARD, col, row })
}

function addCooler(layout: MutableLayout, prefix: string, col: number, row: number): void {
  add(layout, { uid: key(prefix, 'cooler'), type: FurnitureType.COOLER, col, row })
}

function finalize(layout: MutableLayout): OfficeLayout {
  return {
    version: 1,
    cols: layout.cols,
    rows: layout.rows,
    tiles: layout.tiles as OfficeLayout['tiles'],
    tileColors: layout.tileColors,
    furniture: layout.furniture,
  }
}

function buildPenthouse(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_A, color: GLASS_STEEL })
  fillRect(layout, 2, 2, 10, 7, FLOOR_B, AURIC)
  fillRect(layout, 13, 2, 21, 8, FLOOR_A, GLASS_STEEL)
  fillRect(layout, 2, 10, 13, 7, FLOOR_C, CARBON)
  fillRect(layout, 16, 11, 18, 6, FLOOR_D, NEUTRAL_LIGHT)
  fillRect(layout, 2, 18, 32, 4, FLOOR_B, GLASS_STEEL)

  verticalWall(layout, 12, 2, 16, [5, 13])
  verticalWall(layout, 15, 10, 21, [14, 19])
  horizontalWall(layout, 17, 2, 33, [10, 24, 29])

  const seatAssignments: Record<string, string> = {}
  seatAssignments.friday = addWorkstation(layout, 'penthouse-friday', 4, 4)
  seatAssignments.amanda = addWorkstation(layout, 'penthouse-amanda', 8, 4)
  seatAssignments.maren = addWorkstation(layout, 'penthouse-maren', 4, 12)
  seatAssignments.ravi = addWorkstation(layout, 'penthouse-ravi', 8, 12)

  seatAssignments.helena = addWorkstation(layout, 'surface-helena', 18, 12, 'south', false)
  seatAssignments.victoria = addWorkstation(layout, 'surface-victoria', 22, 12, 'south', false)
  seatAssignments.kai = addWorkstation(layout, 'surface-kai', 26, 12, 'south', false)
  seatAssignments.nadia = addWorkstation(layout, 'surface-nadia', 30, 12, 'south', false)
  seatAssignments.aisha = addWorkstation(layout, 'surface-aisha', 18, 18, 'south', false)
  seatAssignments.zara = addWorkstation(layout, 'surface-zara', 22, 18, 'south', false)
  seatAssignments.corrine = addWorkstation(layout, 'surface-corrine', 26, 18, 'south', false)
  seatAssignments.marcus = addWorkstation(layout, 'surface-marcus', 30, 18, 'south', false)

  addWorkstation(layout, 'penthouse-brief-a', 18, 4, 'south', false)
  addWorkstation(layout, 'penthouse-brief-b', 22, 4, 'south', false)
  addWorkstation(layout, 'penthouse-brief-c', 26, 4, 'south', false)
  addWorkstation(layout, 'penthouse-brief-d', 30, 4, 'south', false)
  addBookshelfWall(layout, 'penthouse', 31, 3, 2, true)
  addBookshelfWall(layout, 'penthouse-library', 2, 19, 3)
  addWhiteboard(layout, 'penthouse-strategy', 18, 1)
  addWhiteboard(layout, 'penthouse-briefing', 24, 1)
  addWhiteboard(layout, 'penthouse-terrace', 28, 10)
  addCooler(layout, 'penthouse-refresh', 33, 14)
  addPlants(layout, 'penthouse', [[2, 2], [11, 2], [33, 2], [33, 21], [2, 21], [15, 21]])

  return {
    id: 'penthouse',
    level: '1',
    title: 'Penthouse Command Nexus',
    subtitle: 'Chairman oversight, executive escalation, live mission control',
    accent: '#f6c463',
    layout: finalize(layout),
    roomLabels: [
      { id: 'chairman', label: 'Chairman Suite', col: 4, row: 3, tone: 'executive' },
      { id: 'friday', label: 'F.R.I.D.A.Y. Station', col: 4, row: 11, tone: 'data' },
      { id: 'command', label: 'Command Deck', col: 16, row: 3, tone: 'executive' },
      { id: 'briefing', label: 'Executive Briefing', col: 16, row: 11, tone: 'neutral' },
      { id: 'prototype', label: 'Prototype Lab', col: 16, row: 18, tone: 'engineering' },
    ],
    seatAssignments,
    residentAgents: ['friday', 'amanda', 'maren', 'ravi'],
  }
}

function buildMarkets(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_A, color: MARKET_BLUE })
  fillRect(layout, 2, 2, 21, 12, FLOOR_A, MARKET_BLUE)
  fillRect(layout, 24, 2, 10, 12, FLOOR_B, MARKET_RED)
  fillRect(layout, 2, 15, 32, 7, FLOOR_C, CARBON)
  verticalWall(layout, 23, 2, 13, [6, 10])
  horizontalWall(layout, 14, 2, 33, [8, 17, 28])

  const seatAssignments: Record<string, string> = {}
  seatAssignments.helena = addWorkstation(layout, 'markets-helena', 4, 4)
  addWorkstation(layout, 'markets-pod-1', 8, 4)
  addWorkstation(layout, 'markets-pod-2', 12, 4)
  addWorkstation(layout, 'markets-pod-3', 16, 4)
  addWorkstation(layout, 'markets-risk', 4, 9)
  addWorkstation(layout, 'markets-crypto', 8, 9)
  addWorkstation(layout, 'markets-options', 12, 9)
  addWorkstation(layout, 'markets-futures', 16, 9)
  seatAssignments.corrine = addWorkstation(layout, 'markets-corrine', 26, 4)
  addWorkstation(layout, 'markets-compliance', 29, 4)
  addWorkstation(layout, 'markets-pnl', 26, 9)
  addWorkstation(layout, 'markets-watch', 29, 9)
  addWhiteboard(layout, 'markets-heatmap', 25, 1)
  addWhiteboard(layout, 'markets-macro', 29, 1)
  addBookshelfWall(layout, 'markets', 28, 16, 2)
  addCooler(layout, 'markets', 33, 18)
  addPlants(layout, 'markets', [[2, 2], [33, 2], [2, 21], [33, 21]])

  return {
    id: 'markets',
    level: '2',
    title: 'Capital Markets Floor',
    subtitle: 'Trading, risk, macro, crypto, options, execution',
    accent: '#61d3ff',
    layout: finalize(layout),
    roomLabels: [
      { id: 'trading', label: 'Trading Floor', col: 4, row: 3, tone: 'market' },
      { id: 'macro', label: 'Macro / Risk Wall', col: 24, row: 3, tone: 'market' },
      { id: 'execution', label: 'Execution Rail', col: 4, row: 16, tone: 'market' },
      { id: 'review', label: 'PnL Review Pod', col: 24, row: 16, tone: 'market' },
    ],
    seatAssignments,
    residentAgents: ['helena'],
  }
}

function buildIntel(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_B, color: INTEL_GREEN })
  fillRect(layout, 2, 2, 15, 12, FLOOR_B, INTEL_GREEN)
  fillRect(layout, 18, 2, 16, 12, FLOOR_A, GLASS_STEEL)
  fillRect(layout, 2, 15, 32, 7, FLOOR_C, CARBON)
  verticalWall(layout, 17, 2, 13, [7, 10])
  horizontalWall(layout, 14, 2, 33, [13, 25])

  const seatAssignments: Record<string, string> = {}
  seatAssignments.victoria = addWorkstation(layout, 'intel-victoria', 4, 4)
  addWorkstation(layout, 'intel-yara', 8, 4)
  addWorkstation(layout, 'intel-watch', 12, 4)
  addWorkstation(layout, 'intel-dossiers', 4, 9)
  addWorkstation(layout, 'intel-alerts', 8, 9)
  addWorkstation(layout, 'intel-sigint', 20, 4)
  addWorkstation(layout, 'intel-geo', 24, 4)
  addWorkstation(layout, 'intel-econ', 28, 4)
  addWorkstation(layout, 'intel-scenarios', 20, 9)
  addWorkstation(layout, 'intel-briefing', 24, 9)
  addWhiteboard(layout, 'intel-map', 19, 1)
  addWhiteboard(layout, 'intel-global', 24, 1)
  addBookshelfWall(layout, 'intel-library', 30, 16, 2)
  addCooler(layout, 'intel', 33, 18)
  addPlants(layout, 'intel', [[2, 21], [33, 2], [33, 21]])

  return {
    id: 'intelligence',
    level: '3',
    title: 'Intelligence War Room',
    subtitle: 'Signals, maps, planning, geopolitical synthesis',
    accent: '#7fe3b2',
    layout: finalize(layout),
    roomLabels: [
      { id: 'war-room', label: 'War Room', col: 4, row: 3, tone: 'intel' },
      { id: 'signal-bay', label: 'Signal Triage', col: 19, row: 3, tone: 'intel' },
      { id: 'dossier', label: 'Dossier Library', col: 4, row: 16, tone: 'intel' },
      { id: 'planning', label: 'Planning Chamber', col: 19, row: 16, tone: 'intel' },
    ],
    seatAssignments,
    residentAgents: ['victoria'],
  }
}

function buildData(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_A, color: DATA_CYAN })
  fillRect(layout, 2, 2, 11, 12, FLOOR_A, DATA_CYAN)
  fillRect(layout, 14, 2, 10, 12, FLOOR_B, GLASS_STEEL)
  fillRect(layout, 25, 2, 9, 12, FLOOR_C, CARBON)
  fillRect(layout, 2, 15, 32, 7, FLOOR_D, NEUTRAL_LIGHT)
  verticalWall(layout, 13, 2, 13, [7])
  verticalWall(layout, 24, 2, 13, [7])
  horizontalWall(layout, 14, 2, 33, [10, 22, 29])

  const seatAssignments: Record<string, string> = {}
  seatAssignments.aisha = addWorkstation(layout, 'data-aisha', 4, 4)
  addWorkstation(layout, 'data-factors', 8, 4)
  addWorkstation(layout, 'data-features', 4, 9)
  addWorkstation(layout, 'data-attribution', 8, 9)
  addWorkstation(layout, 'data-ml', 16, 4)
  addWorkstation(layout, 'data-eval', 20, 4)
  addWorkstation(layout, 'data-regime', 16, 9)
  addWorkstation(layout, 'data-quality', 20, 9)
  addWorkstation(layout, 'data-warehouse', 27, 4)
  addWorkstation(layout, 'data-observability', 27, 9)
  addWhiteboard(layout, 'data-models', 4, 1)
  addWhiteboard(layout, 'data-pipeline', 16, 1)
  addWhiteboard(layout, 'data-warehouse-wall', 27, 1)
  addBookshelfWall(layout, 'data', 29, 16, 2)
  addCooler(layout, 'data', 33, 18)
  addPlants(layout, 'data', [[3, 17], [12, 17], [33, 21]])

  return {
    id: 'data-ai',
    level: '4',
    title: 'Data + AI Lab',
    subtitle: 'Pipelines, models, evaluation, experiments, factor research',
    accent: '#63d9ff',
    layout: finalize(layout),
    roomLabels: [
      { id: 'factor-bench', label: 'Factor Bench', col: 4, row: 3, tone: 'data' },
      { id: 'model-lab', label: 'Model Lab', col: 15, row: 3, tone: 'data' },
      { id: 'warehouse', label: 'Warehouse Rail', col: 26, row: 3, tone: 'data' },
      { id: 'review', label: 'Evaluation Deck', col: 4, row: 16, tone: 'data' },
    ],
    seatAssignments,
    residentAgents: ['aisha'],
  }
}

function buildEngineering(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_B, color: ENGINEERING_ORANGE })
  fillRect(layout, 2, 2, 12, 12, FLOOR_B, ENGINEERING_ORANGE)
  fillRect(layout, 15, 2, 19, 8, FLOOR_A, GLASS_STEEL)
  fillRect(layout, 15, 11, 19, 11, FLOOR_C, CARBON)
  fillRect(layout, 2, 15, 12, 7, FLOOR_D, NEUTRAL_LIGHT)
  verticalWall(layout, 14, 2, 21, [6, 17])
  horizontalWall(layout, 10, 15, 33, [23, 28])

  const seatAssignments: Record<string, string> = {}
  seatAssignments.kai = addWorkstation(layout, 'eng-kai', 4, 4)
  seatAssignments.nadia = addWorkstation(layout, 'eng-nadia', 8, 4)
  addWorkstation(layout, 'eng-build', 4, 9)
  addWorkstation(layout, 'eng-integrations', 8, 9)
  addWorkstation(layout, 'eng-release', 18, 4)
  addWorkstation(layout, 'eng-test-a', 22, 4)
  addWorkstation(layout, 'eng-test-b', 26, 4)
  addWorkstation(layout, 'eng-arch', 18, 13)
  addWorkstation(layout, 'eng-review', 22, 13)
  addWorkstation(layout, 'eng-lab', 26, 13)
  addWorkstation(layout, 'eng-staging', 30, 13)
  addWhiteboard(layout, 'eng-arch-wall', 18, 1)
  addWhiteboard(layout, 'eng-release-wall', 23, 10)
  addWhiteboard(layout, 'eng-test-wall', 28, 10)
  addBookshelfWall(layout, 'eng', 3, 17, 2)
  addCooler(layout, 'eng', 12, 19)
  addPlants(layout, 'eng', [[2, 2], [33, 2], [33, 21]])

  return {
    id: 'engineering',
    level: '5',
    title: 'Engineering + TPM Floor',
    subtitle: 'Build systems, testing, releases, integration, architecture',
    accent: '#ffb062',
    layout: finalize(layout),
    roomLabels: [
      { id: 'core-eng', label: 'Core Engineering', col: 4, row: 3, tone: 'engineering' },
      { id: 'release', label: 'Release Control', col: 18, row: 3, tone: 'engineering' },
      { id: 'testing', label: 'Computer Testing Room', col: 18, row: 12, tone: 'engineering' },
      { id: 'integration', label: 'Integration Bench', col: 3, row: 16, tone: 'engineering' },
    ],
    seatAssignments,
    residentAgents: ['kai', 'nadia'],
  }
}

function buildInfrastructure(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_A, color: INFRA_VIOLET })
  fillRect(layout, 2, 2, 13, 19, FLOOR_A, INFRA_VIOLET)
  fillRect(layout, 16, 2, 18, 8, FLOOR_C, CARBON)
  fillRect(layout, 16, 11, 18, 10, FLOOR_B, GLASS_STEEL)
  verticalWall(layout, 15, 2, 21, [6, 14])
  horizontalWall(layout, 10, 16, 33, [23, 29])

  const seatAssignments: Record<string, string> = {}
  seatAssignments.zara = addWorkstation(layout, 'infra-zara', 4, 4)
  addWorkstation(layout, 'infra-noc', 8, 4)
  addWorkstation(layout, 'infra-alert', 4, 9)
  addWorkstation(layout, 'infra-network', 8, 9)
  addWorkstation(layout, 'infra-vault', 4, 14)
  addWorkstation(layout, 'infra-incident', 19, 4)
  addWorkstation(layout, 'infra-cloud', 23, 4)
  addWorkstation(layout, 'infra-secure', 27, 4)
  addWorkstation(layout, 'infra-sre', 19, 13)
  addWorkstation(layout, 'infra-server', 23, 13)
  addWorkstation(layout, 'infra-edge', 27, 13)
  addWhiteboard(layout, 'infra-status', 18, 1)
  addWhiteboard(layout, 'infra-response', 20, 10)
  addWhiteboard(layout, 'infra-cloud-wall', 27, 10)
  addBookshelfWall(layout, 'infra-racks', 31, 12, 2, true)
  addCooler(layout, 'infra', 13, 18)
  addPlants(layout, 'infra', [[2, 21], [33, 21]])

  return {
    id: 'infrastructure',
    level: '6',
    title: 'Infrastructure + Security Ops',
    subtitle: 'NOC, incidents, server health, keys, cloud operations',
    accent: '#a07cff',
    layout: finalize(layout),
    roomLabels: [
      { id: 'noc', label: 'Network Ops', col: 4, row: 3, tone: 'infra' },
      { id: 'incident', label: 'Incident Response', col: 18, row: 3, tone: 'infra' },
      { id: 'server', label: 'Server Hall', col: 18, row: 12, tone: 'infra' },
      { id: 'vault', label: 'Access Vault', col: 4, row: 16, tone: 'infra' },
    ],
    seatAssignments,
    residentAgents: ['zara'],
  }
}

function buildOperations(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_B, color: STUDIO_ROSE })
  fillRect(layout, 2, 2, 12, 12, FLOOR_B, STUDIO_ROSE)
  fillRect(layout, 15, 2, 9, 12, FLOOR_D, NEUTRAL_LIGHT)
  fillRect(layout, 25, 2, 9, 12, FLOOR_A, GLASS_STEEL)
  fillRect(layout, 2, 15, 32, 7, FLOOR_C, CARBON)
  verticalWall(layout, 14, 2, 13, [7])
  verticalWall(layout, 24, 2, 13, [7])
  horizontalWall(layout, 14, 2, 33, [8, 18, 29])

  const seatAssignments: Record<string, string> = {}
  seatAssignments.corrine = addWorkstation(layout, 'ops-corrine', 4, 4)
  addWorkstation(layout, 'ops-finance', 8, 4)
  addWorkstation(layout, 'ops-budget', 4, 9)
  addWorkstation(layout, 'ops-legal', 8, 9)
  seatAssignments.marcus = addWorkstation(layout, 'ops-marcus', 17, 4)
  addWorkstation(layout, 'ops-coord', 17, 9)
  addWorkstation(layout, 'ops-studio-a', 27, 4)
  addWorkstation(layout, 'ops-studio-b', 30, 4)
  addWorkstation(layout, 'ops-review-a', 27, 9)
  addWorkstation(layout, 'ops-review-b', 30, 9)
  addWhiteboard(layout, 'ops-finance-wall', 4, 1)
  addWhiteboard(layout, 'ops-coord-wall', 16, 1)
  addWhiteboard(layout, 'ops-studio-wall', 27, 1)
  addBookshelfWall(layout, 'ops', 28, 16, 2)
  addCooler(layout, 'ops', 33, 18)
  addPlants(layout, 'ops', [[2, 2], [33, 2], [33, 21]])

  return {
    id: 'operations',
    level: '7',
    title: 'Finance + Brand + Coordination',
    subtitle: 'Finance suite, content studio, planning, operating cadence',
    accent: '#ff8cb9',
    layout: finalize(layout),
    roomLabels: [
      { id: 'finance', label: 'Finance Suite', col: 4, row: 3, tone: 'neutral' },
      { id: 'coordination', label: 'Coordination Hub', col: 16, row: 3, tone: 'studio' },
      { id: 'studio', label: 'Content Studio', col: 26, row: 3, tone: 'studio' },
      { id: 'review', label: 'Review Lounge', col: 4, row: 16, tone: 'studio' },
    ],
    seatAssignments,
    residentAgents: ['corrine', 'marcus'],
  }
}

function buildLobby(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_B, color: LOBBY_GOLD })
  fillRect(layout, 2, 2, 14, 9, FLOOR_B, LOBBY_GOLD)
  fillRect(layout, 17, 2, 17, 9, FLOOR_A, GLASS_STEEL)
  fillRect(layout, 2, 12, 32, 10, FLOOR_D, NEUTRAL_LIGHT)
  verticalWall(layout, 16, 2, 10, [6])
  horizontalWall(layout, 11, 2, 33, [12, 21, 29])

  addWorkstation(layout, 'lobby-concierge', 4, 4)
  addWorkstation(layout, 'lobby-demo-a', 19, 4)
  addWorkstation(layout, 'lobby-demo-b', 24, 4)
  addWorkstation(layout, 'lobby-demo-c', 29, 4)
  addWhiteboard(layout, 'lobby-brand-wall', 4, 1)
  addWhiteboard(layout, 'lobby-timeline', 20, 1)
  addBookshelfWall(layout, 'lobby-display', 27, 14, 2)
  addCooler(layout, 'lobby', 33, 18)
  addPlants(layout, 'lobby', [[2, 2], [15, 2], [33, 2], [2, 21], [33, 21]])

  return {
    id: 'lobby',
    level: '8',
    title: 'Arrival Lobby + Showcase',
    subtitle: 'Brand wall, demos, visitor briefings, flagship presentation space',
    accent: '#f0c884',
    layout: finalize(layout),
    roomLabels: [
      { id: 'arrival', label: 'Arrival Lobby', col: 4, row: 3, tone: 'neutral' },
      { id: 'showcase', label: 'Showcase Bay', col: 18, row: 3, tone: 'executive' },
      { id: 'demo', label: 'Demo Theatre', col: 4, row: 14, tone: 'neutral' },
    ],
    seatAssignments: {},
    residentAgents: [],
  }
}

function buildSublevel(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_C, color: LAB_EMBER })
  fillRect(layout, 2, 2, 14, 20, FLOOR_C, LAB_EMBER)
  fillRect(layout, 17, 2, 17, 9, FLOOR_A, GLASS_STEEL)
  fillRect(layout, 17, 12, 17, 10, FLOOR_B, CARBON)
  verticalWall(layout, 16, 2, 21, [6, 17])
  horizontalWall(layout, 11, 17, 33, [24, 29])

  addWorkstation(layout, 'sublevel-sim-a', 4, 4)
  addWorkstation(layout, 'sublevel-sim-b', 8, 4)
  addWorkstation(layout, 'sublevel-proto-a', 4, 9)
  addWorkstation(layout, 'sublevel-proto-b', 8, 9)
  addWorkstation(layout, 'sublevel-hw-a', 19, 4)
  addWorkstation(layout, 'sublevel-hw-b', 23, 4)
  addWorkstation(layout, 'sublevel-drill-a', 19, 14)
  addWorkstation(layout, 'sublevel-drill-b', 23, 14)
  addWhiteboard(layout, 'sublevel-lab-wall', 4, 1)
  addWhiteboard(layout, 'sublevel-drill-wall', 19, 11)
  addBookshelfWall(layout, 'sublevel-storage', 29, 14, 2)
  addCooler(layout, 'sublevel', 33, 19)
  addPlants(layout, 'sublevel', [[2, 2], [2, 21], [33, 2], [33, 21]])

  return {
    id: 'sublevel',
    level: 'S1',
    title: 'Experimental Sublevel',
    subtitle: 'Simulation, hardware testing, crisis drills, prototype containment',
    accent: '#ff9363',
    layout: finalize(layout),
    roomLabels: [
      { id: 'sim', label: 'Simulation Bay', col: 4, row: 3, tone: 'engineering' },
      { id: 'hardware', label: 'Hardware Test Lab', col: 18, row: 3, tone: 'engineering' },
      { id: 'drill', label: 'Crisis Drill Room', col: 18, row: 13, tone: 'infra' },
    ],
    seatAssignments: {},
    residentAgents: [],
  }
}

export const HQ_FLOORS: FloorDefinition[] = [
  buildPenthouse(),
  buildMarkets(),
  buildIntel(),
  buildData(),
  buildEngineering(),
  buildInfrastructure(),
  buildOperations(),
  buildLobby(),
  buildSublevel(),
]

export const DEFAULT_FLOOR_ID = 'penthouse'

export function getFloorById(floorId: string): FloorDefinition {
  return HQ_FLOORS.find((floor) => floor.id === floorId) ?? HQ_FLOORS[0]
}
