# Daymark — Appointment Booking Platform

Daymark is a full-stack appointment booking platform where service providers (clinics,
salons, turfs, tutors) publish time-limited capacity slots and customers book, cancel and
reschedule them. Two customers can never be assigned the same last spot.

---

## Table of Contents

1. [Quick Start](#quick-start)
2. [Environment Variables](#environment-variables)
3. [Running Migrations & Seed](#running-migrations--seed)
4. [Running Tests](#running-tests)
5. [Architecture Overview](#architecture-overview)
6. [How Double-Booking is Prevented](#how-double-booking-is-prevented)
7. [API Routes Reference](#api-routes-reference)
8. [Demo Accounts](#demo-accounts)
9. [Design Decisions & Deviations](#design-decisions--deviations)

---

## Quick Start

### Prerequisites

- **Node.js** ≥ 20 (v24 recommended)
- **npm** ≥ 10
- **PostgreSQL** 15 or 16 — either a local install or via Docker

### 1. Clone and install dependencies

```bash
git clone <repo-url>
cd Daymark
npm install          # installs all workspace packages
```

### 2. Set up environment

```bash
cp .env.example .env
# Edit .env to match your local Postgres credentials
```

### 3a. Start Postgres with Docker (recommended)

```bash
docker compose up -d
```

This starts a Postgres 16 container on port 5432 with database `daymark`,
user `postgres`, and password `postgrespassword`. The `.env.example` already matches.

### 3b. Use a local Postgres install

If Postgres is running locally (Unix socket or TCP), update `DATABASE_URL` in `.env`
to point to your socket or host. For example:

```
DATABASE_URL=postgresql://postgres@/daymark?host=/run/postgresql&port=5432
```

### 4. Run migrations, seed, then start

```bash
npm run migrate    # apply SQL migrations
npm run seed       # insert demo accounts + slots
npm run dev        # starts the Express API on :5000
```

**In a second terminal** (optional, for the React frontend):

```bash
cd client
npm run dev        # Vite dev server on :5173, proxies /api to :5000
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Interface Screenshots

The refreshed interface uses a restrained lavender accent, appointment-focused date and capacity views, and responsive layouts.

| Screen | Preview |
| --- | --- |
| Landing | ![Daymark landing page](docs/screenshots/landing.png) |
| Browse appointments | ![Browse appointments](docs/screenshots/browse.png) |
| Booking hold | ![Appointment hold countdown](docs/screenshots/booking-hold.png) |
| My bookings | ![My appointments](docs/screenshots/my-bookings.png) |
| Provider dashboard | ![Provider schedule dashboard](docs/screenshots/provider-dashboard.png) |

### 5. Production build

```bash
npm run build      # builds both server (tsc) and client (vite)
```

---

## Environment Variables

| Variable            | Description                                                              | Example                                                            |
| ------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| `PORT`              | Port the Express server listens on                                       | `5000`                                                             |
| `NODE_ENV`          | `development` or `production`                                            | `development`                                                      |
| `DATABASE_URL`      | PostgreSQL connection string (main DB)                                   | `postgresql://postgres:postgrespassword@localhost:5432/daymark`    |
| `TEST_DATABASE_URL` | Separate database for the test suite (wiped on each run)                 | `postgresql://postgres:postgrespassword@localhost:5432/daymark_test` |
| `JWT_SECRET`        | Secret for signing JWTs — keep this long and random in production        | `daymark_development_secret_key_at_least_32_chars_long!`           |
| `JWT_EXPIRES_IN`    | JWT expiry (passed to `jsonwebtoken`)                                    | `7d`                                                               |
| `CLIENT_URL`        | Frontend origin, used for CORS in development                            | `http://localhost:5173`                                            |

---

## Running Migrations & Seed

```bash
# Run all pending SQL migrations
npm run migrate

# Insert demo data (safe to re-run; truncates tables first)
npm run seed
```

Migration files live in `/server/migrations/`. Each file is applied exactly once.
Applied filenames are tracked in a `schema_migrations` table.

---

## Running Tests

```bash
npm test
```

This runs the full Vitest suite against `TEST_DATABASE_URL` (creates/migrates the test
DB automatically on each run, then tears down). All five test files run:

| File                    | What it tests                                                                |
| ----------------------- | ---------------------------------------------------------------------------- |
| `auth.test.ts`          | Signup, login, duplicate-email rejection, cookie auth, role validation       |
| `provider.test.ts`      | Slot CRUD, capacity guards, attendee list, booking completion, slot cancel   |
| `lifecycle.test.ts`     | Hold confirmation, expiry, cancellation, reschedule atomicity, role perms    |
| `concurrency.test.ts`   | 50 simultaneous POSTs on a capacity-1 slot → exactly 1 succeeds; same for 5 |
| `admin.test.ts`         | Admin-only endpoints, deactivate/reactivate, global listings                 |

**Expected output snippet:**

```
✓ Capacity = 1: 50 concurrent booking requests -> exactly 1 succeeds, 49 get 409
✓ Capacity = 5: 50 concurrent booking requests -> exactly 5 succeed, 45 get 409

Test Files  5 passed (5)
     Tests  29 passed (29)
```

---

## Architecture Overview

```
/
├── client/                  React + Vite + TypeScript frontend
│   ├── src/
│   │   ├── api/client.ts    Thin fetch wrapper (cookie credentials, error throws)
│   │   ├── context/         AuthContext (user state) + ToastContext (notifications)
│   │   ├── components/      CapacityBar, HoldCountdown, Navbar
│   │   └── pages/           LandingPage, BrowseSlotsPage, CustomerBookingsPage,
│   │                        ProviderDashboardPage, AdminPage, LoginPage, SignupPage
│   └── tailwind.config.js   Design tokens: brand (orange), surface (warm neutrals)
│
└── server/                  Node.js + Express + TypeScript API
    ├── migrations/          Plain SQL migration files, applied by migrate.ts
    ├── src/
    │   ├── db/
    │   │   ├── index.ts     pg Pool + query() helper + withTransaction()
    │   │   ├── migrate.ts   Migration runner (reads .sql files, tracks in DB)
    │   │   └── seed.ts      Demo data seeder
    │   ├── middleware/
    │   │   ├── auth.ts      requireAuth + requireRole JWT middleware
    │   │   └── errorHandler.ts  Centralised error → HTTP status mapping
    │   ├── routes/
    │   │   ├── auth.ts      POST /signup, POST /login, POST /logout, GET /me
    │   │   ├── slots.ts     GET /slots (search+paginate), GET /slots/:id
    │   │   ├── bookings.ts  POST /bookings, /confirm, /cancel, /reschedule
    │   │   ├── provider.ts  Provider dashboard, slot CRUD, attendee list
    │   │   └── admin.ts     Admin user/provider/booking listings, toggle-active
    │   ├── services/
    │   │   ├── auth.ts      bcrypt hashing, JWT sign/verify
    │   │   ├── bookingEngine.ts  All booking logic: holds, confirms, cancels,
    │   │   │                     reschedule, expiry, state machine
    │   │   └── provider.ts  Provider slot management service
    │   ├── types/index.ts   Shared TypeScript interfaces
    │   └── index.ts         Express app + background expiry job (setInterval 60s)
    └── tests/               Vitest + Supertest integration tests
```

### Key design choices

- **Raw SQL with `pg`** — no ORM. All transactions, row locks, and join logic are
  explicit and readable.
- **httpOnly cookies** — JWT is stored in a `Secure; HttpOnly; SameSite=Lax` cookie,
  never accessible to JavaScript.
- **Zod validation** — all request bodies are validated with Zod schemas before
  reaching service logic.
- **State machine** — `ALLOWED_TRANSITIONS` table in `bookingEngine.ts` gates every
  booking status change; unknown transitions throw a 400 before hitting the DB.
- **Background expiry job** — `setInterval` every 60 s in the Node process marks
  elapsed pending holds as `expired` and ended confirmed bookings as `completed`.
  Correctness does **not** depend on this job timing (see below).

---

## How Double-Booking is Prevented

This is the most critical part of the system. Here is the full mechanism:

### Step 1: Pessimistic row-level locking (SELECT … FOR UPDATE)

When a customer attempts to book a slot, the booking engine runs inside a **single
PostgreSQL transaction**:

```sql
BEGIN;

-- Lock the slot row exclusively; any concurrent booking for the same slot will
-- queue here until this transaction commits or rolls back.
SELECT id, capacity, status, starts_at
FROM slots
WHERE id = $1
FOR UPDATE;

-- Count active bookings (confirmed, plus pending holds that have NOT yet expired).
-- Expired holds are excluded from this count so stale holds never block capacity.
SELECT COUNT(*)::int AS active
FROM bookings
WHERE slot_id = $1
  AND (
    status = 'confirmed'
    OR (status = 'pending' AND hold_expires_at > NOW())
  );

-- If active >= capacity  →  ROLLBACK + 409 "This slot was just taken"
-- If customer already has an active booking  →  ROLLBACK + 409
-- Otherwise  →  INSERT pending booking with hold_expires_at = NOW() + 10 minutes

COMMIT;
```

Because `FOR UPDATE` holds an exclusive row lock until the transaction ends, two
concurrent requests that reach the capacity check at the exact same millisecond will
serialize: one commits, the other re-reads the now-updated count and correctly gets a 409.

### Step 2: Partial unique index — one active booking per customer per slot

```sql
CREATE UNIQUE INDEX bookings_customer_slot_active_idx
  ON bookings(slot_id, customer_id)
  WHERE status IN ('pending', 'confirmed');
```

Even if two booking requests somehow bypass the application-level check
(e.g., a race between two transactions before the row lock is acquired), the
database will reject the second insert with a unique-constraint violation, which
the error handler converts to a 409.

### Step 3: Hold expiry is non-blocking at the query level

The capacity count in Step 1 uses `hold_expires_at > NOW()` — an elapsed hold is
treated as zero capacity impact **immediately**, without waiting for the background
cleanup job. This means:

- A customer abandons their hold → the spot becomes available to the next customer
  the instant the 10 minutes elapse, even before the cleanup job runs.
- The 60-second background job is a convenience that keeps the `status` column
  accurate for display purposes only.

### Step 4: Deadlock-free reschedules

Rescheduling must lock two slot rows. To prevent circular deadlocks, both slots are
locked in **ascending `id` order** before any check is performed:

```typescript
const [firstId, secondId] = [sourceSlotId, targetSlotId].sort();
// Lock first slot
await client.query('SELECT id FROM slots WHERE id = $1 FOR UPDATE', [firstId]);
// Lock second slot
await client.query('SELECT id FROM slots WHERE id = $1 FOR UPDATE', [secondId]);
```

Any two concurrent reschedules that share one of the two slots will always acquire
the lower-ID lock first, so no circular wait can form.

---

## API Routes Reference

All routes are prefixed with `/api`.

| Method | Path                              | Auth           | Description                                      |
| ------ | --------------------------------- | -------------- | ------------------------------------------------ |
| POST   | `/auth/signup`                    | Public         | Register customer or provider                    |
| POST   | `/auth/login`                     | Public         | Login, returns httpOnly cookie                   |
| POST   | `/auth/logout`                    | Public         | Clear cookie                                     |
| GET    | `/auth/me`                        | Any            | Get current user                                 |
| GET    | `/slots`                          | Public         | Search/paginate open future slots                |
| GET    | `/slots/:id`                      | Public         | Get a single slot                                |
| POST   | `/bookings`                       | Customer       | Create pending hold (10-min window)              |
| POST   | `/bookings/:id/confirm`           | Customer       | Confirm hold before expiry                       |
| POST   | `/bookings/:id/cancel`            | Customer/Provider/Admin | Cancel pending or confirmed booking   |
| POST   | `/bookings/:id/reschedule`        | Customer       | Move booking to a different open slot            |
| GET    | `/bookings/my`                    | Customer       | List current customer's bookings                 |
| GET    | `/provider/dashboard`             | Provider       | Upcoming slots + today's booking counts          |
| GET    | `/provider/slots`                 | Provider       | List own slots                                   |
| POST   | `/provider/slots`                 | Provider       | Create new slot                                  |
| PATCH  | `/provider/slots/:id`             | Provider       | Update slot details                              |
| POST   | `/provider/slots/:id/cancel`      | Provider       | Cancel slot + all its active bookings            |
| GET    | `/provider/slots/:id/bookings`    | Provider       | List attendees for a slot                        |
| POST   | `/provider/bookings/:id/complete` | Provider       | Mark a confirmed booking completed               |
| GET    | `/admin/users`                    | Admin          | List all users                                   |
| PATCH  | `/admin/users/:id/toggle-active`  | Admin          | Deactivate or reactivate a user                  |
| GET    | `/admin/providers`                | Admin          | List all providers with slot/booking counts      |
| GET    | `/admin/bookings`                 | Admin          | List all bookings across the platform            |

---

## Demo Accounts

The seed script creates five providers across the four service categories and twelve
customers. All passwords are `password123` except the admin. Slot times use Asia/Kolkata;
future availability covers the next seven days, with past appointments for completed
booking examples.

| Role     | Email                        | Password     | Notes                               |
| -------- | ---------------------------- | ------------ | ----------------------------------- |
| Admin    | `admin@daymark.com`          | `admin123`   | Platform administrator              |
| Provider | `priya@careplus.in`          | `password123`| CarePlus Multi-Speciality Clinic, Bengaluru |
| Provider | `rajesh@velocityturf.in`     | `password123`| Velocity Turf & Sports Arena, Mumbai |
| Provider | `ananya@luxestudio.in`       | `password123`| Luxe Studio & Spa, Delhi NCR         |
| Provider | `vikram@apexmath.in`         | `password123`| Apex Academy & Learning Hub, Bengaluru |
| Provider | `arjun@wellspring.in`        | `password123`| Wellspring Family Health, Mumbai     |
| Customer | `rohit@example.com`          | `password123`| Sample customer with demo bookings  |
| Customer | `sneha@example.com`          | `password123`|                                     |
| Customer | `amit@example.com`           | `password123`|                                     |
| Customer | `kavita@example.com`         | `password123`|                                     |
| Customer | `rahul@example.com`          | `password123`|                                     |
| Customer | `meera@example.com`          | `password123`|                                     |
| Customer | `arjun@example.com`          | `password123`|                                     |
| Customer | `nisha@example.com`          | `password123`|                                     |
| Customer | `kabir@example.com`          | `password123`|                                     |
| Customer | `isha@example.com`           | `password123`|                                     |
| Customer | `dev@example.com`            | `password123`|                                     |
| Customer | `tara@example.com`           | `password123`|                                     |

---

## Design Decisions & Deviations

- **No ORM** — The spec requires raw `pg` with explicit locking. The code uses
  parameterized SQL throughout.
- **Unix-socket Postgres** — `DATABASE_URL` supports both `host=/run/postgresql`
  (Unix socket) and `host=localhost:5432` (TCP). The `.env.example` shows both forms.
- **Background job in-process** — The hold-expiry worker is a `setInterval` inside
  the Node process, as specified. It is not required for correctness (the capacity
  query excludes elapsed holds in real time), but it keeps `status` columns accurate.
- **IST display** — All timestamps are stored as UTC `timestamptz` in Postgres.
  The frontend uses `toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })` to display
  times in IST, which is the primary user timezone.
- **10-minute hold window** — Hardcoded as specified. No configuration knob was added
  to keep scope tight.
- **No email, no payments** — Deliberately excluded per Phase 1 scope. The system
  records membership commitments but does not charge.
- **Frontend design direction** — Warm neutral palette (`stone` / `surface`) with one
  sharp orange accent (`brand`). Plus Jakarta Sans type pairing. Dark mode toggled via
  `class` strategy. All design tokens centralised in `tailwind.config.js` and
  `index.css`.


## Deployment

- Deploy the frontend to **Vercel**. Set `API_URL` to the public URL of the API service (for example `https://daymark-api.example.com`). `client/vercel.json` rewrites `/api/*` to `${API_URL}/api/*` so browser requests remain same-origin and the httpOnly cookie works.
- Deploy the API to **Render** or **Railway** using `server/Dockerfile`. Set `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL`, `COOKIE_SAMESITE`, and `COOKIE_SECURE` on the service.
- Use hosted PostgreSQL from **Neon** or **Supabase** and set `DATABASE_URL` to its pooled connection string. The production start command runs migrations automatically.

### Production environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | Hosted PostgreSQL connection string |
| `JWT_SECRET` | Yes | Long random JWT signing secret |
| `JWT_EXPIRES_IN` | No | JWT lifetime, default `7d` |
| `CLIENT_URL` | Yes | Allowed frontend origin for CORS |
| `COOKIE_SAMESITE` | No | `lax`, `strict`, or `none`; default `lax` |
| `COOKIE_SECURE` | No | `true`/`false`; defaults to `true` in production |
| `RATE_LIMIT_AUTH_MAX` | No | Auth attempts per window; default `10` |
| `RATE_LIMIT_AUTH_WINDOW_MS` | No | Auth window in milliseconds; default `900000` |
| `RATE_LIMIT_GENERAL_MAX` | No | General API requests per 15-minute window; default `300` |
| `API_URL` | Vercel only | Public API origin used by `vercel.json` |

Demo passwords in the seed script are for **local seed data only**. Do not reuse or expose them in production deployments.
