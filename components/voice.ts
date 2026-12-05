"use client";
import type { Lang } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type SR = any;

export const sttSupported = () => typeof window !== "undefined" && !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

/**
 * Browser voice pipeline for one call:
 * - mic -> speech recognition (Chrome/Edge, ar-EG or en-US)
 * - agent text -> ElevenLabs (via /api/tts) or the browser's built-in voice as a fallback
 * - mic + agent audio mixed into one recording (MediaRecorder)
 */
export class VoiceEngine {
  ctx: AudioContext | null = null;
  analyser: AnalyserNode | null = null;
  private mic: MediaStream | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private audio: HTMLAudioElement | null = null;
  private rec: SR = null;
  private speakingResolve: (() => void) | null = null;
  lastProvider: "elevenlabs" | "browser" | "none" = "none";
  static serverVoice: Promise<boolean> | null = null;
  lastTtsError = "";

  async start(): Promise<{ mic: boolean }> {
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    this.ctx = new AC();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.recDest = this.ctx.createMediaStreamDestination();
    let mic = false;
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const src = this.ctx.createMediaStreamSource(this.mic);
      src.connect(this.analyser);
      src.connect(this.recDest);
      mic = true;
    } catch { /* no mic or permission denied: typed input still works */ }
    try {
      const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      this.recorder = new MediaRecorder(this.recDest.stream, type ? { mimeType: type } : undefined);
      this.chunks = [];
      this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
      this.recorder.start(1000);
    } catch { this.recorder = null; }
    return { mic };
  }

  /** Speaks a reply. Resolves when it finishes or is interrupted. */
  async speak(text: string, lang: Lang, opts: { voiceId?: string; agentId: string; elevenKey?: string }) {
    this.stopSpeaking();
    if (!text.trim()) return;
    if (!opts.elevenKey) {
      VoiceEngine.serverVoice ??= fetch("/api/tts").then((r) => r.json()).then((j) => !!j.serverVoice).catch(() => false);
      if (!(await VoiceEngine.serverVoice)) { await this.browserSpeak(text, lang); this.lastProvider = "browser"; return; }
    }
    try {
      const r = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json", ...(opts.elevenKey ? { "x-eleven-key": opts.elevenKey } : {}) },
        body: JSON.stringify({ text, voiceId: opts.voiceId, agentId: opts.agentId, lang }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error === "budget" ? "Daily ElevenLabs demo budget used up" : j.error === "no-key" ? "" : j.detail || j.error || `TTS ${r.status}`);
      }
      const blob = await r.blob();
      await this.playBlob(blob);
      this.lastProvider = "elevenlabs";
      this.lastTtsError = "";
      return;
    } catch (e) {
      this.lastTtsError = e instanceof Error ? e.message : String(e);
    }
    await this.browserSpeak(text, lang);
    this.lastProvider = "browser";
  }

  private playBlob(blob: Blob) {
    return new Promise<void>((resolve) => {
      const a = new Audio(URL.createObjectURL(blob));
      this.audio = a;
      this.speakingResolve = resolve;
      if (this.ctx) {
        try {
          const src = this.ctx.createMediaElementSource(a);
          src.connect(this.ctx.destination);
          if (this.analyser) src.connect(this.analyser);
          if (this.recDest) src.connect(this.recDest);
        } catch { /* element already connected */ }
      }
      a.onended = () => { this.speakingResolve = null; resolve(); };
      a.onerror = () => { this.speakingResolve = null; resolve(); };
      a.play().catch(() => resolve());
    });
  }

  private browserSpeak(text: string, lang: Lang) {
    return new Promise<void>((resolve) => {
      if (!("speechSynthesis" in window)) return resolve();
      const u = new SpeechSynthesisUtterance(text);
      const voices = speechSynthesis.getVoices();
      const want = lang === "ar" ? ["ar-EG", "ar-SA", "ar"] : ["en-US", "en-GB", "en"];
      u.voice = want.map((w) => voices.find((v) => v.lang.startsWith(w))).find(Boolean) || null;
      u.lang = lang === "ar" ? "ar-EG" : "en-US";
      u.rate = lang === "ar" ? 1 : 1.04;
      this.speakingResolve = resolve;
      u.onend = () => { this.speakingResolve = null; resolve(); };
      u.onerror = () => { this.speakingResolve = null; resolve(); };
      speechSynthesis.speak(u);
    });
  }

  stopSpeaking() {
    if (this.audio) { this.audio.pause(); this.audio = null; }
    if (typeof window !== "undefined" && "speechSynthesis" in window) speechSynthesis.cancel();
    if (this.speakingResolve) { const r = this.speakingResolve; this.speakingResolve = null; r(); }
  }

  /** Listens for one utterance. Resolves with the final text, or "" on silence. */
  listen(lang: Lang, onInterim: (t: string) => void): Promise<string> {
    return new Promise((resolve) => {
      const C = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!C) return resolve("");
      const rec: SR = new C();
      this.rec = rec;
      rec.lang = lang === "ar" ? "ar-EG" : "en-US";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      let final = "";
      rec.onresult = (e: any) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const t = e.results[i][0].transcript;
          if (e.results[i].isFinal) final += t; else interim += t;
        }
        onInterim(final || interim);
      };
      rec.onerror = () => { /* handled in onend */ };
      rec.onend = () => { this.rec = null; resolve(final.trim()); };
      try { rec.start(); } catch { resolve(""); }
    });
  }

  stopListening() { try { this.rec?.abort(); } catch { /* not listening */ } this.rec = null; }

  /** Stops everything and returns the call recording (if the browser could record). */
  async stop(): Promise<Blob | null> {
    this.stopListening();
    this.stopSpeaking();
    let blob: Blob | null = null;
    if (this.recorder && this.recorder.state !== "inactive") {
      blob = await new Promise<Blob>((res) => {
        this.recorder!.onstop = () => res(new Blob(this.chunks, { type: this.recorder!.mimeType || "audio/webm" }));
        this.recorder!.stop();
      });
    }
    this.mic?.getTracks().forEach((t) => t.stop());
    await this.ctx?.close().catch(() => {});
    this.ctx = null; this.analyser = null;
    return blob && blob.size > 2000 ? blob : null;
  }
}
