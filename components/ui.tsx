"use client";
import { useEffect } from "react";
import type { Outcome, Sentiment } from "@/lib/types";

export function PageHead({ eyebrow, title, desc, children }: { eyebrow?: string; title: string; desc?: string; children?: React.ReactNode }) {
  return (
    <div className="ph">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

export function Modal({ title, onClose, children, wide, footer }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean; footer?: React.ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-label={title}>
        <div className="row" style={{ marginBottom: 6 }}>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <span className="spacer" />
          <button className="btn small" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
        {footer && <div className="btns">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="f"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button type="button" className={`toggle ${on ? "on" : ""}`} aria-pressed={on} aria-label={label} onClick={() => onChange(!on)} />;
}

const OUT: Record<Outcome, [string, string]> = {
  resolved: ["lime", "Resolved by AI"], ticket: ["amber", "Ticket"], callback: ["blue", "Callback"], handoff: ["pink", "Human handoff"], abandoned: ["", "Abandoned"],
};
export const OutcomeChip = ({ o }: { o: Outcome }) => <span className={`chip ${OUT[o][0]}`}>{OUT[o][1]}</span>;
export const outcomeLabel = (o: Outcome) => OUT[o][1];

const SENT: Record<Sentiment, [string, string]> = { positive: ["lime", "Positive"], neutral: ["", "Neutral"], negative: ["pink", "Negative"] };
export const SentimentChip = ({ s }: { s: Sentiment }) => <span className={`chip ${SENT[s][0]}`}>{SENT[s][1]}</span>;

export const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
export const fmtDate = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
};
