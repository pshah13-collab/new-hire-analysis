# New Hire Analysis

An internal HR tool that makes the first 90 days of every new hire visible, actionable and measurable.

> New here? Start with **[Running it](#running-it)** — the repo is verified end-to-end from a fresh clone: copy `.env.example` to `.env`, install, migrate, seed, run.

## Why this exists

New employees often leave within their first months and nobody can say why. Even where trackers and checklists exist for every hire, there is no bigger picture: feedback gets collected, but nothing connects the signals, nothing prompts HR to look, and nothing measures whether the follow-up actually helped. The analysis happens — the action doesn't.

New Hire Analysis closes that loop. It is built to be opened **every day**: HR sees at a glance who is at risk and why, records what they do about it, and leadership can see whether the follow-ups are working. The reading is done for you — check-in comments and scores are analyzed automatically and turned into plain-language risk summaries — so HR spends the day acting, not analyzing. The interface is deliberately simple: three pages, no training needed.

## Who it's for

- **HR coordinators / HR business partners** who onboard new hires — the daily scan, check-ins, task tracking and follow-ups.
- **HR leadership** — who need to know whether the onboarding process is actually reducing early exits.

## How it's organized

| Page | What it is |
| --- | --- |
| **Overview** | The daily scan: hires that need attention today, check-ins due now, the at-risk list and patterns across the team. Check it every morning. |
| **Hires** | The roster: add hires, and manage each one's tasks, check-ins, risk summary and action plan. |
| **Impact** | The leadership view: is the follow-up process actually working? |

## How the data is organized

Everything in the database hangs off one person: the **hire**. Adding a hire creates their checklist (**tasks**) and their three **check-ins**; as signals come in, the tool generates a **risk summary** and HR tracks **follow-up actions** against it. Delete a hire and all of it goes with them.

```mermaid
erDiagram
    NEW_HIRE ||--o{ TASK : "gets a checklist<br/>(9 tasks auto-created)"
    NEW_HIRE ||--o{ CHECK_IN : "gets 30/60/90-day<br/>check-ins (3 auto-created)"
    NEW_HIRE ||--o| HIRE_BRIEFING : "gets one risk summary<br/>(regenerated on demand)"
    NEW_HIRE ||--o{ ACTION_ITEM : "gets follow-up actions<br/>(from plays or added by HR)"

    NEW_HIRE {
        string name
        string role
        string manager_name "risk signals cluster here"
        enum status "ACTIVE / COMPLETED / LEFT"
        boolean high_stake "harder-to-fill roles"
    }
    TASK {
        string title
        boolean completed "overdue = risk signal"
    }
    CHECK_IN {
        int day_number "30 / 60 / 90"
        int manager_score "1-5"
        int team_score "1-5"
        int environment_score "1-5"
    }
    HIRE_BRIEFING {
        int flight_risk "0-100"
        string summary "plain-language why"
    }
    ACTION_ITEM {
        string title
        enum status "open to done closes the loop"
    }
```

A full field-level entity relationship diagram is in [ARCHITECTURE.md](ARCHITECTURE.md#5-database-models-and-their-relationships).

## How the risk analysis works

The plain-language risk summaries are **not machine learning and require no API keys**. They are produced by a built-in, deterministic engine:

1. **Rule-based scoring** — concrete signals from the hire's own records (low manager/teammate/environment scores, overdue tasks, missed check-ins, high-stake role) are weighted into a 0–100 flight-risk score.
2. **Keyword sentiment analysis** — check-in comments are scanned against a sentiment/theme lexicon (e.g. absent manager, no feedback, blocked work), including contradictions between a score and its comment.
3. **Template compilation** — the summary, concerns, positives and recommended actions are assembled from those findings. Every statement traces back to a stored fact.

An optional LLM upgrade exists in the code (`AI_PROVIDER="openai"` or `"anthropic"` plus an API key) that rewrites briefings with a language model; if no key is set or the call fails, everything falls back to the built-in engine. Each briefing records its source, and the UI labels it accordingly ("Built-in analysis" vs "LLM").

## The five workflows

### 1. Onboard a new hire

**Why it's here:** adding a hire creates their checklist and their 30/60/90 day check-ins automatically, so nothing depends on someone's memory or a template folder.

1. Open the **Hires** tab and click **Add hire**.
2. Fill in full name, work email, role, department, manager and start date.
3. Click **Add new hire** — the default onboarding checklist and the day-30/60/90 check-ins are created instantly, and you land on their profile.

### 2. Track onboarding tasks

**Why it's here:** tasks that quietly go overdue are one of the earliest signs that a hire is stuck, blocked or disengaged — long before anyone says so out loud.

1. Open a hire from the **Hires** tab.
2. Tick each task as it's finished — the progress counter ("3 of 10 done") updates live. Tasks the tool can verify (the 30/60/90 goals conversations) **complete themselves automatically** when the matching check-in is done, marked with an **auto** tag — HR only ever handles what needs a human.
3. Add anything hire-specific with **+ Add task** (title, optional notes, due date).
4. Overdue tasks turn red and feed the risk signals on the Overview page — treat them as signals, not just reminders.

### 3. Run a check-in

**Why it's here:** the day-30/60/90 conversations are the main instrument for catching problems early. Their scores and honest comments are what every other signal in the tool is built on.

1. Open a hire — check-ins that are due (or overdue) are listed with their dates.
2. Click **Record check-in** and score three things from the conversation: manager support, teammates and work environment (1 = strong warning, 5 = great).
3. Write the hire's own words under **Notes from the conversation**, then click **Complete check-in** (or **Save as draft** to finish later).
4. The comment is analyzed automatically — tone and themes feed the risk briefing. No manual tagging.

### 4. Act on risk (suggested plays + action plan)

**Why it's here:** a flag without an action changes nothing. This is the loop that makes the tool worth opening daily.

1. On an at-risk hire's profile, the **Suggested plays** section lists the concrete interventions matched to their signals — e.g. a 1/5 manager score leads to: reset the 1:1 cadence, a skip-level listening conversation, coaching for the manager, and preparing reporting-line options.
2. Click **Run this play** on the ones you choose — each lands in the action plan with an owner and a suggested due date. No generation step needed.
3. Want the full narrative? Click **Generate summary** for the plain-language explanation of what's going wrong (and what's working).
4. Work the plan: move actions from **Open** → **In progress** → **Done**. Completing follow-ups lowers the risk level — the flag clears when the work is done, not when it's forgotten.
5. If the person still leaves, record it (workflow 5) — the Impact page then shows exactly which follow-ups were attempted before each departure.

### 5. Measure impact (record departures + the Impact page)

**Why it's here:** leadership's real question is *"is any of this working?"* — answered with your own hires' data, not a survey or a gut feeling.

1. When someone leaves, open their profile → **Edit profile** → set status to **Left the company**, record the **departure date** and the **reason for leaving**, and save.
2. Open the **Impact** tab.
3. Read the results: the verdict on whether follow-ups are working, the recovery rate for flagged hires that received a completed follow-up, how their scores changed, and why people left.
4. Read **Why people left** (the recorded reasons), browse each hire's trajectory across their check-ins, and check the overall verdict at the top of the page.

---

## Running it

### Option A — Docker (everything included)

```bash
docker compose up -d --build
```

The database and app start together. On first boot the schema is migrated and demo data is seeded (including pre-generated risk summaries). Open **http://localhost:3003** — the app runs on port 3003 so it won't clash with a local dev server.

### Option B — local development (hot reload)

1. Start Postgres:

   ```bash
   docker compose up -d db
   ```

2. **Install dependencies and set up the database** (one time)

   ```bash
   cp .env.example .env   # creates the env file Prisma and the app read
   npm install
   npx prisma migrate deploy
   npx prisma db seed     # loads demo data (including pre-generated risk summaries)
   ```

   `.env` holds the database connection string (`DATABASE_URL`, pointing at
   localhost:5434) and is git-ignored — each machine creates it once. Prisma
   fails with `Missing required environment variable: DATABASE_URL` if it's
   missing. `npm install` also generates the Prisma client (postinstall
   hook); if you ever see `@prisma/client did not initialize yet`, run
   `npx prisma generate`.

3. **Run the app**

   ```bash
   npm run dev
   ```

   Then open http://localhost:3000

The database runs on port **5434** (configured in `docker-compose.yml` and
`.env`), so it won't clash with any other local Postgres.

### Environment variables

The app reads `.env` (git-ignored — create it with `cp .env.example .env`).
Docker sets these itself in `docker-compose.yml`, so Option A needs no
configuration; Option B needs `DATABASE_URL` at minimum.

| Variable | Required | What it is for | Safe example value |
| --- | --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by Prisma (the app, migrations and seed). Point it at the compose database on `localhost:5434`. | `postgresql://hr:hr@localhost:5434/new_hire_analysis?schema=public` |
| `AI_PROVIDER` | No (default `none`) | Which engine writes the briefings: `none` = built-in deterministic analysis, `openai` or `anthropic` = LLM. Missing key or failed call always falls back to built-in. | `none` |
| `OPENAI_API_KEY` | Only if `AI_PROVIDER=openai` | Authenticates briefing generation against the OpenAI API. | `sk-your-key-here` |
| `ANTHROPIC_API_KEY` | Only if `AI_PROVIDER=anthropic` | Authenticates briefing generation against the Anthropic API. | `sk-ant-your-key-here` |
| `AI_MODEL` | No | Overrides the default LLM model for the chosen provider. | `gpt-4o-mini` |

A few more variables (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`,
`NEXT_TELEMETRY_DISABLED`, `NODE_ENV`) exist but are set automatically by
`docker-compose.yml` / the Dockerfile — never put them in `.env`. Never
commit real API keys; `.env` is git-ignored for exactly that reason.

### Schema changes (migrations)

The schema is versioned in `prisma/migrations/`. After editing
`prisma/schema.prisma`, create a migration and apply it:

```bash
npx prisma migrate dev --name describe_the_change
```

Both Docker and `migrate deploy` apply committed migrations — never edit
applied migration files.

## Tech stack

| Layer | Tech |
| --- | --- |
| Application framework | Next.js |
| Programming language | TypeScript |
| User interface | React through Next.js |
| Server-side communication | API endpoints |
| Object-relational mapper | Prisma |
| Database | PostgreSQL |
| Containerization | Docker |
| Version control | Git and GitHub |

## Project layout

```
app/page.tsx              Overview (stats, patterns, at-risk, due check-ins — the daily scan)
app/hires/page.tsx        Hires list + add form
app/hires/[id]/page.tsx   Hire profile (tasks, check-ins, risk summary, action plan)
app/impact/page.tsx       Impact (retention impact analysis)
app/api/                  REST endpoints for hires, tasks, check-ins, actions, briefings
components/               UI: forms, task list, check-in form, action plan, badges
lib/ai/                   Risk model: comment analysis, risk scoring, briefing generation
lib/playbook.ts           Curated interventions matched to each hire's signals
lib/                      Onboarding plan, formatting, shared logic
prisma/                   Schema, migrations, seed data (65 hires with realistic histories)
Dockerfile                Multi-stage build + entrypoint (migrate, seed if empty, start)
docker-compose.yml        App + PostgreSQL, wired together
```

## Documentation

- **[ARCHITECTURE.md](ARCHITECTURE.md)** — the system in depth: the problem, intended users, primary workflows, component responsibilities, a full entity relationship diagram of the database models, and how information moves from the interface through the API and Prisma to PostgreSQL and back.
- **[LICENSE](LICENSE)** — MIT.

## License

MIT — see [LICENSE](LICENSE).
