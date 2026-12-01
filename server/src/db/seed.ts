import { fileURLToPath } from 'url';
import path from 'path';
import { pool, query, withTransaction } from './index.js';
import { hashPassword } from '../services/auth.js';
import { logError, logInfo } from '../logger.js';

const providers = [
  ['Dr. Meera Nair', 'meera@raintreeclinic.in', 'Raintree Family Clinic', 'Health & Medical', 'Family medicine and preventive care in Indiranagar.', 'Bengaluru'],
  ['Kabir Malhotra', 'kabir@needleandcomb.in', 'Needle & Comb Studio', 'Beauty & Wellness', 'A small barber studio specialising in classic cuts and beard care.', 'Mumbai'],
  ['Aarav Kulkarni', 'aarav@eastsidefootball.in', 'Eastside Football Grounds', 'Sports & Fitness', 'Five-a-side football and coached small-group sessions.', 'Pune'],
];

const customers = [
  ['Rhea Menon', 'rhea@example.com'],
  ['Ishaan Kapoor', 'ishaan@example.com'],
  ['Tara Desai', 'tara@example.com'],
];

const slots = [
  [0, 1, 9, 0, 'General check-up', 1, '₹700'],
  [1, 1, 10, 30, 'Beard trim and shave', 2, '₹450'],
  [2, 1, 17, 0, 'Turf, 5-a-side football (1 hr)', 10, '₹1,800 per hour'],
  [0, 1, 14, 0, 'Nutrition consultation', 1, '₹900'],
  [0, 2, 9, 30, 'Blood pressure and sugar review', 1, '₹500'],
  [1, 2, 11, 0, 'Scissor cut and wash', 2, '₹650'],
  [2, 2, 16, 0, 'Turf, 5-a-side football (1 hr)', 10, '₹1,800 per hour'],
  [1, 2, 14, 30, 'Hair colour consultation', 1, 'Free consultation'],
  [0, 3, 10, 0, 'Child wellness check', 1, '₹800'],
  [1, 3, 11, 30, 'Classic haircut and wash', 2, '₹600'],
  [2, 3, 15, 0, 'Box cricket nets (90 min)', 12, '₹1,200 per session'],
  [2, 3, 17, 0, 'Football skills session', 8, '₹350 per player'],
];

const bookings = [
  [0, 0, 'confirmed'],
  [1, 1, 'confirmed'],
  [2, 2, 'confirmed'],
  [3, 1, 'pending'],
  [5, 0, 'pending'],
  [6, 2, 'confirmed'],
  [9, 1, 'cancelled'],
];

function indiaTime(daysAhead: number, hour: number, minute: number) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(new Date());
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const date = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + daysAhead));
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour - 5, minute - 30));
}

export async function seedDatabase() {
  await query('DELETE FROM bookings');
  await query('DELETE FROM slots');
  await query('DELETE FROM providers');
  await query('DELETE FROM users');

  const passwordHash = await hashPassword('password123');
  const adminHash = await hashPassword('admin123');

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Daymark Admin', 'admin@daymark.com', $1, 'admin')`,
      [adminHash]
    );

    const providerIds: string[] = [];
    for (const [name, email, business, category, description, city] of providers) {
      const user = await client.query(
        `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'provider') RETURNING id`,
        [name, email, passwordHash]
      );
      const provider = await client.query(
        `INSERT INTO providers (user_id, business_name, category, description, city)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [user.rows[0].id, business, category, description, city]
      );
      providerIds.push(provider.rows[0].id);
    }

    const customerIds: string[] = [];
    for (const [name, email] of customers) {
      const customer = await client.query(
        `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'customer') RETURNING id`,
        [name, email, passwordHash]
      );
      customerIds.push(customer.rows[0].id);
    }

    const slotIds: string[] = [];
    for (const [providerIndex, day, hour, minute, title, capacity, price] of slots) {
      const startsAt = indiaTime(Number(day), Number(hour), Number(minute));
      const durationMinutes = String(title).includes('90 min') ? 90 : 60;
      const slot = await client.query(
        `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, price_note)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [providerIds[Number(providerIndex)], title, startsAt, new Date(startsAt.getTime() + durationMinutes * 60_000), capacity, price]
      );
      slotIds.push(slot.rows[0].id);
    }

    const pastStart = indiaTime(-1, 10, 0);
    const pastSlot = await client.query(
      `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, price_note)
       VALUES ($1, 'Follow-up appointment', $2, $3, 1, 'Included in check-up') RETURNING id`,
      [providerIds[0], pastStart, new Date(pastStart.getTime() + 60 * 60_000)]
    );
    slotIds.push(pastSlot.rows[0].id);

    for (const [slotIndex, customerIndex, status] of bookings) {
      const holdExpiry = status === 'pending' ? new Date(Date.now() + 10 * 60_000) : null;
      await client.query(
        `INSERT INTO bookings (slot_id, customer_id, status, hold_expires_at) VALUES ($1, $2, $3, $4)`,
        [slotIds[Number(slotIndex)], customerIds[Number(customerIndex)], status, holdExpiry]
      );
    }
    await client.query(
      `INSERT INTO bookings (slot_id, customer_id, status) VALUES ($1, $2, 'completed')`,
      [slotIds[12], customerIds[0]]
    );
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  seedDatabase()
    .then(() => logInfo('seed_complete', { providers: 3, upcomingSlots: 12, customers: 3, bookings: 8 }))
    .catch((error) => {
      logError('seed_failed', error);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}