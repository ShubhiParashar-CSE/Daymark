export type UserRole = 'customer' | 'provider' | 'admin';
export type SlotStatus = 'open' | 'cancelled';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired' | 'completed';

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface Provider {
  id: string;
  user_id: string;
  business_name: string;
  category: string;
  description: string;
  city: string;
  created_at: string;
}

export interface Slot {
  id: string;
  provider_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  price_note: string | null;
  status: SlotStatus;
  created_at: string;
}

export interface Booking {
  id: string;
  slot_id: string;
  customer_id: string;
  status: BookingStatus;
  hold_expires_at: string | null;
  hold_seconds_remaining?: number | null;
  created_at: string;
  updated_at: string;
}

export interface AuthUserPayload {
  userId: string;
  role: UserRole;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}
