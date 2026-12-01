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

    // Provider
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

    // Customer 1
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

    // Customer 2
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
    // Create slot
    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Consultation Slot', NOW() + INTERVAL '1 day', NOW() + INTERVAL '1 day 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = sRes.rows[0].id;

    // Book slot (pending)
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

    // Confirm booking
    const confirmRes = await request(app)
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Cookie', customer1Cookie);

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.booking.status).toBe('confirmed');
    expect(confirmRes.body.booking.hold_expires_at).toBeNull();
  });

  it('Expiry: pending booking past hold stops blocking capacity and cleaner marks it expired', async () => {
    // Create slot with capacity 1
    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Solo Slot for Expiry Test', NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = sRes.rows[0].id;

    // Customer 1 books slot (pending hold)
    const bookRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.booking.id;

    // While hold is active, Customer 2 is blocked (409)
    const blockedRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotId });
    expect(blockedRes.status).toBe(409);

    // Simulate elapsed hold (hold expired 1 minute ago)
    await query(
      `UPDATE bookings SET hold_expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
      [bookingId]
    );

    // Correctness independent of cleaner job: Customer 2 can now book immediately because
    // elapsed holds are non-blocking inside the capacity count query
    const secondBookRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotId });
    expect(secondBookRes.status).toBe(201);
    expect(secondBookRes.body.booking.status).toBe('pending');

    // Run the background expiry cleaner
    const sweepResult = await runExpirySweep();
    expect(sweepResult.expiredCount).toBeGreaterThanOrEqual(1);

    // Verify first booking is now marked 'expired'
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

    // Customer 1 books and confirms
    const bRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });
    const bookingId = bRes.body.booking.id;

    await request(app)
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Cookie', customer1Cookie);

    // Slot is now full, Customer 2 blocked
    const blockedRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotId });
    expect(blockedRes.status).toBe(409);

    // Customer 1 cancels
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Cookie', customer1Cookie);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.booking.status).toBe('cancelled');

    // Customer 2 can now book since spot is freed
    const freedBookRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotId });
    expect(freedBookRes.status).toBe(201);
  });

  it('Reschedule Atomicity: fails if target slot full and leaves original booking unchanged', async () => {
    // Slot A (source)
    const saRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Slot A', NOW() + INTERVAL '4 days', NOW() + INTERVAL '4 days 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotA = saRes.rows[0].id;

    // Slot B (target with capacity 1)
    const sbRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Slot B Full', NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotB = sbRes.rows[0].id;

    // Customer 2 fills Slot B
    await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotB });

    // Customer 1 books and confirms Slot A
    const bRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotA });
    const bookingId = bRes.body.booking.id;

    await request(app)
      .post(`/api/bookings/${bookingId}/confirm`)
      .set('Cookie', customer1Cookie);

    // Attempt reschedule to Slot B (which is full)
    const reschRes = await request(app)
      .post(`/api/bookings/${bookingId}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: slotB });

    expect(reschRes.status).toBe(409);
    expect(reschRes.body.message).toContain('fully booked');

    // Assert atomicity: original booking on Slot A is completely unchanged
    const checkRes = await query('SELECT slot_id, status FROM bookings WHERE id = $1', [bookingId]);
    expect(checkRes.rows[0].slot_id).toBe(slotA);
    expect(checkRes.rows[0].status).toBe('confirmed');
  });

  it('Reschedule Success: moves booking to target slot and frees source slot', async () => {
    // Slot C (source)
    const scRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Slot C', NOW() + INTERVAL '6 days', NOW() + INTERVAL '6 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotC = scRes.rows[0].id;

    // Slot D (target)
    const sdRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Slot D Available', NOW() + INTERVAL '7 days', NOW() + INTERVAL '7 days 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotD = sdRes.rows[0].id;

    // Customer 1 books Slot C
    const bRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotC });
    const bookingId = bRes.body.booking.id;

    // Reschedule to Slot D
    const reschRes = await request(app)
      .post(`/api/bookings/${bookingId}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: slotD });

    expect(reschRes.status).toBe(200);
    expect(reschRes.body.booking.slot_id).toBe(slotD);

    // Slot C is now free, Customer 2 can book it
    const c2Res = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer2Cookie)
      .send({ slot_id: slotC });
    expect(c2Res.status).toBe(201);
  });

  it('Role-based permissions: customer cannot cancel another customer booking', async () => {
    // Slot
    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Perm Slot', NOW() + INTERVAL '8 days', NOW() + INTERVAL '8 days 1 hour', 2, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = sRes.rows[0].id;

    // Customer 1 books
    const bRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customer1Cookie)
      .send({ slot_id: slotId });
    const bookingId = bRes.body.booking.id;

    // Customer 2 tries to cancel Customer 1's booking -> 403 Forbidden
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Cookie', customer2Cookie);

    expect(cancelRes.status).toBe(403);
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
  });

  it('Reschedule: expired pending hold is rejected with 409', async () => {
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
      `UPDATE bookings SET hold_expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
      [bookingRes.body.booking.id]
    );

    const rescheduleRes = await request(app)
      .post(`/api/bookings/${bookingRes.body.booking.id}/reschedule`)
      .set('Cookie', customer1Cookie)
      .send({ new_slot_id: targetRes.rows[0].id });

    expect(rescheduleRes.status).toBe(409);
    expect(rescheduleRes.body.message).toContain('expired');
  });
});
