"use client";
import { useState } from "react";
import { uid, useStore } from "@/components/store";
import { Field, Modal, PageHead } from "@/components/ui";
import { resolveInputs } from "@/lib/tools";
import type { ApiDef } from "@/lib/types";

export default function Apis() {
  const { ws, update, toast } = useStore();
  const [edit, setEdit] = useState<ApiDef | null>(null);
  const [test, setTest] = useState<ApiDef | null>(null);
  const [cust, setCust] = useState(ws.customers[0]?.id || "");
  const [resp, setResp] = useState<{ status: number; body: unknown; ms: number } | null>(null);
  const used = (id: string) => ws.workflows.filter((w) => w.steps.some((s) => s.type === "api" && s.apiId === id)).length;

  const save = (a: ApiDef) => {
    if (!a.name.trim() || !a.path.trim()) return toast("Add a name and an endpoint");
    try { JSON.parse(a.sampleResponse || "{}"); } catch { return toast("Sample response must be valid JSON"); }
    update((w) => { const i = w.apis.findIndex((x) => x.id === a.id); if (i >= 0) w.apis[i] = a; else w.apis.push(a); });
    setEdit(null); toast("API saved. Use it in a workflow step.");
  };
  const del = (id: string) => {
    if (used(id)) return toast("This API is used by a workflow. Remove it there first.");
    update((w) => { w.apis = w.apis.filter((x) => x.id !== id); }); setEdit(null); toast("API deleted");
  };

  const run = async (a: ApiDef) => {
    setResp(null);
    const c = ws.customers.find((x) => x.id === cust);
    const inputs = resolveInputs(a, c, {});
    const t = performance.now();
    if (!a.builtIn) {
      setResp({ status: 200, body: { note: "Custom API: the demo returns its sample response. In production this calls your endpoint.", request: { method: a.method, url: a.path, inputs }, response: JSON.parse(a.sampleResponse || "{}") }, ms: 0 });
      return;
    }
    const r = a.method === "GET"
      ? await fetch(`${a.path}?${new URLSearchParams(inputs)}`)
      : await fetch(a.path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ customer: c, inputs }) });
    setResp({ status: r.status, body: { request: { method: a.method, url: a.path, inputs }, response: await r.json() }, ms: Math.round(performance.now() - t) });
  };

  return (
    <>
      <PageHead eyebrow="CONFIGURE" title="APIs" desc="The systems the agent can act on through workflows: CRM, cards, transfers, wallet. Built-in demo APIs really respond; add your own endpoints and wire them into workflow steps.">
        <button className="btn primary" onClick={() => setEdit({ id: uid("api"), name: "", method: "POST", path: "https://api.yourcompany.com/v1/…", description: "", inputs: [{ name: "customer_id", label: "Customer ID", source: "customer" }], sampleResponse: '{ "ok": true }', builtIn: false })}>+ Add API</button>
      </PageHead>
      <div className="body">
        <div className="box">
          <table className="t">
            <thead><tr><th>API</th><th>Endpoint</th><th>Inputs</th><th>Used in</th><th /></tr></thead>
            <tbody>
              {ws.apis.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.name}</b> {a.builtIn ? <span className="chip lime">demo backend</span> : <span className="chip">custom</span>}<div className="small muted" style={{ marginTop: 3 }}>{a.description}</div></td>
                  <td className="mono small" style={{ whiteSpace: "nowrap" }}><span className={`chip ${a.method === "GET" ? "cyan" : "amber"}`}>{a.method}</span> {a.path}</td>
                  <td className="small">{a.inputs.map((i) => i.name).join(", ")}</td>
                  <td className="small">{used(a.id)} workflow{used(a.id) === 1 ? "" : "s"}</td>
                  <td style={{ whiteSpace: "nowrap" }}><button className="btn small" onClick={() => { setTest(a); setResp(null); }}>Test</button> <button className="btn small" onClick={() => setEdit(structuredClone(a))}>{a.builtIn ? "View" : "Edit"}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>Inputs marked “from customer” are filled automatically from the identified caller (for example the card that is frozen, or the transfer that failed). Inputs marked “ask” come from a workflow’s Ask step.</p>
      </div>

      {test && (
        <Modal title={`Test · ${test.name}`} onClose={() => setTest(null)} wide footer={<><button className="btn" onClick={() => setTest(null)}>Close</button><button className="btn primary" onClick={() => run(test)}>Send request</button></>}>
          <Field label="Act on customer"><select value={cust} onChange={(e) => setCust(e.target.value)}>{ws.customers.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.id}</option>)}</select></Field>
          <p className="small muted">The demo backend is stateless; test calls don&apos;t change the workspace. Calls made by the agent during a call do.</p>
          {resp && <><div className="row small"><span className={`chip ${resp.status < 300 ? "lime" : "pink"}`}>HTTP {resp.status}</span>{resp.ms > 0 && <span className="mono muted">{resp.ms} ms</span>}</div><pre className="json">{JSON.stringify(resp.body, null, 2)}</pre></>}
        </Modal>
      )}

      {edit && (
        <Modal wide title={edit.builtIn ? edit.name : ws.apis.some((a) => a.id === edit.id) ? "Edit API" : "Add API"} onClose={() => setEdit(null)}
          footer={edit.builtIn ? <button className="btn" onClick={() => setEdit(null)}>Close</button> : <>{ws.apis.some((a) => a.id === edit.id) && <button className="btn danger" onClick={() => del(edit.id)}>Delete</button>}<span className="spacer" /><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={() => save(edit)}>Save</button></>}>
          <fieldset disabled={edit.builtIn} style={{ border: 0, padding: 0, margin: 0 }}>
            <div className="cols" style={{ gridTemplateColumns: "1fr 110px" }}>
              <Field label="Name"><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
              <Field label="Method"><select value={edit.method} onChange={(e) => setEdit({ ...edit, method: e.target.value as "GET" | "POST" })}><option>GET</option><option>POST</option></select></Field>
            </div>
            <Field label="Endpoint URL"><input className="mono" value={edit.path} onChange={(e) => setEdit({ ...edit, path: e.target.value })} /></Field>
            <Field label="What it does" hint="The agent reads this to decide when to use it."><input value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <div className="f"><span>Inputs</span>
              {edit.inputs.map((inp, i) => (
                <div key={i} className="row" style={{ marginBottom: 6 }}>
                  <input className="in mono" style={{ flex: 1 }} value={inp.name} onChange={(e) => setEdit({ ...edit, inputs: edit.inputs.map((x, j) => (j === i ? { ...x, name: e.target.value.replace(/\W/g, "_") } : x)) })} />
                  <select className="in" style={{ width: 170 }} value={inp.source} onChange={(e) => setEdit({ ...edit, inputs: edit.inputs.map((x, j) => (j === i ? { ...x, source: e.target.value as "customer" | "ask" } : x)) })}><option value="customer">from customer</option><option value="ask">ask the caller</option></select>
                  {!edit.builtIn && <button type="button" className="btn small danger" onClick={() => setEdit({ ...edit, inputs: edit.inputs.filter((_, j) => j !== i) })}>✕</button>}
                </div>
              ))}
              {!edit.builtIn && <button type="button" className="btn small" style={{ width: "fit-content" }} onClick={() => setEdit({ ...edit, inputs: [...edit.inputs, { name: "field", label: "Field", source: "ask" }] })}>+ Input</button>}
            </div>
            <Field label="Sample response (JSON)"><textarea className="mono" rows={5} value={edit.sampleResponse} onChange={(e) => setEdit({ ...edit, sampleResponse: e.target.value })} /></Field>
          </fieldset>
          {edit.builtIn && <p className="small muted">Built-in demo APIs can&apos;t be edited, but you can use them in any workflow.</p>}
        </Modal>
      )}
    </>
  );
}
