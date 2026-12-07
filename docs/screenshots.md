# TalkMaze — Screenshot Gallery

Every user-facing page, grouped by audience. Captured with the Playwright harness in
`scripts/screenshots/` against a seeded local Supabase (see the [README](../README.md#screenshots)).

> ← Back to the [README](../README.md).

---

## Sign in

| Login | Sign up |
|---|---|
| ![Login](images/login.png) | ![Sign up](images/signup.png) |

---

## Student

**Dashboard** (`/student`) — progress across the active course, current/next lesson, earned
tokens, and the upcoming-session sidebar.

![Student dashboard](images/student-dashboard.png)

**Lessons** (`/student/lessons`) — course picker + lesson grid (unlocked / in-progress / locked).

![Student lessons](images/student-lessons.png)

**Lesson detail** (`/student/lessons/[slug]`) — embedded LessonSpace video room, task cards, progress.

![Student lesson detail](images/lesson-detail.png)

**Rewards** (`/student/reward`) — mystery tokens + course-completion badges.

![Student rewards](images/student-reward.png)

| Messages (`/message`) | Profile (`/student/profile`) |
|---|---|
| ![Messaging](images/messaging.png) | ![Student profile](images/student-profile.png) |

---

## Parent

**Dashboard** (`/parent`) — a card per child, combined upcoming schedule, attendance streak.

![Parent dashboard](images/parent-dashboard.png)

| Schedule (`/parent/schedule`) | Lessons (`/parent/lessons`) |
|---|---|
| ![Parent schedule](images/parent-schedule.png) | ![Parent lessons](images/parent-lessons.png) |
| **Profile selector (`/profiles`)** | **Parent profile (`/parent/profile`)** |
| ![Profiles](images/profiles.png) | ![Parent profile](images/parent-profile.png) |

---

## Billing

| Plans (`/payments`) | Checkout (`/payments/checkout`) |
|---|---|
| ![Billing plans](images/payments.png) | ![Stripe checkout](images/checkout.png) |

---

## Coach

**Student detail** (`/coach` → `/coach/students/[id]`) — assignable student list + the selected
student's full detail (bio, active course, progress, sessions remaining, attendance, parent).

![Coach student detail](images/coach-student-detail.png)

| Per-student lessons | Per-student attendance |
|---|---|
| ![Coach student lessons](images/coach-student-lessons.png) | ![Coach student attendance](images/coach-student-attendance.png) |

| Calendar (`/coach/calendar`) | Messages (`/coach/message`) | Reschedule requests |
|---|---|---|
| ![Coach calendar](images/coach-calendar.png) | ![Coach messages](images/coach-messages.png) | ![Coach reschedule](images/coach-reschedule.png) |

---

## Admin

**Pending bookings** (`/admin/pending`) — review matchmaking proposals against a preview
calendar, then approve to materialize real sessions.

![Admin pending bookings](images/admin-pending.png)

| Students (`/admin/students`) | Coaches (`/admin/coaches`) |
|---|---|
| ![Admin students](images/admin-students.png) | ![Admin coaches](images/admin-coaches.png) |
| **Courses (`/admin/courses`)** | **Assignments (`/admin/assignments`)** |
| ![Admin courses](images/admin-courses.png) | ![Admin assignments](images/admin-assignments.png) |
| **Payment plans (`/admin/payment-plans`)** | |
| ![Admin payment plans](images/admin-payment-plans.png) | |
