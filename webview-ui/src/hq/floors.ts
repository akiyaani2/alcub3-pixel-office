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
    activityZones: [
      { id: 'command-deck', label: 'Command Deck', col: 20, row: 7, keywords: ['direct', 'chairman', 'command', 'mission', 'brief'], modes: ['conversation', 'event'] },
      { id: 'friday-station', label: 'F.R.I.D.A.Y. Station', col: 6, row: 13, keywords: ['orchestration', 'triage', 'ops', 'queue'], modes: ['cron', 'background'] },
      { id: 'briefing-table', label: 'Executive Briefing', col: 24, row: 14, keywords: ['review', 'sync', 'meeting', 'approval'], modes: ['conversation', 'background'] },
      { id: 'prototype-lab', label: 'Prototype Lab', col: 22, row: 19, keywords: ['prototype', 'demo', 'lab', 'test'], modes: ['event', 'background'] },
      { id: 'chairman-suite', label: 'Chairman Suite', col: 7, row: 6, keywords: ['chairman-suite'], modes: ['conversation'] },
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
    activityZones: [
      { id: 'trading-floor', label: 'Trading Floor', col: 9, row: 7, keywords: ['trade', 'scan', 'equity', 'momentum', 'signal'], modes: ['background', 'cron'] },
      { id: 'risk-wall', label: 'Macro / Risk Wall', col: 28, row: 7, keywords: ['risk', 'var', 'drawdown', 'breach', 'macro'], modes: ['blocked', 'event'] },
      { id: 'crypto-pod', label: 'Crypto Pod', col: 9, row: 11, keywords: ['btc', 'eth', 'sol', 'crypto', 'defi'], modes: ['cron', 'event', 'background'] },
      { id: 'options-pod', label: 'Options Pod', col: 13, row: 11, keywords: ['options', 'wheel', 'call', 'put', 'iv'], modes: ['background', 'event'] },
      { id: 'pnl-review', label: 'PnL Review', col: 28, row: 18, keywords: ['pnl', 'performance', 'attribution', 'sharpe'], modes: ['conversation', 'background'] },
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
    activityZones: [
      { id: 'war-room', label: 'War Room', col: 8, row: 7, keywords: ['war', 'iran', 'conflict', 'geopolitical', 'intel'], modes: ['event', 'conversation'] },
      { id: 'signal-triage', label: 'Signal Triage', col: 24, row: 7, keywords: ['signal', 'alert', 'watch', 'feed', 'triage'], modes: ['cron', 'background'] },
      { id: 'dossier-library', label: 'Dossier Library', col: 8, row: 18, keywords: ['research', 'dossier', 'brief', 'summary'], modes: ['background'] },
      { id: 'planning-chamber', label: 'Planning Chamber', col: 24, row: 18, keywords: ['plan', 'scenario', 'strategy'], modes: ['conversation', 'background'] },
    ],
    seatAssignments,
    residentAgents: ['victoria'],
  }
}

function buildEngineeringSystems(): FloorDefinition {
  const layout = createEmptyLayout(36, 24, { tile: FLOOR_A, color: INFRA_VIOLET })
  fillRect(layout, 2, 2, 10, 12, FLOOR_A, DATA_CYAN)
  fillRect(layout, 13, 2, 11, 12, FLOOR_B, ENGINEERING_ORANGE)
  fillRect(layout, 25, 2, 9, 12, FLOOR_C, INFRA_VIOLET)
  fillRect(layout, 2, 15, 32, 7, FLOOR_D, NEUTRAL_LIGHT)
  verticalWall(layout, 12, 2, 13, [7])
  verticalWall(layout, 24, 2, 13, [7])
  horizontalWall(layout, 14, 2, 33, [9, 18, 28])

  const seatAssignments: Record<string, string> = {}
  seatAssignments.aisha = addWorkstation(layout, 'systems-aisha', 4, 4)
  addWorkstation(layout, 'systems-factor', 8, 4)
  addWorkstation(layout, 'systems-model', 4, 9)
  addWorkstation(layout, 'systems-quality', 8, 9)

  seatAssignments.kai = addWorkstation(layout, 'systems-kai', 15, 4)
  seatAssignments.nadia = addWorkstation(layout, 'systems-nadia', 19, 4)
  addWorkstation(layout, 'systems-release', 15, 9)
  addWorkstation(layout, 'systems-testing', 19, 9)

  seatAssignments.zara = addWorkstation(layout, 'systems-zara', 27, 4)
  addWorkstation(layout, 'systems-noc', 30, 4)
  addWorkstation(layout, 'systems-alerts', 27, 9)
  addWorkstation(layout, 'systems-server', 30, 9)

  addWorkstation(layout, 'systems-review-a', 4, 17, 'south', false)
  addWorkstation(layout, 'systems-review-b', 9, 17, 'south', false)
  addWorkstation(layout, 'systems-review-c', 14, 17, 'south', false)
  addWorkstation(layout, 'systems-review-d', 19, 17, 'south', false)
  addWorkstation(layout, 'systems-review-e', 24, 17, 'south', false)
  addWorkstation(layout, 'systems-review-f', 29, 17, 'south', false)

  addWhiteboard(layout, 'systems-data-wall', 4, 1)
  addWhiteboard(layout, 'systems-eng-wall', 15, 1)
  addWhiteboard(layout, 'systems-infra-wall', 27, 1)
  addWhiteboard(layout, 'systems-review-wall', 16, 14)
  addBookshelfWall(layout, 'systems-library', 31, 16, 2, true)
  addCooler(layout, 'systems', 33, 19)
  addPlants(layout, 'systems', [[2, 2], [12, 2], [24, 2], [33, 2], [2, 21], [33, 21]])

  return {
    id: 'engineering-systems',
    level: '4',
    title: 'Engineering Systems Floor',
    subtitle: 'Data, AI, platform engineering, testing, release control, infra ops',
    accent: '#8ec8ff',
    layout: finalize(layout),
    roomLabels: [
      { id: 'data-wing', label: 'Data + AI Wing', col: 4, row: 3, tone: 'data' },
      { id: 'eng-wing', label: 'Release Control', col: 15, row: 3, tone: 'engineering' },
      { id: 'infra-wing', label: 'Network Ops + Server Hall', col: 26, row: 3, tone: 'infra' },
      { id: 'review-deck', label: 'Integration + Computer Testing Deck', col: 4, row: 16, tone: 'engineering' },
    ],
    activityZones: [
      { id: 'model-lab', label: 'Model Lab', col: 7, row: 7, keywords: ['model', 'feature', 'pipeline', 'data', 'etl', 'bq'], modes: ['cron', 'background'] },
      { id: 'release-control', label: 'Release Control', col: 18, row: 7, keywords: ['release', 'deploy', 'build', 'pr', 'ci'], modes: ['event', 'cron'] },
      { id: 'testing-bay', label: 'Computer Testing Deck', col: 18, row: 18, keywords: ['test', 'qa', 'validation', 'triage', 'fix'], modes: ['background', 'blocked'] },
      { id: 'network-ops', label: 'Network Ops', col: 29, row: 7, keywords: ['infra', 'health', 'uptime', 'alert', 'server'], modes: ['event', 'blocked'] },
      { id: 'review-deck', label: 'Review Deck', col: 11, row: 18, keywords: ['review', 'sync', 'architecture'], modes: ['conversation', 'background'] },
    ],
    seatAssignments,
    residentAgents: ['aisha', 'kai', 'nadia', 'zara'],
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
    level: '5',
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
    activityZones: [
      { id: 'finance-suite', label: 'Finance Suite', col: 8, row: 7, keywords: ['finance', 'budget', 'cash', 'tax', 'capital'], modes: ['background', 'cron'] },
      { id: 'coordination-hub', label: 'Coordination Hub', col: 18, row: 7, keywords: ['coordination', 'ops', 'calendar', 'approval'], modes: ['conversation', 'cron'] },
      { id: 'content-studio', label: 'Content Studio', col: 29, row: 7, keywords: ['content', 'brand', 'campaign', 'studio', 'post'], modes: ['background', 'event'] },
      { id: 'review-lounge', label: 'Review Lounge', col: 10, row: 18, keywords: ['review', 'strategy', 'brief'], modes: ['conversation', 'background'] },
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
    level: '6',
    title: 'Arrival Lobby + Showcase',
    subtitle: 'Brand wall, demos, visitor briefings, flagship presentation space',
    accent: '#f0c884',
    layout: finalize(layout),
    roomLabels: [
      { id: 'arrival', label: 'Arrival Lobby', col: 4, row: 3, tone: 'neutral' },
      { id: 'showcase', label: 'Showcase Bay', col: 18, row: 3, tone: 'executive' },
      { id: 'demo', label: 'Demo Theatre', col: 4, row: 14, tone: 'neutral' },
    ],
    activityZones: [
      { id: 'arrival-lobby', label: 'Arrival Lobby', col: 8, row: 6, keywords: ['arrival', 'welcome'], modes: ['idle'] },
      { id: 'showcase-bay', label: 'Showcase Bay', col: 24, row: 6, keywords: ['showcase', 'demo', 'presentation'], modes: ['conversation', 'event'] },
      { id: 'demo-theatre', label: 'Demo Theatre', col: 16, row: 17, keywords: ['townhall', 'launch'], modes: ['conversation'] },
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
    activityZones: [
      { id: 'simulation-bay', label: 'Simulation Bay', col: 8, row: 7, keywords: ['simulation', 'scenario', 'sandbox'], modes: ['background', 'event'] },
      { id: 'hardware-lab', label: 'Hardware Test Lab', col: 23, row: 7, keywords: ['hardware', 'robotics', 'prototype', 'lab'], modes: ['background', 'event'] },
      { id: 'crisis-drill', label: 'Crisis Drill Room', col: 23, row: 17, keywords: ['incident', 'drill', 'crisis', 'recovery'], modes: ['blocked', 'event'] },
    ],
    seatAssignments: {},
    residentAgents: [],
  }
}

export const HQ_FLOORS: FloorDefinition[] = [
  buildPenthouse(),
  buildMarkets(),
  buildIntel(),
  buildEngineeringSystems(),
  buildOperations(),
  buildLobby(),
  buildSublevel(),
]

export const DEFAULT_FLOOR_ID = 'penthouse'

export function getFloorById(floorId: string): FloorDefinition {
  return HQ_FLOORS.find((floor) => floor.id === floorId) ?? HQ_FLOORS[0]
}
