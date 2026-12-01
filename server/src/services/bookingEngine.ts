import { PoolClient } from 'pg';
import { query, pool, withTransaction } from '../db/index.js';
import { Booking, BookingStatus, Slot, UserRole } from '../types/index.js';

// Allowed booking state changes.
export const ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ['confirmed', 'cancelled', 'expired'],
  confirmed: ['cancelled', 'completed'],
  cancelled: [],
  expired: [],
  completed: [],
};

export function validateTransition(currentStatus: BookingStatus, nextStatus: BookingStatus) {
  const allowed = ALLOWED_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    const error: any = new Error(
      `Invalid booking state transition from '${currentStatus}' to '${nextStatus}'`
    );
    error.statusCode = 400;
    throw error;
  }
}

export interface SlotSearchParams {
  category?: string;
  city?: string;
  date?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export async function searchOpenSlots(params: SlotSearchParams) {
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(50, Math.max(1, params.limit || 10));
  const offset = (page - 1) * limit;

  const conditions: string[] = ["s.status = 'open'", 's.starts_at > NOW()'];
  const values: any[] = [];
  let paramIdx = 1;

  if (params.category) {
    conditions.push(`p.category = $${paramIdx++}`);
    values.push(params.category);
  }

  if (params.city) {
    conditions.push(`p.city ILIKE $${paramIdx++}`);
    values.push(params.city);
  }

  if (params.date) {
    conditions.push(`DATE(s.starts_at AT TIME ZONE 'Asia/Kolkata') = $${paramIdx++}::date`);
    values.push(params.date);
  }

  if (params.search) {
    conditions.push(`(s.title ILIKE $${paramIdx} OR p.business_name ILIKE $${paramIdx})`);
    paramIdx++;
    values.push(`%${params.search}%`);
  }

  const whereClause = conditions.join(' AND ');

  const countSql = `
    SELECT COUNT(DISTINCT s.id)::int as total
    FROM slots s
    JOIN providers p ON s.provider_id = p.id
    WHERE ${whereClause}
  `;
  const countRes = await query<{ total: number }>(countSql, values);
  const total = countRes.rows[0]?.total || 0;

  const slotsSql = `
    SELECT 
      s.id, s.provider_id, s.title, s.starts_at, s.ends_at, s.capacity, s.price_note, s.status, s.created_at,
      p.business_name, p.category, p.description as provider_description, p.city,
      COUNT(b.id) FILTER (WHERE b.status = 'confirmed' OR (b.status = 'pending' AND b.hold_expires_at > NOW()))::int AS active_bookings_count
    FROM slots s
    JOIN providers p ON s.provider_id = p.id
    LEFT JOIN bookings b ON s.id = b.slot_id
    WHERE ${whereClause}
    GROUP BY s.id, p.id
    ORDER BY s.starts_at ASC
    LIMIT $${paramIdx++} OFFSET $${paramIdx++}
  `;

  const slotsRes = await query(slotsSql, [...values, limit, offset]);

  const slots = slotsRes.rows.map((row) => ({
    ...row,
    remaining_spots: Math.max(0, row.capacity - row.active_bookings_count),
  }));

  return {
    slots,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getSlotById(slotId: string) {
  const sql = `
    SELECT 
      s.id, s.provider_id, s.title, s.starts_at, s.ends_at, s.capacity, s.price_note, s.status, s.created_at,
      p.business_name, p.category, p.description as provider_description, p.city,
      COUNT(b.id) FILTER (WHERE b.status = 'confirmed' OR (b.status = 'pending' AND b.hold_expires_at > NOW()))::int AS active_bookings_count
    FROM slots s
    JOIN providers p ON s.provider_id = p.id
    LEFT JOIN bookings b ON s.id = b.slot_id
    WHERE s.id = $1
    GROUP BY s.id, p.id
  `;
  const res = await query(sql, [slotId]);
  if (res.rowCount === 0) {
    const error: any = new Error('Slot not found');
    error.statusCode = 404;
    throw error;
  }
  const row = res.rows[0];
  return {
    ...row,
    remaining_spots: Math.max(0, row.capacity - row.active_bookings_count),
  };
}

export async function createBooking(customerId: string, slotId: string): Promise<Booking> {
  return withTransaction(async (client: PoolClient) => {
    // The slot lock serializes booking attempts for its remaining capacity.
    const slotRes = await client.query<Slot>(
      'SELECT id, provider_id, title, starts_at, ends_at, capacity, status FROM slots WHERE id = $1 FOR UPDATE',
      [slotId]
    );

    if (slotRes.rowCount === 0) {
      const error: any = new Error('Slot not found');
      error.statusCode = 404;
      throw error;
    }

    const slot = slotRes.rows[0];

    await client.query(
      `UPDATE bookings
       SET status = 'expired', updated_at = NOW()
       WHERE slot_id = $1 AND customer_id = $2
         AND status = 'pending' AND hold_expires_at <= NOW()`,
      [slotId, customerId]
    );

    if (slot.status !== 'open') {
      const error: any = new Error('This slot has been cancelled and is no longer available');
      error.statusCode = 409;
      throw error;
    }

    if (new Date(slot.starts_at) <= new Date()) {
      const error: any = new Error('Cannot book a slot that has already started or is in the past');
      error.statusCode = 400;
      throw error;
    }

    const existingActiveRes = await client.query(
      `SELECT id, status, hold_expires_at 
       FROM bookings 
       WHERE slot_id = $1 AND customer_id = $2 
         AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > NOW()))`,
      [slotId, customerId]
    );

    if (existingActiveRes.rowCount && existingActiveRes.rowCount > 0) {
      const error: any = new Error('You already have an active booking or pending hold for this slot');
      error.statusCode = 409;
      throw error;
    }

    // Only confirmed bookings and unexpired holds use capacity.
    const activeCountRes = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text as count 
       FROM bookings 
       WHERE slot_id = $1 
         AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > NOW()))`,
      [slotId]
    );

    const activeCount = parseInt(activeCountRes.rows[0].count, 10);

    if (activeCount >= slot.capacity) {
      const error: any = new Error('This slot was just taken. No remaining spots.');
      error.statusCode = 409;
      throw error;
    }

    // Each pending booking gets a ten-minute hold.
    const insertRes = await client.query<Booking>(
      `INSERT INTO bookings (slot_id, customer_id, status, hold_expires_at, created_at, updated_at)
       VALUES ($1, $2, 'pending', NOW() + INTERVAL '10 minutes', NOW(), NOW())
       RETURNING id, slot_id, customer_id, status, hold_expires_at,
         GREATEST(0, FLOOR(EXTRACT(EPOCH FROM hold_expires_at - NOW())))::int AS hold_seconds_remaining,
         created_at, updated_at`,
      [slotId, customerId]
    );

    return insertRes.rows[0];
  });
}

export async function confirmBooking(customerId: string, bookingId: string): Promise<Booking> {
  return withTransaction(async (client: PoolClient) => {
    // Lock the booking row before checking or changing its state.
    const bookingRes = await client.query<Booking>(
      'SELECT * FROM bookings WHERE id = $1 FOR UPDATE',
      [bookingId]
    );

    if (bookingRes.rowCount === 0) {
      const error: any = new Error('Booking not found');
      error.statusCode = 404;
      throw error;
    }

    const booking = bookingRes.rows[0];

    if (booking.customer_id !== customerId) {
      const error: any = new Error('You do not have permission to confirm this booking');
      error.statusCode = 403;
      throw error;
    }

    if (booking.status !== 'pending') {
      const error: any = new Error(`Booking is not in pending status (current status: ${booking.status})`);
      error.statusCode = 400;
      throw error;
    }

    // Confirmation is allowed only while the hold is valid.
    if (!booking.hold_expires_at || new Date(booking.hold_expires_at) <= new Date()) {
      await client.query("UPDATE bookings SET status = 'expired', updated_at = NOW() WHERE id = $1", [
        bookingId,
      ]);
      const error: any = new Error('The 10-minute hold for this booking has expired');
      error.statusCode = 409;
      throw error;
    }

    validateTransition(booking.status, 'confirmed');

    const updatedRes = await client.query<Booking>(
      `UPDATE bookings
       SET status = 'confirmed', hold_expires_at = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING id, slot_id, customer_id, status, hold_expires_at, created_at, updated_at`,
      [bookingId]
    );

    return updatedRes.rows[0];
  });
}

export async function cancelBooking(
  userId: string,
  userRole: UserRole,
  bookingId: string
): Promise<Booking> {
  return withTransaction(async (client: PoolClient) => {
    // Lock the booking row before checking or changing its state.
    const bookingRes = await client.query(
      `SELECT b.*
       FROM bookings b
       WHERE b.id = $1
       FOR UPDATE OF b`,
      [bookingId]
    );

    if (bookingRes.rowCount === 0) {
      const error: any = new Error('Booking not found');
      error.statusCode = 404;
      throw error;
    }

    const booking = bookingRes.rows[0];

    let isOwnerProvider = false;
    if (userRole === 'provider') {
      const ownerRes = await client.query(
        `SELECT p.user_id
         FROM slots s JOIN providers p ON p.id = s.provider_id
         WHERE s.id = $1`,
        [booking.slot_id]
      );
      isOwnerProvider = !!ownerRes.rowCount && ownerRes.rowCount > 0 && ownerRes.rows[0].user_id === userId;
    }

    const isOwnerCustomer = userRole === 'customer' && booking.customer_id === userId;
    const isAdmin = userRole === 'admin';

    if (!isOwnerCustomer && !isOwnerProvider && !isAdmin) {
      const error: any = new Error('You do not have permission to cancel this booking');
      error.statusCode = 403;
      throw error;
    }

    if (!['pending', 'confirmed'].includes(booking.status)) {
      const error: any = new Error(
        `Cannot cancel a booking with status '${booking.status}'. Only pending or confirmed bookings can be cancelled.`
      );
      error.statusCode = 400;
      throw error;
    }

    validateTransition(booking.status, 'cancelled');

    const updatedRes = await client.query<Booking>(
      `UPDATE bookings
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1
       RETURNING id, slot_id, customer_id, status, hold_expires_at, created_at, updated_at`,
      [bookingId]
    );

    return updatedRes.rows[0];
  });
}

export async function rescheduleBooking(
  customerId: string,
  bookingId: string,
  newSlotId: string
): Promise<{ booking: Booking; newSlot: Slot }> {
  return withTransaction(async (client: PoolClient) => {
    // Lock the booking before checking its current state.
    const bookingRes = await client.query<Booking>(
      'SELECT * FROM bookings WHERE id = $1 FOR UPDATE',
      [bookingId]
    );

    if (bookingRes.rowCount === 0) {
      const error: any = new Error('Booking not found');
      error.statusCode = 404;
      throw error;
    }

    const booking = bookingRes.rows[0];

    if (booking.customer_id !== customerId) {
      const error: any = new Error('You do not have permission to reschedule this booking');
      error.statusCode = 403;
      throw error;
    }

    if (!['pending', 'confirmed'].includes(booking.status)) {
      const error: any = new Error(
        `Cannot reschedule a booking in '${booking.status}' status. Only pending or confirmed bookings can be rescheduled.`
      );
      error.statusCode = 400;
      throw error;
    }

    if (booking.status === 'pending') {
      if (!booking.hold_expires_at || new Date(booking.hold_expires_at) <= new Date()) {
        await client.query(
          "UPDATE bookings SET status = 'expired', updated_at = NOW() WHERE id = $1",
          [bookingId]
        );
        const error: any = new Error('The 10-minute hold for this pending booking has expired and cannot be rescheduled');
        error.statusCode = 409;
        throw error;
      }
    }

    const oldSlotId = booking.slot_id;
    if (oldSlotId === newSlotId) {
      const error: any = new Error('You are already booked for this slot');
      error.statusCode = 400;
      throw error;
    }

    // Lock both slots in ascending ID order to prevent deadlocks.
    const orderedIds = [oldSlotId, newSlotId].sort((a, b) => a.localeCompare(b));
    const lockedSlotsRes = await client.query<Slot>(
      'SELECT id, provider_id, title, starts_at, ends_at, capacity, status FROM slots WHERE id IN ($1, $2) ORDER BY id ASC FOR UPDATE',
      [orderedIds[0], orderedIds[1]]
    );

    const targetSlot = lockedSlotsRes.rows.find((s) => s.id === newSlotId);
    if (!targetSlot) {
      const error: any = new Error('Target slot not found');
      error.statusCode = 404;
      throw error;
    }

    if (targetSlot.status !== 'open') {
      const error: any = new Error('The target slot is no longer open');
      error.statusCode = 409;
      throw error;
    }

    if (new Date(targetSlot.starts_at) <= new Date()) {
      const error: any = new Error('Cannot reschedule to a slot that has already started or is in the past');
      error.statusCode = 400;
      throw error;
    }

    await client.query(
      `UPDATE bookings
       SET status = 'expired', updated_at = NOW()
       WHERE slot_id = $1 AND customer_id = $2
         AND status = 'pending' AND hold_expires_at <= NOW()`,
      [newSlotId, customerId]
    );

    const existingOnTarget = await client.query(
      `SELECT id FROM bookings 
       WHERE slot_id = $1 AND customer_id = $2 
         AND id != $3
         AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > NOW()))`,
      [newSlotId, customerId, bookingId]
    );

    if (existingOnTarget.rowCount && existingOnTarget.rowCount > 0) {
      const error: any = new Error('You already have an active booking on the target slot');
      error.statusCode = 409;
      throw error;
    }

    // Only confirmed bookings and unexpired holds use capacity.
    const targetActiveCountRes = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text as count 
       FROM bookings 
       WHERE slot_id = $1 
         AND (status = 'confirmed' OR (status = 'pending' AND hold_expires_at > NOW()))`,
      [newSlotId]
    );
    const targetActiveCount = parseInt(targetActiveCountRes.rows[0].count, 10);

    if (targetActiveCount >= targetSlot.capacity) {
      const error: any = new Error('This slot was just taken. Target slot is fully booked.');
      error.statusCode = 409;
      throw error;
    }

    let updatedBookingRes;
    if (booking.status === 'pending') {
      updatedBookingRes = await client.query<Booking>(
        `UPDATE bookings
         SET slot_id = $1, hold_expires_at = NOW() + INTERVAL '10 minutes', updated_at = NOW()
         WHERE id = $2
         RETURNING id, slot_id, customer_id, status, hold_expires_at, created_at, updated_at`,
        [newSlotId, bookingId]
      );
    } else {
      updatedBookingRes = await client.query<Booking>(
        `UPDATE bookings
         SET slot_id = $1, updated_at = NOW()
         WHERE id = $2
         RETURNING id, slot_id, customer_id, status, hold_expires_at, created_at, updated_at`,
        [newSlotId, bookingId]
      );
    }

    return {
      booking: updatedBookingRes.rows[0],
      newSlot: targetSlot,
    };
  });
}

export async function getCustomerBookings(customerId: string) {
  const sql = `
    SELECT 
      b.id, b.slot_id, b.customer_id, b.status, b.hold_expires_at,
      CASE WHEN b.status = 'pending' AND b.hold_expires_at IS NOT NULL
        THEN GREATEST(0, FLOOR(EXTRACT(EPOCH FROM b.hold_expires_at - NOW())))::int
        ELSE NULL
      END AS hold_seconds_remaining,
      b.created_at, b.updated_at,
      s.title as slot_title, s.starts_at, s.ends_at, s.capacity, s.price_note, s.status as slot_status,
      p.id as provider_id, p.business_name, p.category, p.city
    FROM bookings b
    JOIN slots s ON b.slot_id = s.id
    JOIN providers p ON s.provider_id = p.id
    WHERE b.customer_id = $1
    ORDER BY b.created_at DESC
  `;
  const res = await query(sql, [customerId]);
  return res.rows;
}

export async function runExpirySweep(customPool = pool): Promise<{
  expiredCount: number;
  completedCount: number;
}> {
  // Expire elapsed holds before another customer can reuse the capacity.
  const expireRes = await customPool.query(
    `UPDATE bookings
     SET status = 'expired', updated_at = NOW()
     WHERE status = 'pending' AND hold_expires_at <= NOW()
     RETURNING id`
  );

  const completeRes = await customPool.query(
    `UPDATE bookings b
     SET status = 'completed', updated_at = NOW()
     FROM slots s
     WHERE b.slot_id = s.id 
       AND b.status = 'confirmed' 
       AND s.ends_at <= NOW()
     RETURNING b.id`
  );

  return {
    expiredCount: expireRes.rowCount || 0,
    completedCount: completeRes.rowCount || 0,
  };
}

let intervalHandle: NodeJS.Timeout | null = null;

export function startBackgroundExpiryJob(intervalMs = 60000) {
  if (intervalHandle) return;

  intervalHandle = setInterval(async () => {
    try {
      const stats = await runExpirySweep();
      if (stats.expiredCount > 0 || stats.completedCount > 0) {
        console.log(
          `⏱️ [Background Worker] Expired: ${stats.expiredCount}, Completed: ${stats.completedCount}`
        );
      }
    } catch (err) {
      console.error('❌ Error in background expiry worker:', err);
    }
  }, intervalMs);

  console.log(`⏱️ Background booking expiry worker active (interval: ${intervalMs / 1000}s)`);
}

export function stopBackgroundExpiryJob() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
