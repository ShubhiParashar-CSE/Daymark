# Daymark

Daymark is an appointment booking app for small service providers. Providers publish time slots with a fixed capacity, and customers can hold, confirm, cancel, or reschedule a booking. An admin can review accounts, providers, and bookings.

## Screenshots

The screenshots show the current interface at 1440px wide. The booking hold is a viewport capture with its countdown running.

| Page | Screenshot |
| --- | --- |
| Landing | ![Daymark landing page](docs/screenshots/landing.png) |
| Browse appointments | ![Browse appointments](docs/screenshots/browse.png) |
| Booking hold | ![Booking hold countdown](docs/screenshots/booking-hold.png) |
| My bookings | ![Customer bookings](docs/screenshots/my-bookings.png) |
| Provider dashboard | ![Provider dashboard](docs/screenshots/provider-dashboard.png) |

## Features

- Search future appointments by category, city, date, and text.
- Show remaining capacity and temporarily hold a spot for ten minutes.
- Confirm, cancel, and reschedule customer bookings.
- Let providers publish and edit slots, view attendees, and mark bookings complete.
- Let admins inspect accounts, providers, and bookings and change account access.
- Expire stale holds and complete bookings whose appointment has ended.

## Tech Stack

- Client: React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router.
- Server: Node.js, Express, TypeScript, PostgreSQL, `pg`, Zod.
- Tests: Vitest and Supertest with a separate PostgreSQL test database.
- Local database: PostgreSQL 16 through Docker Compose or an existing PostgreSQL server.

## Preventing Double-Booking

Booking creation runs in a PostgreSQL transaction and locks the slot row with `SELECT ... FOR UPDATE`. Requests for the same slot wait for that lock, then count bookings that still use capacity:

```sql
SELECT COUNT(*)
FROM bookings
WHERE slot_id = $1
  AND (
    status = 'confirmed'
    OR (status = 'pending' AND hold_expires_at > clock_timestamp())
  );
```

The server rejects the request when that count is at least the slot capacity. An expired pending hold does not count, even if the background expiry job has not run yet. A partial unique index also prevents one customer from having two pending or confirmed bookings for the same slot.

## Booking Lifecycle

1. A customer creates a pending booking. The database sets `hold_expires_at` ten minutes ahead and returns the server-calculated seconds remaining.
2. The customer confirms before the hold expires. The booking becomes confirmed and its hold timestamp is cleared.
3. If the hold expires first, it no longer uses capacity. The background job later marks it expired.
4. A customer can cancel a pending or confirmed booking. A provider can cancel bookings for one of its slots.
5. A customer can move a pending or confirmed booking to another open slot with room. The operation locks both slot rows in ascending ID order.
6. A provider can mark a confirmed booking completed. The background job also completes confirmed bookings after their slot ends.

## Deployment Note

For Vercel deployments, `client/vercel.json` must contain the real API URL hardcoded in the rewrite destination. Vercel does not substitute environment variables inside `vercel.json`.

## Running Locally

Requirements: Node.js 20 or newer, npm 10 or newer, and PostgreSQL 15 or newer.

Install dependencies and configure the database:

```sh
npm install
cp .env.example .env
docker compose up -d
```

The example environment uses the local database `daymark` and test database `daymark_test`. Create the test database if it does not exist, then apply migrations, insert the seed records, and start both apps:

```sh
createdb daymark_test
npm run migrate
npm run seed
npm run dev:all
```

Open <http://localhost:5173>. The API listens on port 5000. `npm run seed` deletes existing application records before inserting its local demo accounts and appointments. Do not run it against data you need to keep.

## Running Tests

Create the `daymark_test` database and set `TEST_DATABASE_URL` in `.env` (matching `.env.example`):

```sh
createdb daymark_test
```

```env
TEST_DATABASE_URL=postgresql://postgres:postgrespassword@localhost:5432/daymark_test
```

The Vitest setup switches `DATABASE_URL` to `TEST_DATABASE_URL` before any server module loads, refuses to run if `TEST_DATABASE_URL` is missing, equals `DATABASE_URL`, or does not contain `test` in its database name, applies migrations, and truncates all application tables before each test file.
The server suite currently contains 56 tests. The concurrency regression runs with a five-connection pool and checks 50 simultaneous bookings. Signup and slot inputs are rejected when they exceed their documented limits.

```sh
npm test
npm run build
```

Browser smoke tests run against the seeded app started with `npm run dev:all`:

```sh
npx playwright install chromium
npm run test:e2e
```

Observed concurrency output from the latest `npm test` run:

```json
{"event":"concurrency_test","capacity":1,"requests":50,"successful":1,"conflicts":49,"otherStatuses":0,"durationMs":456,"conflictMessage":"This slot has no remaining spots. Choose another time."}
{"event":"concurrency_test","capacity":5,"requests":50,"successful":5,"conflicts":45,"otherStatuses":0,"durationMs":481,"conflictMessage":"This slot has no remaining spots. Choose another time."}
```

Elapsed times vary by machine; the request, success, and conflict counts are asserted by the tests.

## Demo Accounts

The seed creates the following local accounts. All provider and customer passwords are `password123`; the admin password is `admin123`.

| Role | Email | Password | Account |
| --- | --- | --- | --- |
| Admin | `admin@daymark.com` | `admin123` | Daymark Admin |
| Provider | `meera@raintreeclinic.in` | `password123` | Raintree Family Clinic, Bengaluru |
| Provider | `kabir@needleandcomb.in` | `password123` | Needle & Comb Studio, Mumbai |
| Provider | `aarav@eastsidefootball.in` | `password123` | Eastside Football Grounds, Pune |
| Customer | `rhea@example.com` | `password123` | Rhea Menon |
| Customer | `ishaan@example.com` | `password123` | Ishaan Kapoor |
| Customer | `tara@example.com` | `password123` | Tara Desai |

These credentials are for local development only.

## Project Structure

```text
client/       React application and Vite configuration
server/       Express API, PostgreSQL services, migrations, and tests
docs/         Screenshots referenced above
docker-compose.yml
```

## Limitations and Next Steps

- The app uses a single PostgreSQL database and one in-process expiry interval. A multi-instance deployment would need a shared worker or scheduled job.
- Authentication uses signed HTTP-only cookies, but the project has no password reset, email verification, or external identity provider.
- Slot creation and display use the browser's local timezone, while seeded appointment times are generated for Asia/Kolkata. A production version should store and display an explicit timezone per provider.
- The server test suite covers booking capacity, lifecycle, roles, and provider operations. Real-browser Playwright automation is used for screenshot and smoke verification.
- I would next add timezone-aware provider settings and browser tests for hold expiry, confirmation, and rescheduling.
