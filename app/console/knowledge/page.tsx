"use client";
import { useMemo, useRef, useState } from "react";
import { useAgent } from "@/components/Shell";
import { uid, useStore } from "@/components/store";
import { Field, Modal, PageHead, ago } from "@/components/ui";
import { searchKB } from "@/lib/kb";
import { isArabic } from "@/lib/lang";
import type { KBArticle, Lang } from "@/lib/types";

export default function Knowledge() {
  const { ws, update, toast } = useStore();
  const agent = useAgent();
  const [edit, setEdit] = useState<KBArticle | null>(null);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const arts = ws.kb.filter((a) => a.agentId === agent.id);
  const hits = useMemo(() => (q.trim() ? searchKB(arts, q, isArabic(q) ? "ar" : "en", 3) : []), [q, arts]);
  const shown = arts.filter((a) => !filter || `${a.title} ${a.tags} ${a.body}`.toLowerCase().includes(filter.toLowerCase()));

  const blank = (): KBArticle => ({ id: uid("kb"), agentId: agent.id, title: "", lang: "en", tags: "", body: "", updatedAt: new Date().toISOString() });
  const save = (a: KBArticle) => {
    if (!a.title.trim() || !a.body.trim()) return toast("Add a title and some content");
    update((w) => { const i = w.kb.findIndex((x) => x.id === a.id); const v = { ...a, updatedAt: new Date().toISOString() }; if (i >= 0) w.kb[i] = v; else w.kb.unshift(v); });
    setEdit(null); toast("Article saved. The agent can use it on the next call.");
  };
  const del = (id: string) => { update((w) => { w.kb = w.kb.filter((x) => x.id !== id); }); setEdit(null); toast("Article deleted"); };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    let n = 0;
    for (const f of Array.from(files)) {
      if (f.size > 200_000) { toast(`${f.name} is too large for the demo (200 KB max)`); continue; }
      const text = (await f.text()).trim();
      if (!text) continue;
      // split long files into sections by markdown headings or blank-line blocks
      const sections = text.split(/\n(?=#{1,3} )/).flatMap((s) => (s.length > 1800 ? s.split(/\n\s*\n/) : [s])).filter((s) => s.trim().length > 30);
      update((w) => {
        for (const s of sections.slice(0, 40)) {
          const lines = s.trim().split("\n");
          const title = lines[0].replace(/^#+\s*/, "").slice(0, 80) || f.name;
          const body = (lines.length > 1 ? lines.slice(1).join(" ") : lines[0]).replace(/\s+/g, " ").trim();
          w.kb.unshift({ id: uid("kb"), agentId: agent.id, title, lang: (isArabic(body) ? "ar" : "en") as Lang, tags: f.name.replace(/\.\w+$/, ""), body, updatedAt: new Date().toISOString() });
          n++;
        }
      });
    }
    toast(`Imported ${n} article${n === 1 ? "" : "s"}`);
    if (file.current) file.current.value = "";
  };

  return (
    <>
      <PageHead eyebrow="CONFIGURE" title="Knowledge Base" desc="What the agent knows. For every inquiry it searches these articles and answers only from them. If nothing matches, it says so and offers a ticket or callback.">
        <input ref={file} type="file" accept=".txt,.md,.csv" multiple hidden onChange={(e) => upload(e.target.files)} />
        <button className="btn" onClick={() => file.current?.click()}>Upload .txt / .md</button>
        <button className="btn primary" onClick={() => setEdit(blank())}>+ New article</button>
      </PageHead>
      <div className="body">
        <div className="cols side-r">
          <div className="box">
            <h3>{arts.length} articles · {agent.name}<span className="r"><input className="in" style={{ width: 220, padding: "6px 10px", fontSize: 13 }} placeholder="Filter…" value={filter} onChange={(e) => setFilter(e.target.value)} /></span></h3>
            <table className="t">
              <thead><tr><th>Title</th><th>Lang</th><th>Tags</th><th>Updated</th></tr></thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id} className="click" onClick={() => setEdit(a)}>
                    <td dir={a.lang === "ar" ? "rtl" : "ltr"} style={{ textAlign: a.lang === "ar" ? "right" : "left" }}><b>{a.title}</b><div className="muted small" style={{ marginTop: 3 }}>{a.body.slice(0, 110)}…</div></td>
                    <td><span className={`chip ${a.lang === "ar" ? "lime" : "cyan"}`}>{a.lang.toUpperCase()}</span></td>
                    <td className="small muted">{a.tags}</td>
                    <td className="small muted" style={{ whiteSpace: "nowrap" }}>{ago(a.updatedAt)}</td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={4} className="empty">No articles yet.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="cols" style={{ alignContent: "start" }}>
            <div className="box">
              <h3>Test retrieval</h3>
              <div className="pad">
                <input className="in" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask like a caller… e.g. الكارت هيوصل امتى؟" dir={isArabic(q) ? "rtl" : "ltr"} />
                <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                  {q && !hits.length && <div className="small muted">No match. The agent would say it isn&apos;t sure and offer a ticket or callback.</div>}
                  {hits.map((h, i) => (
                    <div key={h.id} className="card2" style={{ background: "rgba(4,8,16,.6)", border: "1px solid var(--line)", borderRadius: 10, padding: "9px 11px" }}>
                      <div className="row small"><span className={`chip ${i === 0 ? "lime" : ""}`}>#{i + 1}</span><b dir={h.lang === "ar" ? "rtl" : "ltr"}>{h.title}</b><span className="spacer" /><span className="mono muted">{h.score}</span></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="notice cyan">Retrieval runs on a bilingual BM25 ranking (Arabic and English, with Arabic letter normalisation). For a client this plugs into a vector database such as pgvector or Pinecone.</div>
          </div>
        </div>
      </div>
      {edit && (
        <Modal title={arts.some((a) => a.id === edit.id) ? "Edit article" : "New article"} onClose={() => setEdit(null)} wide
          footer={<>{arts.some((a) => a.id === edit.id) && <button className="btn danger" onClick={() => del(edit.id)}>Delete</button>}<span className="spacer" /><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={() => save(edit)}>Save</button></>}>
          <div className="cols" style={{ gridTemplateColumns: "1fr 140px" }}>
            <Field label="Title"><input value={edit.title} dir={isArabic(edit.title) ? "rtl" : "ltr"} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></Field>
            <Field label="Language"><select value={edit.lang} onChange={(e) => setEdit({ ...edit, lang: e.target.value as Lang })}><option value="en">English</option><option value="ar">Arabic</option></select></Field>
          </div>
          <Field label="Tags" hint="Comma-separated. Tags weigh more in search."><input value={edit.tags} onChange={(e) => setEdit({ ...edit, tags: e.target.value })} /></Field>
          <Field label="Content" hint="Write it the way the agent should say it. The first 1–3 sentences are spoken."><textarea rows={9} dir={edit.lang === "ar" ? "rtl" : "ltr"} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></Field>
        </Modal>
      )}
    </>
  );
}
