import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { validateUuidParam } from '../middleware/validateUuid.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import {
  createBooking,
  confirmBooking,
  cancelBooking,
  rescheduleBooking,
  getCustomerBookings,
} from '../services/bookingEngine.js';

const router = Router();

const CreateBookingSchema = z.object({
  slot_id: z.string().uuid('Invalid slot ID format'),
});

const RescheduleBookingSchema = z.object({
  new_slot_id: z.string().uuid('Invalid slot ID format'),
});

// Create booking hold (Customer only)
router.post('/', requireRole('customer'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { slot_id } = CreateBookingSchema.parse(req.body);
    const booking = await createBooking(req.user!.userId, slot_id);
    res.status(201).json({
      message: 'Booking hold created. You have 10 minutes to confirm your spot.',
      booking,
    });
  } catch (err) {
    next(err);
  }
});

// Confirm pending hold (Customer only)
router.post('/:id/confirm', validateUuidParam('id'), requireRole('customer'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const booking = await confirmBooking(req.user!.userId, req.params.id as string);
    res.status(200).json({
      message: 'Booking successfully confirmed!',
      booking,
    });
  } catch (err) {
    next(err);
  }
});

// Cancel booking (Customer or Provider or Admin)
router.post('/:id/cancel', validateUuidParam('id'), requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const booking = await cancelBooking(req.user!.userId, req.user!.role, req.params.id as string);
    res.status(200).json({
      message: 'Booking cancelled successfully. The spot has been freed.',
      booking,
    });
  } catch (err) {
    next(err);
  }
});

// Reschedule booking (Customer only)
router.post('/:id/reschedule', validateUuidParam('id'), requireRole('customer'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { new_slot_id } = RescheduleBookingSchema.parse(req.body);
    const result = await rescheduleBooking(req.user!.userId, req.params.id as string, new_slot_id);
    res.status(200).json({
      message: 'Booking rescheduled successfully',
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

// List my bookings (Customer only)
router.get('/my', requireRole('customer'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const bookings = await getCustomerBookings(req.user!.userId);
    res.status(200).json({ bookings });
  } catch (err) {
    next(err);
  }
});

export default router;
