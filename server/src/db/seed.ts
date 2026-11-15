import { fileURLToPath } from 'url';
import path from 'path';
import { pool, query, withTransaction } from './index.js';
import { hashPassword } from '../services/auth.js';

export async function seedDatabase() {
  console.log('🌱 Starting database seed...');

  // Clean existing data in order
  await query('DELETE FROM bookings');
  await query('DELETE FROM slots');
  await query('DELETE FROM providers');
  await query('DELETE FROM users');

  const defaultPasswordHash = await hashPassword('password123');
  const adminPasswordHash = await hashPassword('admin123');

  await withTransaction(async (client) => {
    // 1. Admin
    await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Daymark Admin', 'admin@daymark.com', $1, 'admin')`,
      [adminPasswordHash]
    );

    // 2. Providers
    const providersData = [
      {
        name: 'Dr. Priya Sharma',
        email: 'priya@careplus.in',
        business_name: 'CarePlus Multi-Speciality Clinic',
        category: 'Health & Medical',
        description: 'Comprehensive general medicine, pediatric care, and preventive health checks.',
        city: 'Bengaluru',
      },
      {
        name: 'Coach Rajesh Kumar',
        email: 'rajesh@velocityturf.in',
        business_name: 'Velocity Turf & Sports Arena',
        category: 'Sports & Fitness',
        description: 'FIFA-grade artificial turf for football, box cricket, and athletic conditioning.',
        city: 'Bengaluru',
      },
      {
        name: 'Ananya Sen',
        email: 'ananya@luxestudio.in',
        business_name: 'Luxe Studio & Spa',
        category: 'Beauty & Wellness',
        description: 'Premium hair styling, organic skincare, and holistic wellness treatments.',
        city: 'Mumbai',
      },
      {
        name: 'Vikram Mehta',
        email: 'vikram@apexmath.in',
        business_name: 'Apex Academy & Learning Hub',
        category: 'Education & Tutoring',
        description: 'Advanced mathematics, physics mentoring, and competitive exam coaching.',
        city: 'Bengaluru',
      },
    ];

    const providerRecords: { id: string; user_id: string; business_name: string }[] = [];

    for (const p of providersData) {
      const uRes = await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'provider')
         RETURNING id`,
        [p.name, p.email, defaultPasswordHash]
      );
      const userId = uRes.rows[0].id;

      const pRes = await client.query(
        `INSERT INTO providers (user_id, business_name, category, description, city)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, user_id, business_name`,
        [userId, p.business_name, p.category, p.description, p.city]
      );
      providerRecords.push(pRes.rows[0]);
    }

    // 3. Customers
    const customersData = [
      { name: 'Rohit Verma', email: 'rohit@example.com' },
      { name: 'Sneha Patel', email: 'sneha@example.com' },
      { name: 'Amit Shah', email: 'amit@example.com' },
      { name: 'Kavita Rao', email: 'kavita@example.com' },
      { name: 'Rahul Nair', email: 'rahul@example.com' },
    ];

    const customerIds: string[] = [];
    for (const c of customersData) {
      const cRes = await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ($1, $2, $3, 'customer')
         RETURNING id`,
        [c.name, c.email, defaultPasswordHash]
      );
      customerIds.push(cRes.rows[0].id);
    }

    // 4. Slots (Upcoming relative to now)
    const now = new Date();
    // Helper to get future date at specific hour
    const getSlotTime = (daysAhead: number, startHour: number, durationHours: number = 1) => {
      const d = new Date(now);
      d.setDate(d.getDate() + daysAhead);
      d.setHours(startHour, 0, 0, 0);
      const ends = new Date(d);
      ends.setHours(startHour + durationHours, 0, 0, 0);
      return { starts_at: d.toISOString(), ends_at: ends.toISOString() };
    };

    const slotsData = [
      // CarePlus Clinic
      {
        provider_id: providerRecords[0].id,
        title: 'Morning General Consultation',
        ...getSlotTime(1, 9, 1),
        capacity: 3,
        price_note: '₹500 consultation fee',
      },
      {
        provider_id: providerRecords[0].id,
        title: 'Pediatric Health Checkup',
        ...getSlotTime(1, 11, 1),
        capacity: 2,
        price_note: '₹700 consultation fee',
      },
      {
        provider_id: providerRecords[0].id,
        title: 'Evening Health Review',
        ...getSlotTime(2, 17, 1),
        capacity: 4,
        price_note: '₹500 consultation fee',
      },

      // Velocity Turf
      {
        provider_id: providerRecords[1].id,
        title: '5v5 Football Turf - Morning Slot',
        ...getSlotTime(1, 6, 2),
        capacity: 10,
        price_note: '₹1200 / hr per team',
      },
      {
        provider_id: providerRecords[1].id,
        title: 'Prime Evening Football Match',
        ...getSlotTime(1, 19, 2),
        capacity: 10,
        price_note: '₹1500 / hr per team',
      },
      {
        provider_id: providerRecords[1].id,
        title: 'Weekend Cricket Nets & Box Cricket',
        ...getSlotTime(2, 8, 2),
        capacity: 8,
        price_note: '₹1000 / hr',
      },

      // Luxe Studio
      {
        provider_id: providerRecords[2].id,
        title: 'Signature Haircut & Styling Session',
        ...getSlotTime(1, 14, 1),
        capacity: 1,
        price_note: '₹1200 styling package',
      },
      {
        provider_id: providerRecords[2].id,
        title: 'Deep Cleansing Organic Facial',
        ...getSlotTime(2, 12, 1),
        capacity: 2,
        price_note: '₹2500 glow treatment',
      },

      // Apex Academy
      {
        provider_id: providerRecords[3].id,
        title: 'Calculus & Linear Algebra Masterclass',
        ...getSlotTime(1, 16, 2),
        capacity: 5,
        price_note: '₹400 / session',
      },
      {
        provider_id: providerRecords[3].id,
        title: '1-on-1 Physics Doubt Clearing',
        ...getSlotTime(2, 10, 1),
        capacity: 1,
        price_note: '₹800 / session',
      },
    ];

    const slotRecords: { id: string; provider_id: string; capacity: number }[] = [];
    for (const s of slotsData) {
      const sRes = await client.query(
        `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, price_note, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'open')
         RETURNING id, provider_id, capacity`,
        [s.provider_id, s.title, s.starts_at, s.ends_at, s.capacity, s.price_note]
      );
      slotRecords.push(sRes.rows[0]);
    }

    // 5. Initial demo bookings
    // Rohit booked CarePlus morning slot (confirmed)
    await client.query(
      `INSERT INTO bookings (slot_id, customer_id, status, hold_expires_at)
       VALUES ($1, $2, 'confirmed', NULL)`,
      [slotRecords[0].id, customerIds[0]]
    );

    // Sneha booked Velocity Turf morning slot (confirmed)
    await client.query(
      `INSERT INTO bookings (slot_id, customer_id, status, hold_expires_at)
       VALUES ($1, $2, 'confirmed', NULL)`,
      [slotRecords[3].id, customerIds[1]]
    );

    // Amit booked Luxe Studio haircut (pending with hold)
    const holdExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    await client.query(
      `INSERT INTO bookings (slot_id, customer_id, status, hold_expires_at)
       VALUES ($1, $2, 'pending', $3)`,
      [slotRecords[6].id, customerIds[2], holdExpiresAt]
    );

    console.log('✅ Demo seed data successfully inserted:');
    console.log(`   - 1 Admin (admin@daymark.com / admin123)`);
    console.log(`   - ${providerRecords.length} Providers (password: password123)`);
    console.log(`   - ${customerIds.length} Customers (password: password123)`);
    console.log(`   - ${slotRecords.length} Slots across Bengaluru & Mumbai`);
    console.log(`   - 3 Initial demo bookings (2 confirmed, 1 pending)`);
  });
}

// Direct execution
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  seedDatabase()
    .then(() => {
      console.log('✨ Seed complete.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('❌ Seed failed:', err);
      process.exit(1);
    });
}
