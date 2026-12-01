import { Router, Request, Response, NextFunction } from 'express';
import { SignupSchema, LoginSchema, signupUser, loginUser, getCurrentUser } from '../services/auth.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const sameSite = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase();
const secure = process.env.COOKIE_SECURE
  ? process.env.COOKIE_SECURE.toLowerCase() === 'true'
  : process.env.NODE_ENV === 'production';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure,
  sameSite: (['lax', 'strict', 'none'].includes(sameSite) ? sameSite : 'lax') as 'lax' | 'strict' | 'none',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

router.post('/signup', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validated = SignupSchema.parse(req.body);
    const { user, provider, token } = await signupUser(validated);

    res.cookie('daymark_token', token, COOKIE_OPTIONS);
    res.status(201).json({
      message: 'Signup successful',
      user,
      provider,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const validated = LoginSchema.parse(req.body);
    const { user, provider, token } = await loginUser(validated);

    res.cookie('daymark_token', token, COOKIE_OPTIONS);
    res.status(200).json({
      message: 'Login successful',
      user,
      provider,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie('daymark_token', {
    httpOnly: true,
    secure: COOKIE_OPTIONS.secure,
    sameSite: COOKIE_OPTIONS.sameSite,
  });
  res.status(200).json({ message: 'Logged out successfully' });
});

router.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await getCurrentUser(req.user!.userId);
    res.status(200).json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
