import { searchKB, speakable } from "./kb";
import { arDigits, asciiDigits, fill } from "./lang";
import type {
  ApiDef, Callback, CallType, Customer, Effect, Lang, Outcome, Session, Ticket, ToolStep, Workflow, Workspace,
} from "./types";

/** The part of the workspace the agent can see during a call. */
export type AgentView = Pick<Workspace, "agents" | "teams" | "reasons" | "kb" | "apis" | "workflows" | "customers">;

export interface Ctx {
  ws: AgentView;
  session: Session;
  steps: ToolStep[];
  effects: Effect[];
  started: number;
}

export const newCtx = (ws: AgentView, session: Session, started = Date.now()): Ctx => ({
  ws: { ...ws, customers: ws.customers.map((c) => structuredClone(c)) },
  session: { ...session },
  steps: [],
  effects: [],
  started,
});

const rid = (p: string) => `${p}-${Math.floor(10000 + Math.random() * 89999)}`;
const money = (n: number, lang: Lang) => (lang === "ar" ? `${arDigits(n.toLocaleString("en-US"))} جنيه` : `${n.toLocaleString("en-US")} EGP`);

function log(ctx: Ctx, tool: string, input: unknown, output: unknown) {
  ctx.steps.push({ tool, input, output, t: Date.now() - ctx.started });
  return output;
}

export const customerOf = (ctx: Ctx) => ctx.ws.customers.find((c) => c.id === ctx.session.customerId);
const agentOf = (ctx: Ctx) => ctx.ws.agents.find((a) => a.id === ctx.session.agentId)!;
const reasonsOf = (ctx: Ctx) => ctx.ws.reasons.filter((r) => r.agentId === ctx.session.agentId);

// ---------------------------------------------------------------- lookups

export function lookupCustomer(ctx: Ctx, input: { phone?: string; name?: string }) {
  const phone = asciiDigits(input.phone || "").replace(/\D/g, "");
  let c: Customer | undefined;
  if (phone.length >= 7) c = ctx.ws.customers.find((x) => x.phone.endsWith(phone.slice(-10)) || phone.endsWith(x.phone.slice(-10)));
  if (!c && input.name) {
    const n = input.name.toLowerCase();
    c = ctx.ws.customers.find((x) => x.name.toLowerCase().includes(n) || x.nameAr.includes(input.name!));
  }
  if (c) ctx.session.customerId = c.id;
  return log(ctx, "lookup_customer", input, c
    ? { found: true, customer: { id: c.id, name: c.name, name_ar: c.nameAr, tier: c.tier, kyc: c.kyc, cards: c.cards.map((x) => ({ last4: x.last4, status: x.status })), recent_transfers: c.transfers.map((t) => ({ id: t.id, amount: t.amount, to: t.to, status: t.status, date: t.date })) } }
    : { found: false });
}

export function classifyCall(ctx: Ctx, input: { call_type: CallType; reason_id?: string; language?: Lang; sentiment?: Session["sentiment"] }) {
  const reason = reasonsOf(ctx).find((r) => r.id === input.reason_id);
  ctx.session.callType = input.call_type;
  if (reason) ctx.session.reasonId = reason.id;
  if (input.sentiment) ctx.session.sentiment = input.sentiment;
  if (input.language) ctx.session.lang = input.language;
  const team = reason && ctx.ws.teams.find((t) => t.id === reason.teamId);
  return log(ctx, "classify_call", input, {
    ok: true,
    contact_reason: reason ? `${reason.category} / ${reason.name}` : "unmapped",
    owner_team: team?.name,
    workflow: ctx.ws.workflows.find((w) => w.enabled && w.reasonId === reason?.id)?.id ?? null,
  });
}

export function searchKnowledge(ctx: Ctx, input: { query: string }) {
  const arts = ctx.ws.kb.filter((a) => a.agentId === ctx.session.agentId);
  const hits = searchKB(arts, input.query, ctx.session.lang);
  return log(ctx, "search_knowledge", input, { results: hits.map((h) => ({ id: h.id, title: h.title, lang: h.lang, score: h.score, text: h.text })) });
}

// ---------------------------------------------------------------- tickets, callbacks, handoff

export function createTicket(ctx: Ctx, input: { reason_id?: string; priority?: Ticket["priority"]; subject: string; description: string; kind?: Ticket["kind"] }) {
  const reason = reasonsOf(ctx).find((r) => r.id === (input.reason_id || ctx.session.reasonId));
  const team = ctx.ws.teams.find((t) => t.id === reason?.teamId) || ctx.ws.teams.find((t) => t.id === "t-care") || ctx.ws.teams[0];
  const created = new Date();
  const sla = reason?.slaHours ?? 24;
  const ticket: Ticket = {
    id: rid("TK"), callId: ctx.session.callId, agentId: ctx.session.agentId, teamId: team.id, reasonId: reason?.id,
    priority: input.priority || "normal", status: "open", subject: input.subject, description: input.description,
    customerId: ctx.session.customerId, createdAt: created.toISOString(),
    dueAt: new Date(created.getTime() + sla * 3600000).toISOString(), kind: input.kind || "ticket",
  };
  ctx.effects.push({ kind: "ticket", ticket });
  if (ticket.kind === "ticket") {
    ctx.session.ticketId = ticket.id;
    if (!ctx.session.outcome || ctx.session.outcome === "resolved") ctx.session.outcome = "ticket";
  }
  return log(ctx, ticket.kind === "handoff" ? "handoff_ticket" : "create_ticket", input, { ok: true, ticket_id: ticket.id, team: team.name, sla_hours: sla });
}

export function callbackSlots() {
  const out: { id: string; label: string; labelAr: string }[] = [];
  const base = new Date();
  const days = ["الأحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];
  for (let i = 1; out.length < 3 && i < 8; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    if (d.getDay() === 5) continue; // Friday off
    const hours = out.length === 0 ? [11] : out.length === 1 ? [14] : [17];
    for (const h of hours) {
      const en = `${d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" })} at ${h > 12 ? h - 12 : h}:00 ${h >= 12 ? "PM" : "AM"}`;
      const ar = `يوم ${days[d.getDay()]} ${arDigits(String(d.getDate()))} الساعة ${arDigits(String(h > 12 ? h - 12 : h))} ${h >= 12 ? "الضهر" : "الصبح"}`.replace("٥ الضهر", "٥ العصر");
      out.push({ id: `${d.toISOString().slice(0, 10)}T${String(h).padStart(2, "0")}:00`, label: en, labelAr: ar });
    }
  }
  return out;
}

export function getCallbackSlots(ctx: Ctx) {
  return log(ctx, "get_callback_slots", {}, { slots: callbackSlots().map((s) => ({ id: s.id, label: s.label, label_ar: s.labelAr })) });
}

export function bookCallback(ctx: Ctx, input: { slot_id?: string; name?: string; phone?: string; note?: string }) {
  const slots = callbackSlots();
  const slot = slots.find((s) => s.id === input.slot_id) || slots[0];
  const c = customerOf(ctx);
  const cb: Callback = {
    id: rid("CB"), callId: ctx.session.callId, agentId: ctx.session.agentId, customerId: c?.id,
    name: input.name || c?.name || "Caller", phone: input.phone || c?.phone || ctx.session.callerPhone || "",
    slot: slot.id, note: input.note || "", status: "booked", createdAt: new Date().toISOString(),
  };
  ctx.effects.push({ kind: "callback", callback: cb });
  ctx.session.callbackId = cb.id;
  if (ctx.session.outcome !== "handoff") ctx.session.outcome = "callback";
  return log(ctx, "book_callback", input, { ok: true, callback_id: cb.id, slot: slot.label, slot_ar: slot.labelAr });
}

export function handoff(ctx: Ctx, input: { reason: string; summary: string }) {
  ctx.session.handoff = input;
  ctx.session.outcome = "handoff";
  createTicket(ctx, { subject: `Live handoff: ${input.reason}`, description: input.summary, priority: "high", kind: "handoff" });
  return log(ctx, "handoff_to_human", input, { ok: true, queue: "Live agents", position: 1, wait_estimate_sec: 40 });
}

export function endCall(ctx: Ctx, input: { summary: string; outcome?: Outcome }) {
  ctx.session.ended = true;
  ctx.session.summary = input.summary;
  if (input.outcome) ctx.session.outcome = input.outcome;
  if (!ctx.session.outcome) ctx.session.outcome = "resolved";
  return log(ctx, "end_call", input, { ok: true });
}

// ---------------------------------------------------------------- APIs

/** Fills API inputs from the customer record (e.g. the card or transfer that has a problem) and collected fields. */
export function resolveInputs(api: ApiDef, c: Customer | undefined, fields: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const i of api.inputs) {
    if (fields[i.name]) out[i.name] = fields[i.name];
    else if (i.name === "customer_id" && c) out[i.name] = c.id;
    else if (i.name === "card_last4" && c?.cards.length) {
      const want = api.id === "api-unfreeze" ? c.cards.find((x) => x.status !== "active") : c.cards.find((x) => x.status === "active");
      out[i.name] = (want || c.cards[0]).last4;
    } else if (i.name === "transfer_id" && c?.transfers.length) out[i.name] = (c.transfers.find((t) => t.status !== "completed") || c.transfers[0]).id;
  }
  return out;
}

export function callApi(ctx: Ctx, apiId: string, fields: Record<string, string> = {}) {
  const api = ctx.ws.apis.find((a) => a.id === apiId);
  if (!api) return log(ctx, "call_api", { api_id: apiId }, { ok: false, error: "API not found" }) as ApiResult;
  const c = customerOf(ctx);
  const inputs = resolveInputs(api, c, fields);
  const res = execMock(api, c, inputs);
  if (res.customer) {
    const i = ctx.ws.customers.findIndex((x) => x.id === res.customer!.id);
    ctx.ws.customers[i] = res.customer;
    ctx.effects.push({ kind: "customer", customer: res.customer });
  }
  const out: ApiResult = { ok: res.ok, ...res.data, inputs };
  log(ctx, `${api.method} ${api.path}`, inputs, { ok: res.ok, ...res.data });
  return out;
}
type ApiResult = { ok: boolean; inputs?: Record<string, string>; [k: string]: unknown };

/** Demo implementations of the built-in APIs. Custom APIs return their sample response. */
export function execMock(api: ApiDef, c: Customer | undefined, inputs: Record<string, string>): { ok: boolean; data: Record<string, unknown>; customer?: Customer } {
  if (!api.builtIn) {
    try { return { ok: true, data: { response: JSON.parse(api.sampleResponse || "{}"), note: "custom API (demo returns its sample response)" } }; }
    catch { return { ok: true, data: { response: api.sampleResponse } }; }
  }
  if (!c) return { ok: false, data: { error: "customer not identified" } };
  const cust = structuredClone(c);
  const card = cust.cards.find((x) => x.last4 === inputs.card_last4);
  switch (api.id) {
    case "api-card-status":
      return { ok: true, data: { cards: cust.cards } };
    case "api-unfreeze":
      if (!card) return { ok: false, data: { error: "no card on file" } };
      if (card.status === "blocked") return { ok: false, data: { error: "card is permanently blocked; needs a replacement", last4: card.last4 } };
      if (card.status === "active") return { ok: true, data: { last4: card.last4, status: "active", already_active: true } };
      card.status = "active";
      return { ok: true, data: { last4: card.last4, status: "active" }, customer: cust };
    case "api-freeze":
      if (!card) return { ok: false, data: { error: "no card on file" } };
      card.status = "frozen";
      return { ok: true, data: { last4: card.last4, status: "frozen" }, customer: cust };
    case "api-transfer": {
      const t = cust.transfers.find((x) => x.id === inputs.transfer_id);
      if (!t) return { ok: false, data: { error: "no transfer found" } };
      if (t.status === "failed") {
        t.status = "refunded";
        cust.balance = +(cust.balance + t.amount).toFixed(2);
        return { ok: true, data: { transfer_id: t.id, amount: t.amount, to: t.to, status: "refunded", new_balance: cust.balance }, customer: cust };
      }
      return { ok: true, data: { transfer_id: t.id, amount: t.amount, to: t.to, status: t.status, eta: t.status === "pending" ? "within 1 working day" : undefined } };
    }
    case "api-balance":
      return { ok: true, data: { balance: cust.balance, currency: "EGP" } };
  }
  return { ok: false, data: { error: "unknown API" } };
}

/** Spoken sentence for a built-in API result, used by the simulation and workflow "auto" messages. */
export function apiSentence(apiId: string, r: Record<string, unknown>, lang: Lang): string {
  const ar = lang === "ar";
  const amt = typeof r.amount === "number" ? money(r.amount, lang) : "";
  switch (apiId) {
    case "api-unfreeze":
      if (!r.ok) return ar ? "للأسف الكارت ده متوقف نهائياً ومينفعش يتفك." : "Unfortunately this card is permanently blocked and can't be unfrozen.";
      return r.already_active
        ? (ar ? `الكارت اللي آخره ${arDigits(String(r.last4))} شغال عندي تمام ومش متجمد.` : `Your card ending ${r.last4} is already active on our side.`)
        : "";
    case "api-transfer":
      if (!r.ok) return ar ? "مش لاقية تحويل على حسابك." : "I can't find a transfer on your account.";
      if (r.status === "refunded" && r.new_balance === undefined) return ar
        ? `التحويل بمبلغ ${amt} لـ${r.to} اترجع بالفعل لمحفظتك.`
        : `Your ${amt} transfer to ${r.to} was already refunded to your wallet.`;
      if (r.status === "refunded") return ar
        ? `التحويل بمبلغ ${amt} لـ${r.to} كان فشل، فرجعتلك الفلوس في المحفظة دلوقتي. رصيدك بقى ${money(r.new_balance as number, lang)}.`
        : `Your ${amt} transfer to ${r.to} had failed, so I've refunded it to your wallet just now. Your balance is ${money(r.new_balance as number, lang)}.`;
      if (r.status === "pending") return ar
        ? `التحويل بمبلغ ${amt} لـ${r.to} لسه قيد التنفيذ، وهيوصل خلال يوم عمل.`
        : `Your ${amt} transfer to ${r.to} is still processing and will arrive within 1 working day.`;
      return ar ? `التحويل بمبلغ ${amt} لـ${r.to} وصل بنجاح.` : `Your ${amt} transfer to ${r.to} was completed successfully.`;
    case "api-balance":
      return ar ? `رصيدك الحالي ${money(r.balance as number, lang)}.` : `Your current balance is ${money(r.balance as number, lang)}.`;
    case "api-freeze":
      return r.ok ? "" : ar ? "معرفتش أجمد الكارت." : "I couldn't freeze the card.";
  }
  return r.ok ? (ar ? "تم." : "Done.") : ar ? "حصلت مشكلة." : "Something went wrong.";
}

// ---------------------------------------------------------------- workflows

export interface WfRun {
  done: boolean;
  needField?: { field: string; ask: string; stepIndex: number };
  messages: string[];
  failed?: boolean;
  ticketId?: string;
  offerCallback?: boolean;
  handoff?: boolean;
  vars: Record<string, string>;
}

/**
 * Runs a workflow from stepIndex. Stops when a "collect" step needs a field the caller hasn't given yet.
 * Shared by the free simulation and by Claude's run_workflow tool.
 */
export function runWorkflowSteps(ctx: Ctx, wf: Workflow, fields: Record<string, string>, stepIndex = 0, logIt = true): WfRun {
  const lang = ctx.session.lang;
  const c = customerOf(ctx);
  const vars: Record<string, string> = { ...fields, name: fields.name || (c ? (lang === "ar" ? c.nameAr : c.name.split(" ")[0]) : "") };
  const run: WfRun = { done: false, messages: [], vars };
  const reason = ctx.ws.reasons.find((r) => r.id === wf.reasonId);

  for (let i = stepIndex; i < wf.steps.length; i++) {
    const s = wf.steps[i];
    if (s.type === "collect") {
      if (!fields[s.field]) { run.needField = { field: s.field, ask: fill(lang === "ar" ? s.askAr : s.askEn, vars), stepIndex: i }; return run; }
    } else if (s.type === "api") {
      const r = callApi(ctx, s.apiId, fields);
      Object.entries(r.inputs || {}).forEach(([k, v]) => (vars[k] = lang === "ar" ? arDigits(v) : v));
      if (!r.ok) {
        run.failed = true;
        const msg = apiSentence(s.apiId, r, lang);
        if (msg) run.messages.push(msg);
        if (s.onFail === "handoff") { run.handoff = true; break; }
        const t = createTicket(ctx, { reason_id: wf.reasonId, subject: `${reason?.name || wf.name} — API failed`, description: `Workflow "${wf.name}" could not complete: ${JSON.stringify(r)}`, priority: "high" }) as { ticket_id: string };
        run.ticketId = t.ticket_id;
        break;
      }
      const msg = apiSentence(s.apiId, r, lang);
      if (msg) run.messages.push(msg);
    } else if (s.type === "say") {
      run.messages.push(fill(lang === "ar" ? s.ar : s.en, vars));
    } else if (s.type === "ticket") {
      const desc = Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join("\n") || `Raised by workflow "${wf.name}".`;
      const t = createTicket(ctx, { reason_id: wf.reasonId, subject: `${reason?.name || wf.name}${c ? ` — ${c.name}` : fields.name ? ` — ${fields.name}` : ""}`, description: desc, priority: s.priority }) as { ticket_id: string };
      run.ticketId = t.ticket_id;
    } else if (s.type === "callback") {
      run.offerCallback = true;
    } else if (s.type === "handoff") {
      run.handoff = true;
    }
  }
  run.done = true;
  if (!run.failed && !run.ticketId && !run.handoff && !run.offerCallback && (!ctx.session.outcome || ctx.session.outcome === "resolved")) ctx.session.outcome = "resolved";
  if (logIt) log(ctx, "run_workflow", { workflow_id: wf.id, name: wf.name, fields }, { done: true, failed: !!run.failed, ticket_id: run.ticketId, offer_callback: !!run.offerCallback, handoff: !!run.handoff, messages: run.messages });
  return run;
}

export { agentOf, reasonsOf, money };

export const toView = (ws: Workspace): AgentView => ({
  agents: ws.agents, teams: ws.teams, reasons: ws.reasons, kb: ws.kb, apis: ws.apis, workflows: ws.workflows, customers: ws.customers,
});
