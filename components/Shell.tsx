"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "./store";
import type { Role } from "@/lib/types";

const NAV: { group: string; roles: Role[]; items: { href: string; label: string; ic: string }[] }[] = [
  { group: "Operate", roles: ["Admin", "Supervisor", "Agent"], items: [
    { href: "/console/call", label: "Live Call", ic: "◉" },
    { href: "/console/queues", label: "Tickets & Callbacks", ic: "▤" },
    { href: "/console/recordings", label: "Recordings", ic: "▶" },
    { href: "/console/reports", label: "Reporting", ic: "▥" },
  ] },
  { group: "Configure agent", roles: ["Admin", "Supervisor"], items: [
    { href: "/console/instructions", label: "Instructions", ic: "§" },
    { href: "/console/tone", label: "Tone of Voice", ic: "♪" },
    { href: "/console/knowledge", label: "Knowledge Base", ic: "❖" },
    { href: "/console/workflows", label: "Workflows", ic: "⇢" },
    { href: "/console/apis", label: "APIs", ic: "{}" },
    { href: "/console/reasons", label: "Contact Reasons & Teams", ic: "#" },
  ] },
  { group: "Workspace", roles: ["Admin"], items: [{ href: "/console/settings", label: "Settings & Keys", ic: "⚙" }] },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const { ready, user, ws, agentId, setAgentId, signOut, keys } = useStore();
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => { if (ready && !user) router.replace("/login"); }, [ready, user, router]);
  useEffect(() => setOpen(false), [path]);
  if (!ready || !user) return <div className="empty" style={{ paddingTop: 120 }}>Loading workspace…</div>;

  const openHandoffs = ws.tickets.filter((t) => t.kind === "handoff" && t.status === "open").length;
  const live = !!keys.anthropic;

  return (
    <div className="shell">
      <aside className={`side ${open ? "open" : ""}`}>
        <Link href="/" className="brand" style={{ color: "inherit", textDecoration: "none" }}><span className="logo" /><b>SAWT</b>DESK<em>AI</em></Link>
        <select className="agent-sw" value={agentId} onChange={(e) => setAgentId(e.target.value)} aria-label="Agent">
          {ws.agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        {NAV.filter((g) => g.roles.includes(user.role)).map((g) => (
          <div key={g.group}>
            <div className="grp">{g.group}</div>
            {g.items.map((it) => (
              <Link key={it.href} href={it.href} className={`nav ${path === it.href ? "on" : ""}`}>
                <span className="ic">{it.ic}</span>{it.label}
                {it.href === "/console/queues" && openHandoffs > 0 && <span className="badge">{openHandoffs}</span>}
              </Link>
            ))}
          </div>
        ))}
        <div className="foot">
          <span className={`mode ${live ? "live" : ""}`} title={live ? "Calls run on Claude with your key" : "Free simulation: no key needed"}><i />{live ? "Claude · your key" : "Free simulation"}</span>
          <div className="who">
            <span className="av">{user.name.slice(0, 1).toUpperCase()}</span>
            <div style={{ minWidth: 0 }}>{user.name}<small>{user.role}</small></div>
            <span className="spacer" />
            <button className="btn small" onClick={() => { signOut(); router.push("/login"); }}>Sign out</button>
          </div>
        </div>
      </aside>
      <main className="main">
        <div className="burger" style={{ padding: "10px 16px 0" }}><button className="btn small" onClick={() => setOpen(true)}>☰ Menu</button></div>
        {children}
      </main>
    </div>
  );
}

export function useAgent() {
  const { ws, agentId } = useStore();
  return ws.agents.find((a) => a.id === agentId) || ws.agents[0];
}
