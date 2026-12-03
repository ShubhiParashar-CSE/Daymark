import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { Slot, Provider, Booking } from '../types/index.js';

export const CreateSlotSchema = z.object({
  title: z.string().min(2, 'Enter a slot title with at least two characters.').max(100, 'Slot title must be at most 100 characters.'),
  starts_at: z.string().datetime({ message: 'starts_at must be a valid ISO 8601 datetime' }),
  ends_at: z.string().datetime({ message: 'ends_at must be a valid ISO 8601 datetime' }),
  capacity: z.number().int().min(1, 'Capacity must be at least 1').max(500, 'Capacity must be at most 500.'),
  price_note: z.string().max(100, 'Price note must be at most 100 characters.').nullable().optional(),
}).refine((data) => new Date(data.ends_at) > new Date(data.starts_at), {
  message: 'Slot end time must be after start time',
  path: ['ends_at'],
});

export const UpdateSlotSchema = z.object({
  title: z.string().min(2).max(100, 'Slot title must be at most 100 characters.').optional(),
  starts_at: z.string().datetime().optional(),
  ends_at: z.string().datetime().optional(),
  capacity: z.number().int().min(1).max(500, 'Capacity must be at most 500.').optional(),
  price_note: z.string().max(100, 'Price note must be at most 100 characters.').nullable().optional(),
  status: z.enum(['open', 'cancelled']).optional(),
}).refine((data) => {
  if (data.starts_at && data.ends_at) {
    return new Date(data.ends_at) > new Date(data.starts_at);
  }
  return true;
}, {
  message: 'Slot end time must be after start time',
  path: ['ends_at'],
});

export async function getProviderByUserId(userId: string): Promise<Provider> {
  const res = await query<Provider>(
    'SELECT id, user_id, business_name, category, description, city, created_at FROM providers WHERE user_id = $1',
    [userId]
  );
  if (res.rowCount === 0) {
    const error: any = new Error('Provider profile not found for this account');
    error.statusCode = 404;
    throw error;
  }
  return res.rows[0];
}

export async function getProviderDashboard(providerId: string) {
  const upcomingSlotsRes = await query<{ count: string }>(
    `SELECT COUNT(*) as count 
     FROM slots 
     WHERE provider_id = $1 AND starts_at > NOW() AND status = 'open'`,
    [providerId]
  );

  const todayBookingsRes = await query<{ count: string }>(
    `SELECT COUNT(b.id) as count
     FROM bookings b
     JOIN slots s ON b.slot_id = s.id
     WHERE s.provider_id = $1 
       AND s.starts_at >= CURRENT_DATE 
       AND s.starts_at < CURRENT_DATE + INTERVAL '1 day'
       AND b.status IN ('confirmed', 'pending', 'completed')`,
    [providerId]
  );

  const totalActiveBookingsRes = await query<{ count: string }>(
    `SELECT COUNT(b.id) as count
     FROM bookings b
     JOIN slots s ON b.slot_id = s.id
     WHERE s.provider_id = $1 
       AND (b.status = 'confirmed' OR (b.status = 'pending' AND b.hold_expires_at > NOW()))`,
    [providerId]
  );

  const upcomingSlots = await query(
    `SELECT 
       s.id, s.title, s.starts_at, s.ends_at, s.capacity, s.price_note, s.status, s.created_at,
       COUNT(b.id) FILTER (WHERE b.status = 'confirmed' OR (b.status = 'pending' AND b.hold_expires_at > NOW()))::int AS active_bookings_count,
       COUNT(b.id) FILTER (WHERE b.status = 'confirmed')::int AS confirmed_bookings_count
     FROM slots s
     LEFT JOIN bookings b ON s.id = b.slot_id
     WHERE s.provider_id = $1 AND s.starts_at > NOW() - INTERVAL '1 hour'
     GROUP BY s.id
     ORDER BY s.starts_at ASC
     LIMIT 10`,
    [providerId]
  );

  return {
    metrics: {
      upcomingSlotsCount: parseInt(upcomingSlotsRes.rows[0].count, 10),
      todayBookingsCount: parseInt(todayBookingsRes.rows[0].count, 10),
      totalActiveBookingsCount: parseInt(totalActiveBookingsRes.rows[0].count, 10),
    },
    upcomingSlots: upcomingSlots.rows.map((slot) => ({
      ...slot,
      remaining_spots: Math.max(0, slot.capacity - slot.active_bookings_count),
    })),
  };
}

export async function getProviderSlots(providerId: string) {
  const res = await query(
    `SELECT 
       s.id, s.title, s.starts_at, s.ends_at, s.capacity, s.price_note, s.status, s.created_at,
       COUNT(b.id) FILTER (WHERE b.status = 'confirmed' OR (b.status = 'pending' AND b.hold_expires_at > NOW()))::int AS active_bookings_count,
       COUNT(b.id) FILTER (WHERE b.status = 'confirmed')::int AS confirmed_bookings_count,
       COUNT(b.id) FILTER (WHERE b.status = 'completed')::int AS completed_bookings_count
     FROM slots s
     LEFT JOIN bookings b ON s.id = b.slot_id
     WHERE s.provider_id = $1
     GROUP BY s.id
     ORDER BY s.starts_at ASC`,
    [providerId]
  );

  return res.rows.map((slot) => ({
    ...slot,
    remaining_spots: Math.max(0, slot.capacity - slot.active_bookings_count),
  }));
}

export async function createSlot(providerId: string, input: z.infer<typeof CreateSlotSchema>) {
  const startCheck = await query<{ valid: boolean }>(
    'SELECT $1::timestamptz > clock_timestamp() AS valid',
    [input.starts_at]
  );
  if (!startCheck.rows[0].valid) {
    const error: any = new Error('Slot start time must be in the future'); error.statusCode = 400; throw error;
  }
  const res = await query<Slot>(
    `INSERT INTO slots (provider_id, title, starts_at, ends_at, capacity, price_note, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'open')
     RETURNING id, provider_id, title, starts_at, ends_at, capacity, price_note, status, created_at`,
    [
      providerId,
      input.title,
      input.starts_at,
      input.ends_at,
      input.capacity,
      input.price_note || null,
    ]
  );
  return res.rows[0];
}

export async function updateSlot(
  providerId: string,
  slotId: string,
  input: z.infer<typeof UpdateSlotSchema>
) {
  return withTransaction(async (client) => {
    // Lock the slot before checking whether its capacity can shrink.
    const slotRes = await client.query<Slot>(
      'SELECT * FROM slots WHERE id = $1 AND provider_id = $2 FOR UPDATE',
      [slotId, providerId]
    );

    if (slotRes.rowCount === 0) {
      const error: any = new Error('Slot not found or you do not have permission to edit it');
      error.statusCode = 404;
      throw error;
    }

    const currentSlot = slotRes.rows[0];

    if (input.starts_at) {
      // clock_timestamp() is used after the slot lock because NOW() is the transaction start time.
      const startCheck = await client.query<{ valid: boolean }>(
        'SELECT $1::timestamptz > clock_timestamp() AS valid',
        [input.starts_at]
      );
      if (!startCheck.rows[0].valid) {
        const error: any = new Error('Slot start time must be in the future'); error.statusCode = 400; throw error;
      }
    }

    if (input.capacity !== undefined && input.capacity < currentSlot.capacity) {
      const activeRes = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text as count 
         FROM bookings 
         WHERE slot_id = $1 
           AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > NOW()))`,
        [slotId]
      );
      const activeCount = parseInt(activeRes.rows[0].count, 10);
      if (input.capacity < activeCount) {
        const error: any = new Error(
          `Capacity cannot be lower than ${activeCount}, the number of confirmed bookings and active holds.`
        );
        error.statusCode = 400;
        throw error;
      }
    }

    const title = input.title ?? currentSlot.title;
    const starts_at = input.starts_at ?? currentSlot.starts_at;
    const ends_at = input.ends_at ?? currentSlot.ends_at;
    const capacity = input.capacity ?? currentSlot.capacity;
    const price_note = input.price_note !== undefined ? input.price_note : currentSlot.price_note;
    const status = input.status ?? currentSlot.status;

    if (new Date(ends_at) <= new Date(starts_at)) {
      const error: any = new Error('Slot end time must be after start time');
      error.statusCode = 400;
      throw error;
    }

    const updateRes = await client.query<Slot>(
      `UPDATE slots
       SET title = $1, starts_at = $2, ends_at = $3, capacity = $4, price_note = $5, status = $6
       WHERE id = $7
       RETURNING id, provider_id, title, starts_at, ends_at, capacity, price_note, status, created_at`,
      [title, starts_at, ends_at, capacity, price_note, status, slotId]
    );

    if (status === 'cancelled' && currentSlot.status !== 'cancelled') {
      await client.query(
        `UPDATE bookings
         SET status = 'cancelled', updated_at = NOW()
         WHERE slot_id = $1 AND status IN ('pending', 'confirmed')`,
        [slotId]
      );
    }

    return updateRes.rows[0];
  });
}

export async function cancelSlot(providerId: string, slotId: string) {
  return withTransaction(async (client) => {
    const slotRes = await client.query<Slot>(
      'SELECT * FROM slots WHERE id = $1 AND provider_id = $2 FOR UPDATE',
      [slotId, providerId]
    );

    if (slotRes.rowCount === 0) {
      const error: any = new Error('Slot not found or you do not have permission to cancel it');
      error.statusCode = 404;
      throw error;
    }

    const updateRes = await client.query<Slot>(
      `UPDATE slots
       SET status = 'cancelled'
       WHERE id = $1
       RETURNING id, provider_id, title, starts_at, ends_at, capacity, price_note, status, created_at`,
      [slotId]
    );

    const bookingsRes = await client.query(
      `UPDATE bookings
       SET status = 'cancelled', updated_at = NOW()
       WHERE slot_id = $1 AND status IN ('pending', 'confirmed')
       RETURNING id, customer_id, status`,
      [slotId]
    );

    return {
      slot: updateRes.rows[0],
      cancelledBookingsCount: bookingsRes.rowCount || 0,
    };
  });
}

export async function getSlotBookings(providerId: string, slotId: string) {
  const slotRes = await query('SELECT id FROM slots WHERE id = $1 AND provider_id = $2', [
    slotId,
    providerId,
  ]);
  if (slotRes.rowCount === 0) {
    const error: any = new Error('Slot not found or you do not have permission to view its bookings');
    error.statusCode = 404;
    throw error;
  }

  const res = await query(
    `SELECT 
       b.id, b.slot_id, b.customer_id, b.status, b.hold_expires_at, b.created_at, b.updated_at,
       u.name as customer_name, u.email as customer_email
     FROM bookings b
     JOIN users u ON b.customer_id = u.id
     WHERE b.slot_id = $1
     ORDER BY b.created_at DESC`,
    [slotId]
  );

  return res.rows;
}

export async function markBookingCompleted(providerId: string, bookingId: string) {
  return withTransaction(async (client) => {
    // Lock the booking before changing its state.
    const bookingRes = await client.query<Booking>(
      `SELECT b.*, s.provider_id
       FROM bookings b
       JOIN slots s ON b.slot_id = s.id
       WHERE b.id = $1 FOR UPDATE`,
      [bookingId]
    );

    if (bookingRes.rowCount === 0) {
      const error: any = new Error('Booking not found');
      error.statusCode = 404;
      throw error;
    }

    const booking: any = bookingRes.rows[0];
    if (booking.provider_id !== providerId) {
      const error: any = new Error('You do not have permission to manage this booking');
      error.statusCode = 403;
      throw error;
    }

    if (booking.status !== 'confirmed') {
      const error: any = new Error(
        `Only confirmed bookings can be marked as completed. Current status is '${booking.status}'`
      );
      error.statusCode = 400;
      throw error;
    }

    const slotRes = await client.query<{ starts_at: Date }>(
      'SELECT starts_at FROM slots WHERE id=$1',
      [booking.slot_id]
    );
    if (slotRes.rowCount === 0) {
      const error: any = new Error('Slot not found');
      error.statusCode = 404;
      throw error;
    }

    const startedCheck = await client.query<{ started: boolean }>(
      'SELECT $1::timestamptz <= clock_timestamp() AS started',
      [slotRes.rows[0].starts_at]
    );
    if (!startedCheck.rows[0].started) {
      const error: any = new Error('A booking can only be marked completed after the slot has started');
      error.statusCode = 400;
      throw error;
    }

    const updated = await client.query<Booking>(
      `UPDATE bookings
       SET status = 'completed', updated_at = NOW()
       WHERE id = $1
       RETURNING id, slot_id, customer_id, status, hold_expires_at, created_at, updated_at`,
      [bookingId]
    );

    return updated.rows[0];
  });
}
