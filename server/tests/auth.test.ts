import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { SignupSchema } from '../src/services/auth.js';

describe('Authentication API', () => {
  beforeAll(async () => {
    await runMigrations();
  });

  afterAll(async () => {
    await pool.end();
  });

  it('allows a new customer to sign up and sets httpOnly cookie', async () => {
    const email = `cust_${Date.now()}@example.com`;
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Alice Customer',
        email,
        password: 'securepassword123',
        role: 'customer',
      });

    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe(email);
    expect(res.body.user.role).toBe('customer');
    expect(res.headers['set-cookie']).toBeDefined();
    expect(res.headers['set-cookie'][0]).toContain('daymark_token');
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
  });

  it('rejects duplicate customer email with 409 Conflict', async () => {
    const email = `duplicate_${Date.now()}@example.com`;
    await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'First Alice',
        email,
        password: 'securepassword123',
        role: 'customer',
      });

    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Second Alice',
        email,
        password: 'securepassword123',
        role: 'customer',
      });

    expect(res.status).toBe(409);
    expect(res.body.error).toBe('Conflict');
  });

  it('allows a provider to sign up with business details', async () => {
    const email = `provider_${Date.now()}@example.com`;
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Dr. Dev Clinic',
        email,
        password: 'securepassword123',
        role: 'provider',
        business_name: 'Dev Dental Care',
        category: 'Health & Medical',
        description: 'Quality dental clinic in Indiranagar',
        city: 'Bengaluru',
      });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('provider');
    expect(res.body.provider).toBeDefined();
    expect(res.body.provider.business_name).toBe('Dev Dental Care');
    expect(res.body.provider.city).toBe('Bengaluru');
  });

  it('rejects provider signup without business details with 400 Validation Error', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Incomplete Provider',
        email: `incomplete_${Date.now()}@example.com`,
        password: 'securepassword123',
        role: 'provider',
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation Error');
  });

  it('allows a user to log in with valid credentials', async () => {
    const email = `login_${Date.now()}@example.com`;
    await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Bob Tester',
        email,
        password: 'correctpassword123',
        role: 'customer',
      });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email,
        password: 'correctpassword123',
      });

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
    expect(res.headers['set-cookie']).toBeDefined();
  });

  it('rejects login with incorrect password with 401 Unauthorized', async () => {
    const email = `login_fail_${Date.now()}@example.com`;
    await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Failed Tester',
        email,
        password: 'correctpassword123',
        role: 'customer',
      });

    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email,
        password: 'wrongpassword',
      });

    expect(res.status).toBe(401);
  });

  it('returns current user via GET /api/auth/me using auth cookie', async () => {
    const email = `me_${Date.now()}@example.com`;
    const signupRes = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Session Tester',
        email,
        password: 'securepassword123',
        role: 'customer',
      });

    const cookie = signupRes.headers['set-cookie'];

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookie);

    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe(email);
  });

  it('rejects passwords shorter than 8 characters', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Short Password', email: `short_${Date.now()}@example.com`, password: 'short12', role: 'customer' });
    expect(res.status).toBe(400);
  });

  it('rejects signup values that exceed the field limits', () => {
    const base = { name: 'Valid Name', email: 'limit@example.com', password: 'password123', role: 'customer' as const };
    const invalidInputs = [
      { ...base, name: 'n'.repeat(81) },
      { ...base, password: 'p'.repeat(73) },
      { ...base, password: 'é'.repeat(37) },
      { ...base, role: 'provider' as const, business_name: 'b'.repeat(101), category: 'Care', city: 'Pune' },
      { ...base, role: 'provider' as const, business_name: 'Business', category: 'Care', city: 'c'.repeat(61) },
      { ...base, role: 'provider' as const, business_name: 'Business', category: 'Care', city: 'Pune', description: 'd'.repeat(501) },
    ];

    for (const input of invalidInputs) expect(SignupSchema.safeParse(input).success).toBe(false);
  });

  it('does not return a JWT in auth JSON bodies', async () => {
    const res = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Cookie Only', email: `cookie_${Date.now()}@example.com`, password: 'password123', role: 'customer' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeUndefined();
    expect(res.headers['set-cookie'][0]).toContain('HttpOnly');
  });

  it('rejects malformed UUID route params with 400', async () => {
    const res = await request(app).get('/api/slots/not-a-uuid');
    expect(res.status).toBe(400);
  });

  it('requires authentication for protected booking, provider, and admin routes', async () => {
    const responses = await Promise.all([
      request(app).get('/api/bookings/my'),
      request(app).post('/api/bookings/00000000-0000-4000-8000-000000000001/confirm'),
      request(app).get('/api/provider/dashboard'),
      request(app).get('/api/admin/users'),
    ]);
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401]);
  });
});
