"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAgent } from "@/components/Shell";
import { useStore } from "@/components/store";
import { OutcomeChip, PageHead, SentimentChip, fmtDur } from "@/components/ui";
import { sttSupported, VoiceEngine } from "@/components/voice";
import { saveAudio } from "@/lib/idb";
import { isArabic } from "@/lib/lang";
import { simTurn, startCall, summarizeSession } from "@/lib/sim";
import { toView } from "@/lib/tools";
import type { Call, Lang, Session, ToolStep, Turn, TurnResult } from "@/lib/types";

type Phase = "idle" | "connecting" | "speaking" | "listening" | "thinking" | "ended";

const SCENARIOS: Record<string, { title: string; text: string; caller?: string; lang: Lang }[]> = {
  sahm: [
    { title: "Card stopped working", text: "الكارت بتاعي واقف ومش شغال من امبارح", caller: "01001234567", lang: "ar" },
    { title: "Transfer didn't arrive", text: "I sent money to my bank account and it never arrived", caller: "01112223334", lang: "en" },
    { title: "Fees question (knowledge base)", text: "التحويل للبنك عليه رسوم كام؟", caller: "01223334445", lang: "ar" },
    { title: "Can't log in (no workflow → ticket)", text: "مش عارف أدخل الأبلكيشن والكود مش بيوصلني", caller: "01223334445", lang: "ar" },
    { title: "Lost card", text: "I lost my card, can you stop it?", caller: "01112223334", lang: "en" },
    { title: "Fraud → freeze + human", text: "Someone used my card, I didn't make this payment", caller: "01001234567", lang: "en" },
    { title: "Unknown number → verify", text: "فلوسي موصلتش، حولت تحويل ومش لاقيه", caller: "", lang: "ar" },
    { title: "Angry → human handoff", text: "أنا زهقت بجد، عايز أكلم موظف حالاً", caller: "01556667778", lang: "ar" },
    { title: "Book a callback", text: "Can someone call me back tomorrow morning?", caller: "01556667778", lang: "en" },
  ],
  ali: [
    { title: "Ali's experience", text: "What's Ali's experience?", lang: "en" },
    { title: "بيعمل إيه؟", text: "علي بيعمل إيه بالظبط؟", lang: "ar" },
    { title: "Rate and availability", text: "How much does Ali charge and is he available?", lang: "en" },
    { title: "Project request → lead + call", text: "I need an AI agent that answers WhatsApp messages for my clinic", lang: "en" },
    { title: "Book a discovery call", text: "عايز أحجز مكالمة مع علي", lang: "ar" },
  ],
};

export default function LiveCall() {
  const { ws, keys, applyEffects, saveCall, toast, agentId, update } = useStore();
  const agent = useAgent();
  const [phase, setPhase] = useState<Phase>("idle");
  const [lang, setLang] = useState<Lang>("ar");
  const [caller, setCaller] = useState("01001234567");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [steps, setSteps] = useState<ToolStep[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [interim, setInterim] = useState("");
  const [typed, setTyped] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [secs, setSecs] = useState(0);
  const [voice, setVoice] = useState<string>("");
  const [lastCall, setLastCall] = useState<Call | null>(null);
  const [tab, setTab] = useState<"actions" | "info">("actions");
  const [canListen, setCanListen] = useState(true);

  const eng = useRef<VoiceEngine | null>(null);
  const sRef = useRef<Session | null>(null);
  const tRef = useRef<Turn[]>([]);
  const stepsRef = useRef<ToolStep[]>([]);
  const active = useRef(false);
  const busy = useRef(false);
  const micRef = useRef(micOn);
  const t0 = useRef(0);
  const wsRef = useRef(ws);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const silent = useRef(0);

  wsRef.current = ws;
  micRef.current = micOn;
  useEffect(() => setCanListen(sttSupported()), []);
  useEffect(() => { setCaller(agentId === "sahm" ? "01001234567" : ""); setLang("ar"); }, [agentId]);
  useEffect(() => { box.current?.scrollTo({ top: 1e6, behavior: "smooth" }); }, [turns, interim]);
  useEffect(() => {
    if (phase === "idle" || phase === "ended") return;
    const i = setInterval(() => setSecs(Math.round((Date.now() - t0.current) / 1000)), 500);
    return () => clearInterval(i);
  }, [phase]);
  useEffect(() => () => { active.current = false; eng.current?.stop(); }, []);

  // circular waveform around the orb
  useEffect(() => {
    let raf = 0;
    const c = canvas.current;
    if (!c) return;
    const g = c.getContext("2d")!;
    const data = new Uint8Array(128);
    const draw = () => {
      const W = (c.width = 420), H = (c.height = 420);
      g.clearRect(0, 0, W, H);
      const an = eng.current?.analyser;
      if (an) an.getByteFrequencyData(data); else data.fill(0);
      const bars = 64, cx = W / 2, cy = H / 2, r0 = 104;
      for (let i = 0; i < bars; i++) {
        const v = data[(i * 2) % 128] / 255;
        const a = (i / bars) * Math.PI * 2;
        const len = 6 + v * 70;
        g.strokeStyle = phase === "speaking" ? `rgba(182,255,60,${0.35 + v})` : `rgba(39,227,255,${0.3 + v})`;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        g.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
        g.stroke();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [phase]);

  const push = (t: Omit<Turn, "t">) => {
    const turn = { ...t, t: Math.round((Date.now() - t0.current) / 1000) };
    tRef.current = [...tRef.current, turn];
    setTurns(tRef.current);
  };

  const apply = (r: TurnResult) => {
    sRef.current = r.session;
    setSession(r.session);
    stepsRef.current = [...stepsRef.current, ...r.steps.map((s) => ({ ...s, t: Math.round((Date.now() - t0.current) / 1000) }))];
    setSteps(stepsRef.current);
    applyEffects(r.effects);
    // keep the agent's working copy of customers in sync for the rest of the call
    for (const e of r.effects) if (e.kind === "customer") wsRef.current = { ...wsRef.current, customers: wsRef.current.customers.map((c) => (c.id === e.customer.id ? e.customer : c)) };
  };

  const say = async (text: string, l: Lang) => {
    push({ role: "agent", text, lang: l });
    setPhase("speaking");
    await eng.current?.speak(text, l, { voiceId: agent.tone.voiceId, agentId: agent.id, elevenKey: keys.eleven || undefined });
    const p = eng.current?.lastProvider;
    setVoice(p === "elevenlabs" ? "ElevenLabs" : "Browser voice");
  };

  const finish = useCallback(async (reason: "agent" | "caller") => {
    if (!active.current) return;
    active.current = false;
    setPhase("ended");
    setSecs(Math.round((Date.now() - t0.current) / 1000));
    const blob = await eng.current?.stop();
    const s = sRef.current!;
    if (!s) return;
    const customerTurns = tRef.current.filter((t) => t.role === "customer").length;
    const outcome = s.outcome || (customerTurns === 0 ? "abandoned" : "resolved");
    const call: Call = {
      id: s.callId, agentId: s.agentId, startedAt: new Date(t0.current).toISOString(), durationSec: Math.round((Date.now() - t0.current) / 1000),
      customerId: s.customerId, callerPhone: s.callerPhone, language: s.lang, callType: s.callType, reasonId: s.reasonId,
      outcome, sentiment: s.sentiment, summary: s.summary || summarizeSession(toView(wsRef.current), { ...s, outcome }),
      transcript: tRef.current, steps: stepsRef.current, ticketId: s.ticketId, callbackId: s.callbackId,
      hasAudio: false, mode: keys.anthropic ? "claude" : "simulation",
    };
    if (blob) call.hasAudio = await saveAudio(call.id, blob);
    saveCall(call);
    setLastCall(call);
    push({ role: "system", text: reason === "caller" ? "Caller hung up. Call saved to Recordings." : s.handoff ? "Transferred to the live agent queue. Call saved." : "Call ended. Saved to Recordings." });
  }, [keys.anthropic, saveCall]);

  const listenLoop = async () => {
    while (active.current && micRef.current && canListen && !busy.current) {
      setPhase("listening");
      setInterim("");
      const l = sRef.current?.lang || lang;
      const heard = await eng.current!.listen(l, setInterim);
      setInterim("");
      if (!active.current || busy.current) return;
      if (heard) { silent.current = 0; await handle(heard); return; }
      if (++silent.current === 3) {
        await say(l === "ar" ? "حضرتك لسه معايا؟" : "Are you still there?", l);
      } else if (silent.current >= 6) { await finish("caller"); return; }
    }
    if (active.current && !busy.current) setPhase("listening");
  };

  const handle = async (text: string) => {
    if (!active.current || !sRef.current || !text.trim()) return;
    busy.current = true;
    eng.current?.stopSpeaking();
    eng.current?.stopListening();
    push({ role: "customer", text, lang: isArabic(text) ? "ar" : "en" });
    setPhase("thinking");
    const view = toView(wsRef.current);
    let r: TurnResult;
    if (keys.anthropic) {
      try {
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "content-type": "application/json", "x-user-api-key": keys.anthropic },
          body: JSON.stringify({ ws: view, session: sRef.current, history: tRef.current.slice(0, -1), text, model: keys.model }),
        });
        r = await res.json();
        if (!res.ok || r.error) throw new Error((r as { error?: string }).error || `HTTP ${res.status}`);
      } catch (e) {
        toast(`${e instanceof Error ? e.message : e} Using the free simulation for this turn.`);
        r = simTurn(view, sRef.current, text);
      }
    } else {
      await new Promise((res) => setTimeout(res, 350 + Math.random() * 300)); // feels like a real lookup
      r = simTurn(view, sRef.current, text);
    }
    apply(r);
    busy.current = false;
    if (!active.current) return;
    await say(r.reply, r.session.lang);
    if (r.session.ended) { await finish("agent"); return; }
    listenLoop();
  };

  const start = async (preset?: { caller?: string; lang: Lang; text?: string }) => {
    if (active.current) return;
    const c = preset?.caller ?? caller;
    const l = preset?.lang ?? lang;
    if (preset) { setCaller(c); setLang(l); }
    setTurns([]); setSteps([]); setSession(null); sRef.current = null; tRef.current = []; stepsRef.current = []; setLastCall(null); setSecs(0); silent.current = 0;
    setPhase("connecting");
    t0.current = Date.now();
    active.current = true;
    eng.current = new VoiceEngine();
    const { mic } = await eng.current.start();
    if (!mic && micRef.current && !preset?.text) toast("Microphone not available. You can type instead.");
    const s: Session = { callId: `CALL-${Date.now().toString(36).toUpperCase()}`, agentId: agent.id, callerPhone: agent.identifyCaller ? c : "", lang: l, sentiment: "neutral" };
    push({ role: "system", text: `Call connected · ${agent.name} · caller ${s.callerPhone || (agent.identifyCaller ? "unknown number" : "website visitor")}` });
    const r = startCall(toView(wsRef.current), s);
    apply(r);
    await say(r.reply, l);
    if (preset?.text) { await handle(preset.text); return; }
    listenLoop();
  };

  const sendTyped = (e?: React.FormEvent) => {
    e?.preventDefault();
    const t = typed.trim();
    if (!t) return;
    setTyped("");
    if (!active.current) { start({ caller, lang: isArabic(t) ? "ar" : "en", text: t }); return; }
    handle(t);
  };

  const interrupt = () => { eng.current?.stopSpeaking(); };
  const toggleMic = () => {
    const v = !micOn;
    setMicOn(v); micRef.current = v;
    if (!v) eng.current?.stopListening();
    else if (active.current && !busy.current && phase !== "speaking") listenLoop();
  };

  const acceptHandoff = () => {
    if (!lastCall) return;
    update((w) => { w.tickets = w.tickets.map((t) => (t.callId === lastCall.id && t.kind === "handoff" ? { ...t, status: "in progress" } : t)); });
    push({ role: "system", text: "Live agent accepted the call with the full summary. (In production the audio is bridged to them here.)" });
    toast("Handoff accepted");
  };

  const s = session;
  const customer = ws.customers.find((c) => c.id === s?.customerId);
  const reason = ws.reasons.find((r) => r.id === s?.reasonId);
  const team = ws.teams.find((t) => t.id === reason?.teamId);
  const inCall = phase !== "idle" && phase !== "ended";
  const label: Record<Phase, string> = { idle: "Ready", connecting: "Connecting…", speaking: `${agent.tone.persona} is speaking`, listening: micOn && canListen ? "Listening…" : "Type your reply", thinking: "Working…", ended: "Call ended" };

  return (
    <>
      <PageHead eyebrow="OPERATE" title="Live Call" desc={`Call ${agent.name} from your browser. Speak Egyptian Arabic or English, or type. Every call is recorded, mapped to a contact reason and saved.`}>
        <span className={`mode ${keys.anthropic ? "live" : ""}`}><i />{keys.anthropic ? `Claude (${keys.model.replace("claude-", "")})` : "Free simulation"}</span>
        <Link href="/console/settings" className="btn small">Keys</Link>
      </PageHead>
      <div className="body">
        <div className="callgrid">
          <div className="box phone">
            <div className="mono small muted">{agent.name.toUpperCase()}</div>
            <div className={`orb ${phase}`}><canvas ref={canvas} /><div className="core" /></div>
            <div className="state">{label[phase]}</div>
            <div className="timer">{fmtDur(secs)}</div>
            {!inCall ? (
              <>
                {agent.identifyCaller && (
                  <label className="f" style={{ width: "100%", textAlign: "left", marginBottom: 0 }}>
                    <span>Caller ID (simulated)</span>
                    <select value={caller} onChange={(e) => setCaller(e.target.value)}>
                      {ws.customers.map((c) => <option key={c.id} value={c.phone}>{c.name} · {c.phone}</option>)}
                      <option value="">Unknown number (agent verifies)</option>
                    </select>
                  </label>
                )}
                <div className="row" style={{ justifyContent: "center" }}>
                  <span className="muted small">Speaks</span>
                  <div className="seg"><button className={lang === "ar" ? "on" : ""} onClick={() => setLang("ar")}>عربي مصري</button><button className={lang === "en" ? "on" : ""} onClick={() => setLang("en")}>English</button></div>
                </div>
                <button className="callbtn go" onClick={() => start()} aria-label="Start call" title="Start call">✆</button>
              </>
            ) : (
              <>
                <div className="row" style={{ justifyContent: "center" }}>
                  <div className="seg"><button className={(s?.lang || lang) === "ar" ? "on" : ""} onClick={() => { setLang("ar"); if (sRef.current) sRef.current.lang = "ar"; }}>AR</button><button className={(s?.lang || lang) === "en" ? "on" : ""} onClick={() => { setLang("en"); if (sRef.current) sRef.current.lang = "en"; }}>EN</button></div>
                </div>
                <div className="row" style={{ justifyContent: "center", gap: 14 }}>
                  <button className={`callbtn mic ${micOn ? "on" : ""}`} onClick={toggleMic} aria-label="Microphone" title={micOn ? "Mic on: listens after each reply" : "Mic off: type instead"}>{micOn ? "🎙" : "⌨"}</button>
                  <button className="callbtn end" onClick={() => finish("caller")} aria-label="End call" title="End call">✕</button>
                  <button className="callbtn mic" onClick={interrupt} disabled={phase !== "speaking"} aria-label="Interrupt" title="Interrupt the agent">⏸</button>
                </div>
              </>
            )}
            <div className="small muted" style={{ lineHeight: 1.5 }}>
              Voice: {voice || (keys.eleven ? "ElevenLabs (your key)" : "ElevenLabs or browser voice")}
              {!canListen && <><br /><span style={{ color: "var(--amber)" }}>Voice input needs Chrome or Edge. Typing works everywhere.</span></>}
            </div>
          </div>

          <div className="box" style={{ display: "flex", flexDirection: "column" }}>
            <h3>Transcript <span className="r mono muted small">{s?.callId || ""}</span></h3>
            <div className="transcript" ref={box}>
              {!turns.length && <div className="empty">Press the green button to call, or pick a test scenario on the right.<br /><br />The agent answers in the caller&apos;s language: Egyptian Arabic or English.</div>}
              {turns.map((t, i) => (
                <div key={i} className={`bubble ${t.role}`} dir={t.role !== "system" && isArabic(t.text) ? "rtl" : "ltr"}>
                  {t.role !== "system" && <span className="who2">{t.role === "agent" ? agent.tone.persona : "Caller"} · {fmtDur(t.t)}</span>}
                  {t.text}
                </div>
              ))}
              {interim && <div className="bubble customer interim" dir={isArabic(interim) ? "rtl" : "ltr"}>{interim}</div>}
            </div>
            <form className="composer" onSubmit={sendTyped}>
              <input className="in" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={inCall ? "Type what the caller says…" : "Type to start a call…"} dir={isArabic(typed) ? "rtl" : "ltr"} />
              <button className="btn primary" disabled={!typed.trim() || phase === "thinking"}>Send</button>
            </form>
          </div>

          <div className="cols">
            {s?.handoff && (
              <div className="handoff-card">
                <h4>⚑ Human agent desk</h4>
                <div className="small" style={{ lineHeight: 1.55 }}>{s.handoff.summary}</div>
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn small primary" onClick={acceptHandoff} disabled={!lastCall}>Accept call</button>
                  <Link className="btn small" href="/console/queues">Open queue</Link>
                </div>
              </div>
            )}
            <div className="box">
              <div className="tabs"><button className={tab === "actions" ? "on" : ""} onClick={() => setTab("actions")}>Agent actions ({steps.length})</button><button className={tab === "info" ? "on" : ""} onClick={() => setTab("info")}>Call info</button></div>
              {tab === "actions" ? (
                <div className="live-steps">
                  {!steps.length && <div className="empty">Tool calls appear here live: CRM lookup, classification, knowledge search, workflow APIs, tickets.</div>}
                  {steps.map((st, i) => (
                    <div key={i} className="step">
                      <span className="dot" />
                      <div className="name">{st.tool} <span className="muted small">· {fmtDur(st.t)}</span></div>
                      <details><summary>details</summary><pre className="json">{JSON.stringify({ input: st.input, output: st.output }, null, 2)}</pre></details>
                    </div>
                  ))}
                </div>
              ) : (
                <dl className="kv">
                  <dt>Customer</dt><dd>{customer ? `${customer.name} · ${customer.tier}` : agent.identifyCaller ? "Not identified" : "Website visitor"}</dd>
                  <dt>Language</dt><dd>{(s?.lang || lang) === "ar" ? "Egyptian Arabic" : "English"}</dd>
                  <dt>Call type</dt><dd>{s?.callType ? <span className="chip cyan">{s.callType}</span> : "—"}</dd>
                  <dt>Contact reason</dt><dd>{reason ? `${reason.category} / ${reason.name}` : "—"}</dd>
                  <dt>Owner team</dt><dd>{team?.name || "—"}</dd>
                  <dt>Sentiment</dt><dd>{s ? <SentimentChip s={s.sentiment} /> : "—"}</dd>
                  <dt>Outcome</dt><dd>{s?.outcome ? <OutcomeChip o={s.outcome} /> : "—"}</dd>
                  <dt>Ticket</dt><dd className="mono">{s?.ticketId || "—"}</dd>
                  <dt>Callback</dt><dd className="mono">{s?.callbackId || "—"}</dd>
                </dl>
              )}
            </div>
            <div className="box">
              <h3>Test scenarios</h3>
              <div className="pad scen">
                {(SCENARIOS[agent.id] || []).map((sc) => (
                  <button key={sc.title} disabled={inCall} onClick={() => start({ caller: sc.caller, lang: sc.lang, text: sc.text })}>
                    <b>{sc.title}</b><span dir={isArabic(sc.text) ? "rtl" : "ltr"} style={{ display: "block" }}>“{sc.text}”</span>
                  </button>
                ))}
              </div>
            </div>
            {lastCall && (
              <div className="box pad small">
                <div className="row"><b>Saved:</b><OutcomeChip o={lastCall.outcome} /><span className="spacer" /><Link className="btn small" href={`/console/recordings?id=${lastCall.id}`}>Open recording</Link></div>
                <p className="muted" style={{ margin: "8px 0 0", lineHeight: 1.5 }}>{lastCall.summary}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
