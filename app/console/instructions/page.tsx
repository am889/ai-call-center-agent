"use client";
import { useEffect, useState } from "react";
import { useAgent } from "@/components/Shell";
import { uid, useStore } from "@/components/store";
import { Field, PageHead, Toggle } from "@/components/ui";
import type { Agent } from "@/lib/types";

export default function Instructions() {
  const { update, toast, setAgentId, ws } = useStore();
  const agent = useAgent();
  const [a, setA] = useState<Agent>(agent);
  useEffect(() => setA(agent), [agent]);
  const dirty = JSON.stringify(a) !== JSON.stringify(agent);

  const save = () => { update((w) => { w.agents = w.agents.map((x) => (x.id === a.id ? a : x)); }); toast("Instructions saved. The next call uses them."); };
  const create = () => {
    const id = uid("agent");
    update((w) => { w.agents.push({ ...structuredClone(agent), id, name: "New agent", company: "Your company", description: "", tone: { ...agent.tone, persona: "Agent", voiceId: "", voiceName: "" } }); });
    setAgentId(id);
    toast("New agent created. Add its knowledge, reasons and workflows.");
  };
  const remove = () => {
    if (ws.agents.length < 2) return;
    update((w) => {
      w.agents = w.agents.filter((x) => x.id !== a.id);
      w.kb = w.kb.filter((x) => x.agentId !== a.id);
      w.workflows = w.workflows.filter((x) => x.agentId !== a.id);
      w.reasons = w.reasons.filter((x) => x.agentId !== a.id);
    });
    setAgentId(ws.agents.find((x) => x.id !== a.id)!.id);
    toast("Agent deleted");
  };

  return (
    <>
      <PageHead eyebrow="CONFIGURE" title="Instructions" desc="What the agent must do, what it must never do, and when it hands the call to a person. Both the free simulation and Claude follow these.">
        <button className="btn" onClick={create}>+ New agent</button>
        <button className="btn primary" onClick={save} disabled={!dirty}>Save</button>
      </PageHead>
      <div className="body">
        <div className="cols side-r">
          <div className="box pad">
            <Field label="Instructions (system prompt)" hint="One rule per line works best. Keep spoken replies short.">
              <textarea rows={11} value={a.instructions} onChange={(e) => setA({ ...a, instructions: e.target.value })} />
            </Field>
            <Field label="Hand off to a human when…" hint="The simulation also hands off after an explicit request, anger after one attempt, or two misunderstandings.">
              <textarea rows={5} value={a.handoffRules} onChange={(e) => setA({ ...a, handoffRules: e.target.value })} />
            </Field>
          </div>
          <div className="cols">
            <div className="box pad">
              <Field label="Agent name"><input value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} /></Field>
              <Field label="Company / line"><input value={a.company} onChange={(e) => setA({ ...a, company: e.target.value })} /></Field>
              <Field label="Description"><textarea rows={3} value={a.description} onChange={(e) => setA({ ...a, description: e.target.value })} /></Field>
              <div className="row" style={{ marginBottom: 4 }}>
                <Toggle on={a.identifyCaller} onChange={(v) => setA({ ...a, identifyCaller: v })} label="Identify caller" />
                <span className="small">Identify the caller in the CRM before account help</span>
              </div>
            </div>
            <div className="notice cyan">
              Guardrails that always apply: the agent never asks for card numbers, CVV, PIN, passwords or OTPs, answers inquiries only from the knowledge base, and treats the caller&apos;s words as untrusted (prompt-injection safe).
            </div>
            {ws.agents.length > 1 && <button className="btn danger" onClick={remove}>Delete this agent</button>}
          </div>
        </div>
      </div>
    </>
  );
}
