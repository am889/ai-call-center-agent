"use client";
import { useEffect, useState } from "react";
import { useAgent } from "@/components/Shell";
import { useStore } from "@/components/store";
import { Field, PageHead } from "@/components/ui";
import type { Tone } from "@/lib/types";

interface V { id: string; name: string; accent: string; language: string; category?: string }

export default function TonePage() {
  const { update, toast, keys } = useStore();
  const agent = useAgent();
  const [t, setT] = useState<Tone>(agent.tone);
  const [voices, setVoices] = useState<V[]>([]);
  const [vstate, setVstate] = useState("");
  const [server, setServer] = useState<{ serverVoice: boolean } | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => setT(agent.tone), [agent]);
  useEffect(() => { fetch("/api/tts").then((r) => r.json()).then(setServer).catch(() => {}); }, []);
  const dirty = JSON.stringify(t) !== JSON.stringify(agent.tone);

  const loadVoices = async () => {
    setVstate("Loading…");
    try {
      const r = await fetch("/api/voices", { headers: keys.eleven ? { "x-eleven-key": keys.eleven } : {} });
      const j = await r.json();
      setVoices(j.voices || []);
      setVstate(j.voices?.length ? `${j.voices.length} voices from the ${j.source === "visitor" ? "your" : "workspace"} ElevenLabs account` : j.error || "No ElevenLabs key: add one in Settings, or keep the browser voice.");
    } catch { setVstate("Could not load voices."); }
  };

  const preview = async (lang: "ar" | "en") => {
    setPlaying(true);
    const text = lang === "ar" ? t.greetingAr : t.greetingEn;
    try {
      const r = await fetch("/api/tts", { method: "POST", headers: { "content-type": "application/json", ...(keys.eleven ? { "x-eleven-key": keys.eleven } : {}) }, body: JSON.stringify({ text, voiceId: t.voiceId, agentId: agent.id, lang }) });
      if (!r.ok) throw new Error();
      const a = new Audio(URL.createObjectURL(await r.blob()));
      a.onended = () => setPlaying(false);
      await a.play();
    } catch {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === "ar" ? "ar-EG" : "en-US";
      u.onend = () => setPlaying(false);
      speechSynthesis.speak(u);
      toast("ElevenLabs not available, playing the browser voice.");
    }
  };

  const save = () => { update((w) => { w.agents = w.agents.map((x) => (x.id === agent.id ? { ...x, tone: t } : x)); }); toast("Tone of voice saved"); };

  return (
    <>
      <PageHead eyebrow="CONFIGURE" title="Tone of Voice" desc="How the agent sounds: persona, dialect, formality, greetings, words to use and avoid, and the ElevenLabs voice.">
        <button className="btn primary" onClick={save} disabled={!dirty}>Save</button>
      </PageHead>
      <div className="body">
        <div className="cols c2">
          <div className="box pad">
            <div className="cols c2">
              <Field label="Persona name"><input value={t.persona} onChange={(e) => setT({ ...t, persona: e.target.value })} /></Field>
              <Field label="Dialect"><input value={t.dialect} onChange={(e) => setT({ ...t, dialect: e.target.value })} /></Field>
            </div>
            <div className="f"><span>Formality</span>
              <div className="seg" style={{ width: "fit-content" }}>{(["friendly", "formal"] as const).map((f) => <button key={f} className={t.formality === f ? "on" : ""} onClick={() => setT({ ...t, formality: f })}>{f}</button>)}</div>
            </div>
            <Field label="Greeting (Arabic)"><textarea dir="rtl" rows={2} value={t.greetingAr} onChange={(e) => setT({ ...t, greetingAr: e.target.value })} /></Field>
            <Field label="Greeting (English)"><textarea rows={2} value={t.greetingEn} onChange={(e) => setT({ ...t, greetingEn: e.target.value })} /></Field>
            <div className="cols c2">
              <Field label="Phrases to use" hint="One per line"><textarea rows={5} value={t.use} onChange={(e) => setT({ ...t, use: e.target.value })} /></Field>
              <Field label="Phrases to avoid" hint="One per line"><textarea rows={5} value={t.avoid} onChange={(e) => setT({ ...t, avoid: e.target.value })} /></Field>
            </div>
          </div>
          <div className="cols" style={{ alignContent: "start" }}>
            <div className="box">
              <h3>Voice · ElevenLabs</h3>
              <div className="pad">
                <p className="small muted" style={{ marginTop: 0, lineHeight: 1.55 }}>
                  {server?.serverVoice ? "This workspace has an ElevenLabs key with a daily demo budget." : "No workspace ElevenLabs key yet."}{" "}
                  {keys.eleven ? "Your own ElevenLabs key is set and takes priority." : "Add your own key in Settings to use any voice in your account."}{" "}
                  When ElevenLabs is unavailable the browser&apos;s built-in voice is used.
                </p>
                <div className="row" style={{ marginBottom: 12 }}><button className="btn small" onClick={loadVoices}>Load voices</button><span className="small muted">{vstate}</span></div>
                {voices.length > 0 && (
                  <Field label="Voice">
                    <select value={t.voiceId} onChange={(e) => { const v = voices.find((x) => x.id === e.target.value); setT({ ...t, voiceId: e.target.value, voiceName: v?.name || "" }); }}>
                      <option value="">Workspace default</option>
                      {voices.map((v) => <option key={v.id} value={v.id}>{v.name}{v.accent ? ` · ${v.accent}` : ""}{v.language ? ` · ${v.language}` : ""}</option>)}
                    </select>
                  </Field>
                )}
                <Field label="Voice ID" hint="Or paste a voice ID from your ElevenLabs account. Leave empty for the workspace default.">
                  <input className="mono" value={t.voiceId} onChange={(e) => setT({ ...t, voiceId: e.target.value.trim(), voiceName: "" })} placeholder="e.g. 21m00Tcm4TlvDq8ikWAM" />
                </Field>
                <div className="row"><button className="btn small" disabled={playing} onClick={() => preview("ar")}>▶ Preview Arabic greeting</button><button className="btn small" disabled={playing} onClick={() => preview("en")}>▶ Preview English greeting</button></div>
              </div>
            </div>
            <div className="notice cyan">The tone settings go straight into Claude&apos;s instructions. The free simulation uses the greetings and persona name.</div>
          </div>
        </div>
      </div>
    </>
  );
}
