import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { logError } from '../logger.js';

export interface AppError extends Error {
  statusCode?: number;
}

export function errorHandler(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof ZodError) {
    const formatted = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    return res.status(400).json({
      error: 'Validation Error',
      message: formatted[0]?.message || 'Invalid input data',
      details: formatted,
    });
  }

  if (err.code === '23505') {
    return res.status(409).json({
      error: 'Conflict',
      message: 'You already have a confirmed booking or active hold for this slot.',
    });
  }

  if (err.code === '23514') {
    return res.status(400).json({
      error: 'Constraint Violation',
      message: 'The operation violated database constraints (e.g. invalid date range or capacity)',
    });
  }

  const statusCode = err.statusCode || 500;
  const exposeMessage = statusCode < 500 || process.env.NODE_ENV !== 'production';
  const message = exposeMessage ? err.message || 'Internal Server Error' : 'Internal Server Error';

  if (statusCode >= 500) {
    logError('request_failed', err, { statusCode });
  }

  res.status(statusCode).json({
    error: statusCode === 409 ? 'Conflict' : statusCode === 404 ? 'Not Found' : statusCode === 403 ? 'Forbidden' : statusCode === 401 ? 'Unauthorized' : 'Error',
    message,
  });
}
