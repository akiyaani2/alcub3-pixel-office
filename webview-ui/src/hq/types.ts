import type { OfficeLayout } from '../office/types.js'

export type WorkMode = 'conversation' | 'cron' | 'event' | 'background' | 'idle' | 'blocked'
export type RenderMode = 'flat' | 'sim'

export interface RoomLabel {
  id: string
  label: string
  col: number
  row: number
  tone?: 'executive' | 'market' | 'intel' | 'data' | 'engineering' | 'infra' | 'studio' | 'neutral'
}

export interface ActivityZone {
  id: string
  label: string
  col: number
  row: number
  keywords?: string[]
  modes?: WorkMode[]
}

export interface FloorDefinition {
  id: string
  level: string
  title: string
  subtitle: string
  accent: string
  layout: OfficeLayout
  roomLabels: RoomLabel[]
  activityZones: ActivityZone[]
  seatAssignments: Record<string, string>
  residentAgents: string[]
}
