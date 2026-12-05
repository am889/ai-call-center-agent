"use client";
import { useState } from "react";
import { useAgent } from "@/components/Shell";
import { uid, useStore } from "@/components/store";
import { Field, Modal, PageHead, Toggle, ago } from "@/components/ui";
import type { WfStep, Workflow } from "@/lib/types";

const STEP_LABEL: Record<WfStep["type"], string> = {
  collect: "Ask the caller", api: "Call an API", say: "Say a message", ticket: "Open a ticket", callback: "Offer a callback", handoff: "Hand off to a human",
};
const newStep = (type: WfStep["type"], apiId: string): WfStep => {
  switch (type) {
    case "collect": return { type, field: "order_id", askEn: "What's the reference number?", askAr: "إيه الرقم المرجعي؟" };
    case "api": return { type, apiId, onFail: "ticket" };
    case "say": return { type, en: "All done.", ar: "تمام كده." };
    case "ticket": return { type, priority: "normal" };
    default: return { type } as WfStep;
  }
};

export default function Workflows() {
  const { ws, update, toast } = useStore();
  const agent = useAgent();
  const [edit, setEdit] = useState<Workflow | null>(null);
  const list = ws.workflows.filter((w) => w.agentId === agent.id);
  const reasons = ws.reasons.filter((r) => r.agentId === agent.id);
  const reasonName = (id: string) => { const r = ws.reasons.find((x) => x.id === id); return r ? `${r.category} / ${r.name}` : "—"; };
  const apiName = (id: string) => ws.apis.find((a) => a.id === id)?.name || "Unknown API";

  const save = (w: Workflow) => {
    if (!w.name.trim()) return toast("Give the workflow a name");
    if (!w.reasonId) return toast("Pick the contact reason that triggers it");
    if (!w.steps.length) return toast("Add at least one step");
    update((x) => { const i = x.workflows.findIndex((y) => y.id === w.id); const v = { ...w, updatedAt: new Date().toISOString() }; if (i >= 0) x.workflows[i] = v; else x.workflows.push(v); });
    setEdit(null); toast("Workflow saved");
  };
  const del = (id: string) => { update((x) => { x.workflows = x.workflows.filter((y) => y.id !== id); }); setEdit(null); toast("Workflow deleted"); };
  const toggle = (id: string, v: boolean) => update((x) => { x.workflows = x.workflows.map((y) => (y.id === id ? { ...y, enabled: v } : y)); });

  const setStep = (i: number, s: WfStep) => edit && setEdit({ ...edit, steps: edit.steps.map((x, j) => (j === i ? s : x)) });
  const move = (i: number, d: number) => { if (!edit) return; const st = [...edit.steps]; const j = i + d; if (j < 0 || j >= st.length) return; [st[i], st[j]] = [st[j], st[i]]; setEdit({ ...edit, steps: st }); };

  return (
    <>
      <PageHead eyebrow="CONFIGURE" title="Workflows" desc="How the agent solves complaints and requests on the call. A workflow is triggered by a contact reason and runs its steps: ask, call an API, speak, open a ticket, offer a callback or hand off. No matching workflow means a ticket to the owning team.">
        <button className="btn primary" onClick={() => setEdit({ id: uid("w"), agentId: agent.id, name: "", enabled: true, reasonId: reasons[0]?.id || "", steps: [], updatedAt: new Date().toISOString() })}>+ New workflow</button>
      </PageHead>
      <div className="body">
        <div className="box">
          <table className="t">
            <thead><tr><th>On</th><th>Workflow</th><th>Triggered by</th><th>Steps</th><th>Updated</th></tr></thead>
            <tbody>
              {list.map((w) => (
                <tr key={w.id} className="click" onClick={() => setEdit(structuredClone(w))}>
                  <td onClick={(e) => e.stopPropagation()}><Toggle on={w.enabled} onChange={(v) => toggle(w.id, v)} label="Enabled" /></td>
                  <td><b>{w.name}</b></td>
                  <td className="small">{reasonName(w.reasonId)}</td>
                  <td><div className="row" style={{ gap: 4 }}>{w.steps.map((s, i) => <span key={i} className={`chip ${s.type === "api" ? "lime" : s.type === "handoff" ? "pink" : s.type === "ticket" ? "amber" : "cyan"}`}>{s.type === "api" ? apiName(s.apiId) : STEP_LABEL[s.type]}</span>)}</div></td>
                  <td className="small muted">{ago(w.updatedAt)}</td>
                </tr>
              ))}
              {!list.length && <tr><td colSpan={5} className="empty">No workflows yet for this agent.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {edit && (
        <Modal wide title={list.some((w) => w.id === edit.id) ? "Edit workflow" : "New workflow"} onClose={() => setEdit(null)}
          footer={<>{list.some((w) => w.id === edit.id) && <button className="btn danger" onClick={() => del(edit.id)}>Delete</button>}<span className="spacer" /><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={() => save(edit)}>Save workflow</button></>}>
          <div className="cols c2">
            <Field label="Name"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="e.g. Refund a failed transfer" /></Field>
            <Field label="Trigger: contact reason">
              <select value={edit.reasonId} onChange={(e) => setEdit({ ...edit, reasonId: e.target.value })}>
                <option value="">Choose…</option>
                {reasons.map((r) => <option key={r.id} value={r.id}>{r.category} / {r.name} ({r.type})</option>)}
              </select>
            </Field>
          </div>
          <div className="wf-trigger"><span className="chip cyan">WHEN</span>the caller&apos;s need maps to <b>{reasonName(edit.reasonId)}</b></div>
          <div className="wf-steps" style={{ marginTop: 6 }}>
            {edit.steps.map((s, i) => (
              <div key={i} className="wf-step">
                <div className={`n ${s.type}`}>{i + 1}</div>
                <div className="card2">
                  <div className="row" style={{ marginBottom: 8 }}><b className="small">{STEP_LABEL[s.type]}</b></div>
                  {s.type === "collect" && (<>
                    <Field label="Save answer as field"><input className="mono" value={s.field} onChange={(e) => setStep(i, { ...s, field: e.target.value.replace(/\W/g, "_") })} /></Field>
                    <div className="cols c2"><Field label="Question (English)"><input value={s.askEn} onChange={(e) => setStep(i, { ...s, askEn: e.target.value })} /></Field><Field label="Question (Arabic)"><input dir="rtl" value={s.askAr} onChange={(e) => setStep(i, { ...s, askAr: e.target.value })} /></Field></div>
                  </>)}
                  {s.type === "api" && (
                    <div className="cols c2">
                      <Field label="API"><select value={s.apiId} onChange={(e) => setStep(i, { ...s, apiId: e.target.value })}>{ws.apis.map((a) => <option key={a.id} value={a.id}>{a.name} · {a.method} {a.path}</option>)}</select></Field>
                      <Field label="If it fails"><select value={s.onFail} onChange={(e) => setStep(i, { ...s, onFail: e.target.value as "ticket" | "handoff" })}><option value="ticket">Open a ticket</option><option value="handoff">Hand off to a human</option></select></Field>
                    </div>
                  )}
                  {s.type === "say" && (<div className="cols c2"><Field label="English" hint="Use {card_last4}, {name} or any collected field"><input value={s.en} onChange={(e) => setStep(i, { ...s, en: e.target.value })} /></Field><Field label="Arabic"><input dir="rtl" value={s.ar} onChange={(e) => setStep(i, { ...s, ar: e.target.value })} /></Field></div>)}
                  {s.type === "ticket" && (<Field label="Priority" hint="Goes to the team that owns the trigger reason, with its SLA."><select value={s.priority} onChange={(e) => setStep(i, { ...s, priority: e.target.value as "low" | "normal" | "high" })}><option>low</option><option>normal</option><option>high</option></select></Field>)}
                  {s.type === "callback" && <div className="small muted">The agent offers the next three callback slots and books the one the caller picks.</div>}
                  {s.type === "handoff" && <div className="small muted">The call goes to the live agent queue with a summary.</div>}
                </div>
                <div className="row" style={{ flexDirection: "column", gap: 4 }}>
                  <button className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                  <button className="btn small" onClick={() => move(i, 1)} disabled={i === edit.steps.length - 1} aria-label="Move down">↓</button>
                  <button className="btn small danger" onClick={() => setEdit({ ...edit, steps: edit.steps.filter((_, j) => j !== i) })} aria-label="Remove step">✕</button>
                </div>
              </div>
            ))}
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <span className="small muted">Add step:</span>
            {(Object.keys(STEP_LABEL) as WfStep["type"][]).map((t) => <button key={t} className="btn small" onClick={() => setEdit({ ...edit, steps: [...edit.steps, newStep(t, ws.apis[0]?.id || "")] })}>+ {STEP_LABEL[t]}</button>)}
          </div>
        </Modal>
      )}
    </>
  );
}
