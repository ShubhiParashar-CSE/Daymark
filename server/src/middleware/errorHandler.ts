import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export interface AppError extends Error {
  statusCode?: number;
}

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Handle Zod validation errors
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

  // Handle Postgres unique constraint violations
  if (err.code === '23505') {
    return res.status(409).json({
      error: 'Conflict',
      message: err.detail || 'A resource with this identifier already exists',
    });
  }

  // Handle Postgres check constraint violations
  if (err.code === '23514') {
    return res.status(400).json({
      error: 'Constraint Violation',
      message: 'The operation violated database constraints (e.g. invalid date range or capacity)',
    });
  }

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  if (statusCode >= 500) {
    console.error('Unhandled Server Error:', err);
  }

  res.status(statusCode).json({
    error: statusCode === 409 ? 'Conflict' : statusCode === 404 ? 'Not Found' : statusCode === 403 ? 'Forbidden' : statusCode === 401 ? 'Unauthorized' : 'Error',
    message,
  });
}
