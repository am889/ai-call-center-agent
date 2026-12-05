"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import ParticleField from "@/components/ParticleField";
import { useStore } from "@/components/store";
import type { Role } from "@/lib/types";

const ROLE_INFO: Record<Role, string> = {
  Admin: "Everything, including API keys and settings.",
  Supervisor: "Calls, reporting, and the agent's knowledge, workflows and tone.",
  Agent: "Live calls, tickets, callbacks and recordings.",
};

export default function Login() {
  const { signIn } = useStore();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [role, setRole] = useState<Role>("Admin");
  const [err, setErr] = useState("");

  const go = (name: string, mail: string, r: Role) => { signIn({ name, email: mail, role: r }); router.push("/console/call"); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr("Enter an email address.");
    if (pass.length < 4) return setErr("Use at least 4 characters. This is a demo: nothing is sent anywhere.");
    const name = email.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    go(name, email, role);
  };

  return (
    <div className="login">
      <ParticleField />
      <div className="hero-glow" />
      <div className="cardx">
        <Link href="/" className="brand" style={{ color: "inherit", textDecoration: "none" }}><span className="logo" /><b>SAWT</b>DESK<em>AI</em></Link>
        <h1>Sign in to the console</h1>
        <p className="muted small" style={{ margin: "0 0 18px", lineHeight: 1.5 }}>Demo sign-in. Your workspace is saved in this browser only, and nothing you type here leaves it.</p>
        <button className="cbtn" style={{ width: "100%", justifyContent: "center" }} onClick={() => go("Demo Admin", "admin@demo.sawtdesk", "Admin")}>
          Try as demo admin <span>→</span>
        </button>
        <div className="or">or sign in with a role</div>
        <form onSubmit={submit}>
          <label className="f"><span>Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" /></label>
          <label className="f"><span>Password</span><input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Any password (demo)" autoComplete="current-password" /></label>
          <div className="f"><span>Role</span>
            <div className="roles">{(["Admin", "Supervisor", "Agent"] as Role[]).map((r) => <button type="button" key={r} className={role === r ? "on" : ""} onClick={() => setRole(r)}>{r}</button>)}</div>
            <small>{ROLE_INFO[role]}</small>
          </div>
          {err && <div className="error" style={{ marginBottom: 10 }}>{err}</div>}
          <button className="btn primary" style={{ width: "100%", padding: 11 }}>Sign in</button>
        </form>
      </div>
    </div>
  );
}
