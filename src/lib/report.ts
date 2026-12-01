// Report slip data and the A4 PDF drawing (jsPDF, runs in the browser).
import { AGG, PAPERS, PB, SUB, T1B, T2B, autoOverall, bandOf, compute, fmt1, rawOf, taskFinal, type Computed, type Marks, type Max, type PaperKey } from "./scoring";
import { T1TYPES } from "./rules";
import type { Settings } from "./settings";

export type WritingLike = { t1tf?: number | null; t1lo?: number | null; t2tf?: number | null; t2lo?: number | null; strengths?: string[]; targets?: string[]; overall?: string; comment?: string };
export type ReportData = {
  name: string; className: string; testId: string; testName: string; task1Type: string;
  m: Marks; r: Computed; w: WritingLike | null; auto: string; overall: string;
};

export function buildReport(opts: {
  student: { id: string; name: string }; className: string; testId: string; settings: Settings; max: Max;
  marksOf: (testId: string) => Marks; writing: WritingLike | null;
}): ReportData {
  const { settings, testId, max } = opts;
  const tests = settings.tests;
  const test = tests.find((t) => t.id === testId) || tests[0];
  const m = opts.marksOf(test.id), r = compute(m, max);
  let prev: { name: string; total: number } | null = null;
  for (let j = tests.findIndex((t) => t.id === test.id) - 1; j >= 0; j--) {
    const pr = compute(opts.marksOf(tests[j].id), max);
    if (pr.complete && pr.total != null) { prev = { name: tests[j].name, total: pr.total }; break; }
  }
  const auto = autoOverall({ testName: test.name, r, target: settings.target, prev });
  return {
    name: opts.student.name, className: opts.className, testId: test.id, testName: test.name, task1Type: test.task1Type,
    m, r, w: opts.writing, auto, overall: r.complete ? opts.writing?.overall || auto : "",
  };
}

export function rawText(k: PaperKey, m: Marks, max: Max) {
  const raw = rawOf(m, k);
  if (k === "S" || k === "W") {
    const [a, b] = SUB[k];
    if (m[a.k] != null || m[b.k] != null) return `${a.sh} ${m[a.k] ?? "-"}/${max[a.k]} + ${b.sh} ${m[b.k] ?? "-"}/${max[b.k]}${raw != null ? ` = ${raw}/${max[k]}` : ""}`;
  }
  return raw == null ? "-" : `${raw} / ${max[k]}`;
}

/** Writing rows: [label, TF, L&O, mark, out of, band table]. TF and L&O show only when they match the mark in the register. */
export function writingRows(d: ReportData, max: Max) {
  const { m, w } = d;
  if (!w && m.W1 == null && m.W2 == null) return [];
  const rows: [string, "t1" | "t2", "W1" | "W2", [number, string, string][]][] = [
    [`Task 1 · ${T1TYPES[d.task1Type as "letter" | "email"] || "Letter or email"}`, "t1", "W1", T1B],
    ["Task 2 · Essay", "t2", "W2", T2B],
  ];
  return rows.map(([label, t, k, tb]) => {
    const tf = w?.[`${t}tf`] ?? null, lo = w?.[`${t}lo`] ?? null;
    const f = taskFinal(tf, lo);
    const mark = m[k] != null ? Number(m[k]) : f;
    const same = f != null && mark === f;
    return { label, tf: same ? tf : null, lo: same ? lo : null, mark, out: max[k], band: tb };
  });
}

export const today = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "report";

// ---------------- PDF ----------------
const pdfText = (s: unknown) => String(s ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...").replace(/[–—]/g, "-").replace(/•/g, "-").replace(/[^\x00-\xFF·]/g, "?");

let fontB64: string | null = null;
async function sigFont() {
  if (fontB64 != null) return fontB64;
  try {
    const buf = new Uint8Array(await (await fetch("/fonts/GreatVibes.ttf")).arrayBuffer());
    let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    fontB64 = btoa(s);
  } catch { fontB64 = ""; }
  return fontB64;
}

export async function reportsPDF(list: ReportData[], s: Settings, max: Max, filename: string) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const font = await sigFont();
  let hasSig = false;
  if (font) { try { doc.addFileToVFS("GreatVibes.ttf", font); doc.addFont("GreatVibes.ttf", "GreatVibes", "normal"); hasSig = true; } catch {} }
  list.forEach((d, i) => { if (i) doc.addPage(); drawReport(doc, d, s, max, hasSig); });
  doc.save(filename);
}

type RGB = [number, number, number];
const INK: RGB = [31, 42, 68], MUTED: RGB = [91, 100, 120], RED: RGB = [200, 22, 29];

type Box = { title: string; items: string[]; col: RGB; bg: RGB; num?: boolean; plain?: boolean };
// Shrink type and spacing step by step so the feedback always fits on one page.
const FIT = [
  { fs: 10, lh: 5, gap: 2.5, tfs: 12, pad: 12, sp: 6 }, { fs: 9.5, lh: 4.6, gap: 2, tfs: 11, pad: 11, sp: 5 },
  { fs: 9, lh: 4.3, gap: 1.8, tfs: 10.5, pad: 10, sp: 4.5 }, { fs: 8.5, lh: 4, gap: 1.5, tfs: 10, pad: 9.5, sp: 4 },
  { fs: 8, lh: 3.7, gap: 1.3, tfs: 9.5, pad: 9, sp: 3.5 }, { fs: 7.5, lh: 3.4, gap: 1.1, tfs: 9, pad: 8.5, sp: 3 },
];
function fitBoxes(doc: any, boxes: Box[], y0: number, yMax: number) {
  const specs = boxes.filter((b) => b.items.filter(Boolean).length);
  const lay = (S: (typeof FIT)[number]) => {
    doc.setFont("helvetica", "normal"); doc.setFontSize(S.fs);
    return specs.map((b) => { const lines: string[][] = b.items.filter(Boolean).map((t) => doc.splitTextToSize(pdfText(t), b.plain ? 160 : 152)); return { b, lines, h: S.pad + lines.reduce((a, l) => a + l.length * S.lh + S.gap, 0) }; });
  };
  let S = FIT[0], L = lay(S), total = Infinity;
  for (const f of FIT) { S = f; L = lay(S); total = L.reduce((a, x) => a + x.h + S.sp, 0); if (y0 + total <= yMax) break; }
  if (y0 + total > yMax) {
    // Still too long at the smallest size: cut the last lines and end them with "...".
    let room = yMax - y0;
    for (const x of L) {
      room -= S.sp + S.pad; const keep: string[][] = [];
      for (const l of x.lines) {
        const n = Math.max(0, Math.min(l.length, Math.floor((room - S.gap) / S.lh)));
        if (n <= 0) { room = -1; break; }
        const part = l.slice(0, n); if (n < l.length) part[n - 1] = part[n - 1].replace(/\s*\S*$/, "") + "...";
        keep.push(part); room -= n * S.lh + S.gap; if (n < l.length) { room = -1; break; }
      }
      x.lines = keep; x.h = S.pad + keep.reduce((a, l) => a + l.length * S.lh + S.gap, 0);
    }
    L = L.filter((x) => x.lines.length);
  }
  let y = y0;
  for (const { b, lines, h } of L) {
    y += S.sp;
    doc.setFillColor(...b.bg); doc.rect(20, y, 170, h, "F"); doc.setFillColor(...b.col); doc.rect(20, y, 1.2, h, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(S.tfs); doc.setTextColor(...b.col); doc.text(pdfText(b.title), 25, y + S.pad * 0.62);
    let yy = y + S.pad + S.lh * 0.4;
    lines.forEach((l, i) => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(S.fs); doc.setTextColor(...b.col);
      if (!b.plain) doc.text(b.num ? `${i + 1}.` : "-", 25, yy);
      doc.setFont("helvetica", "normal"); doc.setTextColor(...INK); doc.text(l, b.plain ? 25 : 32, yy);
      yy += l.length * S.lh + S.gap;
    });
    y += h;
  }
}

function drawReport(doc: any, d: ReportData, s: Settings, max: Max, hasSig: boolean) {
  const W = 210, { r, m, w } = d;
  doc.setFillColor(17, 48, 42); doc.rect(0, 0, W, 34, "F");
  doc.setTextColor(174, 200, 193); doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
  doc.text(pdfText(`${d.testName}  ·  MUET ${s.year}${s.schoolName ? "  ·  " + s.schoolName : ""}`.toUpperCase()), 20, 12);
  doc.setTextColor(255, 255, 255); doc.setFontSize(19); doc.text("Individual Report", 20, 22);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(223, 232, 229);
  doc.text(pdfText(d.name + (d.className ? "   ·   " + d.className : "")), 20, 28.5);

  const cx = W - 34, cy = 17;
  doc.setFillColor(255, 255, 255); doc.setDrawColor(...RED); doc.setLineWidth(0.9); doc.circle(cx, cy, 13, "FD");
  doc.setTextColor(...RED); doc.setFont("helvetica", "bold"); doc.setFontSize(r.total != null && r.total > 99 ? 17 : 20);
  doc.text(String(r.total ?? "-"), cx, cy + 1, { align: "center" });
  doc.setFontSize(7.5); doc.text("out of 360", cx, cy + 6, { align: "center" });
  if (r.total != null) {
    const b = bandOf(r.total, AGG)!;
    const t = pdfText(`Band ${b.b} (${b.c})${r.complete ? "" : " so far"}`);
    doc.setFontSize(8.5); const tw = doc.getTextWidth(t) + 6;
    doc.setFillColor(...RED); doc.roundedRect(cx - tw / 2, cy + 14.5, tw, 5.5, 2.5, 2.5, "F");
    doc.setTextColor(255, 255, 255); doc.text(t, cx, cy + 18.4, { align: "center" });
  }

  let y = 46;
  const row = (cells: string[], xs: number[], bold = false, fill = false) => {
    if (fill) { doc.setFillColor(243, 245, 249); doc.rect(20, y - 5, 170, 8, "F"); }
    doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(10); doc.setTextColor(...INK);
    cells.forEach((c, i) => doc.text(pdfText(c), xs[i], y));
    doc.setDrawColor(213, 217, 226); doc.setLineWidth(0.2); doc.line(20, y + 3, 190, y + 3); y += 8;
  };
  const head = (cells: string[], xs: number[]) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(8); doc.setTextColor(...MUTED);
    cells.forEach((c, i) => doc.text(c, xs[i], y)); y += 6;
  };
  const X = [22, 50, 118, 146];
  head(["PAPER", "RAW MARK", "SCORE /90", "BAND (CEFR)"], X);
  for (const p of PAPERS) {
    const v = r.parts[p.k], b = v == null ? null : bandOf(Math.round(v), PB);
    row([p.name, rawText(p.k, m, max), v == null ? "-" : fmt1(v), b ? `Band ${b.b} (${b.c})` : "Not yet"], X);
  }
  const ab = r.total == null ? null : bandOf(r.total, AGG);
  row(["Aggregate", "", r.total == null ? "-" : `${r.total} / 360`, ab ? `Band ${ab.b} (${ab.c})${r.complete ? "" : " so far"}` : "-"], X, true, true);

  const wr = writingRows(d, max);
  if (wr.length) {
    y += 5; const X2 = [22, 66, 104, 140, 165];
    head(["WRITING", "TASK FULFILMENT", "LANG. & ORG.", "MARK", "BAND"], X2);
    for (const x of wr) {
      const b = x.mark ? bandOf(x.mark, x.band) : null;
      row([x.label, x.tf == null ? "-" : `${x.tf} / ${x.out}`, x.lo == null ? "-" : `${x.lo} / ${x.out}`, `${x.mark ?? "-"} / ${x.out}`, b ? `Band ${b.b}` : x.mark === 0 ? "No band" : "-"], X2);
    }
  }

  const specs: Box[] = [];
  if (r.complete) specs.push({ title: "Overall feedback", items: [d.overall], col: [28, 116, 99], bg: [226, 241, 236], plain: true });
  if (w) {
    specs.push({ title: "What you did well: language and vocabulary", items: w.strengths || [], col: [29, 122, 58], bg: [238, 247, 240] });
    specs.push({ title: "Language targets for the next test", items: w.targets || [], col: [179, 38, 30], bg: [252, 240, 239], num: true });
    if (w.comment) specs.push({ title: "Teacher's comment", items: [w.comment], col: INK, bg: [243, 245, 249], plain: true });
  }
  fitBoxes(doc, specs, y, 244);

  // Signature block
  const name = s.teacher, xr = 190;
  const sigFontOn = () => { if (hasSig) { doc.setFont("GreatVibes", "normal"); doc.setFontSize(26); } else { doc.setFont("helvetica", "italic"); doc.setFontSize(16); } };
  sigFontOn(); const sw = doc.getTextWidth(pdfText(name));
  const sx = xr - Math.max(sw, 40), sy = 262;
  doc.setTextColor(...INK); doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.text("Prepared by:", sx, sy - 12);
  sigFontOn(); doc.setTextColor(...RED); doc.text(pdfText(name), sx, sy - 2);
  doc.setDrawColor(...INK); doc.setLineWidth(0.3); doc.line(sx, sy, xr, sy);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...INK); doc.text("Date: " + today(), sx, sy + 5);

  doc.setFontSize(7.3); doc.setTextColor(...MUTED);
  doc.text("Aggregate band (/360): 5+ 331-360 · 5.0 294-330 · 4.5 258-293 · 4.0 211-257 · 3.5 164-210 · 3.0 123-163 · 2.5 82-122 · 2.0 36-81 · 1.0 1-35", 20, 276);
  doc.text("Each paper: raw mark / maximum x 90. Paper bands use the aggregate cut-offs / 4 (an estimate; MPM does not publish its conversion).", 20, 280);
  doc.setDrawColor(213, 217, 226); doc.line(20, 284, 190, 284);
  doc.text("Keep this slip and bring it to your next test: check your targets before you start writing.", 20, 288);
}
