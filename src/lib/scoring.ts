// MUET scoring: raw marks -> scores /90 -> aggregate /360 -> band.
// Ported from the MUET Marks tracker prototype; keep the two in step.

export type PaperKey = "L" | "S" | "R" | "W";
export type FieldKey = "L" | "S1" | "S2" | "R" | "W1" | "W2";
export type Marks = Partial<Record<FieldKey | "S" | "W", number | null>>;
export type Band = { b: string; c: string };

export const PAPERS: { k: PaperKey; name: string }[] = [
  { k: "L", name: "Listening" },
  { k: "S", name: "Speaking" },
  { k: "R", name: "Reading" },
  { k: "W", name: "Writing" },
];

export const SUB: Record<"S" | "W", { k: FieldKey; sh: string; full: string }[]> = {
  S: [
    { k: "S1", sh: "P1", full: "Part 1 · Individual presentation" },
    { k: "S2", sh: "P2", full: "Part 2 · Group discussion" },
  ],
  W: [
    { k: "W1", sh: "T1", full: "Task 1 · Letter or email" },
    { k: "W2", sh: "T2", full: "Task 2 · Essay" },
  ],
};

export const FIELDS: { k: FieldKey; name: string }[] = [
  { k: "L", name: "Listening" },
  { k: "S1", name: "Speaking Part 1 (Individual presentation)" },
  { k: "S2", name: "Speaking Part 2 (Group discussion)" },
  { k: "R", name: "Reading" },
  { k: "W1", name: "Writing Task 1" },
  { k: "W2", name: "Writing Task 2" },
];

// Aggregate /360 bands, and the same cut-offs ÷ 4 for one paper /90 (an estimate).
export const AGG: [number, string, string][] = [
  [331, "5+", "C1+"], [294, "5.0", "C1"], [258, "4.5", "B2"], [211, "4.0", "B2"], [164, "3.5", "B1"],
  [123, "3.0", "B1"], [82, "2.5", "A2"], [36, "2.0", "A2"], [1, "1.0", "A2"],
];
export const PB: [number, string, string][] = [
  [83, "5+", "C1+"], [74, "5.0", "C1"], [65, "4.5", "B2"], [53, "4.0", "B2"], [41, "3.5", "B1"],
  [31, "3.0", "B1"], [21, "2.5", "A2"], [9, "2.0", "A2"], [1, "1.0", "A2"],
];
export const T1B: [number, string, string][] = [[28, "5+", "C1+"], [25, "5", "C1"], [17, "4", "B2"], [10, "3", "B1"], [3, "2", "A2"], [1, "1", "A1"]];
export const T2B: [number, string, string][] = [[55, "5+", "C1+"], [49, "5", "C1"], [36, "4", "B2"], [21, "3", "B1"], [6, "2", "A2"], [1, "1", "A1"]];

export type Max = Record<FieldKey | "S" | "W", number>;
export const DEFAULT_MAX: Record<FieldKey, number> = { L: 30, R: 40, S1: 18, S2: 24, W1: 30, W2: 60 };

export function maxOf(stored?: Partial<Record<string, number>>): Max {
  const mx = { ...DEFAULT_MAX } as Max;
  for (const f of FIELDS) {
    const v = Number(stored?.[f.k]);
    if (v > 0) mx[f.k] = v;
  }
  mx.S = mx.S1 + mx.S2;
  mx.W = mx.W1 + mx.W2;
  return mx;
}

export function bandOf(total: number, table: [number, string, string][]): Band | null {
  for (const [lo, b, c] of table) if (total >= lo) return { b, c };
  return null;
}

export const taskFinal = (tf: unknown, lo: unknown): number | null =>
  tf == null || lo == null || tf === "" || lo === "" ? null : Math.ceil((Number(tf) + Number(lo)) / 2);

const num = (v: unknown): number | null => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

/** Raw paper total. Speaking and Writing count only when both parts are in; older records may hold S or W directly. */
export function rawOf(m: Marks, k: PaperKey): number | null {
  if (k === "S" || k === "W") {
    const [a, b] = SUB[k];
    const va = num(m[a.k]), vb = num(m[b.k]);
    if (va != null || vb != null) return va != null && vb != null ? va + vb : null;
  }
  return num(m[k]);
}

export type Computed = { parts: Record<PaperKey, number | null>; n: number; complete: boolean; total: number | null };

export function compute(m: Marks, mx: Max): Computed {
  let sum = 0, n = 0;
  const parts = {} as Record<PaperKey, number | null>;
  for (const p of PAPERS) {
    const raw = rawOf(m, p.k);
    if (raw == null) { parts[p.k] = null; continue; }
    parts[p.k] = (Math.min(raw, mx[p.k]) / mx[p.k]) * 90;
    sum += parts[p.k]!;
    n++;
  }
  return { parts, n, complete: n === 4, total: n ? Math.round(sum) : null };
}

export const targetMin = (target: string) => (AGG.find((a) => a[1] === target) || [164])[0];

export const fmt1 = (v: number | null | undefined) => (v == null ? "–" : (Math.round(v * 10) / 10).toFixed(1));

const TIPS: Record<PaperKey, string> = {
  L: "For Listening, practise with past-year audio every week and read the questions to pick out key words before each part plays.",
  S: "For Speaking, practise answering for the full time, state your stance clearly and support every point with an example.",
  R: "For Reading, time yourself on full passages and underline the evidence in the text for each answer.",
  W: "For Writing, work through your Writing targets and plan every essay in 5 paragraphs before you start.",
};

/** Overall feedback written from the marks once all four papers are in. */
export function autoOverall(opts: { testName: string; r: Computed; target: string; prev?: { name: string; total: number } | null }): string {
  const { r, target, testName, prev } = opts;
  if (!r.complete || r.total == null) return "";
  const b = bandOf(r.total, AGG)!;
  const tmin = targetMin(target);
  const ps = PAPERS.map((p) => ({ p, v: r.parts[p.k] as number })).sort((a, c) => c.v - a.v);
  const best = ps[0], worst = ps[ps.length - 1];
  const out = [`Your aggregate for ${testName} is ${r.total}/360, which is Band ${b.b} (${b.c}).`];
  out.push(r.total >= tmin ? `Well done: you have reached the target of Band ${target}.` : `You need ${tmin - r.total} more marks to reach the target of Band ${target}.`);
  const idx = AGG.findIndex((a) => a[1] === b.b);
  if (idx > 0 && !(r.total < tmin && AGG[idx - 1][0] === tmin)) out.push(`${AGG[idx - 1][0] - r.total} more marks would take you to Band ${AGG[idx - 1][1]}.`);
  if (best.v - worst.v < 3) out.push(`Your four papers are evenly matched (${fmt1(worst.v)} to ${fmt1(best.v)} out of 90), so keep practising all of them.`);
  else out.push(`Your strongest paper is ${best.p.name} (${fmt1(best.v)}/90) and your weakest is ${worst.p.name} (${fmt1(worst.v)}/90), so give ${worst.p.name} the most practice.`);
  if (prev) {
    const ch = r.total - prev.total;
    out.push(ch > 0 ? `You have improved by ${ch} marks since ${prev.name}. Keep it up.` : ch < 0 ? `Your aggregate is ${-ch} marks lower than in ${prev.name}, so check which paper dropped the most.` : `Your aggregate is the same as in ${prev.name}.`);
  }
  out.push(TIPS[worst.p.k]);
  return out.join(" ");
}
