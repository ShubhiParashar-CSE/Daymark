import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import providerRoutes from './routes/provider.js';
import slotsRoutes from './routes/slots.js';
import bookingsRoutes from './routes/bookings.js';
import adminRoutes from './routes/admin.js';
import { authenticateToken } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';

dotenv.config();

export const app = express();

app.set('trust proxy', 1);

const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

app.use(cors({
  origin: CLIENT_URL,
  credentials: true,
}));
app.use(helmet());

const testEnvironment = process.env.NODE_ENV === 'test';
const generalMax = Number(process.env.RATE_LIMIT_GENERAL_MAX || 300);
const authMax = Number(process.env.RATE_LIMIT_AUTH_MAX || 10);
const authWindowMs = Number(process.env.RATE_LIMIT_AUTH_WINDOW_MS || 15 * 60 * 1000);

const authLimiter = rateLimit({
  windowMs: authWindowMs,
  max: authMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => testEnvironment,
});

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: generalMax,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => testEnvironment,
});
app.use(generalLimiter);

// Apply strict limiting to authentication endpoints
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/signup', authLimiter);

// Apply to all requests
app.use(express.json());
app.use(cookieParser());
app.use(authenticateToken);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/provider', providerRoutes);
app.use('/api/slots', slotsRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/admin', adminRoutes);

// Error Handling
app.use(errorHandler);
