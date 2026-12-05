import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Lists the voices in the ElevenLabs account (visitor key first, then the owner's), for the Tone of Voice picker. */
export async function GET(req: Request) {
  const key = req.headers.get("x-eleven-key")?.trim() || process.env.ELEVENLABS_API_KEY;
  if (!key) return NextResponse.json({ voices: [], source: "none" });
  const r = await fetch("https://api.elevenlabs.io/v2/voices?page_size=100", { headers: { "xi-api-key": key } });
  if (!r.ok) return NextResponse.json({ voices: [], error: `elevenlabs ${r.status}` }, { status: 502 });
  const j = (await r.json()) as { voices?: { voice_id: string; name: string; category?: string; labels?: Record<string, string> }[] };
  return NextResponse.json({
    source: req.headers.get("x-eleven-key") ? "visitor" : "server",
    voices: (j.voices || []).map((v) => ({ id: v.voice_id, name: v.name, category: v.category, accent: v.labels?.accent || "", language: v.labels?.language || "" })),
  });
}
