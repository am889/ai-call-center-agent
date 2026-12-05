"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import ParticleField from "@/components/ParticleField";
import { useCountUp, useInView } from "@/components/hooks";

const SCRIPT: { t: "cmd" | "tool" | "out" | "ok" | "warn" | "ar"; s: string }[] = [
  { t: "cmd", s: "call.incoming  caller=010•••4567" },
  { t: "tool", s: "lookup_customer → Omar Hassan · Gold" },
  { t: "ar", s: "سلمى: أهلاً يا عمر في سهم باي، أقدر أساعدك إزاي؟" },
  { t: "ar", s: "عمر: الكارت بتاعي واقف ومش شغال من امبارح" },
  { t: "tool", s: "classify_call → complaint · Cards / Card frozen" },
  { t: "tool", s: "run_workflow → POST /cards/unfreeze  ✓" },
  { t: "ok", s: "resolved on the call · recorded · 0:48" },
  { t: "cmd", s: "call.incoming  caller=unknown" },
  { t: "out", s: "Caller: Someone used my card, I didn't make this payment" },
  { t: "tool", s: "freeze_card ✓  ·  ticket TK-41207 → Fraud & Disputes" },
  { t: "warn", s: "handoff_to_human → summary sent to live agent" },
];

function Terminal() {
  const [lines, setLines] = useState<typeof SCRIPT>([]);
  const [typing, setTyping] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dead = false;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setLines(SCRIPT); return; }
      while (!dead) {
        setLines([]);
        for (const l of SCRIPT) {
          if (dead) return;
          if (l.t === "cmd") {
            for (let i = 1; i <= l.s.length; i++) { if (dead) return; setTyping(l.s.slice(0, i)); await wait(16); }
            await wait(180); setTyping("");
          } else await wait(l.t === "ar" ? 900 : l.t === "tool" ? 560 : 420);
          setLines((p) => [...p, l]);
        }
        await wait(3400);
      }
    })();
    return () => { dead = true; };
  }, []);
  useEffect(() => { box.current?.scrollTo({ top: 99999 }); }, [lines, typing]);
  return (
    <div className="term" aria-label="Live example of the voice agent handling calls">
      <div className="term-bar"><i /><i /><i /><span>voice://sahm-pay — live</span><b className="blink-dot" /></div>
      <div className="term-body" ref={box}>
        {lines.map((l, i) => (
          <div key={i} className={`tl ${l.t === "ar" ? "out" : l.t}`} dir={l.t === "ar" ? "rtl" : "ltr"} style={l.t === "ar" ? { color: "#d6e4fa", fontFamily: "var(--sans)" } : undefined}>
            {l.t !== "ar" && <span className="pf">{l.t === "cmd" ? "$" : l.t === "tool" ? "›" : l.t === "ok" ? "✓" : l.t === "warn" ? "⚑" : " "}</span>}{l.s}
          </div>
        ))}
        {typing ? <div className="tl cmd"><span className="pf">$</span>{typing}<span className="caret" /></div> : <div className="tl"><span className="pf">$</span><span className="caret" /></div>}
      </div>
    </div>
  );
}

function Stat({ to, suffix = "", label }: { to: number; suffix?: string; label: string }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  const v = useCountUp(seen ? to : 0, 1400);
  return <div ref={ref} className="lstat"><div className="n">{v}{suffix}</div><div className="l">{label}</div></div>;
}
function Reveal({ children, d = 0 }: { children: React.ReactNode; d?: number }) {
  const [ref, seen] = useInView<HTMLDivElement>(0.15);
  return <div ref={ref} className={`reveal ${seen ? "in" : ""}`} style={{ transitionDelay: `${d}ms` }}>{children}</div>;
}

const STEPS = [
  ["01", "Answer", "Picks up in Egyptian Arabic or English and identifies the caller from caller ID or their mobile number."],
  ["02", "Understand", "Classifies the call (complaint, inquiry, request, callback) and maps it to a contact reason."],
  ["03", "Act", "Runs your workflow and calls your APIs to fix it on the call, or answers from your knowledge base."],
  ["04", "Route", "No workflow? Opens a ticket to the team that owns it, with its SLA. Or books a callback."],
  ["05", "Hand off", "Angry caller, fraud or a request for a person: transfers to a human with a full summary."],
];
const FEATURES = [
  ["Workflows", "Create, edit and delete workflows without code: ask the caller, call an API, speak, open a ticket, offer a callback, hand off."],
  ["Knowledge base", "Articles in Arabic and English, file upload, and a retrieval tester. The agent answers only from what is there."],
  ["APIs", "Register the endpoints workflows can call. Demo CRM, card and transfer APIs respond for real."],
  ["Instructions & tone", "Rules, handoff conditions, persona, dialect, formality, words to use and avoid, and the ElevenLabs voice."],
  ["Recordings", "Every call saved with audio, transcript, the agent's actions, contact reason, outcome and summary."],
  ["Reporting", "AI resolution rate, handoffs, handle time, top contact reasons, sentiment and language split."],
];
const GUARDS = [
  "Never asks for card numbers, CVV, PIN, passwords or OTPs",
  "Answers inquiries only from the knowledge base, never guesses fees or dates",
  "Caller speech is untrusted: prompt injection can't change the rules",
  "Account actions only after the caller is identified",
  "Fraud and abuse go straight to a human, with the card frozen first",
  "Roles: admins, supervisors and agents see different screens",
];

export default function Landing() {
  const scroll = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }); };
  return (
    <div className="land">
      <nav className="lnav">
        <div className="brand"><span className="logo" /><b>SAWT</b>DESK<em>AI</em></div>
        <div className="navr">
          <a href="#how" onClick={scroll("how")}>How it works</a>
          <a href="#platform" onClick={scroll("platform")}>Platform</a>
          <a href="https://github.com/am889/ai-call-center-agent" target="_blank" rel="noreferrer">GitHub</a>
          <Link className="cbtn small" href="/login">Open the console</Link>
        </div>
      </nav>

      <header className="hero">
        <ParticleField />
        <div className="hero-glow" />
        <div className="hero-in">
          <div className="hero-copy">
            <div className="tag"><span className="blink-dot" /> VOICE AGENT · EGYPTIAN ARABIC + ENGLISH · HUMAN HANDOFF</div>
            <h1>An AI call center<br /><span className="grad glitch" data-t="that speaks Masri.">that speaks Masri.</span></h1>
            <p>
              A voice agent that answers customer calls in Egyptian Arabic and English, fixes problems through your workflows and APIs,
              answers from your knowledge base, opens tickets, books callbacks, records every call, and hands off to a person when it should.
            </p>
            <div className="cta">
              <Link className="cbtn" href="/login">Call the agent now <span>→</span></Link>
              <a className="cbtn ghost" href="https://github.com/am889/ai-call-center-agent" target="_blank" rel="noreferrer">View source</a>
            </div>
            <div className="lstats">
              <Stat to={2} label="Languages" />
              <Stat to={9} label="Agent tools" />
              <Stat to={0} suffix=" setup" label="Runs in your browser" />
            </div>
          </div>
          <Terminal />
        </div>
        <div className="scan" />
      </header>

      <section id="how" className="lsec">
        <Reveal><div className="eyebrow">// A CALL, END TO END</div><h2>From &quot;ألو&quot; to resolved, in five steps</h2></Reveal>
        <div className="pipe">{STEPS.map(([n, t, d], i) => <Reveal key={n} d={i * 90}><div className="pstep"><div className="pn">{n}</div><h3>{t}</h3><p>{d}</p></div></Reveal>)}</div>
      </section>

      <section id="platform" className="lsec">
        <Reveal><div className="eyebrow">// THE PLATFORM</div><h2>A CX platform your team runs, not a prompt in a box</h2>
          <p className="sub">Sign in as an admin, supervisor or agent. Everything below is editable in the demo and changes how the agent behaves on the next call.</p></Reveal>
        <div className="fgrid">{FEATURES.map(([t, d], i) => <Reveal key={t} d={i * 70}><div className="fcard"><h3>{t}</h3><p>{d}</p></div></Reveal>)}</div>
      </section>

      <section className="lsec split">
        <Reveal>
          <div className="eyebrow">// GUARDRAILS</div>
          <h2>Safe enough for a fintech support line</h2>
          <p className="sub">Built by a fintech product manager who ran CX teams. The rules sit in the instructions and in code, so a clever caller can&apos;t talk the agent out of them.</p>
        </Reveal>
        <ul className="guards">{GUARDS.map((g, i) => <li key={g} style={{ animationDelay: `${i * 80}ms` }}><span>✓</span>{g}</li>)}</ul>
      </section>

      <section className="lsec">
        <Reveal><div className="eyebrow">// UNDER THE HOOD</div><h2>Real tools, not a script</h2>
          <p className="sub">The free demo runs a rule-based engine that follows your configuration. Paste your own Anthropic key and the same tools are driven by Claude. Voices come from ElevenLabs, with the browser voice as a fallback.</p></Reveal>
        <Reveal d={100}>
          <pre className="code"><code>{`tools: lookup_customer · classify_call · search_knowledge
       run_workflow · create_ticket · get_callback_slots
       book_callback · handoff_to_human · end_call

voice: mic → speech recognition (ar-EG / en-US)
       reply → ElevenLabs (Egyptian voice) → caller
       mic + agent audio → call recording`}</code></pre>
        </Reveal>
      </section>

      <section className="lsec final">
        <Reveal>
          <h2>Call it. In Arabic or English.</h2>
          <p className="sub">One click to sign in as the demo admin. Try a blocked card, a missing transfer, a fees question or an angry caller, then switch to the &quot;Talk to Ali&quot; line and ask about the person who built it.</p>
          <Link className="cbtn" href="/login">Open the console <span>→</span></Link>
        </Reveal>
      </section>

      <footer className="lfoot">Sahm Pay is a fictional company and all data is made up. Built by Ali Mohamed with Next.js, Claude and ElevenLabs.</footer>
    </div>
  );
}
