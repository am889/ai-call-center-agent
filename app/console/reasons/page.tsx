"use client";
import { useState } from "react";
import { useAgent } from "@/components/Shell";
import { uid, useStore } from "@/components/store";
import { Field, Modal, PageHead } from "@/components/ui";
import type { ContactReason, Team } from "@/lib/types";

export default function Reasons() {
  const { ws, update, toast } = useStore();
  const agent = useAgent();
  const [r, setR] = useState<ContactReason | null>(null);
  const [t, setT] = useState<Team | null>(null);
  const list = ws.reasons.filter((x) => x.agentId === agent.id);
  const count = (id: string) => ws.calls.filter((c) => c.reasonId === id).length;

  const saveR = (x: ContactReason) => {
    if (!x.category.trim() || !x.name.trim()) return toast("Add a category and a name");
    update((w) => { const i = w.reasons.findIndex((y) => y.id === x.id); if (i >= 0) w.reasons[i] = x; else w.reasons.push(x); });
    setR(null); toast("Contact reason saved");
  };
  const delR = (id: string) => {
    if (ws.workflows.some((w) => w.reasonId === id)) return toast("A workflow uses this reason as its trigger. Change that first.");
    update((w) => { w.reasons = w.reasons.filter((y) => y.id !== id); }); setR(null); toast("Contact reason deleted");
  };
  const saveT = (x: Team) => {
    if (!x.name.trim()) return toast("Add a team name");
    update((w) => { const i = w.teams.findIndex((y) => y.id === x.id); if (i >= 0) w.teams[i] = x; else w.teams.push(x); });
    setT(null); toast("Team saved");
  };
  const delT = (id: string) => {
    if (ws.reasons.some((y) => y.teamId === id)) return toast("Some contact reasons are owned by this team. Reassign them first.");
    update((w) => { w.teams = w.teams.filter((y) => y.id !== id); }); setT(null); toast("Team deleted");
  };

  const cats = Array.from(new Set(list.map((x) => x.category)));
  return (
    <>
      <PageHead eyebrow="CONFIGURE" title="Contact Reasons & Teams" desc="Every call is mapped to a contact reason. The reason sets the call type, which team owns the ticket and its SLA, and which workflow runs. Keywords help the free simulation; Claude reads the names.">
        <button className="btn" onClick={() => setT({ id: uid("t"), name: "", email: "" })}>+ Team</button>
        <button className="btn primary" onClick={() => setR({ id: uid("r"), agentId: agent.id, category: cats[0] || "", name: "", type: "complaint", teamId: ws.teams[0]?.id || "", slaHours: 24, keywords: "" })}>+ Contact reason</button>
      </PageHead>
      <div className="body">
        <div className="cols side-r">
          <div className="box">
            <h3>Contact reasons · {agent.name}</h3>
            <table className="t">
              <thead><tr><th>Category / reason</th><th>Type</th><th>Owner team</th><th>SLA</th><th>Workflow</th><th>Calls</th></tr></thead>
              <tbody>
                {list.map((x) => {
                  const wf = ws.workflows.find((w) => w.reasonId === x.id && w.enabled);
                  return (
                    <tr key={x.id} className="click" onClick={() => setR({ ...x })}>
                      <td><span className="muted small">{x.category} /</span> <b>{x.name}</b></td>
                      <td><span className={`chip ${x.type === "complaint" ? "pink" : x.type === "inquiry" ? "cyan" : "amber"}`}>{x.type}</span></td>
                      <td className="small">{ws.teams.find((y) => y.id === x.teamId)?.name}</td>
                      <td className="mono small">{x.slaHours}h</td>
                      <td className="small">{wf ? <span className="chip lime">{wf.name}</span> : <span className="muted">{x.type === "inquiry" ? "Knowledge base" : "→ ticket"}</span>}</td>
                      <td className="mono small">{count(x.id)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="box" style={{ alignSelf: "start" }}>
            <h3>Teams</h3>
            <table className="t">
              <tbody>
                {ws.teams.map((x) => (
                  <tr key={x.id} className="click" onClick={() => setT({ ...x })}>
                    <td><b>{x.name}</b><div className="small muted mono">{x.email}</div></td>
                    <td className="small muted" style={{ textAlign: "right" }}>{ws.tickets.filter((k) => k.teamId === x.id && k.status !== "closed").length} open</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {r && (
        <Modal title={list.some((x) => x.id === r.id) ? "Edit contact reason" : "New contact reason"} onClose={() => setR(null)} wide
          footer={<>{list.some((x) => x.id === r.id) && <button className="btn danger" onClick={() => delR(r.id)}>Delete</button>}<span className="spacer" /><button className="btn" onClick={() => setR(null)}>Cancel</button><button className="btn primary" onClick={() => saveR(r)}>Save</button></>}>
          <div className="cols c2">
            <Field label="Category (level 1)"><input list="cats" value={r.category} onChange={(e) => setR({ ...r, category: e.target.value })} /><datalist id="cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></Field>
            <Field label="Reason (level 2)"><input value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} /></Field>
          </div>
          <div className="cols c3">
            <Field label="Call type"><select value={r.type} onChange={(e) => setR({ ...r, type: e.target.value as ContactReason["type"] })}><option value="complaint">Complaint</option><option value="inquiry">Inquiry</option><option value="request">Request</option></select></Field>
            <Field label="Owner team"><select value={r.teamId} onChange={(e) => setR({ ...r, teamId: e.target.value })}>{ws.teams.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
            <Field label="SLA (hours)"><input type="number" min={1} value={r.slaHours} onChange={(e) => setR({ ...r, slaHours: Math.max(1, +e.target.value) })} /></Field>
          </div>
          <Field label="Keywords (English and Arabic, comma-separated)" hint="Phrases callers actually say. Word order doesn't matter for multi-word phrases."><textarea rows={4} value={r.keywords} onChange={(e) => setR({ ...r, keywords: e.target.value })} /></Field>
        </Modal>
      )}
      {t && (
        <Modal title={ws.teams.some((x) => x.id === t.id) ? "Edit team" : "New team"} onClose={() => setT(null)}
          footer={<>{ws.teams.some((x) => x.id === t.id) && <button className="btn danger" onClick={() => delT(t.id)}>Delete</button>}<span className="spacer" /><button className="btn" onClick={() => setT(null)}>Cancel</button><button className="btn primary" onClick={() => saveT(t)}>Save</button></>}>
          <Field label="Team name"><input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></Field>
          <Field label="Queue email" hint="Where tickets for this team go in production."><input value={t.email} onChange={(e) => setT({ ...t, email: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  );
}
