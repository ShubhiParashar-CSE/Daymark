import { describe, it, expect, afterEach } from 'vitest';
import { errorHandler } from '../src/middleware/errorHandler.js';

function mockResponse() {
  return {
    statusCode: 200,
    body: null as any,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: any) {
      this.body = body;
      return this;
    },
  };
}

const originalNodeEnv = process.env.NODE_ENV;

afterEach(() => {
  process.env.NODE_ENV = originalNodeEnv;
});

describe('Error handler', () => {
  it('does not leak internal error messages in production', () => {
    process.env.NODE_ENV = 'production';
    const res = mockResponse();
    const err: any = new Error('relation "secret_table" does not exist');
    errorHandler(err, {} as any, res as any, (() => {}) as any);
    expect(res.statusCode).toBe(500);
    expect(res.body.message).toBe('Internal Server Error');
  });

  it('keeps intentional 4xx messages in production', () => {
    process.env.NODE_ENV = 'production';
    const res = mockResponse();
    const err: any = new Error('Invalid date. Use the YYYY-MM-DD format.');
    err.statusCode = 400;
    errorHandler(err, {} as any, res as any, (() => {}) as any);
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toContain('Invalid date');
  });
});
