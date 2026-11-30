"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { mapSnapshot } from "./domain";
import type { Snapshot } from "./domain";

export class APIError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}
interface BankState {
  session: Session | null;
  snapshot: Snapshot | null;
  loading: boolean;
  error: string;
  recovery: boolean;
  finishRecovery: () => void;
  refresh: () => Promise<void>;
  api: <T = unknown>(path: string, options?: RequestInit) => Promise<T>;
  update: (path: string, data: unknown, method?: string) => Promise<Snapshot>;
  apply: (data: unknown) => Snapshot;
  signOut: () => Promise<void>;
}
const Context = createContext<BankState | null>(null);
export function useBank() {
  const c = useContext(Context);
  if (!c) throw new Error("Account context is missing.");
  return c;
}
export function BankProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [snapshot, setSnapshot] = useState<Snapshot | null>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [recovery, setRecovery] = useState(false);
  const current = useRef<Session | null>(null),
    generation = useRef(0);
  const apply = useCallback((data: unknown) => {
    const next = mapSnapshot(data);
    if (next.profile && next.profile.id !== current.current?.user.id)
      throw new Error("This account response belongs to another session.");
    setSnapshot(next);
    return next;
  }, []);
  const refresh = useCallback(async () => {
    const s = current.current;
    if (!s) {
      setLoading(false);
      return;
    }
    const version = generation.current;
    try {
      const r = await fetch("/api/bank/account", {
        headers: { Authorization: "Bearer " + s.access_token },
        cache: "no-store",
      });
      const b = await r.json();
      if (version !== generation.current) return;
      if (!r.ok)
        throw new APIError(
          b.error || "Your account could not be loaded.",
          r.status,
        );
      apply(b);
      setError("");
    } catch (e) {
      if (version === generation.current)
        setError(
          e instanceof Error ? e.message : "Your account could not be loaded.",
        );
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, [apply]);
  useEffect(() => {
    let active = true;
    function change(s: Session | null) {
      if (!active) return;
      const switched = current.current?.user.id !== s?.user.id;
      current.current = s;
      setSession(s);
      if (switched) {
        generation.current++;
        setSnapshot(null);
        setError("");
      }
      if (s) queueMicrotask(() => void refresh());
      else setLoading(false);
    }
    supabase.auth.getSession().then(({ data, error }) => {
      if (error && active) {
        setError(error.message);
        setLoading(false);
      } else change(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      change(s);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [refresh]);
  useEffect(() => {
    if (!session?.user.id || !snapshot?.wallet?.id) return;
    let timer: ReturnType<typeof setTimeout>;
    const channel = supabase.channel("account-" + session.user.id);
    for (const table of [
      "accounts",
      "transactions",
      "notifications",
      "cards",
      "preferences",
    ])
      channel.on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          filter: "user_id=eq." + session.user.id,
        },
        () => {
          clearTimeout(timer);
          timer = setTimeout(() => void refresh(), 180);
        },
      );
    channel.subscribe();
    const focus = () => void refresh();
    window.addEventListener("focus", focus);
    window.addEventListener("online", focus);
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
      window.removeEventListener("focus", focus);
      window.removeEventListener("online", focus);
    };
  }, [session?.user.id, snapshot?.wallet?.id, refresh]);
  async function api<T = unknown>(
    path: string,
    options: RequestInit = {},
  ): Promise<T> {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new APIError("Please log in again.", 401);
    const r = await fetch("/api/bank/" + path, {
      ...options,
      headers: {
        ...options.headers,
        "Content-Type": "application/json",
        Authorization: "Bearer " + data.session.access_token,
      },
      cache: "no-store",
    });
    if (path === "statement" && r.ok) return (await r.text()) as T;
    const body = await r.json();
    if (!r.ok)
      throw new APIError(
        body.error || "This request could not be completed.",
        r.status,
        body.code,
      );
    return body as T;
  }
  async function update(path: string, data: unknown, method = "PATCH") {
    const next = await api(path, { method, body: JSON.stringify(data) });
    return apply(next);
  }
  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    current.current = null;
    generation.current++;
    setSnapshot(null);
    setSession(null);
    setError("");
    setRecovery(false);
  }
  return (
    <Context.Provider
      value={{
        session,
        snapshot,
        loading,
        error,
        recovery,
        finishRecovery: () => setRecovery(false),
        refresh,
        api,
        apply,
        update,
        signOut,
      }}
    >
      {children}
    </Context.Provider>
  );
}
