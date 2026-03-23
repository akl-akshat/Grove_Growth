<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-black?style=for-the-badge&logo=next.js" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" />
  <img src="https://img.shields.io/badge/React_Query-5-FF4154?style=for-the-badge&logo=reactquery&logoColor=white" />
  <img src="https://img.shields.io/badge/Tests-191_Passing-22C55E?style=for-the-badge" />
</p>

# ⚡ Grove Growth — Gamified Campus Ambassador Platform

A **production-grade, full-stack platform** that transforms campus ambassador programs into a gamified, data-driven engagement system. Students complete brand tasks to earn points, climb leaderboards, and redeem rewards — while admins manage campaigns, review submissions, and track performance through a dedicated workspace.

> **This is not a CRUD app.** It is a full vertical slice of a real SaaS product — with atomic database operations, concurrency-safe enrollment, optimistic UI with rollback, comprehensive error normalization, and 191 automated test cases covering failure recovery, race conditions, and authorization.

---

## 🚀 Project Overview

### The Problem

Campus ambassador programs are typically managed through spreadsheets, Google Forms, and WhatsApp groups. This creates:

- **No accountability** — tasks are assigned but never tracked
- **No motivation** — students have no incentive to complete work on time
- **No visibility** — brands can't see real-time performance metrics
- **Manual overhead** — admins waste hours reviewing submissions manually

### The Solution

Grove Growth replaces the entire workflow with a single platform:

```
Student enrolls in task → Submits proof (file/URL/form) → Admin reviews → Points awarded → Leaderboard updates → Rewards unlocked
```

Every step is tracked, every mutation is atomic, and every edge case is handled — from duplicate enrollments to concurrent capacity limits to late submissions.

---

## ✨ Features

### Student Portal

| Feature | Description |
|---------|-------------|
| **Campaign Browser** | Browse active campaigns with search, filtering, and capacity indicators |
| **Task Enrollment** | One-click enrollment with real-time capacity tracking and duplicate prevention |
| **Proof Submission** | Submit via file upload (Supabase Storage), public URL, or structured form |
| **Dashboard** | Personal stats: points, level, rank, streak, active tasks |
| **Leaderboard** | Live rankings with current-user highlighting and period filtering |
| **Rewards** | Redeem accumulated points for vouchers and merchandise |
| **Community** | Social feed with posts and engagement analytics |
| **Notifications** | In-app notifications for approvals, rejections, and badge awards |
| **Profile** | Account management with verification status and college affiliation |

### Admin Workspace

| Feature | Description |
|---------|-------------|
| **Analytics Dashboard** | Real-time metrics: pending submissions, active campaigns, total XP, student count |
| **Submission Review** | Approve/reject with feedback notes; points auto-awarded on approval |
| **Campaign Management** | Create, edit, and archive campaigns with status lifecycle (DRAFT → ACTIVE → ENDED) |
| **Task Builder** | Create tasks with configurable submission type, points, capacity, and deadline |
| **College Management** | Manage registered colleges and student affiliations |
| **System Monitoring** | Health checks and operational oversight |

---

## 🧱 Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        FRONTEND (Next.js 15)                      │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────────────┐ │
│  │ App Router│  │ Zustand  │  │  React   │  │  Route Guards    │ │
│  │  (Pages)  │  │ (Auth)   │  │  Query   │  │  (RBAC)          │ │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────────┬─────────┘ │
│       │              │             │                  │           │
│       └──────────────┴─────────────┴──────────────────┘           │
│                           │                                       │
│               ┌───────────┴───────────┐                          │
│               │  API Layer (lib/api)  │                          │
│               │  + Error Normalization│                          │
│               │  + Query Key Factory  │                          │
│               └───────────┬───────────┘                          │
└───────────────────────────┼──────────────────────────────────────┘
                            │ HTTPS
┌───────────────────────────┼──────────────────────────────────────┐
│                     SUPABASE PLATFORM                             │
│  ┌─────────┐  ┌───────────┴──────────┐  ┌───────────────────┐   │
│  │  Auth   │  │   Edge Functions     │  │  Storage (S3)     │   │
│  │ (JWT)   │  │  • enroll-in-task    │  │  • submissions/   │   │
│  │         │  │  • submit-task       │  │  • avatars/       │   │
│  │         │  │  • review-submission │  │                   │   │
│  │         │  │  • redeem-reward     │  │                   │   │
│  │         │  │  • daily-checkin     │  └───────────────────┘   │
│  │         │  │  • spin-wheel        │                          │
│  └─────────┘  └───────────┬──────────┘                          │
│                           │                                      │
│  ┌────────────────────────┴─────────────────────────────────┐   │
│  │              PostgreSQL 15 + Row Level Security           │   │
│  │  ┌────────┐ ┌──────┐ ┌────────────┐ ┌──────────────┐    │   │
│  │  │college │→│users │→│ enrollment │→│ submission   │    │   │
│  │  └────────┘ └──┬───┘ └─────┬──────┘ └──────┬───────┘    │   │
│  │                │           │                │             │   │
│  │           ┌────┴───┐  ┌───┴────┐   ┌───────┴────────┐   │   │
│  │           │campaign│→ │  task  │   │ points_tx      │   │   │
│  │           └────────┘  └────────┘   │ badge_award    │   │   │
│  │                                    │ notification   │   │   │
│  │                                    │ reward_redemp. │   │   │
│  │                                    └────────────────┘   │   │
│  └──────────────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────────────┘
```

### Why This Architecture

- **Next.js App Router** — Server components reduce bundle size; layout nesting provides clean route-level code splitting between student and admin portals
- **Supabase over custom backend** — Provides auth, storage, edge functions, and Postgres with RLS in a single managed service, eliminating the need for a separate API server
- **Edge Functions for mutations** — All state-changing operations (enroll, submit, review) run as atomic server-side functions with `SELECT...FOR UPDATE` locking, preventing race conditions that client-side calls cannot handle
- **React Query as data layer** — Provides caching, deduplication, background refetching, and optimistic updates without a hand-rolled state management layer
- **Zustand for auth only** — Session state is global and synchronous; React Query handles everything else

---

## ⚙️ Tech Stack

| Technology | Version | Purpose | Why This Choice |
|-----------|---------|---------|-----------------|
| **Next.js** | 15 | Framework | App Router enables server components, streaming, and route-level layouts. No separate routing library needed. |
| **TypeScript** | 5 | Type safety | Strict mode catches schema mismatches at compile time. DB types flow from Supabase → API layer → components. |
| **Supabase** | 2.99 | Backend | Postgres + Auth + Storage + Edge Functions in one platform. RLS policies enforce security at the database level. |
| **React Query** | 5 | Data fetching | Eliminates duplicate API calls, provides stale-while-revalidate caching, and enables optimistic mutations with rollback. |
| **Zustand** | 5 | Auth state | Lightweight (1KB), synchronous access to auth state for route guards. No context provider nesting. |
| **Zod** | 4 | Validation | Runtime validation of API responses and form inputs. Catches malformed data before it reaches the UI. |
| **Tailwind CSS** | 4 | Styling | Utility-first CSS with custom design tokens. Dark theme with neon accent system (`#ccff00`). |
| **React Hook Form** | 7 | Forms | Uncontrolled inputs for performance. Integration with Zod for schema-based validation. |
| **Jest** | 30 | Testing | 191 test cases across 9 suites. Simulated DB layer for concurrency and integration testing. |

---

## 🔥 Key Engineering Decisions

### 1. Query Key Factory (`lib/queryKeys.ts`)

Every React Query call uses a centralized key factory. This prevents cache inconsistencies from typos or divergent key shapes across components.

```typescript
export const queryKeys = {
  tasks: (filters) => ["tasks", filters?.campaign_id ?? "all", filters?.status ?? "all"] as const,
  enrollmentForTask: (taskId) => ["enrollment", taskId] as const,
  leaderboard: (period, limit) => ["leaderboard", period, limit] as const,
  // ... 15+ key generators
};
```

**Why:** When a submission is approved, we invalidate `queryKeys._leaderboardPrefix`, `queryKeys.userStats(userId)`, and `queryKeys.pendingSubmissions` in a single mutation's `onSuccess`. Without a factory, this cross-cutting invalidation would be fragile and error-prone.

### 2. Optimistic Updates with Rollback

Enrollment mutations use optimistic updates — the UI shows "ENROLLED" immediately, then rolls back if the server rejects:

```typescript
onMutate: async () => {
  await queryClient.cancelQueries({ queryKey });
  const snapshot = queryClient.getQueryData(queryKey);
  queryClient.setQueryData(queryKey, optimisticData);
  return { snapshot };
},
onError: (_err, _vars, context) => {
  queryClient.setQueryData(queryKey, context?.snapshot); // rollback
},
```

**Why:** Network latency is 200-500ms. Without optimistic updates, the user sees a spinner and the UI feels sluggish. With rollback, we get instant feedback without risking inconsistent state.

### 3. Error Normalization (`lib/errors.ts`)

All errors — Supabase `PostgrestError`, standard `Error`, raw strings, and `null` — pass through `normalizeError()` before reaching the UI:

```typescript
export function normalizeError(err: unknown): AppError {
  // Handles PostgrestError, Error, string, and unknown shapes
}

export async function trySafe<T>(fn: () => Promise<T>): Promise<[T, null] | [null, AppError]> {
  // Go-style error handling for async operations
}
```

**Why:** Supabase returns different error shapes for auth errors vs. database errors vs. storage errors. Without normalization, every component would need its own error parsing logic.

### 4. Atomic Edge Functions

All state-changing operations run as Supabase Edge Functions with transactional guarantees:

- `enroll-in-task` — Checks capacity with `SELECT...FOR UPDATE`, prevents race conditions
- `review-submission` — Awards points and updates enrollment status atomically
- `redeem-reward` — Deducts points and creates redemption record in one transaction
- `submit-task` — Validates enrollment status before accepting submission

**Why:** Client-side Supabase calls can't run transactions. Two users enrolling simultaneously in a capacity-1 task would both succeed without server-side locking.

### 5. Role-Based Route Guards

A composable `RouteGuard` component wraps every protected page:

```tsx
<RouteGuard requiredRole="ADMIN">
  <AdminDashboard />
</RouteGuard>
```

The auth store fetches the role from the database (not JWT metadata) on initialization, ensuring the guard reflects the current DB state even after role changes.

---

## 🧪 Testing & QA

**191 test cases across 9 suites — all passing.**

```
Test Suites: 9 passed, 9 total
Tests:       191 passed, 191 total
Time:        2.289s
```

### Test Categories

| Suite | Tests | What It Validates |
|-------|------:|-------------------|
| `enrollment.test.ts` | 15 | Capacity limits, duplicate prevention, CTA state derivation, optimistic rollback |
| `submission.test.ts` | 19 | FILE/URL/FORM validation, deadline enforcement, payload construction |
| `review.test.ts` | 14 | Points calculation, eligibility checks, button states, cache invalidation |
| `data-validation.test.ts` | 42 | Leaderboard aggregation, capacity math, uniqueness constraints, enum validation |
| `failure-recovery.test.ts` | 25 | API failure rollback, `normalizeError` edge cases, `trySafe` wrapper, upload failures |
| `concurrency.test.ts` | 9 | Enrollment race conditions (mutex-based SimulatedDB), review atomicity |
| `authorization.test.ts` | 24 | Route ACL for 10 routes, role-based actions, JWT authentication guards |
| `integration.test.ts` | 14 | 8 complete end-to-end flows via `FullStackSimulator` |
| `ui-states.test.ts` | 29 | 6 CTA variants, submission badges, deadline urgency, capacity bars, empty states |

### Race Condition Discovery

During concurrency testing, we discovered that application-layer uniqueness checks fail under concurrent requests — both parallel enrollment calls pass the `exists` check before either inserts. The database-level `UNIQUE(user_id, task_id)` constraint is the actual safety net. This finding is documented in the test suite and validated by the `SimulatedDB` mutex implementation.

---

## 🗄️ Database Schema & Seeding

### Schema Design

8 migration files, applied in order:

| Migration | Purpose |
|-----------|---------|
| `001_schema.sql` | 12 tables, 9 enum types, indexes, constraints |
| `002_rls_policies.sql` | Row Level Security policies for every table |
| `003_auth_design.sql` | Auth trigger (`handle_new_user`), role enforcement |
| `004_storage.sql` | Storage buckets and access policies |
| `005_atomic_operations.sql` | Edge function SQL: enrollment, review, redemption |
| `006_gamification.sql` | Leveling system, badges, streaks, spin wheel |
| `007_notifications.sql` | Notification triggers and delivery system |
| `008_integration.sql` | Cross-cutting views, aggregations, admin analytics |

### Entity Relationships

```mermaid
erDiagram
    college ||--o{ users : "has students"
    users ||--o{ enrollment : "enrolls in"
    users ||--o{ submission : "submits"
    users ||--o{ points_transaction : "earns"
    campaign ||--o{ task : "contains"
    task ||--o{ enrollment : "has"
    task ||--o{ submission : "receives"
    submission ||--o| points_transaction : "generates"
```

### Seed Data (`supabase/seed.sql`)

The seed script populates **realistic, relationally consistent** demo data:

| Entity | Count | Details |
|--------|------:|---------|
| Colleges | 5 | IIT Delhi, BITS Pilani, IIIT Hyderabad, NIT Trichy, DTU |
| Users | 17 | 1 admin + 16 students across 5 colleges |
| Campaigns | 4 | 2 ACTIVE, 1 DRAFT, 1 ENDED |
| Tasks | 15 | Mix of FILE / URL / FORM submission types |
| Enrollments | 35 | Distributed across students and tasks |
| Submissions | 21 | 11 APPROVED, 5 REJECTED, 5 PENDING |
| Points Transactions | 30+ | Task rewards, daily check-ins, badge bonuses |

### Expected Leaderboard

| Rank | Name | Points | Level |
|-----:|------|-------:|------:|
| 1 | Ishaan Sharma | 1,650 | 5 |
| 2 | Arjun Patel | 1,575 | 5 |
| 3 | Priya Verma | 775 | 3 |
| 4 | Rohan Das | 575 | 2 |
| 5 | Ananya Kapoor | 100 | 1 |

### Edge Cases in Seed Data

- **Full capacity task** — 2/2 slots filled; UI shows "Task Full"
- **Late submission** — `submitted_at > task.deadline`; exists for validation testing
- **Duplicate enrollment prevention** — `UNIQUE(user_id, task_id)` constraint tested
- **Mixed statuses** — APPROVED, REJECTED, and PENDING submissions for review testing
- **PENDING verification user** — student with unverified status for auth flow testing

---

## ▶️ How to Run Locally

### Prerequisites

- Node.js 20+
- npm 9+
- A Supabase project ([create one free](https://supabase.com/dashboard))

### Setup

```bash
# 1. Clone the repository
git clone https://github.com/SDOS-2026/SDOS_Grove_Growth.git
cd SDOS_Grove_Growth

# 2. Install dependencies
cd frontend
npm install

# 3. Configure environment
cp .env.example .env.local
# Edit .env.local with your Supabase URL and anon key:
#   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
#   NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# 4. Apply database migrations
# Run each file in supabase/migrations/ (001 through 008) in your Supabase SQL Editor

# 5. Seed the database
# Run supabase/seed.sql in your Supabase SQL Editor

# 6. Create auth users for demo login
# Run supabase/create_auth_users.sql in your Supabase SQL Editor

# 7. Start the development server
npm run dev
```

### Demo Credentials

| Role | Email | Password |
|------|-------|----------|
| **Student** | `ishaan.sharma@test.com` | `password123` |
| **Admin** | `admin@grovegrowth.com` | `password123` |

### Run Tests

```bash
cd frontend
npm test
# 191 tests, 9 suites — all passing
```

---

## 🧠 Challenges & Solutions

### 1. Enrollment Race Conditions

**Problem:** Two users enrolling simultaneously in a capacity-1 task both pass the application-level capacity check and both succeed — resulting in over-enrollment.

**Solution:** Edge function uses `SELECT...FOR UPDATE` to lock the task row during enrollment. The `UNIQUE(user_id, task_id)` constraint acts as a final safety net. Discovered and validated through mutex-based concurrency testing with `SimulatedDB`.

### 2. Cache Inconsistency Across Mutations

**Problem:** When a submission is approved, the leaderboard, user stats, pending submissions list, and enrollment status all need to update. Manually tracking which queries to invalidate across 15+ components is error-prone.

**Solution:** Centralized query key factory (`queryKeys.ts`) with prefix-based bulk invalidation. Approving a submission invalidates `_leaderboardPrefix`, `userStats(userId)`, `pendingSubmissions`, and `enrollmentForTask(taskId)` in a single `onSuccess` handler.

### 3. Auth Role Desync on Page Refresh

**Problem:** `authStore.initialize()` was reading the user role from JWT `user_metadata` (which was empty for manually created auth users), causing admin users to be treated as students after a page refresh.

**Solution:** Changed `initialize()` to fetch the actual role from the `public.users` table via `fetchUserProfile()`, with a fallback to metadata if the DB call fails. This ensures the route guard always reflects the database state.

### 4. Heterogeneous Error Shapes

**Problem:** Supabase returns `PostgrestError` (with `.code` and `.details`) for database errors, `AuthError` for auth failures, and raw strings for edge function errors. Components were littered with ad-hoc error parsing.

**Solution:** `normalizeError()` converts any error shape into a consistent `AppError { message, code? }`. The `trySafe()` wrapper provides Go-style `[data, error]` tuple returns for clean error propagation without try/catch nesting.

### 5. Optimistic UI Complexity

**Problem:** The enrollment button needs to show "ENROLLED" instantly on click, but must revert to "ENROLL" if the server returns an error (capacity full, duplicate, etc.).

**Solution:** React Query's `onMutate` captures a snapshot of the current cache, applies the optimistic update, and stores the snapshot. `onError` restores the snapshot. `onSettled` refetches to reconcile with server truth.

---

## 🚀 Production Readiness

| Area | Implementation |
|------|---------------|
| **Error Handling** | Centralized normalization, `trySafe` wrapper, user-facing error messages |
| **Validation** | Zod schemas for forms, server-side validation in edge functions |
| **Security** | Row Level Security on every table, role-based route guards, JWT verification in edge functions |
| **Testing** | 191 automated tests: failure recovery, concurrency, authorization, integration, UI states |
| **Edge Cases** | Full capacity, late submissions, duplicate enrollment, concurrent reviews, schema mismatches |
| **Performance** | React Query caching + deduplication, optimistic updates, code splitting via App Router |
| **Type Safety** | Strict TypeScript, shared type definitions between API layer and components |
| **Observability** | Structured error codes, query key traceability, notification audit trail |

---

## 📌 Future Improvements

- **Real-time updates** — Supabase Realtime channels for live leaderboard and notification push
- **Analytics dashboard** — Time-series charts for campaign performance, student engagement curves, and conversion funnels
- **Mobile app** — React Native client sharing the same Supabase backend and type definitions
- **Webhook integrations** — Slack/Discord notifications on submission approval, campaign launch
- **A/B testing** — Experiment with different point values and reward structures per campaign
- **Audit log** — Immutable event log for compliance and dispute resolution

---

## 📁 Project Structure

```
SDOS_Grove_Growth/
├── frontend/
│   ├── app/
│   │   ├── student/              # Student portal (9 pages)
│   │   │   ├── dashboard/        # Points, rank, level, active tasks
│   │   │   ├── tasks/            # Campaign browser + task detail
│   │   │   ├── submit/           # Proof submission (FILE/URL/FORM)
│   │   │   ├── leaderboard/      # Rankings with user highlighting
│   │   │   ├── rewards/          # Point redemption marketplace
│   │   │   ├── community/        # Social feed
│   │   │   ├── notifications/    # In-app notifications
│   │   │   ├── profile/          # Account management
│   │   │   └── settings/         # Preferences
│   │   ├── admin/                # Admin workspace (8 pages)
│   │   │   ├── dashboard/        # Analytics overview
│   │   │   ├── submissions/      # Review queue
│   │   │   ├── campaigns/        # Campaign CRUD
│   │   │   ├── tasks/            # Task builder
│   │   │   ├── colleges/         # College management
│   │   │   ├── monitoring/       # System health
│   │   │   ├── notifications/    # Admin notifications
│   │   │   └── settings/         # Workspace settings
│   │   ├── login/                # Authentication
│   │   └── register/             # Student registration
│   ├── components/               # Shared UI components
│   ├── hooks/                    # React Query hooks
│   ├── lib/
│   │   ├── api/                  # Supabase API wrappers
│   │   ├── authStore.ts          # Zustand auth state
│   │   ├── queryKeys.ts          # Query key factory
│   │   ├── errors.ts             # Error normalization
│   │   └── supabase.ts           # Client singleton
│   ├── types/                    # Shared TypeScript types
│   └── __tests__/                # 9 test suites (191 tests)
├── supabase/
│   ├── migrations/               # 8 SQL migrations
│   ├── functions/                # 6 Edge Functions
│   ├── seed.sql                  # Demo data (628 lines)
│   └── create_auth_users.sql     # Auth user setup
└── scripts/
    └── seed-auth-users.mjs       # Auth seeding utility
```

---

## 📄 License

This project was built as part of the SDOS (Software Development & Operations Studio) course at IIIT Delhi.

---

<p align="center">
  <b>Built with obsessive engineering discipline.</b><br/>
  <sub>191 tests. 8 migrations. 6 edge functions. Zero shortcuts.</sub>
</p>