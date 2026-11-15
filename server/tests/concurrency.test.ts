import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { hashPassword } from '../src/services/auth.js';

describe('Booking Engine Concurrency Tests', () => {
  let providerId: string;
  const customers: { id: string; cookie: string }[] = [];

  beforeAll(async () => {
    await runMigrations();

    // Create a provider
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

    // Create 100 distinct customers for concurrent tests
    console.log('⚡ Pre-generating test customers for concurrency tests...');
    const defaultPasswordHash = await hashPassword('password123');

    for (let i = 0; i < 60; i++) {
      const email = `concur_c_${i}_${Date.now()}@test.com`;
      const uRes = await query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'customer')
         RETURNING id`,
        [`Customer ${i}`, email, defaultPasswordHash]
      );
      const userId = uRes.rows[0].id;

      // Log them in to get auth cookie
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

  it('Capacity = 1: 50 concurrent booking requests -> exactly 1 succeeds, 49 get 409', async () => {
    // Create slot with capacity 1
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

    console.log(`\n======================================================`);
    console.log(`🚀 FIRING 50 SIMULTANEOUS BOOKING REQUESTS (CAPACITY = 1)`);
    console.log(`======================================================`);

    const startTime = Date.now();
    const responses = await Promise.all(
      testCustomers.map((c) =>
        request(app)
          .post('/api/bookings')
          .set('Cookie', c.cookie)
          .send({ slot_id: slotId })
      )
    );
    const duration = Date.now() - startTime;

    const successful = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    const others = responses.filter((r) => r.status !== 201 && r.status !== 409);

    console.log(`\n📊 [CONCURRENCY RESULTS - CAPACITY 1]`);
    console.log(`   Total Requests Fired : ${numRequests}`);
    console.log(`   Successful (201)     : ${successful.length}`);
    console.log(`   Conflicts (409)      : ${conflicts.length}`);
    console.log(`   Other Statuses       : ${others.length}`);
    console.log(`   Time Elapsed         : ${duration}ms`);
    console.log(`   Conflict message     : "${conflicts[0]?.body?.message}"`);
    console.log(`======================================================\n`);

    expect(successful.length).toBe(1);
    expect(conflicts.length).toBe(49);
    expect(others.length).toBe(0);

    // Verify DB count
    const dbCount = await query(
      `SELECT COUNT(*)::int as count FROM bookings WHERE slot_id = $1 AND status = 'pending'`,
      [slotId]
    );
    expect(dbCount.rows[0].count).toBe(1);
  });

  it('Capacity = 5: 50 concurrent booking requests -> exactly 5 succeed, 45 get 409', async () => {
    // Create slot with capacity 5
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

    console.log(`\n======================================================`);
    console.log(`🚀 FIRING 50 SIMULTANEOUS BOOKING REQUESTS (CAPACITY = 5)`);
    console.log(`======================================================`);

    const startTime = Date.now();
    const responses = await Promise.all(
      testCustomers.map((c) =>
        request(app)
          .post('/api/bookings')
          .set('Cookie', c.cookie)
          .send({ slot_id: slotId })
      )
    );
    const duration = Date.now() - startTime;

    const successful = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    const others = responses.filter((r) => r.status !== 201 && r.status !== 409);

    console.log(`\n📊 [CONCURRENCY RESULTS - CAPACITY 5]`);
    console.log(`   Total Requests Fired : ${numRequests}`);
    console.log(`   Successful (201)     : ${successful.length}`);
    console.log(`   Conflicts (409)      : ${conflicts.length}`);
    console.log(`   Other Statuses       : ${others.length}`);
    console.log(`   Time Elapsed         : ${duration}ms`);
    console.log(`   Sample Conflict msg  : "${conflicts[0]?.body?.message}"`);
    console.log(`======================================================\n`);

    expect(successful.length).toBe(5);
    expect(conflicts.length).toBe(45);
    expect(others.length).toBe(0);

    // Verify DB count
    const dbCount = await query(
      `SELECT COUNT(*)::int as count FROM bookings WHERE slot_id = $1 AND status = 'pending'`,
      [slotId]
    );
    expect(dbCount.rows[0].count).toBe(5);
  });
});
