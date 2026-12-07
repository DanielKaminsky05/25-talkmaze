# TalkMaze

> A tutoring platform that connects students with coaches for live 1-on-1 video lessons — signup, billing, automated matchmaking, scheduling, messaging, lessons, and rewards, end to end.

TalkMaze handles the full lifecycle of a tutoring business: family signup and onboarding,
subscription billing, automated coach↔student matchmaking, scheduling with admin approval,
in-app messaging, lesson delivery over an external video room, progress tracking, and a
gamified rewards system. It's a [Next.js](https://nextjs.org) App Router application backed by
Supabase, with Stripe for billing, LessonSpace for video, and Resend for transactional email.

> For deeper architecture and conventions, read [`CLAUDE.md`](./CLAUDE.md) and the canonical
> docs in [`docs/`](./docs).

![TalkMaze student dashboard](docs/images/student-dashboard.png)

---

## Table of contents

- [Who uses it](#who-uses-it)
- [Highlights](#highlights)
- [Stack](#stack)
- [Architecture](#architecture)
- [Data model](#data-model)
- [Core concepts](#core-concepts)
- [Key domain flows](#key-domain-flows)
- [Getting started](#getting-started)
- [Commands](#commands)
- [Testing](#testing)
- [Screenshots](#screenshots)
- [Documentation](#documentation)

---

## Who uses it

One codebase serves four audiences, gated by a numeric `account.role` in middleware:

| Role | Code | Sees |
|---|---|---|
| **Family** | `1` | A profile switcher between a **parent** profile and one or more **student** profiles, each with its own surfaces (billing & schedules for parents; lessons & rewards for students). |
| **Coach** | `2` | Their assigned students, calendar, reschedule queue, and messages. |
| **Admin** | `3` | Platform operations: students, coaches, courses, assignments, billing plans, and the matchmaking approval queue. |

Family accounts pick an **active profile** (stored in httpOnly cookies) that further gates what
they can reach — e.g. a student without an active subscription is routed to `/payments`.

---

## Highlights

A few of the key surfaces. **See every page in the [full screenshot gallery →](docs/screenshots.md)**

**Student dashboard** — the learner's home: progress across the active course, the current and
next lesson, earned tokens, and the upcoming-session sidebar.

![Student dashboard](docs/images/student-dashboard.png)

**Lessons library** (`/student/lessons`) — a course picker with a lesson grid: unlocked,
in-progress, and locked lessons with token awards.

![Student lessons](docs/images/student-lessons.png)

**Coach → student detail** — the assignable student list plus the selected student's full
dossier: bio, active course and progress, sessions remaining, attendance, and parent.

![Coach student detail](docs/images/coach-student-detail.png)

**Admin → pending bookings** — the operations centerpiece: auto-matchmaking's proposals are
reviewed against a live preview calendar, then approval materializes real sessions (DST-aware).

![Admin pending bookings](docs/images/admin-pending.png)

**Billing checkout** — Stripe Elements card form, with the order summary and contact details
(test mode shown).

![Stripe checkout](docs/images/checkout.png)

**Parent dashboard** — a card per child (grade, subscription status, sessions remaining), the
combined upcoming schedule, and a visual attendance streak.

![Parent dashboard](docs/images/parent-dashboard.png)

> The [full gallery](docs/screenshots.md) covers all four roles end to end — sign in, the
> student / parent / coach / admin surfaces, messaging, scheduling, lessons, rewards, and billing.

---

## Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript (strict)
- **Styling:** Tailwind v4 (CSS-only config) + shadcn/Radix primitives (`cva` + `cn`)
- **Backend:** Supabase (Postgres, Auth, Storage)
- **Billing:** Stripe (subscriptions via `SubscriptionSchedule`)
- **Video:** LessonSpace (external rooms + webhooks)
- **Email:** Resend + React Email
- **Rich text:** Tiptap (StarterKit) with DOMPurify on render
- **Calendars:** FullCalendar (dayGrid / timeGrid / interaction)
- **Validation:** Zod
- **Testing:** Vitest (unit + integration), Playwright (screenshots), MSW
- **Package manager:** npm

---

## Architecture

```
 Browser (role-gated UI, App Router)
        │
        ▼
 src/middleware.ts  — auth refresh · role gate (1/2/3) · active-profile gate · subscription gate
        │
        ▼
 src/app/api/**  — REST handlers grouped by RESOURCE, each a four-stage contract:
        │          requireRole → Zod .strict() → assertOwns* → execute
        ▼
 src/lib/<domain>/server/  — business workflows (auth, payments, scheduling, lessons, …)
        │
        ▼
 src/services/*  — pure SDK/HTTP adapters (Supabase · Stripe · LessonSpace · Resend)
        │
        ▼
 Supabase Postgres (RLS) ·  Stripe ·  LessonSpace ·  Resend
```

**Layering rules (ESLint-enforced):**

- Nothing under `src/**` may import from `src/app/api/**` — route handlers are HTTP endpoints,
  not a shared module. Shared logic lives in `src/lib/<domain>/`.
- Adapters in `src/services/**` are SDK/HTTP only — no DB access, no business logic, no cookie
  writes. Workflows live in `src/lib/<domain>/server/` and call *into* services, never the
  reverse.
- The path alias `@/*` resolves to the repo root, so imports carry the explicit `src/` segment:
  `@/src/lib/...`.

**Project structure:**

```
src/
  app/              Next.js App Router
    (public)/       login, signup, password reset, payments/checkout
    (protected)/
      (families)/   student & parent surfaces + /profiles, /onboarding, /message
      coach/        coach dashboard (students, calendar, reschedule-requests, messaging)
      admin/        admin dashboard (students, coaches, courses, assignments, pending, plans)
    api/            REST handlers, grouped by RESOURCE (never by audience)
  components/        shared UI (ui/ = shadcn primitives, common/ = composite)
  lib/              app-specific domain logic (auth, payments, scheduling, …)
  services/         third-party SDK adapters (supabase, stripe, lessonspace, …) — adapter-only
  utils/            cross-domain helpers
docs/               canonical architecture & contract docs (+ images/, screenshots.md)
tests/              unit + integration tests, screenshot harness
supabase/           config.toml + migrations
```

### Route collocation

Each route segment under `src/app/` may colocate route-private code in underscore-prefixed
folders (not routed by Next): `_components/`, `_hooks/`, `_context/`, `_lib/`, `_types/`, plus
`actions.ts` for route-scoped server actions. `loading.tsx` always renders `<PageSpinner />`.

---

## Data model

24 Postgres tables. `account` (role `1`/`2`/`3`) is the identity root; a family account fans out
into one `parents` row and many `students`, while coaches and admins are their own `account`
rows. Students enrol in `courses` (a linked list of `lessons`), get matched to coaches
(`coach_students`, `booked_slots` → `sessions`), subscribe through `plans`
(`student_subscriptions`, Stripe-backed), message via `conversations`/`messages`, and earn
`badges`/`tokens`. Full narrative in [`docs/data-model.md`](./docs/data-model.md).

```mermaid
erDiagram
  account {
    uuid id PK
    text email
    int role "1=family 2=coach 3=admin"
    text stripe_customer_id
  }
  parents {
    uuid id PK
    uuid account_id FK
    text first_name
    text profile_access_pin
  }
  coaches {
    uuid id PK
    uuid account_id FK
    text first_name
  }
  students {
    uuid id PK
    uuid account_id FK
    uuid active_course_id FK
    text first_name
    bool is_setup_complete
  }
  coach_students {
    uuid coach_id FK
    uuid student_id FK
  }
  courses {
    uuid id PK
    text title
    uuid head_lesson_id FK
    uuid tail_lesson_id FK
  }
  lessons {
    uuid id PK
    uuid course_id FK
    text slug
    uuid prev_lesson
    uuid next_lesson
  }
  course_assignment {
    uuid id PK
    uuid course_id FK
    uuid student_id FK
    int progress
    bool isActive
  }
  lesson_progress {
    uuid id PK
    uuid student_id FK
    uuid lesson_id FK
    int status "0/1/2"
  }
  lesson_summaries {
    uuid id PK
    uuid student_id FK
    uuid lesson_id FK
  }
  lesson_tasks {
    uuid id PK
    uuid lesson_id FK
    uuid student_id FK
  }
  sessions {
    int id PK
    uuid coach_id FK
    uuid student_id FK
    timestamptz start_time
    text reschedule_status
  }
  session_attendance {
    uuid id PK
    int session_id FK
    uuid student_id FK
    uuid coach_id FK
    text status
  }
  booked_slots {
    uuid id PK
    uuid coach_id FK
    uuid student_id FK
    int weekday
    text status "pending/active"
  }
  coach_availabilities {
    uuid id PK
    uuid coach_id FK
    int weekday
  }
  student_availabilities {
    uuid id PK
    uuid student_id FK
    int weekday
  }
  plans {
    uuid id PK
    text name
    int cents
    int classes
    text stripe_price_id
  }
  student_subscriptions {
    uuid id PK
    uuid student_id FK
    uuid account_id FK
    uuid plan_id FK
    uuid pending_plan_id FK
    text status
  }
  conversations {
    uuid id PK
    uuid coach_id FK
    uuid profile_id "student|parent"
    text profile_type
  }
  messages {
    uuid id PK
    uuid conversation_id FK
    uuid sender_id FK
    text body
  }
  badges {
    uuid id PK
    uuid course_id FK
    text title
  }
  student_badges {
    uuid student_id FK
    uuid badge_id FK
    timestamptz awarded_at
  }
  tokens {
    uuid id PK
    uuid lesson_id
    text code
  }
  student_tokens {
    uuid student_id FK
    uuid token_id FK
  }

  account ||--o{ parents : "account_id"
  account ||--o{ coaches : "account_id"
  account ||--o{ students : "account_id"
  account ||--o{ messages : "sender_id"
  account ||--o{ student_subscriptions : "account_id"

  students ||--o{ coach_students : "student_id"
  coaches  ||--o{ coach_students : "coach_id"

  courses  ||--o{ lessons : "course_id"
  lessons  ||--o{ courses : "head_lesson_id"
  lessons  ||--o{ courses : "tail_lesson_id"
  courses  ||--o{ students : "active_course_id"
  courses  ||--o{ course_assignment : "course_id"
  students ||--o{ course_assignment : "student_id"

  lessons  ||--o{ lesson_progress : "lesson_id"
  students ||--o{ lesson_progress : "student_id"
  lessons  ||--o{ lesson_summaries : "lesson_id"
  students ||--o{ lesson_summaries : "student_id"
  lessons  ||--o{ lesson_tasks : "lesson_id"
  students ||--o{ lesson_tasks : "student_id"

  coaches  ||--o{ sessions : "coach_id"
  students ||--o{ sessions : "student_id"
  sessions ||--o{ session_attendance : "session_id"
  students ||--o{ session_attendance : "student_id"
  coaches  ||--o{ session_attendance : "coach_id"
  coaches  ||--o{ booked_slots : "coach_id"
  students ||--o{ booked_slots : "student_id"
  coaches  ||--o{ coach_availabilities : "coach_id"
  students ||--o{ student_availabilities : "student_id"

  plans    ||--o{ student_subscriptions : "plan_id"
  plans    ||--o{ student_subscriptions : "pending_plan_id"
  students ||--o{ student_subscriptions : "student_id"

  coaches       ||--o{ conversations : "coach_id"
  conversations ||--o{ messages : "conversation_id"

  courses  ||--o{ badges : "course_id"
  badges   ||--o{ student_badges : "badge_id"
  students ||--o{ student_badges : "student_id"
  tokens   ||--o{ student_tokens : "token_id"
  students ||--o{ student_tokens : "student_id"
```

---

## Core concepts

### Roles & access control

Auth + RBAC run in `src/middleware.ts` on every request. The `account.role` code gates routes
(`1` family, `2` coach, `3` admin). Family users select an **active profile** (`student` or
`parent`) stored in httpOnly cookies, which further gates access. Webhook routes bypass both
auth layers and verify signatures instead.

### API contract

Every gated route follows a four-stage shape: **`requireRole` → Zod `.strict()` validation →
`assertOwns*` ownership check → execute.** List endpoints return named collections
(`{ students: [...] }`), entity endpoints return `{ student: {...} }`, and errors return
`{ error: string }` with a proper status code. Clients never hard-code `/api/...` strings —
they build URLs from the typed registry in `src/lib/api/routes.ts`. The spec is canonical in
[`docs/api-contract.md`](./docs/api-contract.md), [`docs/api-auth.md`](./docs/api-auth.md), and
[`docs/api-ownership.md`](./docs/api-ownership.md).

### Supabase clients

Three clients in `src/services/supabase/` — pick by context:

- `client.ts` — browser client, use in Client Components.
- `server.ts` — cookie-wired server client, the default on the server (Server Components, Route
  Handlers, Server Actions).
- `service.ts` — service-role client that bypasses RLS; **legitimately used only in webhooks**.

---

## Key domain flows

- **Signup → onboarding → payment → matchmaking** is a deliberate lazy chain: signup creates
  minimal rows; the Stripe customer is created in `/api/checkout`; the LessonSpace room and
  coach assignment happen only after the `invoice.paid` webhook.
- **Matchmaking** (`assignCoachToStudent`) walks the student's weekly availability, steps
  candidate start times in 10-minute increments, round-robins across eligible coaches, and
  reserves a weekly slot as `pending`. Admin approval materializes concrete `sessions` rows and
  activates the slot. DST is handled by re-anchoring wall-clock time per week in the slot's
  timezone.
- **Subscriptions** support upgrade/downgrade via Stripe `SubscriptionSchedule` (a two-phase
  schedule confirmed off-session with a `SetupIntent`), with a 28-day refund window.
- **LessonSpace video** rooms are provisioned on first paid invoice; student and coach get
  distinct participant launch URLs, and session summaries arrive via a signature-correlated
  webhook.

See [`docs/data-model.md`](./docs/data-model.md), [`docs/payments-flow.md`](./docs/payments-flow.md),
[`docs/matchmaking.md`](./docs/matchmaking.md), and
[`docs/lessonspace-runtime-flows.md`](./docs/lessonspace-runtime-flows.md).

---

## Getting started

### Prerequisites

- Node.js 20+ and npm
- [Supabase CLI](https://supabase.com/docs/guides/cli) (type generation + local integration/screenshots)
- Docker (for the local Supabase stack)

### Setup

```bash
npm install
cp .env.example .env.local   # fill in the values below
npm run dev                  # http://localhost:3000
```

### Environment variables

Create `.env.local` with:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Base URL for absolute links / redirects |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase browser (publishable) key |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key — **server/webhooks only**, bypasses RLS |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe publishable key |
| `STRIPE_SECRET_KEY` | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | Signing secret for the Stripe webhook |
| `LESSONSPACE_API_KEY` | LessonSpace API key |
| `LESSONSPACE_WEBHOOK_URL` | Callback URL registered with LessonSpace rooms |
| `RESEND_API_KEY` | Resend transactional email key |

Integration tests and the screenshot harness additionally require a `.env.test` file and a
running local Supabase instance — see [`docs/testing-coverage.md`](./docs/testing-coverage.md).

---

## Commands

```bash
npm run dev               # start dev server (http://localhost:3000)
npm run build             # production build
npm run start             # serve the production build
npm run lint              # eslint (enforces custom layering rules)
npm run gen-types         # regenerate Supabase types -> src/services/supabase/types/database.ts

npm run test:unit         # vitest unit tests (no DB, ~10s)
npm run test:integration  # vitest integration tests (needs `supabase start` + .env.test, ~60s)
npm run test:coverage     # unit tests with v8 coverage
```

CI runs both test suites on every push and PR (`.github/workflows/test.yml`). Unit tests run
unconditionally; integration tests are skipped on draft PRs.

> `gen-types` has the Supabase project ID hard-coded. There is no Prettier — formatting is
> handled by ESLint only.

---

## Testing

- **Unit** (`npm run test:unit`) — no database, fast feedback. Auth helpers, ownership checks,
  the matchmaking algorithm, timezone/DST handling, refund policy.
- **Integration / contract** (`npm run test:integration`) — runs against a local Supabase
  instance; each test uses `beforeEach(resetAll)` and asserts side effects via helpers in
  `tests/helpers/`. Webhook contract tests keep signature verification **real** while mocking
  the Stripe SDK.

Full details, coverage, and the role-gate auth matrix live in
[`docs/testing-coverage.md`](./docs/testing-coverage.md).

---

## Screenshots

The images are captured by a Playwright harness (`scripts/screenshots/`) that seeds a local
Supabase DB, logs in as each role, and screenshots the real pages at the responsive-spec
breakpoints. The full set lives in [`docs/screenshots.md`](docs/screenshots.md).

```bash
supabase start                      # local stack (needs Docker)
npm run screenshots:dev             # dev server against .env.test  (separate terminal)
npm run screenshots:setup           # seed data + save a storageState per role
npm run screenshots:batch -- --routes=<routes.json>
# output: tests/screenshots/output/<role>/<path>/<breakpoint>.png
```

See `scripts/screenshots/capture.ts` for single-route, batch, and programmatic modes and the
five breakpoints (`mobile-sm` → `desktop`).

---

## Documentation

| Doc | Contents |
| --- | --- |
| [`docs/screenshots.md`](./docs/screenshots.md) | Full screenshot gallery, every page by role |
| [`docs/api-contract.md`](./docs/api-contract.md) | Route shape, status codes, error format — the API spec |
| [`docs/api-auth.md`](./docs/api-auth.md) | `requireRole`, role matrix per resource |
| [`docs/api-ownership.md`](./docs/api-ownership.md) | `assertOwns*` helpers, 404-vs-403 rule |
| [`docs/component-architecture.md`](./docs/component-architecture.md) | UI primitives, variant rules, two-tier tokens, shadcn workflow |
| [`docs/data-model.md`](./docs/data-model.md) | Full table inventory and entity graph |
| [`docs/payments-flow.md`](./docs/payments-flow.md) | Stripe checkout → invoice → schedule lifecycle |
| [`docs/matchmaking.md`](./docs/matchmaking.md) | Coach/student matching algorithm |
| [`docs/lessonspace-runtime-flows.md`](./docs/lessonspace-runtime-flows.md) | LessonSpace integration map |
| [`docs/testing-coverage.md`](./docs/testing-coverage.md) | Test coverage, helpers, CI shape |
| [`docs/repo-quality-audit.md`](./docs/repo-quality-audit.md) | Audit findings and tracked tech debt |
