"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useStore } from "@/components/store";
import { OutcomeChip, PageHead, SentimentChip, fmtDate, fmtDur } from "@/components/ui";
import { getAudio } from "@/lib/idb";
import { isArabic } from "@/lib/lang";
import type { Call } from "@/lib/types";

function Recordings() {
  const { ws, agentId } = useStore();
  const params = useSearchParams();
  const [sel, setSel] = useState<string | null>(params.get("id"));
  const [samples, setSamples] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const calls = ws.calls.filter((c) => c.agentId === agentId && (samples || !c.sample) && (!q || `${c.summary} ${c.id}`.toLowerCase().includes(q.toLowerCase())));
  const call: Call | undefined = ws.calls.find((c) => c.id === sel) || calls[0];
  const reason = (id?: string) => { const r = ws.reasons.find((x) => x.id === id); return r ? `${r.category} / ${r.name}` : "Unmapped"; };
  const cust = (id?: string) => ws.customers.find((c) => c.id === id)?.name;
  const persona = ws.agents.find((a) => a.id === call?.agentId)?.tone.persona || "Agent";

  useEffect(() => {
    let u: string | null = null;
    setUrl(null);
    if (call?.hasAudio) getAudio(call.id).then((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [call?.id, call?.hasAudio]);

  return (
    <>
      <PageHead eyebrow="OPERATE" title="Recordings" desc="Every call with its audio, transcript, the agent's actions, contact reason, outcome and summary. Recordings are stored in this browser.">
        <label className="row small"><input type="checkbox" checked={samples} onChange={(e) => setSamples(e.target.checked)} /> Include sample history</label>
      </PageHead>
      <div className="body">
        <div className="cols" style={{ gridTemplateColumns: "minmax(280px, 380px) minmax(0, 1fr)" }}>
          <div className="box" style={{ alignSelf: "start" }}>
            <h3>{calls.length} calls<span className="r"><input className="in" style={{ width: 150, padding: "5px 9px", fontSize: 12.5 }} placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} /></span></h3>
            <div style={{ maxHeight: "calc(100vh - 230px)", overflowY: "auto" }}>
              {calls.map((c) => (
                <button key={c.id} onClick={() => setSel(c.id)} className="item" style={{ display: "block", width: "100%", textAlign: "left", background: call?.id === c.id ? "rgba(39,227,255,.1)" : "none", border: 0, borderBottom: "1px solid var(--line)", borderLeft: `2px solid ${call?.id === c.id ? "var(--cyan)" : "transparent"}`, padding: "10px 14px" }}>
                  <div className="row small"><b>{cust(c.customerId) || (c.agentId === "ali" ? "Website visitor" : "Unknown caller")}</b><span className="spacer" /><span className="mono muted">{fmtDur(c.durationSec)}</span></div>
                  <div className="small muted" style={{ margin: "3px 0 6px" }}>{reason(c.reasonId)} · {fmtDate(c.startedAt)}</div>
                  <div className="row" style={{ gap: 5 }}><OutcomeChip o={c.outcome} /><span className="chip">{c.language.toUpperCase()}</span>{c.hasAudio && <span className="chip cyan">▶ audio</span>}{c.sample && <span className="chip">sample</span>}</div>
                </button>
              ))}
              {!calls.length && <div className="empty">No calls yet. Make one on the Live Call screen, or tick “Include sample history”.</div>}
            </div>
          </div>
          {call ? (
            <div className="cols" style={{ alignContent: "start" }}>
              <div className="box">
                <h3>{call.id}<span className="r small muted mono">{fmtDate(call.startedAt)} · {call.mode === "claude" ? "Claude" : "simulation"}</span></h3>
                <div className="pad">
                  <div className="row" style={{ marginBottom: 12 }}><OutcomeChip o={call.outcome} /><SentimentChip s={call.sentiment} />{call.callType && <span className="chip cyan">{call.callType}</span>}<span className="chip">{reason(call.reasonId)}</span>{call.ticketId && <span className="chip amber mono">{call.ticketId}</span>}{call.callbackId && <span className="chip blue mono">{call.callbackId}</span>}</div>
                  <p style={{ margin: "0 0 12px", lineHeight: 1.55 }}>{call.summary}</p>
                  {call.hasAudio ? (url ? <audio controls src={url} style={{ width: "100%" }} /> : <div className="small muted">Loading audio…</div>)
                    : <div className="small muted">{call.sample ? "Sample history entries have no audio or transcript." : "No audio for this call (no microphone, or the browser couldn't record). The transcript is below."}</div>}
                </div>
              </div>
              {!!call.transcript.length && (
                <div className="cols c2">
                  <div className="box">
                    <h3>Transcript</h3>
                    <div className="transcript" style={{ height: "auto", maxHeight: 520, minHeight: 0 }}>
                      {call.transcript.map((t, i) => (
                        <div key={i} className={`bubble ${t.role}`} dir={t.role !== "system" && isArabic(t.text) ? "rtl" : "ltr"}>
                          {t.role !== "system" && <span className="who2">{t.role === "agent" ? persona : "Caller"} · {fmtDur(t.t)}</span>}{t.text}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="box">
                    <h3>Agent actions ({call.steps.length})</h3>
                    <div className="live-steps" style={{ maxHeight: 520 }}>
                      {call.steps.map((st, i) => (
                        <div key={i} className="step"><span className="dot" /><div className="name">{st.tool} <span className="muted small">· {fmtDur(st.t)}</span></div>
                          <details><summary>details</summary><pre className="json">{JSON.stringify({ input: st.input, output: st.output }, null, 2)}</pre></details></div>
                      ))}
                      {!call.steps.length && <div className="empty">No tool calls.</div>}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : <div className="box empty">Select a call.</div>}
        </div>
      </div>
    </>
  );
}

export default function Page() { return <Suspense><Recordings /></Suspense>; }
