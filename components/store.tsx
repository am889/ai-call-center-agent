"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { seedWorkspace, WS_VERSION } from "@/lib/seed";
import type { Call, Effect, User, Workspace } from "@/lib/types";

const WS_KEY = "cc.workspace";
const USER_KEY = "cc.user";
const KEYS = "cc.keys";

export interface Keys { anthropic: string; eleven: string; model: string; remember: boolean }
const emptyKeys: Keys = { anthropic: "", eleven: "", model: "claude-haiku-5-5", remember: false };

interface Store {
  ready: boolean;
  ws: Workspace;
  user: User | null;
  keys: Keys;
  agentId: string;
  setAgentId: (id: string) => void;
  update: (fn: (ws: Workspace) => Workspace | void) => void;
  applyEffects: (effects: Effect[]) => void;
  saveCall: (call: Call) => void;
  reset: () => void;
  signIn: (u: User) => void;
  signOut: () => void;
  setKeys: (k: Keys) => void;
  toast: (msg: string) => void;
}

const Ctx = createContext<Store | null>(null);

function load<T>(key: string, store: Storage | undefined): T | null {
  try { const v = store?.getItem(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
function save(key: string, v: unknown, store: Storage | undefined) {
  try { store?.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked: the demo keeps working in memory */ }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [ws, setWs] = useState<Workspace>(() => seedWorkspace());
  const [user, setUser] = useState<User | null>(null);
  const [keys, setKeysState] = useState<Keys>(emptyKeys);
  const [agentId, setAgentIdState] = useState("sahm");
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const first = useRef(true);

  useEffect(() => {
    const stored = load<Workspace>(WS_KEY, localStorage);
    if (stored && stored.version === WS_VERSION) setWs(stored);
    setUser(load<User>(USER_KEY, localStorage));
    const k = load<Keys>(KEYS, localStorage) || load<Keys>(KEYS, sessionStorage);
    if (k) setKeysState({ ...emptyKeys, ...k });
    const a = localStorage.getItem("cc.agent");
    if (a) setAgentIdState(a);
    setReady(true);
  }, []);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (ready) save(WS_KEY, ws, localStorage);
  }, [ws, ready]);

  const update = useCallback((fn: (w: Workspace) => Workspace | void) => {
    setWs((prev) => {
      const draft = structuredClone(prev);
      return fn(draft) || draft;
    });
  }, []);

  const applyEffects = useCallback((effects: Effect[]) => {
    if (!effects.length) return;
    update((w) => {
      for (const e of effects) {
        if (e.kind === "customer") w.customers = w.customers.map((c) => (c.id === e.customer.id ? e.customer : c));
        if (e.kind === "ticket" && !w.tickets.some((t) => t.id === e.ticket.id)) w.tickets.unshift(e.ticket);
        if (e.kind === "callback" && !w.callbacks.some((c) => c.id === e.callback.id)) w.callbacks.unshift(e.callback);
      }
    });
  }, [update]);

  const saveCall = useCallback((call: Call) => update((w) => { w.calls = [call, ...w.calls.filter((c) => c.id !== call.id)]; }), [update]);

  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const value = useMemo<Store>(() => ({
    ready, ws, user, keys, agentId,
    setAgentId: (id) => { setAgentIdState(id); localStorage.setItem("cc.agent", id); },
    update, applyEffects, saveCall, toast,
    reset: () => { const fresh = seedWorkspace(); setWs(fresh); save(WS_KEY, fresh, localStorage); },
    signIn: (u) => { setUser(u); save(USER_KEY, u, localStorage); },
    signOut: () => { setUser(null); localStorage.removeItem(USER_KEY); },
    setKeys: (k) => {
      setKeysState(k);
      // Keys stay in this browser only. By default they last for this tab session.
      localStorage.removeItem(KEYS); sessionStorage.removeItem(KEYS);
      save(KEYS, k, k.remember ? localStorage : sessionStorage);
    },
  }), [ready, ws, user, keys, agentId, update, applyEffects, saveCall, toast]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className="toast">{t.msg}</div>)}</div>
    </Ctx.Provider>
  );
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}

export const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;
