import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { runExpirySweep } from '../src/services/bookingEngine.js';

describe('Booking Lifecycle, Expiry, Reschedule & Permissions', () => {
  let providerCookie: string[];
  let customer1Cookie: string[];
  let customer2Cookie: string[];
  let customer1Id: string;
  let customer2Id: string;
  let providerId: string;

  beforeAll(async () => {
    await runMigrations();

    const pRes = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Lifecycle Provider',
        email: `lp_${Date.now()}@test.com`,
        password: 'password123',
        role: 'provider',
        business_name: 'Lifecycle Care Hub',
        category: 'Health & Medical',
        city: 'Bengaluru',
      });
    providerCookie = pRes.headers['set-cookie'];
    providerId = pRes.body.provider.id;

    const c1Res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Alice Customer',
        email: `lc1_${Date.now()}@test.com`,
        password: 'password123',
        role: 'customer',
      });
    customer1Cookie = c1Res.headers['set-cookie'];
    customer1Id = c1Res.body.user.id;

    const c2Res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Bob Customer',
        email: `lc2_${Date.now()}@test.com`,
        password: 'password123',
        role: 'customer',
      });
    customer2Cookie = c2Res.headers['set-cookie'];
    customer2Id = c2Res.body.user.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  it('Booking Confirmation: customer confirms pending hold within 10 minutes', async () => {
    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Consultation Slot', NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = sRes.rows[0].id;

    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.status).toBe('pending');
    expect(bookRes.body.booking.hold_expires_at).toBeDefined();
    expect(bookRes.body.booking.hold_seconds_remaining).toBeGreaterThan(0);
    expect(bookRes.body.booking.hold_seconds_remaining).toBeLessThanOrEqual(600);

    const myBookingsRes = await request(app)
      .get('/api/bookings/my')
      .set('Cookie', customer1Cookie);
    expect(myBookingsRes.status).toBe(200);
    expect(myBookingsRes.body.bookings[0].hold_seconds_remaining).toBeGreaterThan(0);

    const bookingId = bookRes.body.booking.id;

    const confirmRes = await request(app)
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Cookie', customer1Cookie);

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.booking.status).toBe('confirmed');
    expect(confirmRes.body.booking.hold_expires_at).toBeNull();
  });

  it('Confirmation rejects an expired hold', async () => {
    const slotRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Expired Confirmation Slot', NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotRes.rows[0].id });
    expect(bookingRes.status).toBe(201);

    await query(
      `UPDATE bookings SET hold_expires_at = clock_timestamp() - INTERVAL '1 second' WHERE id = $1`,
      [bookingRes.body.booking.id]
    );

    const confirmRes = await request(app)
      .post(`/api/bookings/${bookingRes.body.booking.id}/confirm`)
      .set('Cookie', customer1Cookie);

    expect(confirmRes.status, JSON.stringify(confirmRes.body)).toBe(409);
    expect(confirmRes.body.message).toContain('expired');
    const unchanged = await query('SELECT status FROM bookings WHERE id = $1', [bookingRes.body.booking.id]);
    expect(unchanged.rows[0].status).toBe('pending');
  });

  it('Confirmation rejects when active bookings exceed capacity', async () => {
    const slotRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Confirmation Capacity Slot', NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotRes.rows[0].id });
    expect(bookingRes.status).toBe(201);

    await query(
      `INSERT INTO bookings (slot_id, customer_id, status, created_at, updated_at)
       VALUES ($1, $2, 'confirmed', NOW(), NOW())`,
      [slotRes.rows[0].id, customer2Id]
    );

    const activeBeforeConfirm = await query(
      `SELECT COUNT(*)::int AS count FROM bookings
       WHERE slot_id = $1 AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > clock_timestamp()))`,
      [slotRes.rows[0].id]
    );
    expect(activeBeforeConfirm.rows[0].count).toBe(2);

    const confirmRes = await request(app)
      .post(`/api/bookings/${bookingRes.body.booking.id}/confirm`)
      .set('Cookie', customer1Cookie);

    expect(confirmRes.status, JSON.stringify(confirmRes.body)).toBe(409);
    const stateRes = await query(
      `SELECT COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
              COUNT(*) FILTER (WHERE status = 'pending')::int AS pending
       FROM bookings WHERE slot_id = $1`,
      [slotRes.rows[0].id]
    );
    expect(stateRes.rows[0]).toEqual({ confirmed: 1, pending: 1 });
  });

  it('Expiry: pending booking past hold stops blocking capacity and cleaner marks it expired', async () => {
    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Solo Slot for Expiry Test', NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = sRes.rows[0].id;

    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.booking.id;

    const blockedRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotId });
    expect(blockedRes.status).toBe(409);

    await query(
      `UPDATE bookings SET hold_expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
      [bookingId]
    );

    const secondBookRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotId });
    expect(secondBookRes.status).toBe(201);
    expect(secondBookRes.body.booking.status).toBe('pending');

    const sweepResult = await runExpirySweep();
    expect(sweepResult.expiredCount).toBeGreaterThanOrEqual(1);

    const bCheck = await query('SELECT status FROM bookings WHERE id = $1', [bookingId]);
    expect(bCheck.rows[0].status).toBe('expired');
  });

  it('Cancellation: customer cancelling confirmed booking frees up capacity', async () => {
    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Cancel Test Slot', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = sRes.rows[0].id;

    const bRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });
    const bookingId = bRes.body.booking.id;

    await request(app)
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Cookie', customer1Cookie);

    const blockedRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotId });
    expect(blockedRes.status).toBe(409);

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Cookie', customer1Cookie);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('cancelled');

    const freedBookRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotId });
    expect(freedBookRes.status).toBe(201);
  });

  it('Reschedule Atomicity: fails if target slot full and leaves original booking unchanged', async () => {
    const saRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Slot A', NOW() + INTERVAL '4 days', NOW() + INTERVAL '4 days 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotA = saRes.rows[0].id;

    const sbRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Slot B Full', NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotB = sbRes.rows[0].id;

    await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotB });

    const bRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotA });
    const bookingId = bRes.body.booking.id;

    await request(app)
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Cookie', customer1Cookie);

    const reschRes = await request(app)
      .post(`/api/bookings/${bookingId}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: slotB });

    expect(reschRes.status).toBe(409);
    expect(reschRes.body.message).toContain('no remaining spots');

    const checkRes = await query('SELECT slot_id, status FROM bookings WHERE id = $1', [bookingId]);
    expect(checkRes.rows[0].slot_id).toBe(slotA);
    expect(checkRes.rows[0].status).toBe('confirmed');
  });

  it('Reschedule Success: moves booking to target slot and frees source slot', async () => {
    const scRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Slot C', NOW() + INTERVAL '6 days', NOW() + INTERVAL '6 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotC = scRes.rows[0].id;

    const sdRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Slot D Available', NOW() + INTERVAL '7 days', NOW() + INTERVAL '7 days 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotD = sdRes.rows[0].id;

    const bRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotC });
    const bookingId = bRes.body.booking.id;

    const reschRes = await request(app)
      .post(`/api/bookings/${bookingId}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: slotD });

    expect(reschRes.status).toBe(200);
    expect(reschRes.body.booking.slot_id).toBe(slotD);

    const c2Res = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotC });
    expect(c2Res.status).toBe(201);
  });

  it('Role-based permissions: customer cannot cancel another customer booking', async () => {
    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Perm Slot', NOW() + INTERVAL '8 days', NOW() + INTERVAL '8 days 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = sRes.rows[0].id;

    const bRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });
    const bookingId = bRes.body.booking.id;

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Cookie', customer2Cookie);

    expect(cancelRes.status).toBe(403);
  });

  it('customers cannot confirm, cancel, or reschedule another customer booking', async () => {
    const slotRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Booking Ownership Slot', NOW() + INTERVAL '8 days', NOW() + INTERVAL '8 days 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotRes.rows[0].id });
    expect(bookingRes.status).toBe(201);
    const bookingId = bookingRes.body.booking.id;

    const confirmRes = await request(app)
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Cookie', customer2Cookie);
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Cookie', customer2Cookie);
    const rescheduleRes = await request(app)
      .post(`/api/bookings/${bookingId}/reschedule`)
      .set('Cookie', customer2Cookie)
      .send({ new_slot_id: slotRes.rows[0].id });

    expect(confirmRes.status).toBe(403);
    expect(cancelRes.status).toBe(403);
    expect(rescheduleRes.status).toBe(403);
    const stateRes = await query('SELECT status, slot_id FROM bookings WHERE id = $1', [bookingId]);
    expect(stateRes.rows[0]).toEqual({ status: 'pending', slot_id: slotRes.rows[0].id });
  });

  it('Re-booking: expired hold can be rebooked immediately before the sweep', async () => {
    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Immediate Rebook Slot', NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = sRes.rows[0].id;

    const first = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });
    expect(first.status).toBe(201);

    await query(
      `UPDATE bookings SET hold_expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
      [first.body.booking.id]
    );

    const rebook = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });

    expect(rebook.status).toBe(201);
    expect(rebook.body.booking.status).toBe('pending');
    const originalState = await query('SELECT status FROM bookings WHERE id = $1', [first.body.booking.id]);
    expect(originalState.rows[0].status).toBe('expired');
  });

  it('commits expired-hold cleanup even when a new booking request is rejected', async () => {
    const slotRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Rejected Rebook Cleanup Slot', NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 1 hour', 1, 'cancelled')
       RETURNING id`,
      [providerId]
    );
    const expiredBooking = await query(
      `INSERT INTO bookings (slot_id, customer_id, status, hold_expires_at)
       VALUES ($1, $2, 'pending', clock_timestamp() - INTERVAL '1 second')
       RETURNING id`,
      [slotRes.rows[0].id, customer1Id]
    );

    const rejected = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotRes.rows[0].id });
    expect(rejected.status).toBe(409);
    const state = await query('SELECT status FROM bookings WHERE id = $1', [expiredBooking.rows[0].id]);
    expect(state.rows[0].status).toBe('expired');
  });

  it('Reschedule: database-expired pending hold is rejected with 409 and remains unchanged', async () => {
    const sourceRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Expired Reschedule Source', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const targetRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Expired Reschedule Target', NOW() + INTERVAL '4 days', NOW() + INTERVAL '4 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );

    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: sourceRes.rows[0].id });

    await query(
      `UPDATE bookings SET hold_expires_at = clock_timestamp() - INTERVAL '1 minute' WHERE id = $1`,
      [bookingRes.body.booking.id]
    );

    const rescheduleRes = await request(app)
      .post(`/api/bookings/${bookingRes.body.booking.id}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: targetRes.rows[0].id });

    expect(rescheduleRes.status).toBe(409);
    expect(rescheduleRes.body.message).toContain('expired');
    const unchanged = await query('SELECT status, slot_id FROM bookings WHERE id = $1', [bookingRes.body.booking.id]);
    expect(unchanged.rows[0]).toEqual({ status: 'pending', slot_id: sourceRes.rows[0].id });
  });

  it('Reschedule: rejects a target slot that has already started using database time', async () => {
    const sourceRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Started Check Source', clock_timestamp() + INTERVAL '2 days', clock_timestamp() + INTERVAL '2 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const targetRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Started Check Target', clock_timestamp() - INTERVAL '1 minute', clock_timestamp() + INTERVAL '1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: sourceRes.rows[0].id });

    const rescheduleRes = await request(app)
      .post(`/api/bookings/${bookingRes.body.booking.id}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: targetRes.rows[0].id });

    expect(rescheduleRes.status).toBe(400);
    expect(rescheduleRes.body.message).toContain('already started');
    const unchanged = await query('SELECT status, slot_id FROM bookings WHERE id = $1', [bookingRes.body.booking.id]);
    expect(unchanged.rows[0]).toEqual({ status: 'pending', slot_id: sourceRes.rows[0].id });
  });

  it('Reschedule Success: moves a confirmed booking to another slot', async () => {
    const sourceRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Confirmed Source', NOW() + INTERVAL '9 days', NOW() + INTERVAL '9 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const targetRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Confirmed Target', NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );

    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: sourceRes.rows[0].id });
    expect(bookRes.status).toBe(201);

    const confirmRes = await request(app)
      .post(`/api/bookings/${bookRes.body.booking.id}/confirm`)
      .set('Cookie', customer1Cookie);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.booking.status).toBe('confirmed');

    const rescheduleRes = await request(app)
      .post(`/api/bookings/${bookRes.body.booking.id}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: targetRes.rows[0].id });

    expect(rescheduleRes.status, JSON.stringify(rescheduleRes.body)).toBe(200);
    expect(rescheduleRes.body.booking.slot_id).toBe(targetRes.rows[0].id);
    expect(rescheduleRes.body.booking.status).toBe('confirmed');
    expect(rescheduleRes.body.booking.hold_expires_at).toBeNull();

    const freedRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: sourceRes.rows[0].id });
    expect(freedRes.status).toBe(201);
  });

  it('Slot search rejects invalid dates with 400 instead of a database error', async () => {
    for (const date of ['not-a-date', '2024-02-30', '04-12-2026']) {
      const res = await request(app).get(`/api/slots?date=${encodeURIComponent(date)}`);
      expect(res.status, JSON.stringify({ date, body: res.body })).toBe(400);
      expect(res.body.message).toMatch(/invalid date/i);
      expect(JSON.stringify(res.body)).not.toContain('invalid input syntax');
    }

    const valid = await request(app).get('/api/slots?date=2026-12-20');
    expect(valid.status).toBe(200);
    expect(Array.isArray(valid.body.slots)).toBe(true);
  });

  it('Reschedule: rejects a target slot whose provider account is deactivated', async () => {
    const sourceRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Inactive Provider Source', NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const targetRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Inactive Provider Target', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: sourceRes.rows[0].id });
    await query(
      'UPDATE users SET is_active = false WHERE id = (SELECT user_id FROM providers WHERE id = $1)',
      [providerId]
    );

    const rescheduleRes = await request(app)
      .post(`/api/bookings/${bookingRes.body.booking.id}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: targetRes.rows[0].id });

    expect(rescheduleRes.status).toBe(409);
    expect(rescheduleRes.body.message).toContain('unavailable');
    const unchanged = await query('SELECT status, slot_id FROM bookings WHERE id = $1', [bookingRes.body.booking.id]);
    expect(unchanged.rows[0]).toEqual({ status: 'pending', slot_id: sourceRes.rows[0].id });
  });
});
