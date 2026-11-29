import { Router, Request, Response, NextFunction } from 'express';
import { validateUuidParam } from '../middleware/validateUuid.js';
import { requireRole } from '../middleware/auth.js';
import { query } from '../db/index.js';

const router = Router();

// All admin routes require 'admin' role
router.use(requireRole('admin'));

// List all users
router.get('/users', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const usersRes = await query(
      `SELECT id, name, email, role, is_active, created_at 
       FROM users 
       ORDER BY created_at DESC`
    );
    res.json({ users: usersRes.rows });
  } catch (err) {
    next(err);
  }
});

// Toggle user active status (deactivate/reactivate)
router.patch('/users/:id/toggle-active', validateUuidParam('id'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const targetUserId = req.params.id as string;

    if (targetUserId === req.user!.userId) {
      return res.status(400).json({ error: 'Cannot deactivate your own admin account' });
    }

    const checkRes = await query('SELECT is_active FROM users WHERE id = $1', [targetUserId]);
    if (checkRes.rowCount === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const nextState = !checkRes.rows[0].is_active;
    const updateRes = await query(
      `UPDATE users 
       SET is_active = $1 
       WHERE id = $2 
       RETURNING id, name, email, role, is_active`,
      [nextState, targetUserId]
    );

    res.json({
      message: `User successfully ${nextState ? 'reactivated' : 'deactivated'}`,
      user: updateRes.rows[0],
    });
  } catch (err) {
    next(err);
  }
});

// List all providers with slot statistics
router.get('/providers', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const providersRes = await query(
      `SELECT 
         p.id, p.user_id, p.business_name, p.category, p.description, p.city, p.created_at,
         u.name as owner_name, u.email as owner_email, u.is_active as owner_active,
         COUNT(DISTINCT s.id)::int as total_slots,
         COUNT(DISTINCT b.id)::int as total_bookings
       FROM providers p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN slots s ON p.id = s.provider_id
       LEFT JOIN bookings b ON s.id = b.slot_id
       GROUP BY p.id, u.id
       ORDER BY p.created_at DESC`
    );
    res.json({ providers: providersRes.rows });
  } catch (err) {
    next(err);
  }
});

// List all bookings
router.get('/bookings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const bookingsRes = await query(
      `SELECT 
         b.id, b.status, b.hold_expires_at, b.created_at, b.updated_at,
         u.name as customer_name, u.email as customer_email,
         s.title as slot_title, s.starts_at, s.ends_at, s.capacity,
         p.business_name, p.city
       FROM bookings b
       JOIN users u ON b.customer_id = u.id
       JOIN slots s ON b.slot_id = s.id
       JOIN providers p ON s.provider_id = p.id
       ORDER BY b.created_at DESC
       LIMIT 100`
    );
    res.json({ bookings: bookingsRes.rows });
  } catch (err) {
    next(err);
  }
});

export default router;
