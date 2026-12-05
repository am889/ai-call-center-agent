import { NextResponse } from "next/server";
import { claudeTurn, MODELS } from "@/lib/claude";
import type { AgentView } from "@/lib/tools";
import type { Session, Turn } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface Body { ws: AgentView; session: Session; history: Turn[]; text: string; model?: string }

/**
 * Runs one caller turn through Claude. The public demo has no server key:
 * visitors bring their own key, which is used for this request only and never stored or logged.
 * Without a key, the browser runs the free simulation and never calls this route.
 */
export async function POST(req: Request) {
  let body: Body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!body?.ws?.agents || !body.session || typeof body.text !== "string") return NextResponse.json({ error: "Send { ws, session, history, text }" }, { status: 400 });
  if (body.text.length > 2000 || JSON.stringify(body.ws).length > 400_000) return NextResponse.json({ error: "Request too large for the demo" }, { status: 413 });

  const key = req.headers.get("x-user-api-key")?.trim() || process.env.ANTHROPIC_API_KEY;
  if (!key) return NextResponse.json({ error: "No Anthropic key. Add yours in Settings, or use the free simulation." }, { status: 400 });
  if (!/^sk-ant-[\w-]{20,}$/.test(key)) return NextResponse.json({ error: "That does not look like an Anthropic API key (it starts with sk-ant-)." }, { status: 400 });

  const model = MODELS.includes(body.model as (typeof MODELS)[number]) ? body.model! : process.env.ANTHROPIC_MODEL || MODELS[0];
  const result = await claudeTurn(body.ws, body.session, (body.history || []).slice(-30), body.text, key, model);
  return NextResponse.json(result);
}
