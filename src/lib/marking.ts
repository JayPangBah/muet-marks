// Server-side: build the request sent to Claude for one script (used by live marking and by batch marking).
import { HttpError } from "./workspace";
import { buildPrompt, buildSystem, buildTranscribePrompt, TRANSCRIBE_SYSTEM, type TaskSet } from "./rules";
import type { Settings } from "./settings";

export const MAX_IMAGES = 16;
const MAX_IMAGE_B64 = 1_600_000; // about 1.2 MB per image half

export const model = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export type ScriptInput = { itemId: string; taskSet: TaskSet; images: string[]; split: boolean; task1Text: string; task2Text: string };

/** Validate the body sent by the browser. */
export function readScript(body: any, settings: Settings): ScriptInput & { test: Settings["tests"][number] } {
  const test = settings.tests.find((t) => t.id === body.itemId);
  if (!test) throw new HttpError(400, "Choose a test first.");
  const taskSet: TaskSet = ["T1", "T2"].includes(body.taskSet) ? body.taskSet : "both";
  const images: string[] = (Array.isArray(body.images) ? body.images : []).map(String);
  if (images.length > MAX_IMAGES) throw new HttpError(400, `Upload at most ${MAX_IMAGES / 2} pages at a time.`);
  if (images.some((b) => b.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/=]+$/.test(b))) throw new HttpError(400, "One of the pages could not be used. Upload it again as a JPG or PNG.");
  return {
    test, itemId: test.id, taskSet, images, split: !!body.split,
    task1Text: String(body.task1Text || "").slice(0, 8000), task2Text: String(body.task2Text || "").slice(0, 12000),
  };
}

const imageBlocks = (images: string[]) => images.map((data) => ({ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data } }));

/** Messages API parameters to mark a script (from scans in one step, or from typed text). */
export function markParams(s: Settings, x: ReturnType<typeof readScript>) {
  const scanned = x.images.length > 0;
  if (!scanned && !x.task1Text.trim() && !x.task2Text.trim()) throw new HttpError(400, "Upload the scanned pages or paste at least one task first.");
  const req = {
    itemName: x.test.name, isAssignment: false, taskSet: x.taskSet, task1Type: x.test.task1Type,
    task1Question: x.test.task1, task2Question: x.test.task2, task1Text: x.task1Text, task2Text: x.task2Text,
    scanned, split: x.split, teacher: s.teacher,
  };
  return {
    model: model(),
    max_tokens: 8000,
    // The rules and the teacher's examples are the same for every script, so they are cached to cut cost.
    system: [{ type: "text" as const, text: buildSystem(req, s.examples), cache_control: { type: "ephemeral" as const } }],
    messages: [{ role: "user" as const, content: [...imageBlocks(x.images), { type: "text" as const, text: buildPrompt(req) }] }],
  };
}

/** Messages API parameters to type out the handwriting only. */
export function transcribeParams(x: ReturnType<typeof readScript>) {
  if (!x.images.length) throw new HttpError(400, "Upload the scanned pages first.");
  return {
    model: model(),
    max_tokens: 6000,
    system: TRANSCRIBE_SYSTEM,
    messages: [{ role: "user" as const, content: [...imageBlocks(x.images), { type: "text" as const, text: buildTranscribePrompt({ task1Type: x.test.task1Type, split: x.split, taskSet: x.taskSet }) }] }],
  };
}

export function mockMark(scanned: boolean) {
  return {
    ...(scanned ? { studentName: "", legibility: "good", task1Text: "Hi Sabrina,\n\nThank you for your letter...", task2Text: "Nowadays, online information is everywhere..." } : {}),
    task1: { tf: 14, lo: 10, ticks: 1, tickWords: ["aquatic"], strengths: ["Clear acceptance"], improvements: ["Answer every point"], errors: [{ wrong: "it will safe", right: "it will save" }], justification: "Most points answered briefly; frequent errors." },
    task2: { tf: 28, lo: 16, ticks: 3, tickWords: ["verification"], paragraphs: 5, words: 290, strengths: ["Five paragraphs"], improvements: ["Add a thesis"], errors: [{ wrong: "informations", right: "information" }], justification: "Relevant points with examples; errors in most sentences." },
    errorProfile: [{ cat: "VERB", examples: [{ wrong: "it will safe", right: "it will save" }] }, { cat: "NOUN", examples: [{ wrong: "informations", right: "information" }] }],
    studentStrengths: ["You use advanced linkers well: Furthermore, Moreover."],
    studentTargets: ["Verb forms: \"it will save\" (not it will safe).", "Uncountable nouns: \"information\" (not informations).", "Articles: \"an excellent idea\" (not a excellent idea)."],
  };
}

export function mockTranscribe() {
  return {
    studentName: "Nur Aina", legibility: "fair",
    task1Text: "Hi Sabrina,\n\nThank you for your letter. I am so exited to hear about the programme in your neighbourhood next month.\n\nYour friend,\nZack",
    task2Text: "Nowadays, online information is everywhere. I agree that online information is deceiving and unreliable.\n\nFirstly, many people share fake news without check it first.",
    unclear: ["exited"],
  };
}
