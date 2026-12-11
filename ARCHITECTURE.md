# Architecture — New Hire Analysis

This document describes the **implemented** system: the problem it solves, who uses it, the primary workflows, what each component is responsible for, how the database models relate, and how information moves from the interface to PostgreSQL and back. Everything here reflects the source code in this repository.

---

## 1. The problem the application addresses

Most companies only find out a new hire is struggling at the exit interview. In the first 90 days — the window where most early turnover happens — the signals that predict a resignation are scattered across check-in notes, incomplete onboarding checklists and private impressions, and nobody aggregates them.

New Hire Analysis turns the first 90 days into a measurable process:

- **Detect early** — every completed 30/60/90-day check-in produces a flight-risk score and a written briefing; the dashboard ranks every active hire by risk.
- **Explain why** — the briefing lists the concrete signals behind the score (low manager score, overdue tasks, missed check-ins, worrying comments, contradictions between scores and comments).
- **Act** — an intervention playbook maps each signal to a suggested next step; HR runs it as a tracked action item and the risk score drops as actions are completed.
- **Verify** — the Impact page shows whether flagged hires who received follow-ups recovered compared to flagged hires who didn't, and surfaces "quiet departures": people who left early despite healthy feedback, clustered by manager.

All data lives in one PostgreSQL database reached exclusively through Prisma — no spreadsheets, no per-manager memory.

## 2. Intended users

| User | What they do in the app |
|---|---|
| **HR admin** | Adds hires (which creates their task list and check-in schedule), records departures, runs the risk briefing, creates and tracks intervention actions, closes out records |
| **Hiring manager** | Opens their hire's profile, ticks checklist items, runs the 30/60/90-day check-in (scores the three questions), sees the playbook for their struggling hires |
| **Leadership** | Reads the Impact page — how many hires finished, how many left, whether follow-ups worked, which managers show quiet-departure patterns |

One login-less deployment; the personas differ by which pages they use, not by accounts.

## 3. Primary user workflows

| # | Workflow | Steps in the UI | API/DB behind it |
|---|---|---|---|
| 1 | **Create a project and assign tasks to it** | Hires page → "Add hire" → form | `POST /api/hires` validates and creates the `NewHire` row **with 9 tasks and 3 check-ins assigned to it in the same create**; extra tasks via profile page → "Add task" (`POST /api/hires/[id]/tasks`) |
| 2 | **Update task progress and retrieve project status** | Profile page → tick a checklist item | `PATCH /api/tasks/[id]` sets `completed`/`completedAt`; the page always shows current status (tasks done, overdue, check-in scores) re-read from PostgreSQL |
| 3 | **Run a check-in** | Profile page → open the 30/60/90-day check-in → score the three questions 1–5 → comment | `PATCH /api/checkins/[id]`; completing it also auto-completes the matching milestone task(s) |
| 4 | **Act on a flagged hire** | Dashboard → flagged hire → playbook card → "Run this play"; briefing card → "Add to action plan" | `POST /api/hires/[id]/actions`, `POST /api/hires/[id]/briefing`; actions tracked in `action_items`, status changes via `PATCH /api/actions/[id]` |
| 5 | **Measure impact** | Leadership opens the Impact page | Server component aggregates all hires' tasks, check-ins and actions through Prisma |

## 4. Responsibilities of the application components

| Component | Responsibility |
|---|---|
| **UI — client components** (`components/*.tsx`) | Forms and interactive widgets (`HireForm`, `TaskList`, `CheckInList`, `AiBriefingCard`, `PlaybookCard`, `ActionPlanCard`, `DeleteHireButton`, `Badges`). They hold no business logic and **never touch the database** — they only `fetch()` API routes and render the JSON responses |
| **UI — server components** (`app/page.tsx`, `app/hires/*`, `app/impact/page.tsx`) | Read paths. They call Prisma directly (server-side) for rendering pages, wrapped in `<Suspense>`; no SQL, no driver code |
| **API routes** (`app/api/**/route.ts`) | The only write path. Validate every input (required fields, email format, score range 1–5, enum values), call Prisma, and return structured responses: `200/201` with the record, `400` with per-field errors, `404` for unknown ids |
| **Prisma ORM** (`prisma/schema.prisma`, `lib/db.ts`) | Single typed client shared by API routes and server components; owns the migration history (`prisma/migrations/`) and the PostgreSQL connection |
| **Domain logic** (`lib/risk.ts`, `lib/playbook.ts`, `lib/automation.ts`, `lib/outcome.ts`, `lib/onboarding.ts`) | Pure functions: risk scoring, signal→play matching, task auto-completion on check-in, outcome assessment, default checklist templates |
| **AI layer** (`lib/ai/*`) | Comment sentiment/theme analysis, briefing generation (`AI_PROVIDER="none"` = deterministic heuristics, `"openai"` = LLM), cross-hire pattern detection including quiet departures |
| **PostgreSQL 16** | Persistence. Runs in its own container; only Prisma connects to it |
| **Docker Compose** | Runs the two containers: `new-hire-analysis-app` (:3003) and `new-hire-analysis-db` (:5434); the entrypoint applies migrations (`prisma migrate deploy`) and seeds an empty database |

## 5. Database models and their relationships

Five models, all owned by `NewHire`. Every child row is deleted with its hire (`onDelete: Cascade`).

```mermaid
erDiagram
    NEW_HIRE ||--o{ TASK : "has (new_hire_id)"
    NEW_HIRE ||--o{ CHECK_IN : "has (new_hire_id)"
    NEW_HIRE ||--o{ ACTION_ITEM : "has (new_hire_id)"
    NEW_HIRE ||--o| HIRE_BRIEFING : "has (new_hire_id, unique)"

    NEW_HIRE {
        string id PK
        string name
        string email UK "unique"
        string role
        string department
        string manager_name
        datetime start_date
        enum status "ACTIVE | COMPLETED | LEFT"
        datetime left_date "nullable"
        enum left_reason "MANAGER | WORK_CULTURE | TEAM | PAY | PERSONAL, nullable"
        boolean high_stake "default false"
        datetime created_at
        datetime updated_at
    }

    TASK {
        string id PK
        string new_hire_id FK
        string title
        string description "nullable"
        datetime due_date
        boolean completed "default false"
        datetime completed_at "nullable"
        boolean auto_completed "default false"
        datetime created_at
    }

    CHECK_IN {
        string id PK
        string new_hire_id FK
        int day_number "30 | 60 | 90, unique per hire"
        datetime scheduled_date
        boolean completed "default false"
        int manager_score "1-5, nullable"
        int team_score "1-5, nullable"
        int environment_score "1-5, nullable"
        string comments "nullable"
        datetime completed_at "nullable"
        json ai_analysis "nullable"
    }

    HIRE_BRIEFING {
        string id PK
        string new_hire_id FK "unique - one per hire"
        int flight_risk "0-100"
        string summary
        json concerns "string array"
        json positives "string array"
        json recommended_actions "string array"
        string source "heuristic | openai"
        datetime created_at
    }

    ACTION_ITEM {
        string id PK
        string new_hire_id FK
        string title
        string detail "nullable"
        string owner "nullable"
        datetime due_date "nullable"
        enum status "OPEN | IN_PROGRESS | DONE | DISMISSED"
        enum source "AI | HR"
        datetime created_at
        datetime completed_at "nullable"
    }
```

Relationship summary:

- `NewHire 1 — n Task` — the onboarding checklist assigned to the hire (workflow 1)
- `NewHire 1 — n CheckIn` — the scheduled 30/60/90-day conversations; `(new_hire_id, day_number)` is unique
- `NewHire 1 — n ActionItem` — intervention follow-ups (AI-suggested or added by HR)
- `NewHire 1 — 0..1 HireBriefing` — the generated risk briefing, regenerated by overwrite

A single `GET /api/hires/[id]` (and every profile-page render) retrieves related data from **all five models** in one query via Prisma `include`.

## 6. How information moves: UI → API → Prisma → PostgreSQL → UI

```mermaid
flowchart LR
    subgraph BROWSER["Browser"]
        UI["Client components<br/>HireForm · TaskList · CheckInList<br/>AiBriefingCard · PlaybookCard · ActionPlanCard"]
    end

    subgraph APP["Next.js app container (new-hire-analysis-app, :3003)"]
        API["API routes (app/api)"]

        subgraph VAL["per request"]
            V["validate input<br/>400 on bad data · 404 on unknown id"]
        end

        SC["Server components<br/>Overview · Hires · Impact · Profile<br/>(read-only, Suspense)"]

        subgraph LIB["domain + AI logic"]
            RISK["risk.ts<br/>scoreRisk / assessRisk"]
            PB["playbook.ts<br/>matchPlays"]
            AUTO["automation.ts<br/>autoCompleteForCheckIn"]
            AI["lib/ai<br/>sentiment · briefing · patterns"]
        end

        DB["lib/db.ts<br/>PrismaClient (single instance)"]
    end

    PG[("PostgreSQL 16<br/>new-hire-analysis-db, :5434<br/>new_hires · tasks · check_ins<br/>hire_briefings · action_items")]

    UI -- "HTTP fetch()<br/>POST /api/hires · PATCH /api/tasks/[id]<br/>PATCH /api/checkins/[id] · POST .../actions<br/>POST .../briefing · DELETE ..." --> API
    API --> V --> DB
    DB -- "typed queries<br/>(create/update/delete/findUnique)" --> PG
    PG -- "rows" --> DB -- "JSON 200/201<br/>or {error, errors} 400/404" --> UI
    V -.-> AUTO
    AUTO -.-> DB
    SC -- "Prisma findMany/findUnique<br/>(reads, include all 5 models)" --> DB
    DB -- "rows" --> SC
    SC -- "rendered HTML" --> UI
    RISK -.-> API
    PB -.-> SC
    AI -.-> API
```

### Write path (example: manager ticks a task)

1. **UI** — `components/TaskList.tsx` checkbox calls `fetch("PATCH /api/tasks/{id}", { completed: true })`.
2. **API route** — `app/api/tasks/[id]/route.ts` validates the body (`completed` must be boolean), then calls `db.task.update(...)`. Unknown id → `404`; bad body → `400 {"error":"Validation failed","errors":{...}}`.
3. **Prisma** — generates and runs the parameterised `UPDATE` against PostgreSQL.
4. **PostgreSQL** — persists the row; Prisma returns the updated record.
5. **Back to UI** — the route returns `200` with the task JSON; the component updates its state. The page's status numbers (tasks completed, overdue) are re-read on the next render from PostgreSQL through Prisma.

### Read path (example: opening a hire's profile)

1. **UI** — navigating to `/hires/{id}` requests the page.
2. **Server component** — `app/hires/[id]/page.tsx` runs on the server and calls `db.newHire.findUnique({ include: { tasks, checkIns, actions, briefing } })` — one query spanning all five models.
3. **Prisma → PostgreSQL** — the query executes; rows come back.
4. **To UI** — the server component renders HTML (risk badge, briefing, playbook, checklist); the interactive widgets inside it (TaskList, CheckInList, briefing card) then use the write path above for any changes.

The same chain applies to the required workflows:

- **Workflow 1** (create project + assign tasks): `HireForm` → `POST /api/hires` → `db.newHire.create` with nested `tasks` and `checkIns` → three tables get rows in one create → JSON response renders the new profile.
- **Workflow 2** (update progress + retrieve status): `TaskList` → `PATCH /api/tasks/[id]` → `db.task.update` → PostgreSQL → status retrieved by `GET /api/hires/[id]` / server-render → displayed.

## 7. API surface (implemented)

| Method & path | Purpose | Success / errors |
|---|---|---|
| `GET /api/hires` | List all hires with related data | `200` / — |
| `POST /api/hires` | Create hire + assign 9 tasks + 3 check-ins | `201` / `400` field errors |
| `GET /api/hires/[id]` | Retrieve one hire (all 5 models) | `200` / `404` |
| `PATCH /api/hires/[id]` | Update hire (role, manager, status/left reason, high-stake) | `200` / `400`, `404` |
| `DELETE /api/hires/[id]` | Delete hire and all child rows (cascade) | `200` / `404` |
| `POST /api/hires/[id]/tasks` | Assign a task to the hire | `201` / `400`, `404` |
| `PATCH /api/tasks/[id]` | Update task progress | `200` / `400`, `404` |
| `DELETE /api/tasks/[id]` | Remove a task | `200` / `404` |
| `PATCH /api/checkins/[id]` | Run a check-in (scores 1–5, comment); triggers task auto-completion | `200` / `400`, `404` |
| `POST /api/hires/[id]/actions` | Create an intervention action | `201` / `400`, `404` |
| `PATCH /api/actions/[id]` | Update action status | `200` / `400`, `404` |
| `DELETE /api/actions/[id]` | Remove an action | `200` / `404` |
| `POST /api/hires/[id]/briefing` | Generate/refresh the risk briefing (upsert) | `200` / `404` |

All database access goes through Prisma; the browser never talks to PostgreSQL directly.
