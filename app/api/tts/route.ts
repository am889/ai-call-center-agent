import { NextResponse } from "next/server";

export const runtime = "nodejs";

/*
 * Text to speech through ElevenLabs.
 * Key order: the visitor's own key (x-eleven-key, used once, never stored) -> the owner's ELEVENLABS_API_KEY.
 * The owner's key has a daily character budget so a public demo can't drain the account;
 * when it runs out the browser falls back to its built-in voice.
 */
const DAILY = Number(process.env.TTS_DAILY_CHAR_LIMIT || 3000);
const PER_IP = Number(process.env.TTS_DAILY_CHAR_LIMIT_PER_IP || 900);
let day = "", used = 0;
const perIp = new Map<string, number>();

function budget(ip: string, n: number) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; used = 0; perIp.clear(); }
  const mine = perIp.get(ip) || 0;
  if (used + n > DAILY || mine + n > PER_IP) return false;
  used += n; perIp.set(ip, mine + n);
  return true;
}

const nameCache = new Map<string, string>();
async function voiceByName(key: string, name: string, visitor: boolean) {
  const ck = visitor ? "" : name;
  if (ck && nameCache.has(ck)) return nameCache.get(ck)!;
  try {
    const r = await fetch(`https://api.elevenlabs.io/v2/voices?search=${encodeURIComponent(name)}&page_size=10`, { headers: { "xi-api-key": key } });
    if (!r.ok) return "";
    const j = (await r.json()) as { voices?: { voice_id: string; name: string }[] };
    const v = j.voices?.find((x) => x.name.toLowerCase().startsWith(name.toLowerCase())) || j.voices?.[0];
    if (v && ck) nameCache.set(ck, v.voice_id);
    return v?.voice_id || "";
  } catch { return ""; }
}

export async function GET() {
  return NextResponse.json({ serverVoice: !!process.env.ELEVENLABS_API_KEY, defaultVoices: { sahm: process.env.ELEVENLABS_VOICE_SAHM || "", ali: process.env.ELEVENLABS_VOICE_ALI || "" } });
}

export async function POST(req: Request) {
  let body: { text?: string; voiceId?: string; agentId?: string; lang?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  const text = (body.text || "").slice(0, 600);
  if (!text.trim()) return NextResponse.json({ error: "No text" }, { status: 400 });

  const userKey = req.headers.get("x-eleven-key")?.trim();
  const key = userKey || process.env.ELEVENLABS_API_KEY;
  if (!key) return NextResponse.json({ error: "no-key" }, { status: 404 });
  if (!userKey) {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!budget(ip, text.length)) return NextResponse.json({ error: "budget" }, { status: 429 });
  }

  const fallbackVoice = body.agentId === "ali" ? process.env.ELEVENLABS_VOICE_ALI : process.env.ELEVENLABS_VOICE_SAHM;
  let voice = (body.voiceId || fallbackVoice || process.env.ELEVENLABS_VOICE_ID || "").replace(/[^\w]/g, "");
  // No voice configured: find the agent's designed voice in the account by name ("Salma" / "Nour").
  if (!voice) voice = await voiceByName(key, body.agentId === "ali" ? "Nour" : "Salma", !!userKey);
  if (!voice) return NextResponse.json({ error: "no-voice" }, { status: 400 });

  const model = process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5";
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: model, language_code: body.lang === "ar" ? "ar" : "en", voice_settings: { stability: 0.45, similarity_boost: 0.8, speed: 1.05 } }),
  });
  if (!r.ok) {
    const detail = (await r.text()).slice(0, 300);
    return NextResponse.json({ error: `elevenlabs ${r.status}`, detail }, { status: 502 });
  }
  return new Response(r.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
