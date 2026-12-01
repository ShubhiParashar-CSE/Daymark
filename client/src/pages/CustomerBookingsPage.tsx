import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useToast } from '../context/ToastContext';
import { HoldCountdown } from '../components/HoldCountdown';
import {
  Calendar,
  Clock,
  MapPin,
  CheckCircle2,
  AlertCircle,
  XCircle,
  RefreshCw,
  X,
  ArrowRight,
} from 'lucide-react';

interface CustomerBooking {
  id: string;
  slot_id: string;
  customer_id: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'expired' | 'completed';
  hold_expires_at: string | null;
  hold_seconds_remaining: number | null;
  hold_fetched_at?: number;
  created_at: string;
  slot_title: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  price_note: string | null;
  provider_id: string;
  business_name: string;
  category: string;
  city: string;
}

export const CustomerBookingsPage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'active' | 'completed' | 'cancelled' | 'all'>('active');
  const [expiredBookingIds, setExpiredBookingIds] = useState<Set<string>>(() => new Set());

  // Reschedule state
  const [rescheduleBooking, setRescheduleBooking] = useState<CustomerBooking | null>(null);
  const [availableSlots, setAvailableSlots] = useState<any[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedNewSlotId, setSelectedNewSlotId] = useState<string>('');
  const [isRescheduling, setIsRescheduling] = useState(false);

  // Fetch my bookings
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: async () => {
      const res = await apiRequest<{ bookings: CustomerBooking[] }>('/bookings/my');
      const fetchedAt = Date.now();
      return res.bookings.map((booking) => ({ ...booking, hold_fetched_at: fetchedAt }));
    },
  });

  const bookings = data || [];

  // Filter based on tab
  const filteredBookings = bookings.filter((b) => {
    if (activeTab === 'active') return b.status === 'confirmed' || b.status === 'pending';
    if (activeTab === 'completed') return b.status === 'completed';
    if (activeTab === 'cancelled') return b.status === 'cancelled' || b.status === 'expired';
    return true;
  });

  // Confirm pending hold
  const handleConfirmPending = async (bookingId: string) => {
    try {
      await apiRequest(`/bookings/${bookingId}/confirm`, { method: 'POST' });
      showToast('Booking successfully confirmed!', 'success');
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      refetch();
    } catch (err: any) {
      showToast(err.message || 'Confirmation failed', 'error');
    }
  };

  // Cancel booking
  const handleCancelBooking = async (bookingId: string) => {
    if (!window.confirm('Are you sure you want to cancel this booking? The spot will be freed immediately.')) {
      return;
    }
    try {
      await apiRequest(`/bookings/${bookingId}/cancel`, { method: 'POST' });
      showToast('Booking cancelled. The spot has been freed.', 'info');
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      refetch();
    } catch (err: any) {
      showToast(err.message || 'Cancellation failed', 'error');
    }
  };

  // Open reschedule modal
  const handleOpenReschedule = async (booking: CustomerBooking) => {
    setRescheduleBooking(booking);
    setSelectedNewSlotId('');
    setLoadingSlots(true);
    try {
      const res = await apiRequest<{ slots: any[] }>('/slots?limit=30');
      // Filter out current slot and slots with no remaining spots
      const eligible = res.slots.filter(
        (s) => s.id !== booking.slot_id && s.remaining_spots > 0
      );
      setAvailableSlots(eligible);
    } catch {
      showToast('Failed to load alternative slots', 'error');
    } finally {
      setLoadingSlots(false);
    }
  };

  // Submit reschedule
  const handleSubmitReschedule = async () => {
    if (!rescheduleBooking || !selectedNewSlotId) return;
    setIsRescheduling(true);
    try {
      await apiRequest(`/bookings/${rescheduleBooking.id}/reschedule`, {
        method: 'POST',
        body: JSON.stringify({ new_slot_id: selectedNewSlotId }),
      });
      showToast('Appointment successfully rescheduled!', 'success');
      setRescheduleBooking(null);
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      refetch();
    } catch (err: any) {
      showToast(err.message || 'Reschedule failed', 'error');
    } finally {
      setIsRescheduling(false);
    }
  };

  const formatDateTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString('en-IN', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-8">
      <div>
        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700 dark:text-brand-400">Your plans</span>
        <h1 className="font-display text-5xl md:text-6xl text-stone-900 dark:text-stone-100 mt-1">
          My appointments
        </h1>
        <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">
          Review, confirm pending holds, cancel, or atomically reschedule your appointments.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex w-fit items-center gap-1 rounded-full bg-surface-200 dark:bg-surface-900 p-1">
        {(['active', 'completed', 'cancelled', 'all'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`min-h-11 px-4 py-2 rounded-full text-xs font-bold capitalize transition-all ${
              activeTab === tab
                ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
                : 'text-stone-600 dark:text-stone-400 hover:bg-surface-100 dark:hover:bg-surface-800'
            }`}
          >
            {tab === 'active' ? 'Upcoming' : tab === 'completed' ? 'Past' : tab}
          </button>
        ))}
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && filteredBookings.length === 0 && (
        <div className="p-16 text-center rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-3">
          <Calendar className="w-10 h-10 text-stone-400 mx-auto" />
          <h3 className="font-bold text-stone-900 dark:text-stone-100">No bookings in this tab</h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            You don't have any appointments matching this filter.
          </p>
        </div>
      )}

      {/* Booking List */}
      {!isLoading && filteredBookings.length > 0 && (
        <div className="space-y-4">
          {filteredBookings.map((b) => {
            const isPending = b.status === 'pending';
            const isConfirmed = b.status === 'confirmed';
            const isHoldExpired = isPending && (expiredBookingIds.has(b.id) || Number(b.hold_seconds_remaining) <= 0);
            const isCancelable = isPending || isConfirmed;

            return (
              <div
                key={b.id}
                className="p-5 md:p-6 rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 flex flex-col md:flex-row md:items-center justify-between gap-5 transition-all hover:border-brand-300"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2.5">
                    {/* Status Badge */}
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border uppercase tracking-wider ${
                        b.status === 'confirmed'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800'
                          : b.status === 'pending'
                          ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800'
                          : b.status === 'completed'
                          ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-400 dark:border-blue-800'
                          : 'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-400 dark:border-stone-700'
                      }`}
                    >
                      {b.status}
                    </span>

                    {/* Category */}
                    <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
                      {b.category}
                    </span>
                  </div>

                  <h3 className="font-bold text-lg text-stone-900 dark:text-stone-100">
                    {b.slot_title}
                  </h3>

                  <div className="flex flex-wrap items-center gap-y-1 gap-x-3 text-xs text-stone-600 dark:text-stone-400">
                    <span className="font-semibold text-stone-900 dark:text-stone-200">
                      {b.business_name}
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-stone-400" />
                      {b.city}
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 font-medium tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-stone-400" />
                      {formatDateTime(b.starts_at)}
                    </span>
                  </div>

                  {/* Hold Timer banner for pending */}
                  {isPending && b.hold_seconds_remaining !== null && (
                    <div className="pt-1">
                      <HoldCountdown
                        holdSecondsRemaining={b.hold_seconds_remaining}
                        fetchedAt={b.hold_fetched_at ?? Date.now()}
                        onExpire={() => setExpiredBookingIds((current) => new Set(current).add(b.id))}
                      />
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-surface-200 dark:border-surface-800">
                  {isPending && !isHoldExpired && (
                    <button
                      onClick={() => handleConfirmPending(b.id)}
                      className="min-h-11 px-5 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 font-semibold text-xs transition-all"
                    >
                      Confirm Now
                    </button>
                  )}

                  {isHoldExpired && (
                    <button
                      onClick={() => navigate('/browse')}
                      className="min-h-11 px-5 py-2 rounded-full bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 font-semibold text-xs transition-all"
                    >
                      Hold expired, book again
                    </button>
                  )}

                  {isCancelable && (
                    <button
                      onClick={() => handleOpenReschedule(b)}
                      className="min-h-11 px-4 py-2 rounded-full bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-800 dark:text-stone-200 font-semibold text-xs transition-colors flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reschedule</span>
                    </button>
                  )}

                  {isCancelable && (
                    <button
                      onClick={() => handleCancelBooking(b.id)}
                      className="min-h-11 px-4 py-2 rounded-full border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/20 font-semibold text-xs transition-colors"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-3xl p-6 shadow-[var(--shadow-soft)] space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                  Reschedule Appointment
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Atomic move: locks both slots in ascending ID order to prevent race conditions.
                </p>
              </div>
              <button
                onClick={() => setRescheduleBooking(null)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-100 dark:bg-surface-800 text-xs space-y-1">
              <span className="text-stone-500 font-medium">Current appointment:</span>
              <p className="font-bold text-stone-900 dark:text-stone-100">
                {rescheduleBooking.slot_title} ({rescheduleBooking.business_name})
              </p>
              <p className="text-stone-500 tabular-nums">
                {formatDateTime(rescheduleBooking.starts_at)}
              </p>
            </div>

            {/* Select alternative slot */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Choose an alternative open slot:
              </label>

              {loadingSlots ? (
                <div className="text-xs text-stone-500 py-6 text-center">
                  Loading available slots...
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="text-xs text-stone-500 py-6 text-center">
                  No other future open slots available right now.
                </div>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                  {availableSlots.map((s) => (
                    <label
                      key={s.id}
                      className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                        selectedNewSlotId === s.id
                          ? 'border-brand-500 bg-brand-100 dark:bg-brand-100/20'
                          : 'border-surface-200 dark:border-surface-800 hover:bg-surface-100 dark:hover:bg-surface-800'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="newSlot"
                          value={s.id}
                          checked={selectedNewSlotId === s.id}
                          onChange={() => setSelectedNewSlotId(s.id)}
                          className="accent-brand-600"
                        />
                        <div>
                          <p className="font-bold text-stone-900 dark:text-stone-100">{s.title}</p>
                          <p className="text-stone-500 dark:text-stone-400">
                            {s.business_name} • {formatDateTime(s.starts_at)}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {s.remaining_spots} spots left
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleBooking(null)}
                className="min-h-11 w-1/2 py-2.5 px-4 rounded-full border border-surface-200 dark:border-surface-800 text-stone-700 dark:text-stone-300 font-semibold text-xs hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
              >
                Keep Current
              </button>
              <button
                type="button"
                disabled={isRescheduling || !selectedNewSlotId}
                onClick={handleSubmitReschedule}
                className="min-h-11 w-1/2 py-2.5 px-4 rounded-full bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 font-semibold text-xs transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isRescheduling ? 'Moving Spot...' : 'Confirm Reschedule'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
