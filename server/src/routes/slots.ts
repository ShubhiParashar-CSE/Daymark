import { Router, Request, Response, NextFunction } from 'express';
import { validateUuidParam } from '../middleware/validateUuid.js';
import { searchOpenSlots, getSlotById } from '../services/bookingEngine.js';

const router = Router();

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { category, city, date, search, page, limit } = req.query;
    const result = await searchOpenSlots({
      category: category ? String(category) : undefined,
      city: city ? String(city) : undefined,
      date: date ? String(date) : undefined,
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
