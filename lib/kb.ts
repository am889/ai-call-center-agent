import { tokens } from "./lang";
import type { KBArticle, Lang } from "./types";

export interface KBHit { id: string; title: string; lang: Lang; score: number; text: string }

/**
 * Small BM25 ranking over title, tags and body. Runs anywhere (browser or server),
 * handles Arabic and English. In production this would be swapped for vector search.
 */
export function searchKB(articles: KBArticle[], query: string, lang?: Lang, k = 3): KBHit[] {
  const q = tokens(query);
  if (!q.length || !articles.length) return [];
  const docs = articles.map((a) => {
    const t = [...tokens(a.title), ...tokens(a.title), ...tokens(a.tags), ...tokens(a.tags), ...tokens(a.body)];
    const tf = new Map<string, number>();
    t.forEach((w) => tf.set(w, (tf.get(w) || 0) + 1));
    return { a, tf, len: t.length };
  });
  const avg = docs.reduce((s, d) => s + d.len, 0) / docs.length;
  const df = (w: string) => docs.filter((d) => matchCount(d.tf, w) > 0).length;
  const scored = docs.map((d) => {
    let s = 0;
    for (const w of q) {
      const f = matchCount(d.tf, w);
      if (!f) continue;
      const idf = Math.log(1 + (docs.length - df(w) + 0.5) / (df(w) + 0.5));
      s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.len / avg))));
    }
    if (s > 0 && lang && d.a.lang === lang) s *= 1.35;
    return { id: d.a.id, title: d.a.title, lang: d.a.lang, score: +s.toFixed(3), text: d.a.body };
  });
  return scored.filter((x) => x.score > 0.3).sort((a, b) => b.score - a.score).slice(0, k);
}

// Exact token match, plus prefix match for longer words (handles simple plural/suffix forms).
function matchCount(tf: Map<string, number>, w: string) {
  let n = tf.get(w) || 0;
  if (w.length >= 4) for (const [t, c] of tf) if (t !== w && (t.startsWith(w) || (t.length >= 4 && w.startsWith(t)))) n += c * 0.6;
  return n;
}

/** First sentences of an article, short enough to speak. */
export function speakable(text: string, maxChars = 260) {
  const parts = text.split(/(?<=[.!?؟])\s+/);
  let out = "";
  for (const p of parts) {
    if ((out + " " + p).trim().length > maxChars && out) break;
    out = (out + " " + p).trim();
  }
  return out;
}
