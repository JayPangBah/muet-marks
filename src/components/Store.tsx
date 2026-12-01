"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { maxOf, type Marks } from "@/lib/scoring";
import type { Settings } from "@/lib/settings";

export type ClassRow = { id: string; name: string; sort: number };
export type StudentRow = { id: string; name: string; classId: string | null };
export type WritingData = {
  t1tf?: number | null; t1lo?: number | null; t1ticks?: number | null;
  t2tf?: number | null; t2lo?: number | null; t2ticks?: number | null;
  strengths?: string[]; targets?: string[]; overall?: string; comment?: string;
  errors?: { cat: string; ex?: { wrong: string; right: string }[]; notes?: string[] }[];
  transcript?: { t1: string; t2: string };
};
export type Data = {
  user: { name: string; email: string; role: string };
  workspace: { id: string; name: string; plan: string; planName: string; aiMonthlyLimit: number; aiUsed: number; maxClasses: number };
  settings: Settings;
  classes: ClassRow[];
  students: StudentRow[];
  marks: Map<string, Marks>;
  writing: Map<string, WritingData>;
  /** Classes whose marks and Writing are loaded. Pages load one class at a time. */
  loaded: Set<string>;
};

export const key = (itemId: string, studentId: string) => `${itemId}__${studentId}`;

type Store = {
  data: Data | null;
  error: string;
  status: { kind: "" | "busy" | "err"; text: string };
  classId: string | null;
  setClassId: (id: string) => void;
  testId: string;
  setTestId: (id: string) => void;
  reload: () => Promise<void>;
  classReady: boolean;
  loadClass: (classId: string, force?: boolean) => Promise<void>;
  api: (method: string, url: string, body?: unknown) => Promise<any>;
  setMarksLocal: (testId: string, studentId: string, m: Marks) => void;
  saveMarks: (testId: string, studentId: string, m: Marks, delay?: number, patch?: boolean) => void;
  saveWriting: (itemId: string, studentId: string, d: WritingData) => Promise<void>;
  setData: React.Dispatch<React.SetStateAction<Data | null>>;
  max: ReturnType<typeof maxOf>;
};

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<Store["status"]>({ kind: "", text: "Loading…" });
  const [classId, setClassIdState] = useState<string | null>(null);
  const [testId, setTestIdState] = useState("t1");
  const pending = useRef(0);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const api = useCallback(async (method: string, url: string, body?: unknown) => {
    pending.current++;
    setStatus({ kind: "busy", text: "Saving…" });
    try {
      const res = await fetch(url, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
      pending.current--;
      if (!pending.current) setStatus({ kind: "", text: "All changes saved" });
      return json;
    } catch (e: any) {
      pending.current--;
      setStatus({ kind: "err", text: e.message || "Couldn't save. Check your connection." });
      throw e;
    }
  }, []);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/data", { cache: "no-store" });
      if (res.status === 401) { window.location.href = "/login"; return; }
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Couldn't load your workspace.");
      // Keep marks already loaded; class data is refreshed on demand.
      setData((d) => ({ ...j, marks: d?.marks || new Map(), writing: d?.writing || new Map(), loaded: new Set() }));
      setStatus({ kind: "", text: "All changes saved" });
    } catch (e: any) { setError(e.message); setStatus({ kind: "err", text: e.message }); }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const inflight = useRef(new Map<string, Promise<void>>());
  const loadClass = useCallback(async (cid: string, force = false) => {
    if (!cid) return;
    const running = inflight.current.get(cid);
    if (running && !force) return running;
    const p = (async () => {
      const res = await fetch(`/api/data/class?classId=${encodeURIComponent(cid)}`, { cache: "no-store" });
      if (res.status === 401) { window.location.href = "/login"; return; }
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Couldn't load this class.");
      setData((d) => {
        if (!d) return d;
        const ids = new Set<string>(j.studentIds);
        const marks = new Map(d.marks), writing = new Map(d.writing);
        for (const k of [...marks.keys()]) if (ids.has(k.split("__")[1])) marks.delete(k);
        for (const k of [...writing.keys()]) if (ids.has(k.split("__")[1])) writing.delete(k);
        for (const m of j.marks) marks.set(key(m.testId, m.studentId), m.data || {});
        for (const w of j.writing) writing.set(key(w.itemId, w.studentId), w.data || {});
        const loaded = new Set(d.loaded); loaded.add(cid);
        return { ...d, marks, writing, loaded };
      });
    })().catch((e) => { setStatus({ kind: "err", text: e.message }); }).finally(() => inflight.current.delete(cid));
    inflight.current.set(cid, p);
    return p;
  }, []);
  useEffect(() => {
    try { const c = localStorage.getItem("mm.class"); if (c) setClassIdState(c); const t = localStorage.getItem("mm.test"); if (t) setTestIdState(t); } catch {}
  }, []);
  const setClassId = (id: string) => { setClassIdState(id); try { localStorage.setItem("mm.class", id); } catch {} };
  const setTestId = (id: string) => { setTestIdState(id); try { localStorage.setItem("mm.test", id); } catch {} };

  // Keep a valid class selected: the one with most students if nothing is chosen.
  useEffect(() => {
    if (!data) return;
    if (!classId || !data.classes.some((c) => c.id === classId)) {
      const best = [...data.classes].sort((a, b) => data.students.filter((s) => s.classId === b.id).length - data.students.filter((s) => s.classId === a.id).length)[0];
      if (best) setClassIdState(best.id);
    }
  }, [data, classId]);

  // Load the selected class's marks the first time it is opened.
  useEffect(() => { if (data && classId && !data.loaded.has(classId)) loadClass(classId); }, [data, classId, loadClass]);
  const classReady = !!(data && classId && data.loaded.has(classId));

  const setMarksLocal = (t: string, sid: string, m: Marks) =>
    setData((d) => { if (!d) return d; const marks = new Map(d.marks); marks.set(key(t, sid), m); return { ...d, marks }; });

  /** patch: send only the given fields; the server keeps the others (safe when the class isn't loaded). */
  const saveMarks = (t: string, sid: string, m: Marks, delay = 650, patch = false) => {
    const k = key(t, sid);
    clearTimeout(timers.current.get(k));
    setStatus({ kind: "busy", text: "Saving…" });
    timers.current.set(k, setTimeout(() => { timers.current.delete(k); api("PUT", "/api/marks", { testId: t, studentId: sid, data: m, patch }).catch(() => {}); }, delay));
  };

  const saveWriting = async (itemId: string, sid: string, d: WritingData) => {
    const r = await api("PUT", "/api/writing", { itemId, studentId: sid, data: d });
    setData((x) => { if (!x) return x; const writing = new Map(x.writing); writing.set(key(itemId, sid), r.data); return { ...x, writing }; });
  };

  const max = useMemo(() => maxOf(data?.settings.max), [data?.settings.max]);

  return (
    <Ctx.Provider value={{ data, error, status, classId, setClassId, testId, setTestId, reload, classReady, loadClass, api, setMarksLocal, saveMarks, saveWriting, setData, max }}>
      {children}
    </Ctx.Provider>
  );
}
