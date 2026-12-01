import { maxOf } from "./scoring";
import type { Task1Type, MarkExample } from "./rules";

export type TestDef = { id: string; name: string; task1Type: Task1Type; task1: string; task2: string };
export type Settings = { teacher: string; year: number; target: string; max: Record<string, number>; tests: TestDef[]; schoolName?: string; examples: MarkExample[] };

export const DEFAULT_TESTS: TestDef[] = [
  { id: "t1", name: "MUET TEST 1", task1Type: "letter", task1: "", task2: "" },
  { id: "t2", name: "MUET TEST 2", task1Type: "letter", task1: "", task2: "" },
  { id: "trial", name: "MUET TRIAL", task1Type: "letter", task1: "", task2: "" },
];

export function normaliseSettings(raw: any, fallbackTeacher = "Teacher"): Settings {
  const s = raw && typeof raw === "object" ? raw : {};
  const tests = DEFAULT_TESTS.map((d) => {
    const t = (Array.isArray(s.tests) ? s.tests : []).find((x: any) => x && x.id === d.id) || {};
    return {
      id: d.id,
      name: String(t.name || d.name).slice(0, 60),
      task1Type: t.task1Type === "email" ? "email" : "letter",
      task1: String(t.task1 || "").slice(0, 4000),
      task2: String(t.task2 || "").slice(0, 2000),
    } as TestDef;
  });
  const max = maxOf(s.max);
  return {
    teacher: String(s.teacher || fallbackTeacher).slice(0, 80),
    schoolName: s.schoolName ? String(s.schoolName).slice(0, 120) : "",
    year: Number(s.year) > 2000 ? Number(s.year) : new Date().getFullYear(),
    target: ["5+", "5.0", "4.5", "4.0", "3.5", "3.0", "2.5", "2.0", "1.0"].includes(s.target) ? s.target : "3.5",
    max: { L: max.L, S1: max.S1, S2: max.S2, R: max.R, W1: max.W1, W2: max.W2 },
    tests,
    examples: (Array.isArray(s.examples) ? s.examples : []).slice(0, 4).map((e: any, i: number) => {
      const task = e?.task === "T1" ? "T1" : "T2", out = task === "T1" ? 30 : 60;
      const n = (v: unknown) => Math.max(0, Math.min(out, Math.round(Number(v)) || 0));
      return { id: String(e?.id || `ex${i + 1}`).slice(0, 40), task, text: String(e?.text || "").slice(0, 4000), tf: n(e?.tf), lo: n(e?.lo), note: String(e?.note || "").slice(0, 400) } as MarkExample;
    }).filter((e: MarkExample) => e.text.trim()),
  };
}
