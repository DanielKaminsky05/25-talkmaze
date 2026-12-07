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
- [Feature gallery](#feature-gallery)
  - [Sign in](#sign-in)
  - [Student](#student)
  - [Parent](#parent)
  - [Billing](#billing)
  - [Coach](#coach)
  - [Admin](#admin)
- [Stack](#stack)
- [Architecture](#architecture)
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

## Feature gallery

### Sign in

A family signs up or logs in; auth is handled by Supabase and gated in middleware.

| Login | Sign up |
|---|---|
| ![Login](docs/images/login.png) | ![Sign up](docs/images/signup.png) |

### Student

The learner's surfaces — a dashboard with the current lesson and upcoming schedule, a
course-by-course lessons library, a lesson detail page (video room + tasks + feedback), a
rewards gallery, profile, and messaging with their coach.

**Dashboard** (`/student`) — progress across the active course, the current/next lesson, earned
tokens, and the upcoming-session sidebar.

![Student dashboard](docs/images/student-dashboard.png)

**Lessons** (`/student/lessons`) — a course picker with a lesson grid: unlocked, in-progress,
and locked lessons with token awards.

![Student lessons library](docs/images/student-lessons.png)

**Lesson detail** (`/student/lessons/[slug]`) — the embedded LessonSpace video room, pre/post
lesson task cards, and progress.

![Student lesson detail](docs/images/lesson-detail.png)

**Rewards** (`/student/reward`) — mystery tokens and course-completion badges, unlocked vs locked.

![Student rewards](docs/images/student-reward.png)

**Messaging & profile**

| Messages (`/message`) | Profile (`/student/profile`) |
|---|---|
| ![Messaging](docs/images/messaging.png) | ![Student profile](docs/images/student-profile.png) |

### Parent

The parent manages the family: children, schedules, billing, and their own profile.

**Dashboard** (`/parent`) — a card per child (grade, subscription status, sessions remaining),
the combined upcoming schedule, and a visual attendance streak.

![Parent dashboard](docs/images/parent-dashboard.png)

**Schedule, lessons, profiles & profile**

| Schedule (`/parent/schedule`) | Lessons (`/parent/lessons`) |
|---|---|
| ![Parent schedule](docs/images/parent-schedule.png) | ![Parent lessons](docs/images/parent-lessons.png) |
| **Profile selector (`/profiles`)** | **Parent profile (`/parent/profile`)** |
| ![Profiles](docs/images/profiles.png) | ![Parent profile](docs/images/parent-profile.png) |

### Billing

Stripe-backed subscriptions. Families pick a plan and pay through Stripe Elements; the
subscription, LessonSpace room, and coach assignment are provisioned after `invoice.paid`.

**Plans** (`/payments`) — plan selection / renewal, read from the `plans` table.

![Billing plans](docs/images/payments.png)

**Checkout** (`/payments/checkout`) — the Stripe Elements card form (test mode shown).

![Stripe checkout](docs/images/checkout.png)

### Coach

**Students** (`/coach` → `/coach/students`) — a split view: assignable students on the left
(search + pagination), the selected student's full detail on the right (bio, active course,
progress, sessions remaining, attendance, parent).

![Coach student detail](docs/images/coach-student-detail.png)

**Per-student lessons & attendance**

| Lessons (`/coach/students/[id]/lessons`) | Attendance (`/coach/students/[id]/attendance`) |
|---|---|
| ![Coach student lessons](docs/images/coach-student-lessons.png) | ![Coach student attendance](docs/images/coach-student-attendance.png) |

**Calendar, messages & reschedule queue**

| Calendar (`/coach/calendar`) | Messages (`/coach/message`) | Reschedule requests |
|---|---|---|
| ![Coach calendar](docs/images/coach-calendar.png) | ![Coach messages](docs/images/coach-messages.png) | ![Coach reschedule requests](docs/images/coach-reschedule.png) |

### Admin

Platform operations. The signature screen is **Pending bookings**, where auto-matchmaking's
proposals are reviewed against a preview calendar before approval materializes real sessions.

**Pending bookings** (`/admin/pending`)

![Admin pending bookings](docs/images/admin-pending.png)

**Students, coaches, courses, assignments & plans**

| Students (`/admin/students`) | Coaches (`/admin/coaches`) |
|---|---|
| ![Admin students](docs/images/admin-students.png) | ![Admin coaches](docs/images/admin-coaches.png) |
| **Courses (`/admin/courses`)** | **Assignments (`/admin/assignments`)** |
| ![Admin courses](docs/images/admin-courses.png) | ![Admin assignments](docs/images/admin-assignments.png) |
| **Payment plans (`/admin/payment-plans`)** | |
| ![Admin payment plans](docs/images/admin-payment-plans.png) | |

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
docs/               canonical architecture & contract docs (+ images/)
tests/              unit + integration tests, screenshot harness
supabase/           config.toml + migrations
```

### Route collocation

Each route segment under `src/app/` may colocate route-private code in underscore-prefixed
folders (not routed by Next): `_components/`, `_hooks/`, `_context/`, `_lib/`, `_types/`, plus
`actions.ts` for route-scoped server actions. `loading.tsx` always renders `<PageSpinner />`.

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

The images above are captured by a Playwright harness (`scripts/screenshots/`) that seeds a
local Supabase DB, logs in as each role, and screenshots the real pages at the responsive-spec
breakpoints.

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
