"use client";
import { useEffect, useState } from "react";
import { useStore, type Keys } from "@/components/store";
import { Field, PageHead, Toggle } from "@/components/ui";
import { clearAudio } from "@/lib/idb";

export default function Settings() {
  const { keys, setKeys, reset, ws, toast } = useStore();
  const [k, setK] = useState<Keys>(keys);
  const [srv, setSrv] = useState<{ serverVoice: boolean } | null>(null);
  useEffect(() => setK(keys), [keys]);
  useEffect(() => { fetch("/api/tts").then((r) => r.json()).then(setSrv).catch(() => {}); }, []);

  const save = () => {
    if (k.anthropic && !/^sk-ant-/.test(k.anthropic.trim())) return toast("Anthropic keys start with sk-ant-");
    setKeys({ ...k, anthropic: k.anthropic.trim(), eleven: k.eleven.trim() });
    toast(k.anthropic ? "Saved. Calls now run on Claude with your key." : "Saved. Calls run on the free simulation.");
  };
  const exportWs = () => {
    const blob = new Blob([JSON.stringify(ws, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "sawtdesk-workspace.json"; a.click();
  };
  const wipe = async () => { reset(); await clearAudio(); toast("Workspace reset to the demo data"); };

  return (
    <>
      <PageHead eyebrow="WORKSPACE" title="Settings & Keys" desc="The demo runs free with no keys. Add your own keys to run calls on real Claude and to use your own ElevenLabs voices.">
        <button className="btn primary" onClick={save}>Save keys</button>
      </PageHead>
      <div className="body">
        <div className="cols c2">
          <div className="box">
            <h3>Agent brain · Claude</h3>
            <div className="pad">
              <Field label="Anthropic API key (optional)" hint="Without a key, calls use the free simulation that follows the same workflows, knowledge base and rules.">
                <input type="password" className="mono" value={k.anthropic} onChange={(e) => setK({ ...k, anthropic: e.target.value })} placeholder="sk-ant-…" autoComplete="off" />
              </Field>
              <Field label="Model" hint="Haiku answers fastest, which matters on a call. Sonnet reasons better on messy calls.">
                <select value={k.model} onChange={(e) => setK({ ...k, model: e.target.value })}><option value="claude-haiku-5-5">Claude Haiku 5.5 (fastest)</option><option value="claude-sonnet-5-5">Claude Sonnet 5.5</option></select>
              </Field>
            </div>
          </div>
          <div className="box">
            <h3>Voice · ElevenLabs</h3>
            <div className="pad">
              <p className="small muted" style={{ marginTop: 0, lineHeight: 1.55 }}>
                Workspace voice: {srv === null ? "checking…" : srv.serverVoice ? <span style={{ color: "var(--lime)" }}>ElevenLabs connected (limited daily demo budget)</span> : "not connected, so the browser voice is used"}.
              </p>
              <Field label="Your ElevenLabs API key (optional)" hint="Uses your own account and voices, with no demo budget. Pick the voice under Tone of Voice.">
                <input type="password" className="mono" value={k.eleven} onChange={(e) => setK({ ...k, eleven: e.target.value })} placeholder="sk_…" autoComplete="off" />
              </Field>
            </div>
          </div>
        </div>
        <div className="box pad" style={{ marginTop: 14 }}>
          <div className="row"><Toggle on={k.remember} onChange={(v) => setK({ ...k, remember: v })} label="Remember keys" /><span className="small">Remember keys on this device (otherwise they are forgotten when you close the tab)</span></div>
          <p className="small muted" style={{ marginBottom: 0, lineHeight: 1.55 }}>Keys stay in your browser. They are sent only with your own requests, used once, and never stored or logged on the server.</p>
        </div>
        <div className="cols c2" style={{ marginTop: 14 }}>
          <div className="box pad">
            <b>Your workspace</b>
            <p className="small muted" style={{ lineHeight: 1.55 }}>Everything you configure, every call, ticket and recording is saved in this browser only. Other visitors have their own copy.</p>
            <div className="row"><button className="btn" onClick={exportWs}>Export as JSON</button><button className="btn danger" onClick={wipe}>Reset demo data</button></div>
          </div>
          <div className="box pad">
            <b>About this demo</b>
            <p className="small muted" style={{ lineHeight: 1.55, marginBottom: 0 }}>Sahm Pay is a fictional company and all customers are made up. Built by Ali Mohamed with Next.js, Claude (tool use) and ElevenLabs. The production version adds a phone line (Twilio or SIP), a database, real sign-in and your own APIs.</p>
          </div>
        </div>
      </div>
    </>
  );
}
