import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';

vi.hoisted(() => {
  process.env.DB_POOL_MAX = '5';
});

import { app } from '../src/app.js';
import { pool, query } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { hashPassword } from '../src/services/auth.js';

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timeoutHandle = setTimeout(() => reject(new Error(`Parallel requests exceeded ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeoutHandle!);
  }
}

describe('Booking Engine Concurrency Tests', () => {
  let providerId: string;
  const customers: { id: string; cookie: string }[] = [];

  beforeAll(async () => {
    await runMigrations();

    const pRes = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Concurrent Arena Manager',
        email: `concur_p_${Date.now()}@test.com`,
        password: 'password123',
        role: 'provider',
        business_name: 'Apex Concurrency Turf',
        category: 'Sports & Fitness',
        city: 'Bengaluru',
      });
    providerId = pRes.body.provider.id;

    const defaultPasswordHash = await hashPassword('password123');

    for (let customerIndex = 0; customerIndex < 60; customerIndex += 1) {
      const email = `concur_c_${customerIndex}_${Date.now()}@test.com`;
      const uRes = await query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'customer')
         RETURNING id`,
        [`Customer ${customerIndex}`, email, defaultPasswordHash]
      );
      const userId = uRes.rows[0].id;

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email, password: 'password123' });

      customers.push({
        id: userId,
        cookie: loginRes.headers['set-cookie'][0],
      });
    }
  });

  afterAll(async () => {
    await pool.end();
  });

  it('pool max = 5: 50 concurrent booking requests finish with exactly 1 success and 49 conflicts', async () => {
    expect(pool.options.max).toBe(5);
    const startsAt = new Date(Date.now() + 86400000).toISOString();
    const endsAt = new Date(Date.now() + 90000000).toISOString();

    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'High Demand 1-on-1 Tennis Slot', $2, $3, 1, 'open')
       RETURNING id`,
      [providerId, startsAt, endsAt]
    );
    const slotId = sRes.rows[0].id;

    const numRequests = 50;
    const testCustomers = customers.slice(0, numRequests);

    const startTime = Date.now();
    const responses = await withTimeout(Promise.all(
      testCustomers.map((customer) =>
        request(app)
          .post('/api/bookings')
          .set('Cookie', customer.cookie)
          .send({ slot_id: slotId })
      )
    ), 15000);
    const duration = Date.now() - startTime;

    const successful = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    const others = responses.filter((r) => r.status !== 201 && r.status !== 409);

    console.info(JSON.stringify({
      event: 'concurrency_test',
      capacity: 1,
      requests: numRequests,
      successful: successful.length,
      conflicts: conflicts.length,
      otherStatuses: others.length,
      durationMs: duration,
      conflictMessage: conflicts[0]?.body?.message,
    }));

    expect(successful.length).toBe(1);
    expect(conflicts.length).toBe(49);
    expect(others.length).toBe(0);

    const dbCount = await query(
      `SELECT COUNT(*)::int as count FROM bookings WHERE slot_id = $1 AND status = 'pending'`,
      [slotId]
    );
    expect(dbCount.rows[0].count).toBe(1);
  });

  it('Capacity = 5: 50 concurrent booking requests -> exactly 5 succeed, 45 get 409', async () => {
    const startsAt = new Date(Date.now() + 172800000).toISOString();
    const endsAt = new Date(Date.now() + 176400000).toISOString();

    const sRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, '5-Player Box Cricket Slot', $2, $3, 5, 'open')
       RETURNING id`,
      [providerId, startsAt, endsAt]
    );
    const slotId = sRes.rows[0].id;

    const numRequests = 50;
    const testCustomers = customers.slice(0, numRequests);

    const startTime = Date.now();
    const responses = await Promise.all(
      testCustomers.map((customer) =>
        request(app)
          .post('/api/bookings')
          .set('Cookie', customer.cookie)
          .send({ slot_id: slotId })
      )
    );
    const duration = Date.now() - startTime;

    const successful = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    const others = responses.filter((r) => r.status !== 201 && r.status !== 409);

    console.info(JSON.stringify({
      event: 'concurrency_test',
      capacity: 5,
      requests: numRequests,
      successful: successful.length,
      conflicts: conflicts.length,
      otherStatuses: others.length,
      durationMs: duration,
      conflictMessage: conflicts[0]?.body?.message,
    }));

    expect(successful.length).toBe(5);
    expect(conflicts.length).toBe(45);
    expect(others.length).toBe(0);

    const dbCount = await query(
      `SELECT COUNT(*)::int as count FROM bookings WHERE slot_id = $1 AND status = 'pending'`,
      [slotId]
    );
    expect(dbCount.rows[0].count).toBe(5);
  });

  it('reschedules two customers swapping slots concurrently without deadlock', async () => {
    const slotIds: string[] = [];
    for (let index = 0; index < 2; index += 1) {
      const slotRes = await query(
        `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
         VALUES ($1, $2, NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 1 hour', 2, 'open')
         RETURNING id`,
        [providerId, `Swap Slot ${index}`]
      );
      slotIds.push(slotRes.rows[0].id);
    }

    const firstBooking = await request(app)
      .post('/api/bookings')
      .set('Cookie', customers[0].cookie)
      .send({ slot_id: slotIds[0] });
    const secondBooking = await request(app)
      .post('/api/bookings')
      .set('Cookie', customers[1].cookie)
      .send({ slot_id: slotIds[1] });
    expect(firstBooking.status).toBe(201);
    expect(secondBooking.status).toBe(201);

    const responses = await withTimeout(Promise.all([
      request(app)
        .post(`/api/bookings/${firstBooking.body.booking.id}/reschedule`)
        .set('Cookie', customers[0].cookie)
        .send({ new_slot_id: slotIds[1] }),
      request(app)
        .post(`/api/bookings/${secondBooking.body.booking.id}/reschedule`)
        .set('Cookie', customers[1].cookie)
        .send({ new_slot_id: slotIds[0] }),
    ]), 5000);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const finalSlots = await query(
      'SELECT id, slot_id FROM bookings WHERE id = ANY($1::uuid[]) ORDER BY id',
      [[firstBooking.body.booking.id, secondBooking.body.booking.id]]
    );
    expect(finalSlots.rows.map((row) => row.slot_id).sort()).toEqual([...slotIds].sort());
  });

  it('creates exactly one active booking for ten identical parallel requests', async () => {
    const slotRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Duplicate Request Slot', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 1 hour', 10, 'open')
       RETURNING id`,
      [providerId]
    );
    const responses = await Promise.all(Array.from({ length: 10 }, () =>
      request(app)
        .post('/api/bookings')
        .set('Cookie', customers[0].cookie)
        .send({ slot_id: slotRes.rows[0].id })
    ));

    expect(responses.filter((response) => response.status === 201)).toHaveLength(1);
    expect(responses.filter((response) => response.status === 409)).toHaveLength(9);
    const activeCount = await query(
      `SELECT COUNT(*)::int AS count FROM bookings
       WHERE slot_id = $1 AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > clock_timestamp()))`,
      [slotRes.rows[0].id]
    );
    expect(activeCount.rows[0].count).toBe(1);
  });

  it('keeps the last spot when a booking races a reschedule into the same slot', async () => {
    const sourceRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Last Spot Source', NOW() + INTERVAL '3 days', NOW() + INTERVAL '3 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const targetRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Last Spot Target', NOW() + INTERVAL '4 days', NOW() + INTERVAL '4 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const sourceBooking = await request(app)
      .post('/api/bookings')
      .set('Cookie', customers[0].cookie)
      .send({ slot_id: sourceRes.rows[0].id });
    expect(sourceBooking.status).toBe(201);

    const responses = await Promise.all([
      request(app)
        .post('/api/bookings')
        .set('Cookie', customers[1].cookie)
        .send({ slot_id: targetRes.rows[0].id }),
      request(app)
        .post(`/api/bookings/${sourceBooking.body.booking.id}/reschedule`)
        .set('Cookie', customers[0].cookie)
        .send({ new_slot_id: targetRes.rows[0].id }),
    ]);

    expect(responses.filter((response) => response.status === 201 || response.status === 200)).toHaveLength(1);
    expect(responses.filter((response) => response.status === 409)).toHaveLength(1);
    const targetCount = await query(
      `SELECT COUNT(*)::int AS count FROM bookings
       WHERE slot_id = $1 AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > clock_timestamp()))`,
      [targetRes.rows[0].id]
    );
    expect(targetCount.rows[0].count).toBeLessThanOrEqual(1);
  });
});
