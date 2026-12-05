"use client";
import { useMemo, useState } from "react";
import { useAgent } from "@/components/Shell";
import { useStore } from "@/components/store";
import { PageHead, fmtDur, outcomeLabel } from "@/components/ui";
import type { Call, Outcome } from "@/lib/types";

const RANGES = [{ d: 7, l: "7 days" }, { d: 14, l: "14 days" }, { d: 30, l: "30 days" }];
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Horizontal bar list: one series, identity carried by the row label, value at the tip, tooltip on hover. */
function Bars({ rows, unit = "" }: { rows: { label: string; value: number; tip: string }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="pad" style={{ paddingTop: 8 }}>
      {rows.map((r) => (
        <div key={r.label} className="hbar" title={r.tip}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
          <div className="track"><div className="fillb" style={{ width: `${(r.value / max) * 100}%`, borderRadius: "0 4px 4px 0" }} /></div>
          <span className="val">{r.value}{unit}</span>
        </div>
      ))}
      {!rows.length && <div className="empty">No calls in this range.</div>}
    </div>
  );
}

function Daily({ calls, days }: { calls: Call[]; days: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const data = useMemo(() => {
    const out: { day: Date; total: number; ai: number }[] = [];
    const today = new Date(); today.setHours(0, 0, 0, 0);
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      const list = calls.filter((c) => { const x = new Date(c.startedAt); x.setHours(0, 0, 0, 0); return x.getTime() === d.getTime(); });
      out.push({ day: d, total: list.length, ai: list.filter((c) => c.outcome === "resolved").length });
    }
    return out;
  }, [calls, days]);
  const W = 720, H = 210, pl = 34, pb = 26, pt = 12;
  const max = Math.max(4, ...data.map((d) => d.total));
  const step = Math.ceil(max / 4);
  const top = step * 4;
  const bw = Math.min(15, ((W - pl) / data.length) * 0.55);
  const x = (i: number) => pl + ((W - pl) / data.length) * (i + 0.5);
  const y = (v: number) => pt + (H - pt - pb) * (1 - v / top);
  return (
    <div className="pad" style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Calls per day">
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={pl} x2={W} y1={y(k * step)} y2={y(k * step)} stroke="rgba(129,147,178,.16)" strokeWidth="1" />
            <text x={pl - 8} y={y(k * step) + 4} textAnchor="end" fontSize="10" fill="#8193b2" fontFamily="JetBrains Mono">{k * step}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const h = y(0) - y(d.total);
          const r = Math.min(4, h / 2, bw / 2);
          const x0 = x(i) - bw / 2, y0 = y(d.total);
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={x(i) - ((W - pl) / data.length) / 2} y={pt} width={(W - pl) / data.length} height={H - pt - pb} fill="transparent" />
              {d.total > 0 && <path d={`M${x0},${y(0)} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + bw - r} Q${x0 + bw},${y0} ${x0 + bw},${y0 + r} V${y(0)} Z`} fill="#27e3ff" opacity={hover === null || hover === i ? 1 : 0.45} />}
              {(i % Math.ceil(data.length / 10) === 0 || i === data.length - 1) && <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="10" fill="#8193b2" fontFamily="JetBrains Mono">{d.day.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</text>}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div style={{ position: "absolute", top: 8, left: `calc(${(x(hover) / W) * 100}% + 10px)`, transform: x(hover) > W * 0.7 ? "translateX(calc(-100% - 20px))" : undefined, background: "var(--panel-solid)", border: "1px solid var(--line)", borderRadius: 8, padding: "7px 10px", fontSize: 12, pointerEvents: "none", whiteSpace: "nowrap" }}>
          <b>{data[hover].day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</b><br />
          {data[hover].total} calls · {pct(data[hover].ai, data[hover].total)}% resolved by AI
        </div>
      )}
    </div>
  );
}

export default function Reports() {
  const { ws } = useStore();
  const agent = useAgent();
  const [days, setDays] = useState(14);
  const [view, setView] = useState<"charts" | "table">("charts");
  const since = Date.now() - days * 86400000;
  const calls = ws.calls.filter((c) => c.agentId === agent.id && new Date(c.startedAt).getTime() >= since);
  const live = calls.filter((c) => !c.sample).length;
  const n = calls.length;
  const resolved = calls.filter((c) => c.outcome === "resolved").length;
  const handoff = calls.filter((c) => c.outcome === "handoff").length;
  const aht = n ? calls.reduce((s, c) => s + c.durationSec, 0) / n : 0;
  const tickets = calls.filter((c) => c.ticketId || c.outcome === "ticket").length;
  const cbs = calls.filter((c) => c.callbackId || c.outcome === "callback").length;
  const neg = calls.filter((c) => c.sentiment === "negative").length;

  const reasons = ws.reasons.filter((r) => r.agentId === agent.id).map((r) => {
    const list = calls.filter((c) => c.reasonId === r.id);
    return { r, n: list.length, ai: pct(list.filter((c) => c.outcome === "resolved").length, list.length), ho: pct(list.filter((c) => c.outcome === "handoff").length, list.length), aht: list.length ? list.reduce((s, c) => s + c.durationSec, 0) / list.length : 0 };
  }).filter((x) => x.n).sort((a, b) => b.n - a.n);

  const outcomes: Outcome[] = ["resolved", "ticket", "callback", "handoff", "abandoned"];
  const types = ["complaint", "inquiry", "request", "callback"] as const;

  return (
    <>
      <PageHead eyebrow="OPERATE" title="Reporting" desc={`How ${agent.name} is doing: volume, how much the AI resolves on its own, handoffs, handle time and why customers call.`}>
        <div className="seg">{RANGES.map((r) => <button key={r.d} className={days === r.d ? "on" : ""} onClick={() => setDays(r.d)}>{r.l}</button>)}</div>
        <div className="seg"><button className={view === "charts" ? "on" : ""} onClick={() => setView("charts")}>Charts</button><button className={view === "table" ? "on" : ""} onClick={() => setView("table")}>Table</button></div>
      </PageHead>
      <div className="body">
        {calls.some((c) => c.sample) && <div className="notice" style={{ marginBottom: 14 }}>Includes <b>sample history</b> so the dashboard has something to show. Your own calls in this range: <b>{live}</b>. They are added here as soon as a call ends.</div>}
        <div className="kpis">
          <div className="kpi"><div className="v">{n}</div><div className="l">Calls</div><div className="d">{(n / days).toFixed(1)} per day</div></div>
          <div className="kpi"><div className="v">{pct(resolved, n)}%</div><div className="l">Resolved by AI</div><div className="d">{resolved} calls, no human</div></div>
          <div className="kpi"><div className="v">{pct(handoff, n)}%</div><div className="l">Handed to a human</div><div className="d">{handoff} calls</div></div>
          <div className="kpi"><div className="v">{fmtDur(aht)}</div><div className="l">Avg handle time</div><div className="d">min:sec</div></div>
          <div className="kpi"><div className="v">{tickets}</div><div className="l">Tickets created</div><div className="d">routed to teams</div></div>
          <div className="kpi"><div className="v">{pct(neg, n)}%</div><div className="l">Negative sentiment</div><div className="d">{cbs} callbacks booked</div></div>
        </div>
        {view === "charts" ? (
          <>
            <div className="box" style={{ marginBottom: 14 }}><h3>Calls per day</h3><Daily calls={calls} days={days} /></div>
            <div className="cols c2">
              <div className="box"><h3>Top contact reasons</h3><Bars rows={reasons.slice(0, 8).map((x) => ({ label: x.r.name, value: x.n, tip: `${x.r.category} / ${x.r.name}: ${x.n} calls, ${x.ai}% resolved by AI, ${x.ho}% handed off` }))} /></div>
              <div className="box"><h3>Outcome</h3><Bars unit="%" rows={outcomes.map((o) => { const k = calls.filter((c) => c.outcome === o).length; return { label: outcomeLabel(o), value: pct(k, n), tip: `${k} calls` }; })} /></div>
              <div className="box"><h3>AI resolution by reason</h3><Bars unit="%" rows={reasons.slice(0, 8).map((x) => ({ label: x.r.name, value: x.ai, tip: `${x.ai}% of ${x.n} calls resolved without a human` }))} /></div>
              <div className="cols">
                <div className="box"><h3>Call type</h3><Bars rows={types.map((t) => ({ label: t, value: calls.filter((c) => c.callType === t).length, tip: `${pct(calls.filter((c) => c.callType === t).length, n)}% of calls` }))} /></div>
                <div className="box"><h3>Language</h3><Bars unit="%" rows={[{ label: "Egyptian Arabic", value: pct(calls.filter((c) => c.language === "ar").length, n), tip: `${calls.filter((c) => c.language === "ar").length} calls` }, { label: "English", value: pct(calls.filter((c) => c.language === "en").length, n), tip: `${calls.filter((c) => c.language === "en").length} calls` }]} /></div>
              </div>
            </div>
          </>
        ) : (
          <div className="box">
            <table className="t">
              <thead><tr><th>Contact reason</th><th>Type</th><th>Calls</th><th>Resolved by AI</th><th>Handoff</th><th>Avg handle time</th></tr></thead>
              <tbody>
                {reasons.map((x) => <tr key={x.r.id}><td><span className="muted small">{x.r.category} /</span> {x.r.name}</td><td className="small">{x.r.type}</td><td className="mono">{x.n}</td><td className="mono">{x.ai}%</td><td className="mono">{x.ho}%</td><td className="mono">{fmtDur(x.aht)}</td></tr>)}
                {!reasons.length && <tr><td colSpan={6} className="empty">No calls in this range.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
