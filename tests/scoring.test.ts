import { describe, expect, it } from "vitest";
import { AGG, PB, T1B, T2B, autoOverall, bandOf, compute, maxOf, rawOf, taskFinal } from "../src/lib/scoring";
import { normaliseResult, parseJsonReply, buildSystem, buildPrompt } from "../src/lib/rules";
import { normaliseSettings } from "../src/lib/settings";

const mx = maxOf();

describe("task marks", () => {
  it("rounds (TF + L&O) / 2 up", () => {
    expect(taskFinal(14, 11)).toBe(13);
    expect(taskFinal(28, 16)).toBe(22);
    expect(taskFinal(null, 4)).toBeNull();
  });
  it("uses the Task 1 and Task 2 band tables", () => {
    expect(bandOf(28, T1B)?.b).toBe("5+");
    expect(bandOf(16, T1B)?.b).toBe("3");
    expect(bandOf(36, T2B)?.b).toBe("4");
    expect(bandOf(35, T2B)?.b).toBe("3");
  });
});

describe("aggregate", () => {
  it("converts each paper to /90 and rounds the aggregate once", () => {
    const r = compute({ L: 20, S1: 12, S2: 16, R: 25, W1: 13, W2: 22 }, mx);
    expect(r.complete).toBe(true);
    // 60 + 60 + 56.25 + 35 = 211.25 -> 211
    expect(r.total).toBe(211);
    expect(bandOf(r.total!, AGG)?.b).toBe("4.0");
  });
  it("needs both parts of Speaking and Writing", () => {
    expect(rawOf({ S1: 12 }, "S")).toBeNull();
    const r = compute({ L: 30, S1: 12 }, mx);
    expect(r.n).toBe(1);
    expect(r.complete).toBe(false);
  });
  it("matches the band cut-offs", () => {
    expect(bandOf(164, AGG)?.b).toBe("3.5");
    expect(bandOf(163, AGG)?.b).toBe("3.0");
    expect(bandOf(331, AGG)?.b).toBe("5+");
    expect(bandOf(41, PB)?.b).toBe("3.5");
    expect(bandOf(40, PB)?.b).toBe("3.0");
  });
  it("writes overall feedback only when all four papers are in", () => {
    expect(autoOverall({ testName: "T1", r: compute({ L: 20 }, mx), target: "3.5" })).toBe("");
    const txt = autoOverall({ testName: "MUET TEST 1", r: compute({ L: 20, S1: 12, S2: 16, R: 25, W1: 13, W2: 22 }, mx), target: "3.5" });
    expect(txt).toContain("211/360");
    expect(txt).toContain("reached the target");
  });
});

describe("marking reply", () => {
  it("reads JSON from a fenced reply", () => {
    expect(parseJsonReply('Here:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonReply('xx {"a":2} yy')).toEqual({ a: 2 });
  });
  it("clamps marks and keeps only known error codes", () => {
    const n = normaliseResult({ task1: { tf: 44, lo: 12.4 }, task2: { tf: -3, lo: "20" }, errorProfile: [{ cat: "VERB", examples: [] }, { cat: "XYZ" }], studentTargets: ["a", "b", "c", "d"] }, "both");
    expect(n.t1tf).toBe(30); expect(n.t1lo).toBe(12); expect(n.t2tf).toBe(0); expect(n.t2lo).toBe(20);
    expect(n.errors.map((e: { cat: string }) => e.cat)).toEqual(["VERB"]);
    expect(n.targets).toHaveLength(3);
  });
  it("puts the email or letter format rule in the system prompt", () => {
    expect(buildSystem({ task1Type: "email", teacher: "Mr. J" })).toContain("this Task 1 is an EMAIL");
    expect(buildSystem({ task1Type: "letter", teacher: "Mr. J" })).toContain("INFORMAL LETTER");
    const p = buildPrompt({ itemName: "T1", isAssignment: false, taskSet: "both", task1Type: "letter", task1Question: "", task2Question: "", task1Text: "Hi", task2Text: "", scanned: false, split: false, teacher: "x" });
    expect(p).toContain('"""Hi"""');
    expect(p).toContain("(not attempted)");
  });
});

describe("settings", () => {
  it("fills defaults and keeps the Task 1 type", () => {
    const s = normaliseSettings({ tests: [{ id: "t2", name: "Mid-year", task1Type: "email" }], target: "nonsense" });
    expect(s.tests).toHaveLength(3);
    expect(s.tests[1]).toMatchObject({ name: "Mid-year", task1Type: "email" });
    expect(s.target).toBe("3.5");
    expect(s.max.W2).toBe(60);
  });
});

import { advice, taskStats, totalDiff } from "../src/lib/accuracy";
import { examplesBlock, buildTranscribePrompt, MARK_STAGES } from "../src/lib/rules";

describe("AI vs teacher accuracy", () => {
  const row = (ai: number[], t: number[]) => ({ studentId: "s", itemId: "t1", source: "live", createdAt: "", ai: { t1tf: ai[0], t1lo: ai[1], t2tf: ai[2], t2lo: ai[3] }, teacher: { t1tf: t[0], t1lo: t[1], t2tf: t[2], t2lo: t[3] } });
  const rows = [row([14, 10, 28, 16], [12, 8, 26, 14]), row([10, 6, 20, 12], [10, 6, 20, 12]), row([16, 12, 30, 20], [12, 8, 22, 14]), row([9, 6, 0, 0], [9, 6, 0, 0]), row([12, 9, 18, 10], [10, 7, 16, 8])];
  it("measures agreement and the direction of the gap", () => {
    const t1 = taskStats(rows, "t1");
    expect(t1.n).toBe(5);
    expect(t1.exact).toBeCloseTo(2 / 5);
    expect(t1.within).toBeCloseTo(4 / 5); // only the 14 vs 10 script is more than 2 marks out
    expect(t1.bias).toBeGreaterThan(0);
    const t2 = taskStats(rows, "t2");
    expect(t2.n).toBe(4); // the not-attempted essay is left out
    expect(totalDiff(rows[0])).toBe(12 - 10 + 22 - 20);
  });
  it("gives advice when the AI leans one way", () => {
    expect(advice(taskStats(rows, "t1"), taskStats(rows, "t2")).join(" ")).toMatch(/higher than you/);
  });
});

describe("examples and transcription", () => {
  it("adds the teacher's examples to the system prompt", () => {
    const b = examplesBlock([{ id: "a", task: "T2", text: "Online information is...", tf: 20, lo: 12, note: "heavy errors" }]);
    expect(b).toContain("TF 20/60, L&O 12/60, task mark 16/60");
    expect(b).toContain("Why: heavy errors");
    expect(examplesBlock([])).toBe("");
  });
  it("asks only for the typed text when reading handwriting", () => {
    const p = buildTranscribePrompt({ task1Type: "email", split: true, taskSet: "both" });
    expect(p).toContain("Task 1 email");
    expect(p).toContain('"unclear"');
    expect(p).not.toContain('"tf"');
  });
  it("detects progress stages in order", () => {
    const seen = MARK_STAGES.filter(([re]) => re.test('{"task1":{"tf":1},"task2":{').valueOf()).map(([, t]) => t);
    expect(seen).toEqual(["Marking Task 1…", "Marking Task 2…"]);
  });
});
