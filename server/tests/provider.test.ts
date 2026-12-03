import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { pool, query } from '../src/db/index.js';
import { runMigrations } from '../src/db/migrate.js';
import { CreateSlotSchema, UpdateSlotSchema } from '../src/services/provider.js';
import { getSlotById } from '../src/services/bookingEngine.js';

describe('Provider Slots & Management API', () => {
  let providerCookie: string[];
  let anotherProviderCookie: string[];
  let customerCookie: string[];
  let customerId: string;
  let testSlotId: string;
  let providerUserId: string;
  let providerId: string;
  let adminCookie: string[];

  beforeAll(async () => {
    await runMigrations();

    const pRes = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Dr. John Provider',
        email: `p1_${Date.now()}@test.com`,
        password: 'password123',
        role: 'provider',
        business_name: 'John Dental Clinic',
        category: 'Health & Medical',
        description: 'Dental healthcare',
        city: 'Bengaluru',
      });
    providerCookie = pRes.headers['set-cookie'];
    providerUserId = pRes.body.user.id;
    providerId = pRes.body.provider.id;

    const adminSignup = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Provider Test Admin', email: `provider_admin_${Date.now()}@test.com`, password: 'password123', role: 'customer' });
    await query("UPDATE users SET role = 'admin' WHERE id = $1", [adminSignup.body.user.id]);
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: adminSignup.body.user.email, password: 'password123' });
    adminCookie = adminLogin.headers['set-cookie'];

    const p2Res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Coach Sam Provider',
        email: `p2_${Date.now()}@test.com`,
        password: 'password123',
        role: 'provider',
        business_name: 'Sam Sports Arena',
        category: 'Sports & Fitness',
        description: 'Football and tennis',
        city: 'Bengaluru',
      });
    anotherProviderCookie = p2Res.headers['set-cookie'];

    const cRes = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Charlie Customer',
        email: `c1_${Date.now()}@test.com`,
        password: 'password123',
        role: 'customer',
      });
    customerCookie = cRes.headers['set-cookie'];
    customerId = cRes.body.user.id;
  });

  afterAll(async () => {
    await pool.end();
  });

  it('rejects slot fields over their create and update limits', () => {
    const createBase = {
      title: 'Valid title',
      starts_at: '2030-01-01T10:00:00.000Z',
      ends_at: '2030-01-01T11:00:00.000Z',
      capacity: 1,
    };
    const createInputs = [
      { ...createBase, title: 't'.repeat(101) },
      { ...createBase, capacity: 501 },
      { ...createBase, price_note: 'p'.repeat(101) },
    ];
    const updateInputs = [
      { title: 't'.repeat(101) },
      { capacity: 501 },
      { price_note: 'p'.repeat(101) },
    ];

    for (const input of createInputs) expect(CreateSlotSchema.safeParse(input).success).toBe(false);
    for (const input of updateInputs) expect(UpdateSlotSchema.safeParse(input).success).toBe(false);
  });

  it('allows provider to view dashboard metrics', async () => {
    const res = await request(app)
      .get('/api/provider/dashboard')
      .set('Cookie', providerCookie);

    expect(res.status).toBe(200);
    expect(res.body.metrics).toBeDefined();
    expect(res.body.metrics.upcomingSlotsCount).toBeDefined();
    expect(res.body.provider).toBeDefined();
  });

  it('rejects customer from accessing provider dashboard with 403 Forbidden', async () => {
    const res = await request(app)
      .get('/api/provider/dashboard')
      .set('Cookie', customerCookie);

    expect(res.status).toBe(403);
  });

  it('hides and prevents booking a provider slot while its account is deactivated', async () => {
    const slotRes = await query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, status)
       VALUES ($1, 'Inactive Provider Slot', NOW() + INTERVAL '2 days', NOW() + INTERVAL '2 days 1 hour', 1, 'open')
       RETURNING id`,
      [providerId]
    );
    const slotId = slotRes.rows[0].id;

    const deactivated = await request(app)
      .patch(`/api/admin/users/${providerUserId}/toggle-active`)
      .set('Cookie', adminCookie);

    const inactiveOwner = await query(
      `SELECT u.is_active FROM slots s
       JOIN providers p ON p.id = s.provider_id
       JOIN users u ON u.id = p.user_id WHERE s.id = $1`,
      [slotId]
    );
    await expect(getSlotById(slotId)).rejects.toMatchObject({ statusCode: 404 });
    const searchRes = await request(app).get('/api/slots').query({ search: 'Inactive Provider Slot' });
    const byIdRes = await request(app).get(`/api/slots/${slotId}`);
    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Cookie', customerCookie)
      .send({ slot_id: slotId });

    const reactivated = await request(app)
      .patch(`/api/admin/users/${providerUserId}/toggle-active`)
      .set('Cookie', adminCookie);
    const restoredSearch = await request(app).get('/api/slots').query({ search: 'Inactive Provider Slot' });
    const restoredById = await request(app).get(`/api/slots/${slotId}`);
    const restoredBooking = await request(app)
      .post('/api/bookings')
      .set('Cookie', customerCookie)
      .send({ slot_id: slotId });
    const ownerState = await query(
      `SELECT p.user_id, u.is_active FROM slots s
       JOIN providers p ON p.id = s.provider_id
       JOIN users u ON u.id = p.user_id WHERE s.id = $1`,
      [slotId]
    );

    expect(deactivated.status).toBe(200);
    expect(deactivated.body.user.is_active).toBe(false);
    expect(inactiveOwner.rows[0].is_active).toBe(false);
    expect(ownerState.rows[0]).toEqual({ user_id: providerUserId, is_active: true });
    expect(searchRes.body.slots.some((slot: any) => slot.id === slotId)).toBe(false);
    expect(byIdRes.status, JSON.stringify(byIdRes.body)).toBe(404);
    expect(bookingRes.status).toBe(409);
    expect(reactivated.status).toBe(200);
    expect(restoredSearch.body.slots.some((slot: any) => slot.id === slotId)).toBe(true);
    expect(restoredById.status).toBe(200);
    expect(restoredBooking.status).toBe(201);
  });

  it('allows provider to create a new slot', async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 2);
    tomorrow.setHours(10, 0, 0, 0);

    const ends = new Date(tomorrow);
    ends.setHours(11, 0, 0, 0);

    const res = await request(app)
      .post('/api/provider/slots')
      .set('Cookie', providerCookie)
      .send({
        title: 'Tooth Extraction & Cleaning',
        starts_at: tomorrow.toISOString(),
        ends_at: ends.toISOString(),
        capacity: 3,
        price_note: '₹1500 procedure',
      });

    expect(res.status).toBe(201);
    expect(res.body.slot).toBeDefined();
    expect(res.body.slot.title).toBe('Tooth Extraction & Cleaning');
    expect(res.body.slot.capacity).toBe(3);
    testSlotId = res.body.slot.id;
  });

  it('rejects creating a slot that starts in the past', async () => {
    const past = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const ends = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const res = await request(app)
      .post('/api/provider/slots')
      .set('Cookie', providerCookie)
      .send({ title: 'Past Slot', starts_at: past, ends_at: ends, capacity: 2 });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('future');
  });

  it('allows provider to list their slots with remaining capacity', async () => {
    const res = await request(app)
      .get('/api/provider/slots')
      .set('Cookie', providerCookie);

    expect(res.status).toBe(200);
    expect(res.body.slots.length).toBeGreaterThan(0);
    const found = res.body.slots.find((s: any) => s.id === testSlotId);
    expect(found).toBeDefined();
    expect(found.remaining_spots).toBe(3);
  });

  it('keeps per-slot attendee counts and capacity aligned with real booking states', async () => {
    const startsAt = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
    const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000);
    const slotRes = await request(app)
      .post('/api/provider/slots')
      .set('Cookie', providerCookie)
      .send({
        title: 'Booking Count Verification',
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        capacity: 5,
      });
    expect(slotRes.status).toBe(201);

    const pendingCustomer = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Pending Customer', email: `pending_${Date.now()}@test.com`, password: 'password123', role: 'customer' });
    const completedCustomer = await request(app)
      .post('/api/auth/signup')
      .send({ name: 'Completed Customer', email: `completed_${Date.now()}@test.com`, password: 'password123', role: 'customer' });
    const slotId = slotRes.body.slot.id;

    await query(
      `INSERT INTO bookings (slot_id, customer_id, status, hold_expires_at)
       VALUES ($1, $2, 'confirmed', NULL),
              ($1, $3, 'pending', NOW() + INTERVAL '10 minutes'),
              ($1, $4, 'completed', NULL)`,
      [slotId, customerId, pendingCustomer.body.user.id, completedCustomer.body.user.id]
    );

    const slotsRes = await request(app)
      .get('/api/provider/slots')
      .set('Cookie', providerCookie);
    const slot = slotsRes.body.slots.find((item: any) => item.id === slotId);
    expect(slot.confirmed_bookings_count).toBe(1);
    expect(slot.completed_bookings_count).toBe(1);
    expect(slot.active_bookings_count).toBe(2);
    expect(slot.remaining_spots).toBe(slot.capacity - slot.active_bookings_count);

    const attendeesRes = await request(app)
      .get(`/api/provider/slots/${slotId}/bookings`)
      .set('Cookie', providerCookie);
    expect(attendeesRes.body.bookings).toHaveLength(3);
  });

  it('allows provider to update slot details and increase capacity', async () => {
    const res = await request(app)
      .patch(`/api/provider/slots/${testSlotId}`)
      .set('Cookie', providerCookie)
      .send({
        title: 'Comprehensive Dental Cleaning',
        capacity: 4,
      });

    expect(res.status).toBe(200);
    expect(res.body.slot.title).toBe('Comprehensive Dental Cleaning');
    expect(res.body.slot.capacity).toBe(4);
  });

  it('prevents another provider from updating or accessing this slot', async () => {
    const res = await request(app)
      .patch(`/api/provider/slots/${testSlotId}`)
      .set('Cookie', anotherProviderCookie)
      .send({
        title: 'Hacked Title',
      });

    expect(res.status).toBe(404);
    const attendeeRes = await request(app)
      .get(`/api/provider/slots/${testSlotId}/bookings`)
      .set('Cookie', anotherProviderCookie);
    expect(attendeeRes.status).toBe(404);
    const cancelRes = await request(app)
      .post(`/api/provider/slots/${testSlotId}/cancel`)
      .set('Cookie', anotherProviderCookie);
    expect(cancelRes.status).toBe(404);
  });

  it('rejects reducing capacity below active bookings count', async () => {
    const c2Res = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Second Customer',
        email: `c2_${Date.now()}@test.com`,
        password: 'password123',
        role: 'customer',
      });
    const secondCustId = c2Res.body.user.id;

    await query(
      `INSERT INTO bookings (slot_id, customer_id, status)
       VALUES ($1, $2, 'confirmed'), ($1, $3, 'confirmed')`,
      [testSlotId, customerId, secondCustId]
    );

    const res = await request(app)
      .patch(`/api/provider/slots/${testSlotId}`)
      .set('Cookie', providerCookie)
      .send({
        capacity: 1,
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Capacity cannot be lower than 2');
  });

  it('allows provider to view attendees/bookings for their slot', async () => {
    const res = await request(app)
      .get(`/api/provider/slots/${testSlotId}/bookings`)
      .set('Cookie', providerCookie);

    expect(res.status).toBe(200);
    expect(res.body.bookings.length).toBeGreaterThanOrEqual(1);
    const charlie = res.body.bookings.find((b: any) => b.customer_name === 'Charlie Customer');
    expect(charlie).toBeDefined();
    expect(charlie.status).toBe('confirmed');
  });

  it('allows provider to mark a confirmed booking as completed after it starts', async () => {
    const bookingsRes = await request(app)
      .get(`/api/provider/slots/${testSlotId}/bookings`)
      .set('Cookie', providerCookie);

    const bookingId = bookingsRes.body.bookings[0].id;

    await query(`UPDATE slots SET starts_at=NOW()-INTERVAL '1 hour', ends_at=NOW()-INTERVAL '30 minutes' WHERE id=$1`, [testSlotId]);

    const res = await request(app)
      .post(`/api/provider/bookings/${bookingId}/complete`)
      .set('Cookie', providerCookie);

    expect(res.status).toBe(200);
    expect(res.body.booking.status).toBe('completed');
  });

  it('rejects marking a confirmed booking completed before the slot starts', async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(10, 0, 0, 0);

    const ends = new Date(tomorrow);
    ends.setHours(11, 0, 0, 0);

    const slotRes = await request(app)
      .post('/api/provider/slots')
      .set('Cookie', providerCookie)
      .send({
        title: 'Future Slot for Booking Completion Test',
        starts_at: tomorrow.toISOString(),
        ends_at: ends.toISOString(),
        capacity: 2,
      });
    expect(slotRes.status).toBe(201);

    const futureSlotId = slotRes.body.slot.id;

    const customerRes = await request(app)
      .post('/api/auth/signup')
      .send({
        name: 'Test Customer',
        email: `testc_${Date.now()}@example.com`,
        password: 'password123',
        role: 'customer',
      });
    const testCustomerId = customerRes.body.user.id;

    await query(
      `INSERT INTO bookings (slot_id, customer_id, status)
       VALUES ($1, $2, 'confirmed')`,
      [futureSlotId, testCustomerId]
    );

    const bookingsRes = await request(app)
      .get(`/api/provider/slots/${futureSlotId}/bookings`)
      .set('Cookie', providerCookie);

    const bookingId = bookingsRes.body.bookings[0].id;

    const res = await request(app)
      .post(`/api/provider/bookings/${bookingId}/complete`)
      .set('Cookie', providerCookie);

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('only be marked completed after the slot has started');
  });

  it('cancelling a slot automatically cancels its active bookings', async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 3);
    const ends = new Date(tomorrow);
    ends.setHours(tomorrow.getHours() + 1);

    const slotRes = await request(app)
      .post('/api/provider/slots')
      .set('Cookie', providerCookie)
      .send({
        title: 'Slot to Cancel',
        starts_at: tomorrow.toISOString(),
        ends_at: ends.toISOString(),
        capacity: 2,
      });

    const cancelSlotId = slotRes.body.slot.id;

    await query(
      `INSERT INTO bookings (slot_id, customer_id, status)
       VALUES ($1, $2, 'confirmed')`,
      [cancelSlotId, customerId]
    );

    const cancelRes = await request(app)
      .post(`/api/provider/slots/${cancelSlotId}/cancel`)
      .set('Cookie', providerCookie);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.slot.status).toBe('cancelled');
    expect(cancelRes.body.cancelledBookingsCount).toBe(1);

    const bCheck = await query('SELECT status FROM bookings WHERE slot_id = $1', [cancelSlotId]);
    expect(bCheck.rows[0].status).toBe('cancelled');
  });
});
