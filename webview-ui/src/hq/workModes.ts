import type { AgentState } from '../hooks/useExtensionMessages.js'
import type { WorkMode } from './types.js'

const CONVERSATION_PATTERNS = [
  'chairman', 'respond', 'reply', 'brief', 'conversation', 'chat', 'message', 'slack', 'discord', 'dm', 'approval', 'direct',
]
const CRON_PATTERNS = [
  'cron', 'scheduled', 'heartbeat', 'daily', 'morning', 'evening', 'weekly', 'sweep', 'poll', 'refresh',
]
const EVENT_PATTERNS = [
  'event', 'alert', 'trigger', 'incident', 'webhook', 'threshold', 'feed', 'signal', 'breach', 'risk', 'listener',
]

function matchesAny(task: string, patterns: string[]): boolean {
  return patterns.some((pattern) => task.includes(pattern))
}

export function deriveWorkMode(state: AgentState): WorkMode {
  if (state.modeHint) {
    return state.modeHint
  }

  if (state.status === 'error' || state.status === 'offline' || state.status === 'waiting') {
    return 'blocked'
  }

  const task = (state.currentTask || '').toLowerCase()

  if (task) {
    if (matchesAny(task, CONVERSATION_PATTERNS)) return 'conversation'
    if (matchesAny(task, EVENT_PATTERNS)) return 'event'
    if (matchesAny(task, CRON_PATTERNS)) return 'cron'
  }

  if (state.status === 'working') return 'background'
  return 'idle'
}

export function modeLabel(mode: WorkMode): string {
  switch (mode) {
    case 'conversation': return 'Conversation'
    case 'cron': return 'Cron'
    case 'event': return 'Event'
    case 'background': return 'Autonomous'
    case 'blocked': return 'Blocked'
    case 'idle':
    default:
      return 'Standby'
  }
}

export function modeIcon(mode: WorkMode): string {
  switch (mode) {
    case 'conversation': return 'CHAT'
    case 'cron': return 'CRON'
    case 'event': return 'ALRT'
    case 'background': return 'AUTO'
    case 'blocked': return 'HOLD'
    case 'idle':
    default:
      return 'IDLE'
  }
}

export function modeColor(mode: WorkMode): string {
  switch (mode) {
    case 'conversation': return '#61d3ff'
    case 'cron': return '#5a8cff'
    case 'event': return '#ffb347'
    case 'background': return '#5ac88c'
    case 'blocked': return '#ff6b7a'
    case 'idle':
    default:
      return '#7e8aa6'
  }
}
