import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../services/auth.js';
import { query } from '../db/index.js';
import { UserRole } from '../types/index.js';

export async function authenticateToken(req: Request, res: Response, next: NextFunction) {
  let token: string | undefined;

  // Check httpOnly cookie first, then Authorization header
  if (req.cookies && req.cookies.daymark_token) {
    token = req.cookies.daymark_token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next();
  }

  try {
    const payload = verifyToken(token);

    // Verify user is active in DB
    const userRes = await query('SELECT id, role, is_active FROM users WHERE id = $1', [payload.userId]);
    if (userRes.rowCount === 0 || !userRes.rows[0].is_active) {
      return next();
    }

    req.user = payload;
    next();
  } catch (err) {
    // Invalid or expired token
    next();
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'You must be logged in to perform this action',
    });
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'You must be logged in to access this resource',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden',
        message: `Forbidden: this action requires one of the following roles: ${roles.join(', ')}`,
      });
    }

    next();
  };
}
