import { NextResponse } from "next/server";
import { apis } from "@/lib/seed";
import { execMock } from "@/lib/tools";
import type { Customer } from "@/lib/types";

export const runtime = "nodejs";

/*
 * Demo backend for the built-in APIs, so the APIs screen can send real HTTP requests.
 * Stateless: the caller sends the customer record it wants to act on (the demo keeps data in the browser).
 */
async function handle(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const p = `/api/mock/${path.join("/")}`;
  const api = apis.find((a) => a.path === p);
  if (!api) return NextResponse.json({ ok: false, error: `No mock API at ${p}` }, { status: 404 });
  let body: { customer?: Customer; inputs?: Record<string, string> } = {};
  if (req.method === "POST") { try { body = await req.json(); } catch { /* empty body */ } }
  else { const u = new URL(req.url); body = { inputs: Object.fromEntries(u.searchParams) }; }
  const res = execMock(api, body.customer, body.inputs || {});
  return NextResponse.json({ ok: res.ok, ...res.data }, { status: res.ok ? 200 : 422 });
}
export { handle as GET, handle as POST };
