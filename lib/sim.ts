import { searchKB, speakable } from "./kb";
import { arDigits, detectLang, extractPhone, normalize, tokens } from "./lang";
import {
  agentOf, bookCallback, callbackSlots, classifyCall, createTicket, customerOf, endCall, handoff, lookupCustomer,
  newCtx, reasonsOf, runWorkflowSteps, searchKnowledge, type AgentView, type Ctx, type WfRun,
} from "./tools";
import type { ContactReason, Lang, Session, TurnResult } from "./types";

/*
 * Free simulation: a rule-based agent that follows the same configuration Claude gets
 * (contact reasons, workflows, knowledge base, tone, handoff rules). No API key needed.
 */

const TEAM_AR: Record<string, string> = {
  "t-cards": "فريق الكروت", "t-pay": "فريق المدفوعات", "t-fraud": "فريق الأمان", "t-care": "خدمة العملاء", "t-kyc": "فريق التوثيق", "t-ali": "علي",
};

const has = (text: string, words: string[]) => {
  const n = ` ${normalize(text)} `;
  return words.some((w) => n.includes(` ${normalize(w)} `) || (normalize(w).includes(" ") && n.includes(normalize(w))));
};
const HUMAN = ["human", "real person", "agent please", "representative", "speak to someone", "talk to someone", "a person", "customer service", "موظف", "بني ادم", "حد حقيقي", "اكلم حد", "عايز اكلم حد", "خدمه العملاء", "حولني", "مدير"];
const ANGRY = ["ridiculous", "worst", "useless", "terrible", "angry", "unacceptable", "scam", "stupid", "حرام", "مهزله", "زهقت", "قرفت", "مش معقول", "نصابين", "حرام عليكم", "اتخنقت", "بقالي ساعه"];
const BYE = ["bye", "goodbye", "that's all", "thats all", "nothing else", "no thanks", "no thank you", "that is all", "لا شكرا", "لا متشكر", "خلاص كده", "مع السلامه", "سلام", "كده تمام", "لا خلاص", "مفيش حاجه", "لا مفيش"];
const THANKS = ["thanks", "thank you", "great", "perfect", "شكرا", "متشكر", "متشكره", "تمام", "جميل", "الله ينور", "حلو"];
const NO = ["no", "nope", "لا", "لأ", "مش عايز"];
const YES = ["yes", "yeah", "sure", "ok", "okay", "please", "اه", "ايوه", "ماشي", "تمام", "اوك", "ياريت", "اكيد", "يب"];
const CALLBACK = ["call me back", "callback", "call back", "call me later", "schedule a call", "book a call", "discovery call", "meeting", "كلمني", "كلموني", "اتصل بيا", "اتصلوا بيا", "مكالمه", "ميعاد", "احجز", "معاد"];

const t = (lang: Lang, en: string, ar: string) => (lang === "ar" ? ar : en);

const QUESTION = /\?|؟|\b(what|how|when|which|is there|do you|can i)\b|بكام|ايه|امتي|ازاي|كام|هل/;

/** Scores each contact reason by its keywords: whole phrase match, or all of a phrase's words present in any order. */
export function scoreReasons(reasons: ContactReason[], text: string) {
  const n = ` ${normalize(text)} `;
  const words = new Set(tokens(text));
  const isQ = QUESTION.test(normalize(text)) || /\?|؟/.test(text);
  let best: ContactReason | undefined, bestScore = 0;
  for (const r of reasons) {
    let s = 0;
    const seen = new Set<string>(); // count each stem once per reason ("تحويل" and "التحويل" are one hit)
    for (const raw of r.keywords.split(",").map((x) => x.trim()).filter(Boolean)) {
      const k = normalize(raw);
      const kt = tokens(raw);
      const sig = kt.join(" ") || k;
      if (seen.has(sig)) continue;
      if (n.includes(` ${k} `) || (k.length > 4 && n.includes(k))) { s += kt.length + 1.5; seen.add(sig); }
      else if (kt.length > 1 && kt.every((w) => words.has(w))) { s += kt.length + 0.5; seen.add(sig); }
    }
    if (s > 0 && r.type === "inquiry") s = isQ ? s + 1.5 : s * 0.6; // statements lean to complaints/requests, questions to inquiries
    if (s > bestScore) { best = r; bestScore = s; }
  }
  return best;
}

export function startCall(ws: AgentView, session: Session): TurnResult {
  const ctx = newCtx(ws, session);
  const agent = agentOf(ctx);
  const lang = ctx.session.lang;
  let reply = t(lang, agent.tone.greetingEn, agent.tone.greetingAr);
  if (agent.identifyCaller) {
    if (ctx.session.callerPhone) lookupCustomer(ctx, { phone: ctx.session.callerPhone });
    const c = customerOf(ctx);
    if (c) {
      const first = lang === "ar" ? c.nameAr.split(" ")[0] : c.name.split(" ")[0];
      reply = lang === "ar"
        ? (reply.startsWith("أهلاً بحضرتك") ? reply.replace("أهلاً بحضرتك", `أهلاً يا ${first}`) : `أهلاً يا ${first}. ${reply}`)
        : reply.replace(/^Hi,?/, `Hi ${first},`);
    }
  }
  return done(ctx, reply);
}

export function simTurn(ws: AgentView, session: Session, text: string): TurnResult {
  const ctx = newCtx(ws, session);
  const s = ctx.session;
  const agent = agentOf(ctx);
  s.lang = detectLang(text, s.lang);
  const lang = s.lang;

  // 1) closing
  if (s.awaiting === "anything_else" && (has(text, BYE) || has(text, NO) || (has(text, THANKS) && normalize(text).split(" ").length <= 4))) {
    if (has(text, THANKS)) s.sentiment = s.sentiment === "negative" ? "neutral" : "positive";
    return finish(ctx, t(lang, `You're welcome! Thanks for calling${s.agentId === "sahm" ? ` ${shortName(agent.name)}` : ""}. Have a great day.`, `العفو! شكراً إنك كلمتنا. يومك سعيد.`));
  }
  if (has(text, BYE) && !s.pending) return finish(ctx, t(lang, "Thanks for calling. Goodbye!", "شكراً لاتصالك. مع السلامة!"));

  // 2) explicit human request, or anger after we already tried once
  const angry = has(text, ANGRY);
  if (angry) s.sentiment = "negative";
  if (has(text, HUMAN) || (angry && (s.reasonId || (s.misses ?? 0) > 0))) {
    return doHandoff(ctx, has(text, HUMAN) ? "Customer asked for a human agent" : "Customer is upset");
  }

  // 3) waiting for a phone number to identify the caller
  if (s.awaiting === "phone") {
    const phone = extractPhone(text);
    if (phone) {
      const r = lookupCustomer(ctx, { phone }) as { found: boolean };
      if (r.found) {
        s.awaiting = null;
        const c = customerOf(ctx)!;
        const deferred = s.pending?.workflowId === "__deferred__" ? s.pending.fields.reason : undefined;
        s.pending = null;
        const hi = t(lang, `Thanks ${c.name.split(" ")[0]}, I found your account.`, `شكراً يا ${c.nameAr.split(" ")[0]}، لقيت حسابك.`);
        if (deferred) {
          const reason = reasonsOf(ctx).find((r) => r.id === deferred)!;
          return handleReason(ctx, reason, text, hi);
        }
        return done(ctx, `${hi} ${t(lang, "How can I help?", "أقدر أساعدك في إيه؟")}`);
      }
      s.misses = (s.misses ?? 0) + 1;
      if (s.misses >= 2) return doHandoff(ctx, "Could not verify the caller");
      return done(ctx, t(lang, "I couldn't find an account with that number. Can you say the mobile number registered on the app?", "مش لاقية حساب بالرقم ده. ممكن تقولي رقم الموبايل المسجل على الأبلكيشن؟"));
    }
  }

  // 4) a workflow is waiting for a field
  if (s.pending && s.pending.workflowId !== "__deferred__") {
    const wf = ctx.ws.workflows.find((w) => w.id === s.pending!.workflowId);
    if (wf) {
      const at = s.pending.stepIndex;
      const step = wf.steps[at];
      const fields = { ...s.pending.fields, ...(step?.type === "collect" ? { [step.field]: text.trim() } : {}) };
      s.pending = null;
      return afterRun(ctx, runWorkflowSteps(ctx, wf, fields, at), "", wf.id);
    }
  }

  // 5) choosing a callback time
  if (s.awaiting === "callback_time") {
    const slots = callbackSlots();
    const n = normalize(text);
    let idx = -1;
    if (/\b(3|three|third|last)\b|التالت|تلاته|تالت|الاخير/.test(n) || has(text, ["evening", "العصر", "بالليل"])) idx = 2;
    else if (/\b(2|two|second)\b|التاني|اتنين|تاني/.test(n) || has(text, ["afternoon", "الضهر", "بعد الضهر"])) idx = 1;
    else if (/\b(1|first)\b|الاول|اول|واحد/.test(n) || has(text, ["tomorrow", "بكره", "الصبح", "morning"])) idx = 0;
    else if (has(text, YES)) idx = 0;
    if (idx >= 0) {
      s.awaiting = null;
      const r = bookCallback(ctx, { slot_id: slots[idx].id, note: s.reasonId ? reasonsOf(ctx).find((x) => x.id === s.reasonId)?.name : "Callback request" }) as { slot: string; slot_ar: string };
      s.awaiting = "anything_else";
      return done(ctx, t(lang, `Done, you're booked for ${r.slot}. Anything else I can help with?`, `تمام، حجزتلك ${r.slot_ar}. في حاجة تانية أقدر أساعدك فيها؟`));
    }
    if (has(text, NO)) { s.awaiting = "anything_else"; return done(ctx, t(lang, "No problem. Anything else?", "ولا يهمك. في حاجة تانية؟")); }
  }

  // 6) wants a callback
  if (has(text, CALLBACK) && !scoreReasons(reasonsOf(ctx).filter((r) => r.type !== "inquiry"), text)) {
    classifyCall(ctx, { call_type: "callback", reason_id: s.reasonId, language: lang, sentiment: s.sentiment });
    return offerSlots(ctx, "");
  }

  // 7) work out the contact reason
  const reason = scoreReasons(reasonsOf(ctx), text);
  if (reason) {
    const intro = angry ? t(lang, "I'm really sorry about that, let me fix it now.", "أنا آسفة جداً على كده، خليني أحلهالك حالاً.") : "";
    return handleReason(ctx, reason, text, intro);
  }

  // 8) maybe the knowledge base still knows
  const hits = searchKB(ctx.ws.kb.filter((a) => a.agentId === s.agentId), text, lang);
  if (hits[0] && hits[0].score > 1.2) {
    classifyCall(ctx, { call_type: "inquiry", language: lang, sentiment: s.sentiment });
    return answerFromKB(ctx, text, "");
  }

  // 9) yes/no after "anything else?"
  if (s.awaiting === "anything_else" && has(text, YES)) return done(ctx, t(lang, "Sure, go ahead.", "اتفضل، سامعاك."));

  s.misses = (s.misses ?? 0) + 1;
  if (s.misses >= 2) return doHandoff(ctx, "Agent did not understand the request twice");
  return done(ctx, t(lang, "Sorry, I didn't quite get that. Could you tell me a bit more about what you need?", "معلش مفهمتش قوي. ممكن توضحلي أكتر محتاج إيه؟"));
}

function handleReason(ctx: Ctx, reason: ContactReason, text: string, intro: string): TurnResult {
  const s = ctx.session;
  const lang = s.lang;
  const agent = agentOf(ctx);
  classifyCall(ctx, { call_type: reason.type, reason_id: reason.id, language: lang, sentiment: s.sentiment });

  const wf = ctx.ws.workflows.find((w) => w.enabled && w.reasonId === reason.id && w.agentId === s.agentId);
  if (wf) {
    const needsAccount = wf.steps.some((st) => st.type === "api" && ctx.ws.apis.find((a) => a.id === st.apiId)?.builtIn);
    if (needsAccount && agent.identifyCaller && !customerOf(ctx)) {
      s.awaiting = "phone";
      s.pending = { workflowId: "__deferred__", stepIndex: 0, fields: { reason: reason.id } };
      return done(ctx, join(intro, t(lang, "I can help with that. First, what's the mobile number registered on your account?", "أقدر أساعدك في ده. الأول، إيه رقم الموبايل المسجل على حسابك؟")));
    }
    return afterRun(ctx, runWorkflowSteps(ctx, wf, {}, 0), join(intro, wf.steps[0]?.type === "collect" ? "" : t(lang, "One second, let me check.", "ثانية واحدة أشوفلك.")), wf.id);
  }

  if (reason.type === "inquiry") return answerFromKB(ctx, `${text} ${reason.name} ${reason.keywords}`, intro);

  // complaint or request with no workflow: share a tip if the KB has one, then open a ticket to the owning team
  const hits = searchKB(ctx.ws.kb.filter((a) => a.agentId === s.agentId), `${text} ${reason.name}`, lang);
  if (hits.length) searchKnowledge(ctx, { query: `${text} ${reason.name}` });
  const same = hits.find((h) => h.lang === lang);
  const tip = same ? speakable(same.text, 170) : "";
  const r = createTicket(ctx, { reason_id: reason.id, subject: `${reason.name}${customerOf(ctx) ? ` — ${customerOf(ctx)!.name}` : ""}`, description: `Customer said: "${text}"`, priority: "normal" }) as { ticket_id: string; sla_hours: number };
  s.awaiting = "anything_else";
  return done(ctx, join(intro, tip, ticketSentence(ctx, reason.teamId, r.ticket_id, r.sla_hours), t(lang, "Anything else?", "في حاجة تانية؟")));
}

function answerFromKB(ctx: Ctx, query: string, intro: string): TurnResult {
  const s = ctx.session;
  const lang = s.lang;
  const res = searchKnowledge(ctx, { query }) as { results: { lang: Lang; text: string; score: number }[] };
  const hit = res.results.find((h) => h.lang === lang) || res.results[0];
  if (!hit) {
    s.awaiting = "callback_time";
    return offerSlots(ctx, join(intro, t(lang, "I'm not sure about that one and I don't want to give you wrong information.", "مش متأكدة من النقطة دي ومش عايزة أقولك معلومة غلط.")));
  }
  if (!s.outcome) s.outcome = "resolved";
  s.awaiting = "anything_else";
  return done(ctx, join(intro, speakable(hit.text), t(lang, "Anything else I can help with?", "في حاجة تانية أقدر أساعدك فيها؟")));
}

function afterRun(ctx: Ctx, run: WfRun, intro: string, wfId: string): TurnResult {
  const s = ctx.session;
  const lang = s.lang;
  if (run.needField) {
    s.pending = { workflowId: wfId, stepIndex: run.needField.stepIndex, fields: run.vars };
    return done(ctx, join(intro, ...run.messages, run.needField.ask));
  }
  const reason = reasonsOf(ctx).find((r) => r.id === s.reasonId);
  if (run.handoff) return doHandoff(ctx, reason ? `${reason.name} (workflow rule)` : "Workflow rule", join(intro, ...run.messages));
  const parts = [intro, ...run.messages];
  if (run.ticketId && s.agentId !== "ali") {
    const tk = ctx.effects.find((e) => e.kind === "ticket" && e.ticket.id === run.ticketId);
    const sla = reason?.slaHours ?? 24;
    parts.push(ticketSentence(ctx, tk && tk.kind === "ticket" ? tk.ticket.teamId : reason?.teamId || "", run.ticketId, sla));
  }
  if (run.offerCallback) {
    return offerSlots(ctx, join(...parts, s.agentId === "ali"
      ? t(lang, "I've passed your request to Ali, he'll read it today.", "بعت طلبك لعلي وهيقراه النهارده.")
      : ""));
  }
  s.awaiting = "anything_else";
  return done(ctx, join(...parts, t(lang, "Is there anything else I can help with?", "في حاجة تانية أقدر أساعدك فيها؟")));
}

function offerSlots(ctx: Ctx, intro: string): TurnResult {
  const lang = ctx.session.lang;
  const slots = callbackSlots();
  ctx.session.awaiting = "callback_time";
  const list = slots.map((x) => (lang === "ar" ? x.labelAr : x.label)).join(lang === "ar" ? "، أو " : ", or ");
  return done(ctx, join(intro, t(lang, `Would you like a call back? I can do ${list}.`, `تحب نكلمك؟ متاح ${list}.`)));
}

function doHandoff(ctx: Ctx, why: string, intro = ""): TurnResult {
  const s = ctx.session;
  const lang = s.lang;
  const c = customerOf(ctx);
  const reason = reasonsOf(ctx).find((r) => r.id === s.reasonId);
  const summary = `${c ? `${c.name} (${c.id}, ${c.tier})` : "Unverified caller"}. ${reason ? `Reason: ${reason.category} / ${reason.name}.` : "Reason not identified."} Sentiment: ${s.sentiment}. Language: ${lang === "ar" ? "Egyptian Arabic" : "English"}. Handoff because: ${why}.${ctx.steps.length ? ` Agent actions: ${ctx.steps.map((x) => x.tool).join(", ")}.` : ""}`;
  handoff(ctx, { reason: why, summary });
  s.ended = true;
  s.summary = summary;
  return done(ctx, join(intro, t(lang,
    "I'm transferring you to a colleague now. I've sent them a summary, so you won't need to repeat anything. Please stay on the line.",
    "تمام، هحولك دلوقتي لزميلي، وبعتله ملخص المكالمة عشان متضطرش تعيد الكلام. خليك معايا ثانية.")));
}

function finish(ctx: Ctx, reply: string): TurnResult {
  endCall(ctx, { summary: simSummary(ctx) });
  return done(ctx, reply);
}

export function simSummary(ctx: Ctx) {
  const s = ctx.session;
  const c = customerOf(ctx);
  const reason = reasonsOf(ctx).find((r) => r.id === s.reasonId);
  const who = c ? c.name : s.agentId === "ali" ? "A prospective client" : "An unverified caller";
  const what = reason ? `called about: ${reason.category} / ${reason.name}` : "called";
  const how = s.outcome === "ticket" ? `A ticket (${s.ticketId}) was opened for the owning team.`
    : s.outcome === "callback" ? `A callback was booked (${s.callbackId})${s.ticketId ? ` and the request was logged (${s.ticketId})` : ""}.`
    : s.outcome === "handoff" ? "The call was handed to a human agent."
    : s.outcome === "resolved" ? "The agent resolved it on the call." : "";
  return `${who} ${what}. ${how}`.trim();
}

function ticketSentence(ctx: Ctx, teamId: string, id: string, sla: number) {
  const team = ctx.ws.teams.find((x) => x.id === teamId);
  const slaTxt = sla <= 24 ? (ctx.session.lang === "ar" ? `${arDigits(String(sla))} ${sla >= 3 && sla <= 10 ? "ساعات" : "ساعة"}` : `${sla} hours`) : (ctx.session.lang === "ar" ? `${arDigits(String(Math.round(sla / 24)))} أيام` : `${Math.round(sla / 24)} days`);
  return t(ctx.session.lang,
    `I've opened ticket ${id.replace("-", " ")} with our ${team?.name || "support team"}. They'll get back to you within ${slaTxt}.`,
    `فتحتلك تذكرة رقم ${arDigits(id.split("-")[1])} مع ${TEAM_AR[teamId] || team?.name || "فريق الدعم"}، وهيتواصلوا معاك خلال ${slaTxt}.`);
}

const shortName = (n: string) => n.replace(/ Support$/, "");
const join = (...p: string[]) => p.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
const done = (ctx: Ctx, reply: string): TurnResult => ({ reply, steps: ctx.steps, effects: ctx.effects, session: ctx.session });

/** Summary for a call that ended without the agent writing one (e.g. the caller hung up). */
export function summarizeSession(ws: AgentView, session: Session) {
  return simSummary(newCtx(ws, session));
}
