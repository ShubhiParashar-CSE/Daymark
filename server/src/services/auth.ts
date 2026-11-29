import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { AuthUserPayload, User, Provider, UserRole } from '../types/index.js';

const JWT_SECRET = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'daymark_development_secret_only');
if (process.env.NODE_ENV === 'production' && !JWT_SECRET) throw new Error('JWT_SECRET is required when NODE_ENV=production');
if (!process.env.JWT_SECRET) console.warn('WARNING: JWT_SECRET is not set; using a development-only fallback');
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

export const SignupSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['customer', 'provider'] as const),
  // Provider-specific fields:
  business_name: z.string().optional(),
  category: z.string().optional(),
  description: z.string().optional(),
  city: z.string().optional(),
}).refine((data) => {
  if (data.role === 'provider') {
    return !!data.business_name && !!data.category && !!data.city;
  }
  return true;
}, {
  message: 'Business name, category, and city are required for provider accounts',
  path: ['business_name'],
});

export const LoginSchema = z.object({
  email: z.string().email('Invalid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export async function hashPassword(password: string): Promise<string> {
  const saltRounds = 10;
  return bcrypt.hash(password, saltRounds);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function generateToken(payload: AuthUserPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions);
}

export function verifyToken(token: string): AuthUserPayload {
  return jwt.verify(token, JWT_SECRET) as AuthUserPayload;
}

export async function signupUser(input: z.infer<typeof SignupSchema>) {
  // Check if email already taken
  const existing = await query('SELECT id FROM users WHERE email = $1', [input.email]);
  if (existing.rowCount && existing.rowCount > 0) {
    const error: any = new Error('An account with this email already exists');
    error.statusCode = 409;
    throw error;
  }

  const passwordHash = await hashPassword(input.password);

  return withTransaction(async (client) => {
    const userRes = await client.query<User>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, is_active, created_at`,
      [input.name, input.email, passwordHash, input.role]
    );

    const user = userRes.rows[0];
    let provider: Provider | null = null;

    if (input.role === 'provider') {
      const providerRes = await client.query<Provider>(
        `INSERT INTO providers (user_id, business_name, category, description, city)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, user_id, business_name, category, description, city, created_at`,
        [
          user.id,
          input.business_name!,
          input.category!,
          input.description || '',
          input.city!,
        ]
      );
      provider = providerRes.rows[0];
    }

    const token = generateToken({
      userId: user.id,
      role: user.role,
      email: user.email,
    });

    return { user, provider, token };
  });
}

export async function loginUser(input: z.infer<typeof LoginSchema>) {
  const res = await query<User>(
    'SELECT id, name, email, password_hash, role, is_active, created_at FROM users WHERE email = $1',
    [input.email]
  );

  if (res.rowCount === 0) {
    const error: any = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  const user = res.rows[0];

  if (!user.is_active) {
    const error: any = new Error('Your account has been deactivated. Please contact support.');
    error.statusCode = 403;
    throw error;
  }

  const matches = await comparePassword(input.password, user.password_hash);
  if (!matches) {
    const error: any = new Error('Invalid email or password');
    error.statusCode = 401;
    throw error;
  }

  let provider: Provider | null = null;
  if (user.role === 'provider') {
    const pRes = await query<Provider>(
      'SELECT id, user_id, business_name, category, description, city, created_at FROM providers WHERE user_id = $1',
      [user.id]
    );
    if (pRes.rowCount && pRes.rowCount > 0) {
      provider = pRes.rows[0];
    }
  }

  const token = generateToken({
    userId: user.id,
    role: user.role,
    email: user.email,
  });

  const { password_hash, ...safeUser } = user;
  return { user: safeUser, provider, token };
}

export async function getCurrentUser(userId: string) {
  const res = await query<User>(
    'SELECT id, name, email, role, is_active, created_at FROM users WHERE id = $1',
    [userId]
  );

  if (res.rowCount === 0) {
    const error: any = new Error('User not found');
    error.statusCode = 404;
    throw error;
  }

  const user = res.rows[0];
  let provider: Provider | null = null;

  if (user.role === 'provider') {
    const pRes = await query<Provider>(
      'SELECT id, user_id, business_name, category, description, city, created_at FROM providers WHERE user_id = $1',
      [user.id]
    );
    if (pRes.rowCount && pRes.rowCount > 0) {
      provider = pRes.rows[0];
    }
  }

  return { user, provider };
}
