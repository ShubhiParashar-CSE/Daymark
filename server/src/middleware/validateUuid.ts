import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid UUID format');

export function validateUuidParam(paramName: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = uuidSchema.safeParse(req.params[paramName]);
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation Error',
        message: `Invalid ${paramName}: expected a UUID`,
      });
    }
    next();
  };
}
