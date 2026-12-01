// The agreed MUET Writing marking conventions and the prompt sent to Claude.

export type Task1Type = "letter" | "email";
export type TaskSet = "both" | "T1" | "T2";

export const T1TYPES: Record<Task1Type, string> = { letter: "Informal letter", email: "Email" };

export const MARKING_RULES = `MARKING CONVENTIONS (MUET Writing 800/4, agreed with the teacher - apply all of them):
SCORING: Each task has Task Fulfilment (TF) and Language & Organisation (L&O), each on the task's full scale (Task 1: 1-30, Task 2: 1-60).
Task 1 bands: 5+ 28-30, 5 25-27, 4 17-24, 3 10-16, 2 3-9, 1 1-2. Task 2 bands: 5+ 55-60, 5 49-54, 4 36-48, 3 21-35, 2 6-20, 1 1-5.
TASK 1 (informal letter or email, as set): the reply must respond to EVERY sentence/point in the stimulus, each elaborated with a reason, detail or example. All answered and elaborated -> Band 4+; all or nearly all answered but briefly -> Band 3; several points missing -> Band 2. {T1FORMAT} Not accepting an invitation, when the stimulus asks for a reply to one, is a serious omission.
TASK 2 (essay, at least 250 words): benchmark is 5 paragraphs - Introduction (hook, background, stance and thesis), 3 body paragraphs (topic sentence, explanation, example, concluding sentence), Conclusion (restated thesis, personal opinion). If any of the five paragraphs is missing (including no conclusion or an unfinished essay), TF is capped at Band 3 (max 35); the cap is a ceiling only - no stance, no thesis, undeveloped points or no examples push TF into Band 2. Sentences lifted from the question earn no credit and are not judged as the candidate's language; an essay whose only real content is lifted scores 0. Irrelevant content (e.g. agreeing information is unreliable but only listing benefits) = TF 0, L&O still marked. Partly relevant essays sit low in Band 2 for TF (about 6-10). Under 250 words with undeveloped points -> low Band 2 for TF. Unfinished essays with only an intro or a few lines: TF 1 + L&O 1.
L&O (both tasks): mark by error density, not by whether ideas can be followed. Heavy-error rule: errors in almost every sentence with meaning often blurred -> L&O Band 2 (Task 1: 5-7; Task 2: 10-14), and bring TF down too; heavy-error letters end around 8-9/30 and essays around 13-18/60. Basic linkers (Secondly, Thirdly, Lastly, So that, Then, And, Also) are marked down; advanced ones (Furthermore, In addition, Moreover, However, Consequently, First and foremost, To illustrate) earn credit only when used appropriately ("Such as," or "Example," as sentence starters are misuse). Lexis must be accurate and fit the context.
GREEN MERIT TICKS: count C1-level words or advanced phrases used accurately (never misused ones). Lift added to L&O: Task 1: 3-4 ticks +1, 5+ ticks +2. Task 2: 3-5 ticks +1 to +2, 6+ ticks +3 to +4. The lift never raises L&O by more than one band. Report L&O INCLUDING the lift.
CALIBRATION (agreed totals /90): a strong script with frequent errors but meaning never breaking down = 54; mid scripts with frequent errors = 26-38; heavy-error scripts total well below 30.
FEEDBACK: studentStrengths are about LANGUAGE and VOCABULARY only. studentTargets come from an ERROR ANALYSIS of this script: the 3 most frequent or serious language/lexis patterns, each naming the pattern, a short rule and 1-2 of the student's own errors corrected as 'right (not wrong)'. Never set content or topic targets: the next test has a different topic.`;

export function t1Format(type?: string) {
  return type === "email"
    ? "Format counts against TF: this Task 1 is an EMAIL. To/From/Subject lines are acceptable but not required; it needs a greeting to the named recipient, an opening that states the purpose, a paragraph for each point and a closing with the named persona's name. Match the register to the recipient (friendly to a friend; polite, semi-formal to a teacher, organiser or official). Do not mark an email down for using email conventions."
    : 'Format counts against TF: this Task 1 is an INFORMAL LETTER, not an email (no To/From/Subject lines). The writer is the named persona replying to the stimulus writer, with a friendly greeting and a closing like "Your friend, <name>" (not "Yours sincerely").';
}

export const ERROR_CODES = ["VERB", "SVA", "ART", "NOUN", "PREP", "WORD", "SPELL", "SENT", "LINK", "REG", "COMP", "OWN", "PARA", "PRON"] as const;

export type MarkRequest = {
  itemName: string;
  isAssignment: boolean;
  taskSet: TaskSet;
  task1Type: Task1Type;
  task1Question: string;
  task2Question: string;
  task1Text: string;
  task2Text: string;
  scanned: boolean;
  split: boolean;
  teacher: string;
};

/** A script the teacher marked, used to show Claude the teacher's standard. */
export type MarkExample = { id: string; task: "T1" | "T2"; text: string; tf: number; lo: number; note: string };

export function examplesBlock(examples: MarkExample[] = []) {
  const ex = examples.filter((e) => e && e.text && e.text.trim()).slice(0, 4);
  if (!ex.length) return "";
  return "\n\nCALIBRATION EXAMPLES - scripts this teacher marked. Match this standard: a new script that is like an example should get similar marks.\n" +
    ex.map((e, i) => {
      const out = e.task === "T1" ? 30 : 60;
      return `EXAMPLE ${i + 1} (${e.task === "T1" ? "Task 1" : "Task 2 essay"}):\n"""${e.text.trim().slice(0, 4000)}"""\nTeacher's marks: TF ${e.tf}/${out}, L&O ${e.lo}/${out}, task mark ${Math.ceil((e.tf + e.lo) / 2)}/${out}.${e.note ? ` Why: ${e.note.trim().slice(0, 400)}` : ""}`;
    }).join("\n\n");
}

export function buildSystem(req: Pick<MarkRequest, "task1Type" | "teacher">, examples: MarkExample[] = []) {
  return `You are an experienced MUET Writing (800/4) examiner in Malaysia marking Form 6 students' scripts for teacher ${req.teacher}.\n${MARKING_RULES.replace("{T1FORMAT}", t1Format(req.task1Type))}${examplesBlock(examples)}`;
}

export const TRANSCRIBE_SYSTEM = "You transcribe handwritten MUET Writing scripts by Malaysian Form 6 students exactly as written, for a teacher who will mark them. You never correct the student's English.";

/** Step 1 of scan marking: type out the handwriting only. The teacher checks the text, then it is marked. */
export function buildTranscribePrompt(r: { task1Type: Task1Type; split: boolean; taskSet: TaskSet }) {
  const t1 = r.task1Type === "email" ? "email" : "letter";
  return `The attached images are scanned pages of ONE student's handwritten MUET Writing script, in page order${r.split ? ". Each page has been split into a top half and a bottom half (they overlap slightly, so do not copy the overlapping lines twice)" : ""}.
Type out the student's writing exactly as written. Keep every spelling, grammar and punctuation error; do not correct or improve anything. Leave out words the student crossed out, and ignore any teacher's marks. Write [?] for a word you cannot read. Keep paragraph breaks as blank lines.
Decide which part is the Task 1 ${t1} and which is the Task 2 essay${r.taskSet === "both" ? "" : r.taskSet === "T1" ? ` (only the Task 1 ${t1} was set)` : " (only the Task 2 essay was set)"}; a task that is not on the pages is "(not attempted)".
Reply with ONLY a JSON object: {"studentName":"the name written on the script, or empty","legibility":"good | fair | poor","task1Text":"full transcription of Task 1","task2Text":"full transcription of the essay","unclear":["up to 5 words or lines you were unsure of"]}`;
}

/** Progress stages detected in a streamed reply, in order. */
export const MARK_STAGES: [RegExp, string][] = [
  [/"task1Text"\s*:/, "Typing out Task 1…"],
  [/"task2Text"\s*:/, "Typing out Task 2…"],
  [/"task1"\s*:/, "Marking Task 1…"],
  [/"task2"\s*:/, "Marking Task 2…"],
  [/"errorProfile"\s*:/, "Analysing the errors…"],
  [/"studentStrengths"\s*:/, "Writing the feedback…"],
];

export function buildPrompt(r: MarkRequest) {
  const only = r.taskSet === "both" ? "" : `ONLY ${r.taskSet === "T1" ? `Task 1 (the ${r.task1Type === "email" ? "email" : "letter"})` : "Task 2 (the essay)"} was set. Give the other task tf 0 and lo 0 with empty lists, and base studentStrengths, studentTargets and errorProfile on the set task only.\n`;
  const scanIntro = r.scanned
    ? `The attached images are scanned pages of ONE student's handwritten MUET Writing script, in page order${r.split ? ". Each page has been split into a top half and a bottom half (they overlap slightly, so do not copy the overlapping lines twice)" : ""}.
STEP 1 - TRANSCRIBE: type out the student's writing exactly as written. Keep every spelling, grammar and punctuation error; do not correct or improve anything. Leave out words the student crossed out, and ignore any teacher's marks. Write [?] for a word you cannot read. Keep paragraph breaks as blank lines. Decide which part is the Task 1 ${r.task1Type === "email" ? "email" : "letter"} and which is the Task 2 essay; a task that is not on the pages is "(not attempted)".
STEP 2 - MARK the transcription.
`
    : `STUDENT'S TASK 1:\n"""${r.task1Text.trim() || "(not attempted)"}"""\n\nSTUDENT'S TASK 2 ESSAY:\n"""${r.task2Text.trim() || "(not attempted)"}"""\n`;
  return `${r.isAssignment ? "WRITING ASSIGNMENT" : "TEST"}: ${r.itemName}
TASK 1 TYPE: ${T1TYPES[r.task1Type]}
${only}TASK 1 QUESTION / STIMULUS (with the points the reply must answer):
${r.task1Question || "(not provided - judge on general Task 1 expectations)"}
TASK 2 QUESTION:
${r.task2Question || "(not provided - judge on general Task 2 expectations)"}

${scanIntro}
Mark both tasks. A task that is "(not attempted)" gets tf 0 and lo 0. Reply with ONLY a JSON object of this shape:
{${r.scanned ? `"studentName":"the name written on the script, or empty","legibility":"good | fair | poor","task1Text":"full transcription of Task 1","task2Text":"full transcription of the essay",` : ""}
 "task1":{"tf":0,"lo":0,"ticks":0,"tickWords":[""],"strengths":[""],"improvements":[""],"errors":[{"wrong":"","right":""}],"justification":""},
 "task2":{"tf":0,"lo":0,"ticks":0,"tickWords":[""],"paragraphs":0,"words":0,"strengths":[""],"improvements":[""],"errors":[{"wrong":"","right":""}],"justification":""},
 "errorProfile":[{"cat":"one of ${ERROR_CODES.join(", ")}","examples":[{"wrong":"","right":""}]}],
 "studentStrengths":["1-3 points about language and vocabulary, quoting the student's own good words, addressed to the student as 'you'"],
 "studentTargets":["exactly 3 language targets from the error analysis, addressed to the student"]}
lo includes any green-tick lift. List up to 8 typical errors per task. errorProfile lists the 3-5 most frequent error types (VERB verb forms, SVA subject-verb agreement, ART articles, NOUN plurals/uncountables, PREP prepositions/collocations, WORD word choice/forms, SPELL spelling, SENT sentence structure, LINK linkers, REG informal register, COMP comparatives, OWN copied from the question, PARA paragraphing, PRON pronouns), most frequent first. Keep each point under 25 words.`;
}

/** Read a JSON object out of a model reply (whole reply, a fenced block, or first { to last }). */
export function parseJsonReply(text: string): any {
  const t = text.trim();
  try { return JSON.parse(t); } catch {}
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) { try { return JSON.parse(fence[1]); } catch {} }
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("No JSON in reply");
}

const clamp = (v: unknown, lo: number, hi: number) => {
  const n = Math.round(Number(v));
  return Number.isNaN(n) ? null : Math.max(lo, Math.min(hi, n));
};

/** Turn the model's reply into the record saved for a student (never trusting its arithmetic). */
export function normaliseResult(res: any, taskSet: TaskSet) {
  const t1 = res?.task1 || {}, t2 = res?.task2 || {};
  const out = {
    t1tf: taskSet === "T2" ? null : clamp(t1.tf, 0, 30),
    t1lo: taskSet === "T2" ? null : clamp(t1.lo, 0, 30),
    t1ticks: taskSet === "T2" ? null : clamp(t1.ticks, 0, 99),
    t2tf: taskSet === "T1" ? null : clamp(t2.tf, 0, 60),
    t2lo: taskSet === "T1" ? null : clamp(t2.lo, 0, 60),
    t2ticks: taskSet === "T1" ? null : clamp(t2.ticks, 0, 99),
    strengths: (Array.isArray(res?.studentStrengths) ? res.studentStrengths : []).slice(0, 3).map(String),
    targets: (Array.isArray(res?.studentTargets) ? res.studentTargets : []).slice(0, 3).map(String),
    errors: (Array.isArray(res?.errorProfile) ? res.errorProfile : [])
      .filter((e: any) => e && (ERROR_CODES as readonly string[]).includes(e.cat))
      .slice(0, 6)
      .map((e: any) => ({ cat: e.cat, ex: (e.examples || []).slice(0, 3).map((x: any) => ({ wrong: String(x?.wrong || ""), right: String(x?.right || "") })) })),
  };
  return out;
}
