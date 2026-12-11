# New Hire Analysis

An internal HR tool for the first 90 days of every new hire. New hires often
leave early, and the warning signs (an unfinished checklist, a bad day-30
check-in, a manager nobody clicks with) get lost in email threads and
spreadsheets. New Hire Analysis keeps all of it in one place, flags risk automatically,
reads the signals HR doesn't have time to read, and — most importantly —
drives the follow-up until it's actually done.

## What it does

- **Overview** — the HR team's daily scan: active hires vs. on-track vs.
  at risk, average check-in
  scores, task completion rate, check-ins that are due or missed, and
  **cross-hire patterns** ("3 of Robert Hale's last hires were flagged" —
  a manager problem, not a hire problem).
- **Hires** — add, edit and remove hires. Adding a hire automatically
  creates the default onboarding checklist (9 tasks) and the three
  scheduled check-ins. Marking someone as *Left the company* requires the
  departure date and reason, which feeds the impact report.
- **Employee page** — per-hire view with tasks, 30/60/90 check-ins, profile
  editing, and a risk banner explaining exactly *why* they are flagged.
- **Automatic at-risk flag** — recomputed on every page load:
  1. the newest completed check-in scored **2 or below** on any question,
  2. **2 or more overdue** tasks, or
  3. the check-in **comment reads negative while the scores look fine**
     (the "fine, I guess" signal — detected by the AI comment analysis).

## The AI layer (works with or without an API key)

Every AI feature has two implementations with the same output: an **LLM
version** (used when a key is configured) and a **built-in heuristic
version** (transparent, auditable, zero-cost, used otherwise). Set
`AI_PROVIDER` in `.env` to upgrade; nothing else changes.

1. **Comment analysis** — every check-in comment is analyzed for sentiment,
   themes (manager / teammates / environment / workload / clarity / growth)
   and *contradiction with the scores*. The result is stored on the
   check-in, shown as chips in the UI, and feeds the risk flag.
2. **Risk summary** — one click on the employee page produces a simple
   risk level (Low / Medium / High — no scores shown to HR), a
   plain-language narrative, concrete concerns
   and positives, and **recommended follow-up actions** (title, owner, due
   date). The scoring model is deterministic; the LLM (when enabled)
   refines the wording.
 3. **Action plan with follow-through** — recommended actions (or HR's own)
    become tracked action items with owners and due dates. The plan shows
    progress ("2 of 4 done · 1 overdue") and completing actions lowers the
    flight risk. The at-risk flag only clears when the newest signals are
    healthy — acting on the warning is part of the system, not an afterthought.

## Insights

The **Insights** page answers the questions leadership will actually ask:

- **90-day retention** — of every hire whose first 90 days are decided
  (they reached day 90, or left before it), how many were still here?
- **Does following up actually help?** It compares flagged hires that
  received a completed follow-up against flagged hires that didn't (the
  natural comparison group) and counts how many **stayed vs left** in each
  group, plus whether they **recovered**. Recovery is strict: the first
  check-in after the warning sign (e.g. the day-60 feedback after a day-30
  intervention) must improve past the low point — all scores ≥ 3 *and* a
  higher average than at the warning — and the hire must not have left
  before day 90. Someone who left after finishing the program is not
  counted as an onboarding failure. A hire can also *self-recover* without
  any follow-up, which is the honest counterfactual.
- **Score movement** — average check-in scores before the intervention vs. at
  the next checkpoint, per dimension (manager support, teammates, environment).
- **Why people left** — when a hire is marked as *Left the company*, HR
  records the departure date and a reason (manager, work culture, team fit,
  pay, or personal). The Impact page charts these reasons as bars so the
  longest bar points at what to fix first.

The verdict banner stays honest about small samples ("directional until you
have 10+ completed outcomes") and the per-hire breakdown shows the full
trajectory (D30: 2.0 → D60: 4.0) behind every number.

## The check-in questions

Every 30/60/90 check-in asks the new hire to score, 1–5:

1. *My manager supports me well*
2. *My teammates are friendly and helpful*
3. *The work environment is good*

Scores of 1–2 are treated as warning signs, because those map to the three
most common reasons new hires leave: a weak manager, an unwelcoming team,
or a poor work environment.

## Tech stack

- Next.js 16 (App Router, React Server Components, Tailwind CSS 4)
- Prisma 6 + PostgreSQL (running in Docker)
- Route handlers under `/api` for all mutations
- AI layer in `lib/ai/` — provider-agnostic (OpenAI / Anthropic / none)

## Getting started

### Option A — everything in Docker

```bash
docker compose up -d --build
```

Starts both the Postgres database and the app (multi-stage build). The app
applies the schema on boot and seeds the demo data if the database is empty.
Then open http://localhost:3003.

### Option B — local dev (hot reload)

1. **Start the database**

   ```bash
   docker compose up -d
   ```

2. **Install dependencies and set up the database** (one time)

   ```bash
   npm install
   npx prisma migrate deploy
   npx prisma db seed   # loads demo data (including pre-generated risk summaries)
   ```

3. **Run the app**

   ```bash
   npm run dev
   ```

   Then open http://localhost:3000

The database runs on port **5434** (configured in `docker-compose.yml` and
`.env`), so it won't clash with any other local Postgres. The containerized
app serves on port **3003** so it won't clash with a local dev server.

### Schema changes (migrations)

The schema is versioned in `prisma/migrations/`. After editing
`prisma/schema.prisma`, create a migration and apply it:

```bash
npx prisma migrate dev --name describe_the_change
```

Both Docker and `migrate deploy` apply committed migrations — never edit
applied migration files.

### Enabling the LLM (optional)

Copy `.env.example` guidance into `.env`:

```
AI_PROVIDER=openai          # or "anthropic"
OPENAI_API_KEY=sk-...       # or ANTHROPIC_API_KEY
AI_MODEL=gpt-4o-mini        # optional override
```

Without a key, `AI_PROVIDER=none` keeps everything running on the built-in
analysis — the app is fully functional and honest about which engine
produced each output.

## Project layout

```
prisma/schema.prisma      NewHire, Task, CheckIn (+AI fields), HireBriefing, ActionItem
prisma/seed.ts            Demo data (on-track and at-risk hires, actions)
lib/db.ts                 Prisma client singleton
lib/onboarding.ts         Default checklist, check-in schedule, questions
lib/risk.ts               Automatic at-risk logic (pure, deterministic)
lib/outcome.ts            Outcome classification for the impact report (recovered / self-recovered / not-improved / left / ...)
lib/labels.ts             Human-readable labels (departure reasons)
lib/ai/provider.ts        LLM client with graceful no-key fallback
lib/ai/sentiment.ts       Built-in comment analyzer (lexicon + negation + themes)
lib/ai/analysis.ts        Comment analysis entry point (LLM → heuristic)
lib/ai/briefing.ts        Risk-level scoring (internal 0-100 → Low/Medium/High), narrative, actions
lib/ai/patterns.ts        Cross-hire manager/department pattern detection
lib/ai/server.ts          DB glue (analysis backfill, shape conversions)
app/page.tsx              Overview (stats, patterns, at-risk, due check-ins — the daily scan)
app/hires/page.tsx        Hires list + add form
app/hires/[id]/page.tsx   Employee page (briefing, tasks, check-ins, actions)
app/impact/page.tsx       Insights (retention impact analysis)
app/api/                  Route handlers (hires, tasks, check-ins, briefings, actions)
components/               Client components (forms, task list, AI cards)
```

## Tuning

- Risk thresholds: `LOW_SCORE_THRESHOLD` and `OVERDUE_TASK_THRESHOLD` in
  `lib/risk.ts`
- Risk-level weights: `scoreRisk()` in `lib/ai/briefing.ts` (the numeric
  model stays internal; HR only sees Low / Medium / High). Manager signals
  deliberately weigh more than teammates/environment — a weak manager
  relationship is the strongest early-exit predictor, which the departure
  reasons in the leadership report confirm.
- Sentiment/theme lexicons: `lib/ai/sentiment.ts` (kept human-readable so
  HR can audit exactly why a comment was flagged)

## License

MIT — see [LICENSE](LICENSE).
