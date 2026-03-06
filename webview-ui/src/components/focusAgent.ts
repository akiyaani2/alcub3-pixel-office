import type { OfficeState } from '../office/engine/officeState.js'
import type { WorkMode } from '../hq/types.js'

interface FocusAgentInfo {
  name: string
  mode: WorkMode
  activeWorkstreams?: string[]
}

function modeWeight(mode: WorkMode | undefined): number {
  switch (mode) {
    case 'conversation': return 0
    case 'event': return 1
    case 'cron': return 2
    case 'background': return 3
    case 'blocked': return 4
    case 'idle':
    default:
      return 5
  }
}

export function pickFocusAgentId(
  officeState: OfficeState,
  agentInfo: Record<number, FocusAgentInfo>,
  visibleAgents: number[],
): number | undefined {
  const preferred = [officeState.hoveredAgentId, officeState.selectedAgentId]
    .find((candidate) => typeof candidate === 'number' && visibleAgents.includes(candidate))
  if (preferred) return preferred

  const candidates = [...visibleAgents].sort((left, right) => modeWeight(agentInfo[left]?.mode) - modeWeight(agentInfo[right]?.mode))
  return candidates.find((id) => {
    const info = agentInfo[id]
    return info && info.name !== 'F.R.I.D.A.Y.' && (info.mode !== 'idle' || (info.activeWorkstreams?.length ?? 0) > 0)
  }) ?? candidates.find((id) => agentInfo[id]?.name !== 'F.R.I.D.A.Y.') ?? candidates[0]
}
