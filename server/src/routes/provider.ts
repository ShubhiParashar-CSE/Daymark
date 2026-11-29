import { Router, Request, Response, NextFunction } from 'express';
import { validateUuidParam } from '../middleware/validateUuid.js';
import { requireRole } from '../middleware/auth.js';
import {
  getProviderByUserId,
  getProviderDashboard,
  getProviderSlots,
  createSlot,
  updateSlot,
  cancelSlot,
  getSlotBookings,
  markBookingCompleted,
  CreateSlotSchema,
  UpdateSlotSchema,
} from '../services/provider.js';

const router = Router();

// Middleware: all provider routes require 'provider' role
router.use(requireRole('provider'));

// Helper to get current provider profile
async function getProvider(req: Request) {
  return getProviderByUserId(req.user!.userId);
}

router.get('/dashboard', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const provider = await getProvider(req);
    const dashboard = await getProviderDashboard(provider.id);
    res.json({ provider, ...dashboard });
  } catch (err) {
    next(err);
  }
});

router.get('/slots', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const provider = await getProvider(req);
    const slots = await getProviderSlots(provider.id);
    res.json({ slots });
  } catch (err) {
    next(err);
  }
});

router.post('/slots', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const provider = await getProvider(req);
    const validated = CreateSlotSchema.parse(req.body);
    const slot = await createSlot(provider.id, validated);
    res.status(201).json({ message: 'Slot created successfully', slot });
  } catch (err) {
    next(err);
  }
});

router.patch('/slots/:id', validateUuidParam('id'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const provider = await getProvider(req);
    const validated = UpdateSlotSchema.parse(req.body);
    const slot = await updateSlot(provider.id, req.params.id as string, validated);
    res.json({ message: 'Slot updated successfully', slot });
  } catch (err) {
    next(err);
  }
});

router.post('/slots/:id/cancel', validateUuidParam('id'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const provider = await getProvider(req);
    const result = await cancelSlot(provider.id, req.params.id as string);
    res.json({
      message: 'Slot and its active bookings were cancelled successfully',
      ...result,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/slots/:id/bookings', validateUuidParam('id'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const provider = await getProvider(req);
    const bookings = await getSlotBookings(provider.id, req.params.id as string);
    res.json({ bookings });
  } catch (err) {
    next(err);
  }
});

router.post('/bookings/:id/complete', validateUuidParam('id'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const provider = await getProvider(req);
    const booking = await markBookingCompleted(provider.id, req.params.id as string);
    res.json({ message: 'Booking marked as completed', booking });
  } catch (err) {
    next(err);
  }
});

export default router;
