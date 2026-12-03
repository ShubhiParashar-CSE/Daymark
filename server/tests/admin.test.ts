import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';

describe('Admin Endpoints & Role Guarding', () => {
  let adminCookie: string[];
  let customerCookie: string[];
  let testUserId: string;

  beforeAll(async () => {
    await runMigrations();

    const aRes = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Super Admin',
        email: `adm_${Date.now()}@test.com`,
        password: 'password123',
        role: 'customer',
      });
    const adminId = aRes.body.user.id;
    await query("UPDATE users SET role = 'admin' WHERE id = $1", [adminId]);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: aRes.body.user.email, password: 'password123' });
    adminCookie = loginRes.headers['set-cookie'];

    const cRes = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Target User',
        email: `target_${Date.now()}@test.com`,
        password: 'password123',
        role: 'customer',
      });
    customerCookie = cRes.headers['set-cookie'];
    testUserId = cRes.body.user.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  it('rejects non-admin from accessing admin endpoints with 403 Forbidden', async () => {
    const res = await request(app)
      .get('/api/admin/users')
      .set('Cookie', customerCookie);

    expect(res.status).toBe(403);
  });

  it('allows admin to list all users', async () => {
    const res = await request(app)
      .get('/api/admin/users')
      .set('Cookie', adminCookie);

    expect(res.status).toBe(200);
    expect(res.body.users).toBeInstanceOf(Array);
    expect(res.body.users.length).toBeGreaterThan(0);
  });

  it('allows admin to deactivate and reactivate a user', async () => {
    const deactRes = await request(app)
      .patch(`/api/admin/users/${testUserId}/toggle-active`)
      .set('Cookie', adminCookie);

    expect(deactRes.status).toBe(200);
    expect(deactRes.body.user.is_active).toBe(false);

    const loginBlocked = await request(app)
      .post('/api/auth/login')
      .send({ email: `target_${Date.now()}@test.com`, password: 'password123' });
    const authedAction = await request(app)
      .get('/api/bookings/my')
      .set('Cookie', customerCookie);
    expect(authedAction.status).toBe(401);

    const reactRes = await request(app)
      .patch(`/api/admin/users/${testUserId}/toggle-active`)
      .set('Cookie', adminCookie);

    expect(reactRes.status).toBe(200);
    expect(reactRes.body.user.is_active).toBe(true);
  });

  it('invalidates an existing user cookie on the request immediately after deactivation', async () => {
    const deactivated = await request(app)
      .patch(`/api/admin/users/${testUserId}/toggle-active`)
      .set('Cookie', adminCookie);
    expect(deactivated.body.user.is_active).toBe(false);

    const nextRequest = await request(app)
      .get('/api/auth/me')
      .set('Cookie', customerCookie);
    expect(nextRequest.status).toBe(401);

    const reactivated = await request(app)
      .patch(`/api/admin/users/${testUserId}/toggle-active`)
      .set('Cookie', adminCookie);
    expect(reactivated.body.user.is_active).toBe(true);
  });

  it('allows admin to list all providers and bookings', async () => {
    const pRes = await request(app)
      .get('/api/admin/providers')
      .set('Cookie', adminCookie);
    expect(pRes.status).toBe(200);
    expect(pRes.body.providers).toBeInstanceOf(Array);

    const bRes = await request(app)
      .get('/api/admin/bookings')
      .set('Cookie', adminCookie);
    expect(bRes.status).toBe(200);
    expect(bRes.body.bookings).toBeInstanceOf(Array);
  });
});
