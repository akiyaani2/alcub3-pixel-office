// ALCUB3 Agent Definitions — the 12 leader agents
export interface AgentDef {
  id: string;
  name: string;
  title: string;
  division: string;
  zone: string; // office zone for default placement
  model: string;
  teamAliases?: Record<string, string>;
  teamMembers?: string[];
}

export const AGENTS: AgentDef[] = [
  {
    id: 'friday',
    name: 'F.R.I.D.A.Y.',
    title: 'EVP & COO',
    division: 'Executive',
    zone: 'executive-suite',
    model: 'opus-4-6',
    teamAliases: { maren: 'Maren', jude: 'Jude', eli: 'Eli', tomas: 'Tomas', nyx: 'Nyx' },
    teamMembers: ['Maren', 'Jude', 'Eli', 'Tomas', 'Nyx'],
  },
  {
    id: 'amanda',
    name: 'Amanda Torres',
    title: 'SVP, CoS',
    division: 'Cross-Exec Ops',
    zone: 'executive-suite',
    model: 'sonnet-4-6',
    teamAliases: { lena: 'Lena', maya: 'Maya', jude: 'Jude' },
    teamMembers: ['Lena', 'Maya', 'Jude'],
  },
  {
    id: 'maren',
    name: 'Maren Calloway',
    title: 'SVP, Governance',
    division: 'COO Office',
    zone: 'executive-suite',
    model: 'sonnet-4-6',
  },
  {
    id: 'helena',
    name: 'Helena Zhou',
    title: 'SVP, Capital Markets',
    division: 'Capital Markets',
    zone: 'trading-floor',
    model: 'sonnet-4-6',
    teamAliases: {
      kat: 'Kat Volkov',
      tk: 'TK Kowalski',
      liam: 'Liam Mercer',
      anika: 'Anika Patel',
      elena: 'Elena Volkov',
      jordan: 'Jordan Vance',
      yuki: 'Yuki Tanaka',
      raj: 'Raj Krishnamurthy',
      alex: 'Alex Reyes',
      marcus: 'Marcus',
      james: 'James',
    },
    teamMembers: ['Kat Volkov', 'TK Kowalski', 'Liam Mercer', 'Anika Patel', 'Elena Volkov', 'Jordan Vance'],
  },
  {
    id: 'victoria',
    name: 'Victoria Chang',
    title: 'President, Intelligence',
    division: 'Intelligence',
    zone: 'intel-center',
    model: 'sonnet-4-6',
    teamAliases: { yara: 'Yara', soren: 'Soren', tariq: 'Tariq' },
    teamMembers: ['Yara', 'Soren', 'Tariq'],
  },
  {
    id: 'kai',
    name: 'Kai Nakamura',
    title: 'SVP, Engineering',
    division: 'Engineering',
    zone: 'engineering-pod',
    model: 'sonnet-4-6',
    teamAliases: { maya: 'Maya', jordan: 'Jordan', devon: 'Devon', priya: 'Priya' },
    teamMembers: ['Maya', 'Jordan', 'Devon', 'Priya'],
  },
  {
    id: 'nadia',
    name: 'Nadia Chen',
    title: 'VP, TPM',
    division: 'TPM Office',
    zone: 'engineering-pod',
    model: 'sonnet-4-6',
  },
  {
    id: 'ravi',
    name: 'Ravi Anand',
    title: 'EVP & CTO',
    division: 'CTO Office',
    zone: 'cto-office',
    model: 'sonnet-4-6',
    teamAliases: { kai: 'Kai', zara: 'Zara', aisha: 'Aisha', nadia: 'Nadia' },
  },
  {
    id: 'corrine',
    name: 'Corrine Park',
    title: 'EVP & CFO',
    division: 'Finance',
    zone: 'finance-suite',
    model: 'sonnet-4-6',
  },
  {
    id: 'aisha',
    name: 'Dr. Aisha Okafor',
    title: 'SVP, Data & AI',
    division: 'Data & AI',
    zone: 'data-lab',
    model: 'sonnet-4-6',
    teamAliases: { zoe: 'Zoe', kenji: 'Kenji', ingrid: 'Ingrid', nadia: 'Nadia' },
    teamMembers: ['Zoe', 'Kenji', 'Ingrid', 'Nadia'],
  },
  {
    id: 'zara',
    name: 'Zara Okonkwo',
    title: 'SVP, SRE & Cloud',
    division: 'Infrastructure',
    zone: 'server-room',
    model: 'sonnet-4-6',
    teamAliases: { devon: 'Devon', jordan: 'Jordan', ai: 'AI Runtime' },
    teamMembers: ['Devon', 'Jordan', 'AI Runtime'],
  },
  {
    id: 'marcus',
    name: 'Marcus Chen',
    title: 'EVP & CMO',
    division: 'Content & Brand',
    zone: 'content-studio',
    model: 'sonnet-4-6',
  },
];

export type AgentStatus = 'idle' | 'working' | 'waiting' | 'error' | 'offline';
export type AgentModeHint = 'conversation' | 'cron' | 'event' | 'background' | 'idle' | 'blocked';

export interface SupportAgentActivity {
  name: string;
  task: string;
  kind: Exclude<AgentModeHint, 'background' | 'conversation' | 'idle'>;
}

export interface AgentState {
  id: string;
  status: AgentStatus;
  lastSeen?: string;
  currentTask?: string;
  model?: string;
  modeHint?: AgentModeHint;
  activeWorkstreams?: string[];
  supportingAgents?: SupportAgentActivity[];
}
