"use client";
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/components/store";
import { Modal, PageHead, ago, fmtDate } from "@/components/ui";
import { callbackSlots } from "@/lib/tools";
import type { Ticket } from "@/lib/types";

export default function Queues() {
  const { ws, update, toast, agentId } = useStore();
  const [tab, setTab] = useState<"handoff" | "ticket" | "callback">("handoff");
  const [open, setOpen] = useState<Ticket | null>(null);
  const [showAll, setShowAll] = useState(false);
  const mine = (a: string) => showAll || a === agentId;
  const handoffs = ws.tickets.filter((t) => t.kind === "handoff" && mine(t.agentId));
  const tickets = ws.tickets.filter((t) => t.kind === "ticket" && mine(t.agentId));
  const cbs = ws.callbacks.filter((c) => mine(c.agentId));
  const team = (id: string) => ws.teams.find((t) => t.id === id)?.name || id;
  const cust = (id?: string) => ws.customers.find((c) => c.id === id)?.name;
  const slotLabel = (id: string) => callbackSlots().find((s) => s.id === id)?.label || new Date(id).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const setStatus = (id: string, status: Ticket["status"]) => { update((w) => { w.tickets = w.tickets.map((t) => (t.id === id ? { ...t, status } : t)); }); setOpen((o) => (o && o.id === id ? { ...o, status } : o)); toast(`Marked ${status}`); };
  const overdue = (t: Ticket) => t.status !== "closed" && new Date(t.dueAt).getTime() < Date.now();

  const Row = ({ t }: { t: Ticket }) => (
    <tr className="click" onClick={() => setOpen(t)}>
      <td className="mono small">{t.id}</td>
      <td><b>{t.subject}</b><div className="small muted">{cust(t.customerId) || "—"}</div></td>
      <td className="small">{team(t.teamId)}</td>
      <td><span className={`chip ${t.priority === "high" ? "pink" : t.priority === "normal" ? "amber" : ""}`}>{t.priority}</span></td>
      <td><span className={`chip ${t.status === "open" ? "cyan" : t.status === "closed" ? "" : "lime"}`}>{t.status}</span></td>
      <td className="small" style={{ whiteSpace: "nowrap", color: overdue(t) ? "var(--pink)" : undefined }}>{t.kind === "handoff" ? ago(t.createdAt) : overdue(t) ? "overdue" : `due ${fmtDate(t.dueAt)}`}</td>
    </tr>
  );

  return (
    <>
      <PageHead eyebrow="OPERATE" title="Tickets & Callbacks" desc="What the agent handed over: live handoffs waiting for a person, tickets routed to the owning team with an SLA, and booked callbacks.">
        <label className="row small"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> All agents</label>
      </PageHead>
      <div className="body">
        <div className="box">
          <div className="tabs">
            <button className={tab === "handoff" ? "on" : ""} onClick={() => setTab("handoff")}>Live handoffs ({handoffs.filter((t) => t.status === "open").length} waiting)</button>
            <button className={tab === "ticket" ? "on" : ""} onClick={() => setTab("ticket")}>Tickets ({tickets.filter((t) => t.status !== "closed").length} open)</button>
            <button className={tab === "callback" ? "on" : ""} onClick={() => setTab("callback")}>Callbacks ({cbs.filter((c) => c.status === "booked").length} booked)</button>
          </div>
          {tab !== "callback" ? (
            <table className="t">
              <thead><tr><th>ID</th><th>Subject</th><th>Team</th><th>Priority</th><th>Status</th><th>{tab === "handoff" ? "Waiting" : "SLA"}</th></tr></thead>
              <tbody>
                {(tab === "handoff" ? handoffs : tickets).map((t) => <Row key={t.id} t={t} />)}
                {!(tab === "handoff" ? handoffs : tickets).length && <tr><td colSpan={6} className="empty">Nothing here yet. Make a call on the Live Call screen; try the &quot;Can&apos;t log in&quot; or &quot;Angry&quot; scenarios.</td></tr>}
              </tbody>
            </table>
          ) : (
            <table className="t">
              <thead><tr><th>ID</th><th>Caller</th><th>Phone</th><th>When</th><th>Note</th><th>Status</th></tr></thead>
              <tbody>
                {cbs.map((c) => (
                  <tr key={c.id}>
                    <td className="mono small">{c.id}</td><td><b>{c.name}</b></td><td className="mono small">{c.phone || "—"}</td>
                    <td className="small">{slotLabel(c.slot)}</td><td className="small muted">{c.note}</td>
                    <td>{c.status === "booked" ? <button className="btn small" onClick={() => { update((w) => { w.callbacks = w.callbacks.map((x) => (x.id === c.id ? { ...x, status: "done" } : x)); }); toast("Callback marked done"); }}>Mark done</button> : <span className="chip lime">done</span>}</td>
                  </tr>
                ))}
                {!cbs.length && <tr><td colSpan={6} className="empty">No callbacks booked yet.</td></tr>}
              </tbody>
            </table>
          )}
        </div>
      </div>
      {open && (
        <Modal title={`${open.kind === "handoff" ? "Handoff" : "Ticket"} ${open.id}`} onClose={() => setOpen(null)} wide
          footer={<>{open.callId && <Link className="btn" href={`/console/recordings?id=${open.callId}`}>Open call recording</Link>}<span className="spacer" />
            {open.status !== "in progress" && open.status !== "closed" && <button className="btn" onClick={() => setStatus(open.id, "in progress")}>{open.kind === "handoff" ? "Accept" : "Start"}</button>}
            {open.status !== "closed" && <button className="btn primary" onClick={() => setStatus(open.id, "closed")}>Close</button>}</>}>
          <dl className="kv" style={{ padding: 0 }}>
            <dt>Subject</dt><dd><b>{open.subject}</b></dd>
            <dt>Customer</dt><dd>{cust(open.customerId) || "—"}</dd>
            <dt>Team</dt><dd>{team(open.teamId)}</dd>
            <dt>Created</dt><dd>{fmtDate(open.createdAt)}</dd>
            {open.kind === "ticket" && <><dt>Due</dt><dd>{fmtDate(open.dueAt)}</dd></>}
            <dt>Status</dt><dd>{open.status}</dd>
          </dl>
          <div className="f" style={{ marginTop: 12 }}><span>{open.kind === "handoff" ? "Summary for the live agent" : "Description"}</span><pre className="json" style={{ fontFamily: "var(--sans)", fontSize: 13.5 }}>{open.description}</pre></div>
        </Modal>
      )}
    </>
  );
}
