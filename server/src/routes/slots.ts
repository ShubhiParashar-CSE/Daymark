import { Router, Request, Response, NextFunction } from 'express';
import { validateUuidParam } from '../middleware/validateUuid.js';
import { searchOpenSlots, getSlotById } from '../services/bookingEngine.js';

const router = Router();

function parseDateParam(value: unknown): string | undefined {
  if (value === undefined || value === '') return undefined;
  const date = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const error: any = new Error('Invalid date. Use the YYYY-MM-DD format.');
    error.statusCode = 400;
    throw error;
  }
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    const error: any = new Error('Invalid date. Use a real calendar date in YYYY-MM-DD format.');
    error.statusCode = 400;
    throw error;
  }
  return date;
}

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { category, city, date, search, page, limit } = req.query;
    const result = await searchOpenSlots({
      category: category ? String(category) : undefined,
      city: city ? String(city) : undefined,
      date: parseDateParam(date),
      search: search ? String(search) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', validateUuidParam('id'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const slot = await getSlotById(req.params.id as string);
    res.json({ slot });
  } catch (err) {
    next(err);
  }
});

export default router;
