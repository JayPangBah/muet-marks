# MUET Marks: web app

A web app for MUET teachers. Each teacher signs in with Google and gets a private workspace with:

- **Marks register:** raw marks for Listening, Speaking (Part 1 + Part 2), Reading and Writing (Task 1 + Task 2). It works out the scores /90, the aggregate /360 and the band, with class averages.
- **Classes and students:** add, rename, reorder and remove classes. Paste names to add students, and move, rename or remove them.
- **Writing checker:** upload one student's scanned script (JPG, PNG or PDF, up to 8 pages) or paste the text.
  1. **Read the handwriting:** Claude types it out and lists any words it was unsure of. This does not use the monthly scripts.
  2. **Check the text, then mark it:** the teacher fixes misread words, then Claude marks the text with the agreed MUET conventions (email or informal letter for Task 1).

  A progress list shows each stage while it works. The teacher checks and edits the marks (any change shows the AI's original number), then saves them to the register.
- **Marking queue (half price):** *Mark later* sends a script to Anthropic's batch service, which costs about half as much. Results usually arrive within an hour, and always within 24 hours. The teacher can send a whole class in one sitting and review each result the next day.
- **AI marking quality:** each saved script compares the AI's suggestion with the teacher's final marks. The page shows how often they are within 2 marks (Task 1) or 3 marks (Task 2), whether the AI leans higher or lower, and the biggest differences.
- **Marking examples:** up to 4 scripts the teacher marked, sent (cached) with every new script so Claude matches that teacher's standard. Add them from a saved script ("Use Task 2 as an example") or by pasting.
- **Individual reports:** a one-page PDF for each student or the whole class. It has the bands, the overall feedback (once all four papers are in), the language strengths and targets, and a "Prepared by" signature.
- **Settings and plan:** teacher name, school, target band, paper maxima, the tests and their Writing questions, and AI usage this month.

Plans (free 10 / teacher 60 / school 300 AI-marked scripts a month) are enforced on the server. There is no online payment yet. Change a teacher's plan by hand with `npm run set:plan`.

Still to come: Writing assignments, Listening/Reading answer entry with item analysis, the class error map with mini-lessons, progress reports, and online payment.

---

## 1. Try it on your own computer (about 10 minutes)

You need [Node.js 20 or newer](https://nodejs.org).

```bash
npm install
cp .env.example .env.local
npx auth secret            # writes AUTH_SECRET into .env.local
```

In `.env.local`, set `AUTH_DEMO=1` and `AI_MOCK=1`, then run:

```bash
npm run dev
```

Open http://localhost:3000 and choose **Try the demo**. The demo sign-in only works on your computer, never on a live site. `AI_MOCK=1` returns a sample marking result, so you can test without an API key.

The data is stored in a small built-in database in the `.data` folder. Delete that folder to start again.

To try real marking, put your Anthropic key in `ANTHROPIC_API_KEY` and set `AI_MOCK=0`.

To bring in your Test 1 classes, students, marks and Writing feedback from the claude.ai register, sign in once, stop the server (Ctrl+C), then run:

```bash
npm run import:tracker -- muet-marks-test1-export.json --email <the email you signed in with>
```

The demo account's email is `demo+<your-name-with-dashes>@muetmarks.local`, for example `demo+mr-janius-pangawat@muetmarks.local`. Running the import twice does not create duplicates.

## 2. Put it online

**Live setup (December 2026):** this repository is linked to the Netlify project **muetmarks** (team janius-pangawat). Every push to `main` rebuilds and publishes the site. `netlify.toml` holds the build settings; the keys are set in Netlify under *Project configuration > Environment variables*. Planned address: **muetmarks.mrjaypang.com** (Google redirect URI `https://muetmarks.mrjaypang.com/api/auth/callback/google`). `vercel.json` is only used if the app is ever moved to Vercel.

You will create these accounts yourself, and keep the keys private. Never put a key in a chat, an email or the code.

| What | Where | Cost to start |
|---|---|---|
| Hosting | [Vercel](https://vercel.com) (sign in with GitHub) | Free (Hobby); Pro is US$20/month once you charge money |
| Database | [Neon](https://neon.tech) or [Supabase](https://supabase.com), Postgres, Singapore region | Free tier |
| Google sign-in | [Google Cloud Console](https://console.cloud.google.com) | Free |
| AI marking | [Anthropic Console](https://console.anthropic.com) | Pay per use |

Vercel's Hobby plan is for non-commercial use. Move to Pro before you take payments.

### Steps

1. **Code:** put this folder in a private GitHub repository.
2. **Database:** create a Postgres project in the Singapore region and copy its connection string (the pooled one on Neon; "Transaction pooler" on Supabase). Then, on your computer:
   ```bash
   DATABASE_URL="postgres://..." npm run db:migrate
   ```
3. **Google sign-in:** in Google Cloud Console, go to *APIs & Services* and set up the *OAuth consent screen* (External, with your app name and support email). Then go to *Credentials*, choose *Create OAuth client ID*, and pick **Web application**.
   - Authorised JavaScript origin: `https://YOUR-DOMAIN`
   - Authorised redirect URI: `https://YOUR-DOMAIN/api/auth/callback/google`

   Add `http://localhost:3000` and `http://localhost:3000/api/auth/callback/google` too if you want Google sign-in on your computer.
4. **Vercel:** import the GitHub repository and add these Environment Variables:
   - `DATABASE_URL`: from step 2
   - `AUTH_SECRET`: run `npx auth secret` and copy the value
   - `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`: from step 3
   - `ANTHROPIC_API_KEY`: from the Anthropic Console
   - `ANTHROPIC_MODEL`: `claude-sonnet-5-5` (optional)

   Do **not** set `AUTH_DEMO` or `AI_MOCK` on Vercel.
5. **Deploy.** Then open your site, sign in with Google, and you're in.
6. **Domain (optional):** buy a `.com.my` or `.my` domain and add it in Vercel under *Settings > Domains*. Then update the Google redirect URI to match.
7. **Limits:** in the Anthropic Console, set a monthly spend limit so a mistake can't cost much.
8. **Region:** `vercel.json` already runs the app in Singapore (`sin1`). Keep the database in Singapore too, so every save is a short trip.

## 2b. Keep it reliable once people pay

- **Backups:** turn on point-in-time restore. On Neon it's *Settings > Storage*; on Supabase, the *Point in Time Recovery* add-on. Test a restore once.
- **Uptime alerts:** point a free monitor (UptimeRobot, Better Stack) at `https://YOUR-DOMAIN/api/health`. It returns 200 when the app and database are up, so you get an email or SMS if the site goes down.
- **Error alerts:** in Vercel, open *Observability* and set an alert for 5xx errors, or add Sentry later.
- **Spend:** keep the Anthropic monthly limit, and check the *Usage* page weekly at first.

### Upgrading a teacher by hand

```bash
DATABASE_URL="postgres://..." npm run set:plan -- teacher@example.com teacher
```

Plans are `free`, `teacher` or `school`. Prices and limits live in `src/lib/plans.ts`.

## 3. Costs per script (rough)

One script of two tasks, with scans, uses about 15–25k input tokens and 3–5k output tokens on Sonnet. The marking rules and examples are cached, so repeat calls are cheaper. Reading the handwriting is a separate, smaller call. *Mark later* (batch) costs about half. Check the current prices in the Anthropic Console, and test with 10 real scripts before you fix your prices.

## 4. Before you charge money: a checklist

- [ ] Get written approval for outside work under your terms of service. As a civil servant, check the Peraturan Pegawai Awam (Kelakuan dan Tatatertib) 1993 and ask your PPD or JPN.
- [ ] Register a business with SSM. Payment gateways (Billplz, ToyyibPay, Stripe) need it.
- [ ] Publish a privacy notice under the PDPA 2010: what you store (student names, marks, scanned scripts are *not* stored, only the typed text), where it is stored (the database region), and that scripts are sent to Anthropic for marking.
- [ ] Get permission from your school before you use real student data on a live site.
- [ ] Ask a few teachers to pilot it for free and compare its marks with their own.

This is general guidance, not legal advice.

## 5. How it fits together

```
src/app/            pages (landing, login, /app/...) and API routes (/api/...)
src/components/     shared client parts: Store (data + saving), Shell (side menu), ui
src/lib/scoring.ts  MUET bands and aggregate maths (unit-tested)
src/lib/rules.ts    the agreed marking conventions and the prompt sent to Claude
src/lib/scan.ts     turns photos/PDFs into page halves in the browser before upload
src/lib/report.ts   the report slip and its PDF (always one page)
src/lib/marking.ts  the request sent to Claude for one script (live and batch)
src/lib/accuracy.ts AI-vs-teacher agreement (unit-tested)
src/lib/db/         database tables (Drizzle) and connection
drizzle/            database migrations
scripts/            migrate, import from the claude.ai register, set a plan
tests/              unit tests (npm test)
```

**Security:**
- Every API route checks the signed-in user and only reads or writes rows in that user's workspace.
- Marks are checked against the paper maxima.
- AI use is counted per workspace and blocked at the plan limit.
- Scanned pages are sent to Anthropic for marking and are not stored by this app. Only the typed text and the marks are saved.
- Scripts sent with *Mark later* stay with Anthropic's batch service until the results are collected (check Anthropic's current retention terms). Say so in your privacy notice.
- Marks pages load one class at a time, so a school with many classes stays fast.

**Dependencies:** `npm audit --omit=dev` reports no known vulnerabilities in what runs on the site. The test runner and migration tool (dev-only) have advisories that do not affect the live site; update them when fixed releases install cleanly.

**Licences:** the signature font (Great Vibes) is under the SIL Open Font License.
