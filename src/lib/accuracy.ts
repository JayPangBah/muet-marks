// How close the AI's suggested marks are to the marks the teacher saved.
import { taskFinal } from "./scoring";

export type Pair = { t1tf: number | null; t1lo: number | null; t2tf: number | null; t2lo: number | null };
export type ReviewRow = { studentId: string | null; itemId: string; source: string; ai: Pair; teacher: Pair; createdAt: string | Date };

export type TaskStats = {
  n: number;            // scripts with both an AI and a teacher mark for this task
  exact: number;        // share where the task mark is the same
  within: number;       // share within the tolerance (Task 1: 2 marks, Task 2: 3 marks)
  tolerance: number;
  meanAbs: number;      // average size of the difference in the task mark
  bias: number;         // average AI minus teacher (positive: the AI marks higher)
  tfBias: number; loBias: number;
};

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

export function taskStats(rows: ReviewRow[], task: "t1" | "t2"): TaskStats {
  const tolerance = task === "t1" ? 2 : 3;
  const d: number[] = [], tf: number[] = [], lo: number[] = [];
  for (const r of rows) {
    const a = taskFinal(r.ai?.[`${task}tf`], r.ai?.[`${task}lo`]), t = taskFinal(r.teacher?.[`${task}tf`], r.teacher?.[`${task}lo`]);
    if (a == null || t == null) continue;
    if (!a && !t) continue; // not attempted
    d.push(a - t);
    tf.push(Number(r.ai[`${task}tf`]) - Number(r.teacher[`${task}tf`]));
    lo.push(Number(r.ai[`${task}lo`]) - Number(r.teacher[`${task}lo`]));
  }
  return {
    n: d.length, tolerance,
    exact: d.length ? d.filter((x) => x === 0).length / d.length : 0,
    within: d.length ? d.filter((x) => Math.abs(x) <= tolerance).length / d.length : 0,
    meanAbs: avg(d.map(Math.abs)), bias: avg(d), tfBias: avg(tf), loBias: avg(lo),
  };
}

export const total90 = (p: Pair) => (taskFinal(p?.t1tf, p?.t1lo) ?? 0) + (taskFinal(p?.t2tf, p?.t2lo) ?? 0);
export const totalDiff = (r: ReviewRow) => total90(r.ai) - total90(r.teacher);

/** Plain-English advice from the numbers. */
export function advice(t1: TaskStats, t2: TaskStats): string[] {
  const out: string[] = [];
  for (const [name, s] of [["Task 1", t1], ["Task 2", t2]] as const) {
    if (s.n < 5) continue;
    if (Math.abs(s.tfBias) >= 1.5) out.push(`${name}: the AI gives Task Fulfilment ${Math.abs(s.tfBias).toFixed(1)} marks ${s.tfBias > 0 ? "higher" : "lower"} than you on average. Add a marked example that shows your standard for content.`);
    if (Math.abs(s.loBias) >= 1.5) out.push(`${name}: the AI gives Language & Organisation ${Math.abs(s.loBias).toFixed(1)} marks ${s.loBias > 0 ? "higher" : "lower"} than you on average. Add a heavy-error example${s.loBias > 0 ? "" : " and a strong example"} with your marks.`);
  }
  if (!out.length && (t1.n >= 5 || t2.n >= 5)) out.push("No steady lean either way: the AI is not consistently higher or lower than you.");
  return out;
}
