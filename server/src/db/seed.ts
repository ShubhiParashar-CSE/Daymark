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

  const providersData = [
    {
      name: 'Dr. Priya Sharma',
      email: 'priya@careplus.in',
      business_name: 'CarePlus Multi-Speciality Clinic',
      category: 'Health & Medical',
      description: 'General medicine, pediatric care, and preventive health checks.',
      city: 'Bengaluru',
      slot_titles: ['General consultation', 'Preventive health check', 'Pediatric review'],
      price_note: 'From ₹500',
    },
    {
      name: 'Coach Rajesh Kumar',
      email: 'rajesh@velocityturf.in',
      business_name: 'Velocity Turf & Sports Arena',
      category: 'Sports & Fitness',
      description: 'Football, box cricket, and athletic conditioning on professional turf.',
      city: 'Mumbai',
      slot_titles: ['Football turf session', 'Box cricket session', 'Athletic conditioning'],
      price_note: 'From ₹1,000 / hour',
    },
    {
      name: 'Ananya Sen',
      email: 'ananya@luxestudio.in',
      business_name: 'Luxe Studio & Spa',
      category: 'Beauty & Wellness',
      description: 'Hair styling, organic skincare, and restorative wellness treatments.',
      city: 'Delhi NCR',
      slot_titles: ['Signature styling', 'Organic facial', 'Restorative massage'],
      price_note: 'From ₹1,200',
    },
    {
      name: 'Vikram Mehta',
      email: 'vikram@apexmath.in',
      business_name: 'Apex Academy & Learning Hub',
      category: 'Education & Tutoring',
      description: 'Mathematics, physics, and competitive exam coaching.',
      city: 'Bengaluru',
      slot_titles: ['Mathematics coaching', 'Physics doubt-clearing', 'Exam preparation'],
      price_note: 'From ₹400 / session',
    },
    {
      name: 'Dr. Arjun Rao',
      email: 'arjun@wellspring.in',
      business_name: 'Wellspring Family Health',
      category: 'Health & Medical',
      description: 'Family medicine, nutrition guidance, and follow-up consultations.',
      city: 'Mumbai',
      slot_titles: ['Family consultation', 'Nutrition review', 'Follow-up appointment'],
      price_note: 'From ₹600',
    },
  ];

  const customersData = [
    { name: 'Rohit Verma', email: 'rohit@example.com' },
    { name: 'Sneha Patel', email: 'sneha@example.com' },
    { name: 'Amit Shah', email: 'amit@example.com' },
    { name: 'Kavita Rao', email: 'kavita@example.com' },
    { name: 'Rahul Nair', email: 'rahul@example.com' },
    { name: 'Meera Iyer', email: 'meera@example.com' },
    { name: 'Arjun Desai', email: 'arjun@example.com' },
    { name: 'Nisha Kapoor', email: 'nisha@example.com' },
    { name: 'Kabir Joshi', email: 'kabir@example.com' },
    { name: 'Isha Menon', email: 'isha@example.com' },
    { name: 'Dev Malhotra', email: 'dev@example.com' },
    { name: 'Tara Bose', email: 'tara@example.com' },
  ];

  const indiaDateAt = (daysFromToday: number, hour: number, minute: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(new Date());
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value);
    const indiaDay = new Date(Date.UTC(part('year'), part('month') - 1, part('day') + daysFromToday));
    return new Date(Date.UTC(
      indiaDay.getUTCFullYear(),
      indiaDay.getUTCMonth(),
      indiaDay.getUTCDate(),
      hour - 5,
      minute - 30
    ));
  };

  const insertBooking = async (
    client: Parameters<Parameters<typeof withTransaction>[0]>[0],
    slotId: string,
    customerId: string,
    status: 'pending' | 'confirmed' | 'completed' | 'cancelled'
  ) => {
    const holdExpiresAt = status === 'pending'
      ? new Date(Date.now() + 10 * 60_000).toISOString()
      : null;
    await client.query(
      `INSERT INTO bookings (slot_id, customer_id, status, hold_expires_at)
       VALUES ($1, $2, $3, $4)`,
      [slotId, customerId, status, holdExpiresAt]
    );
  };

  await withTransaction(async (client) => {
    // 1. Admin
    await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ('Daymark Admin', 'admin@daymark.com', $1, 'admin')`,
      [adminPasswordHash]
    );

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

    const timeSlots = [
      { hour: 9, minute: 0 },
      { hour: 10, minute: 0 },
      { hour: 11, minute: 30 },
      { hour: 13, minute: 0 },
      { hour: 15, minute: 0 },
    ];
    let futureSlotCount = 0;
    let pastSlotCount = 0;
    let bookingCount = 0;

    for (let providerIndex = 0; providerIndex < providersData.length; providerIndex += 1) {
      const provider = providersData[providerIndex];

      for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
        const dayOffset = dayIndex + 1;
        const slotsPerDay = 3 + ((dayIndex + providerIndex) % 3);

        for (let slotIndex = 0; slotIndex < slotsPerDay; slotIndex += 1) {
          const time = timeSlots[slotIndex];
          const startsAt = indiaDateAt(dayOffset, time.hour, time.minute);
          const durationMinutes = slotIndex % 2 === 0 ? 60 : 30;
          const endsAt = new Date(startsAt.getTime() + durationMinutes * 60_000);
          const isPendingDemo = dayOffset === 1 && providerIndex === 0 && slotIndex === 0;
          const capacity = isPendingDemo
            ? 5
            : 1 + ((providerIndex * 3 + dayIndex * 2 + slotIndex * 5) % 12);
          const pattern = (dayIndex + providerIndex + slotIndex) % 5;
          const occupiedCount = isPendingDemo
            ? 3
            : pattern === 0 || pattern === 4
              ? 0
              : pattern === 1
                ? Math.max(1, capacity - 1)
                : pattern === 2
                  ? capacity
                  : Math.max(1, Math.floor(capacity / 2));
          const title = provider.slot_titles[(dayIndex + slotIndex) % provider.slot_titles.length];
          const slotRes = await client.query<{ id: string }>(
            `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, price_note, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'open')
             RETURNING id`,
            [providerRecords[providerIndex].id, title, startsAt.toISOString(), endsAt.toISOString(), capacity, provider.price_note]
          );
          futureSlotCount += 1;

          for (let bookingIndex = 0; bookingIndex < occupiedCount; bookingIndex += 1) {
            const customerId = customerIds[(providerIndex + dayIndex + slotIndex + bookingIndex) % customerIds.length];
            const status = isPendingDemo && bookingIndex === 0 ? 'pending' : 'confirmed';
            await insertBooking(client, slotRes.rows[0].id, customerId, status);
            bookingCount += 1;
          }

          if (dayOffset === 4 && slotIndex === 0) {
            const cancelledCustomer = customerIds[(providerIndex + dayIndex + 3) % customerIds.length];
            await insertBooking(client, slotRes.rows[0].id, cancelledCustomer, 'cancelled');
            bookingCount += 1;
          }
        }
      }

      for (const pastDay of [-2, -1]) {
        const startsAt = indiaDateAt(pastDay, pastDay === -2 ? 10 : 14, 0);
        const endsAt = new Date(startsAt.getTime() + 60 * 60_000);
        const pastSlotRes = await client.query<{ id: string }>(
          `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, price_note, status)
           VALUES ($1, $2, $3, $4, 6, $5, 'open')
           RETURNING id`,
          [providerRecords[providerIndex].id, provider.slot_titles[0], startsAt.toISOString(), endsAt.toISOString(), provider.price_note]
        );
        pastSlotCount += 1;

        const completedCount = 2 + ((providerIndex + Math.abs(pastDay)) % 3);
        for (let bookingIndex = 0; bookingIndex < completedCount; bookingIndex += 1) {
          const customerId = customerIds[(providerIndex + bookingIndex + Math.abs(pastDay)) % customerIds.length];
          await insertBooking(client, pastSlotRes.rows[0].id, customerId, 'completed');
          bookingCount += 1;
        }
      }
    }

    console.log('✅ Demo seed data successfully inserted:');
    console.log('   - 1 Admin (admin@daymark.com / admin123)');
    console.log(`   - ${providerRecords.length} Providers (password: password123)`);
    console.log(`   - ${customerIds.length} Customers (password: password123)`);
    console.log(`   - ${futureSlotCount} future slots and ${pastSlotCount} historical slots`);
    console.log(`   - ${bookingCount} bookings across open, full, held, completed, and cancelled states`);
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
