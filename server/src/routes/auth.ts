import { Router, Request, Response, NextFunction } from 'express';
import { SignupSchema, LoginSchema, signupUser, loginUser, getCurrentUser } from '../services/auth.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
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
      token,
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
      token,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req: Request, res: Response) => {
  res.clearCookie('daymark_token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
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
