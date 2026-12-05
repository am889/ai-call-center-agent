export type Lang = "ar" | "en";
export type CallType = "complaint" | "inquiry" | "request" | "callback";
export type Outcome = "resolved" | "ticket" | "callback" | "handoff" | "abandoned";
export type Sentiment = "positive" | "neutral" | "negative";
export type Role = "Admin" | "Supervisor" | "Agent";

export interface User { email: string; name: string; role: Role }

export interface Tone {
  persona: string;          // agent's spoken name
  dialect: string;          // e.g. "Egyptian Arabic (Masri)"
  formality: "friendly" | "formal";
  greetingAr: string;
  greetingEn: string;
  use: string;              // phrases to use, one per line
  avoid: string;            // phrases to avoid, one per line
  voiceId: string;          // ElevenLabs voice id ("" = server default / browser voice)
  voiceName: string;
}

export interface Agent {
  id: string;
  name: string;             // e.g. "Sahm Pay Support"
  company: string;
  description: string;
  identifyCaller: boolean;  // look up the caller in the CRM before helping
  instructions: string;     // rules / guardrails, free text
  handoffRules: string;
  tone: Tone;
}

export interface Team { id: string; name: string; email: string }

export interface ContactReason {
  id: string;
  agentId: string;
  category: string;         // level 1, e.g. "Cards"
  name: string;             // level 2, e.g. "Blocked card"
  type: Exclude<CallType, "callback">;
  teamId: string;
  slaHours: number;
  keywords: string;         // comma-separated, English and Arabic
}

export interface KBArticle {
  id: string;
  agentId: string;
  title: string;
  lang: Lang;
  tags: string;
  body: string;
  updatedAt: string;
}

export interface ApiInput { name: string; label: string; source: "customer" | "ask" }
export interface ApiDef {
  id: string;
  name: string;
  method: "GET" | "POST";
  path: string;             // e.g. /api/mock/cards/unfreeze
  description: string;
  inputs: ApiInput[];
  sampleResponse: string;   // JSON shown to users
  builtIn: boolean;         // demo API with a real mock implementation
}

export type WfStep =
  | { type: "collect"; field: string; askEn: string; askAr: string }
  | { type: "api"; apiId: string; onFail: "ticket" | "handoff" }
  | { type: "say"; en: string; ar: string }
  | { type: "ticket"; priority: "low" | "normal" | "high" }
  | { type: "callback" }
  | { type: "handoff" };

export interface Workflow {
  id: string;
  agentId: string;
  name: string;
  enabled: boolean;
  reasonId: string;         // trigger
  steps: WfStep[];
  updatedAt: string;
}

export interface Card { last4: string; type: string; status: "active" | "frozen" | "blocked" }
export interface Transfer { id: string; amount: number; to: string; date: string; status: "completed" | "pending" | "failed" | "refunded" }
export interface Customer {
  id: string;
  name: string;
  nameAr: string;
  phone: string;
  tier: string;
  balance: number;
  cards: Card[];
  transfers: Transfer[];
  kyc: "verified" | "pending";
}

export interface Turn { role: "agent" | "customer" | "system"; text: string; t: number; lang?: Lang }
export interface ToolStep { tool: string; input: unknown; output: unknown; t: number }

export interface Call {
  id: string;
  agentId: string;
  startedAt: string;
  durationSec: number;
  customerId?: string;
  callerPhone: string;
  language: Lang;
  callType?: CallType;
  reasonId?: string;
  outcome: Outcome;
  sentiment: Sentiment;
  summary: string;
  transcript: Turn[];
  steps: ToolStep[];
  ticketId?: string;
  callbackId?: string;
  hasAudio: boolean;
  mode: "simulation" | "claude";
  sample?: boolean;
}

export interface Ticket {
  id: string;
  callId?: string;
  agentId: string;
  teamId: string;
  reasonId?: string;
  priority: "low" | "normal" | "high";
  status: "open" | "in progress" | "closed";
  subject: string;
  description: string;
  customerId?: string;
  createdAt: string;
  dueAt: string;
  kind: "ticket" | "handoff";
}

export interface Callback {
  id: string;
  callId?: string;
  agentId: string;
  customerId?: string;
  name: string;
  phone: string;
  slot: string;
  note: string;
  status: "booked" | "done";
  createdAt: string;
}

export interface Workspace {
  version: number;
  agents: Agent[];
  teams: Team[];
  reasons: ContactReason[];
  kb: KBArticle[];
  apis: ApiDef[];
  workflows: Workflow[];
  customers: Customer[];
  calls: Call[];
  tickets: Ticket[];
  callbacks: Callback[];
}

/** Changes a tool asks the client to apply to the workspace. */
export type Effect =
  | { kind: "customer"; customer: Customer }
  | { kind: "ticket"; ticket: Ticket }
  | { kind: "callback"; callback: Callback };

/** Live state of one call while it runs. */
export interface Session {
  callId: string;
  agentId: string;
  callerPhone: string;
  lang: Lang;
  customerId?: string;
  callType?: CallType;
  reasonId?: string;
  sentiment: Sentiment;
  outcome?: Outcome;
  ticketId?: string;
  callbackId?: string;
  handoff?: { reason: string; summary: string };
  ended?: boolean;
  summary?: string;
  // simulation-only memory
  pending?: { workflowId: string; stepIndex: number; fields: Record<string, string> } | null;
  awaiting?: "phone" | "callback_time" | "anything_else" | "name" | null;
  misses?: number;
}

export interface TurnResult {
  reply: string;
  steps: ToolStep[];
  effects: Effect[];
  session: Session;
  error?: string;
  model?: string;
}
