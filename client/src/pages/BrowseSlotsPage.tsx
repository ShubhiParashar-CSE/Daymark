import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CapacityBar } from '../components/CapacityBar';
import { HoldCountdown } from '../components/HoldCountdown';
import {
  Calendar,
  Clock,
  MapPin,
  Search,
  Filter,
  CheckCircle,
  AlertCircle,
  X,
  ArrowRight,
} from 'lucide-react';

interface SlotItem {
  id: string;
  provider_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  remaining_spots: number;
  price_note: string | null;
  status: 'open' | 'cancelled';
  business_name: string;
  category: string;
  provider_description: string;
  city: string;
}

const CATEGORIES = [
  'All',
  'Health & Medical',
  'Sports & Fitness',
  'Beauty & Wellness',
  'Education & Tutoring',
];

const CITIES = ['All Cities', 'Bengaluru', 'Mumbai', 'Delhi NCR', 'Hyderabad'];

export const BrowseSlotsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isCustomer = user?.role === 'customer';

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedCity, setSelectedCity] = useState('All Cities');
  const [selectedDate, setSelectedDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selectedSlot, setSelectedSlot] = useState<SlotItem | null>(null);

  // Booking modal state
  const [activeSlot, setActiveSlot] = useState<SlotItem | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const [pendingBooking, setPendingBooking] = useState<any | null>(null);
  const [holdExpired, setHoldExpired] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [slotConflictMessage, setSlotConflictMessage] = useState('');

  // Fetch slots with TanStack Query
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['slots', selectedCategory, selectedCity, selectedDate, searchQuery, page],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (selectedCategory !== 'All') params.append('category', selectedCategory);
      if (selectedCity !== 'All Cities') params.append('city', selectedCity);
      if (selectedDate) params.append('date', selectedDate);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      params.append('page', String(page));
      params.append('limit', '12');

      return apiRequest<{
        slots: SlotItem[];
        pagination: { total: number; page: number; totalPages: number };
      }>(`/slots?${params.toString()}`);
    },
  });

  const slots = data?.slots || [];
  const summarySlot = selectedSlot && slots.some((slot) => slot.id === selectedSlot.id)
    ? selectedSlot
    : slots.find((slot) => slot.remaining_spots > 0) || slots[0];

  const dateStrip = Array.from({ length: 14 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const count = slots.filter((slot) => {
      const start = new Date(slot.starts_at);
      return start.getFullYear() === date.getFullYear() && start.getMonth() === date.getMonth() && start.getDate() === date.getDate();
    }).length;
    return { date, key, count };
  });

  // Group slots by Day in local timezone
  const groupedSlots = slots.reduce((acc, slot) => {
    const dateObj = new Date(slot.starts_at);
    const dayKey = dateObj.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    if (!acc[dayKey]) acc[dayKey] = [];
    acc[dayKey].push(slot);
    return acc;
  }, {} as Record<string, SlotItem[]>);

  // Handle Create Booking (Hold)
  const handleStartBooking = async (slot: SlotItem) => {
    if (!user) {
      showToast('Please sign in or create an account to book a slot', 'info');
      return;
    }
    if (user.role !== 'customer') {
      showToast('Provider and Admin accounts cannot book customer slots', 'error');
      return;
    }

    setActiveSlot(slot);
    setIsBooking(true);
    setPendingBooking(null);
    setHoldExpired(false);
    setSlotConflictMessage('');

    try {
      const res = await apiRequest('/bookings', {
        method: 'POST',
        body: JSON.stringify({ slot_id: slot.id }),
      });
      setPendingBooking({ ...res.booking, hold_fetched_at: Date.now() });
      showToast('Spot reserved! You have 10 minutes to confirm your booking.', 'success');
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      refetch();
    } catch (err: any) {
      if (err.status === 409) {
        setSlotConflictMessage('That time was just taken. Choose another opening from the schedule.');
      } else {
        showToast(err.message || 'Unable to reserve spot', 'error');
      }
      setIsBooking(false);
      setActiveSlot(null);
    }
  };

  // Handle Confirm Booking
  const handleConfirmBooking = async () => {
    if (!pendingBooking) return;
    setIsConfirming(true);
    try {
      await apiRequest(`/bookings/${pendingBooking.id}/confirm`, {
        method: 'POST',
      });
      showToast('Booking successfully confirmed! See it under My Bookings.', 'success');
      setIsBooking(false);
      setActiveSlot(null);
      setPendingBooking(null);
      refetch();
    } catch (err: any) {
      showToast(err.message || 'Confirmation failed or hold expired', 'error');
    } finally {
      setIsConfirming(false);
    }
  };

  // Format time range
  const formatTimeRange = (startStr: string, endStr: string) => {
    const s = new Date(startStr);
    const e = new Date(endStr);
    return `${s.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })} - ${e.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })}`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-7">
      {/* Page Title & Search Filter Bar */}
      <div className="space-y-6">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700 dark:text-brand-400">Find a time</span>
          <h1 className="font-display text-5xl md:text-6xl text-stone-900 dark:text-stone-100 mt-1">
            Make room for it.
          </h1>
          <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">
            Browse appointments and sessions with room available.
          </p>
        </div>

        <section aria-label="Choose a date" className="rounded-3xl border border-surface-200 dark:border-surface-800 bg-surface-100 dark:bg-surface-900 p-4 md:p-5">
          <div className="flex items-center justify-between mb-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone-500">Next 14 days</p>
            <Calendar className="w-4 h-4 text-brand-700 dark:text-brand-400" aria-hidden="true" />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {dateStrip.map(({ date, key, count }, index) => {
              const selected = selectedDate === key || (!selectedDate && index === 0);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => { setSelectedDate(key); setPage(1); }}
                  className={`min-w-[74px] min-h-[80px] shrink-0 rounded-2xl border px-3 py-2 text-center transition-colors ${selected ? 'border-brand-300 bg-brand-100 text-stone-900 dark:border-brand-300 dark:bg-brand-100 dark:text-stone-900' : 'border-surface-200 bg-surface-50 text-stone-700 hover:border-brand-300 dark:border-surface-800 dark:bg-surface-900 dark:text-stone-300'}`}
                >
                  <span className="block text-[10px] font-semibold uppercase">{index === 0 ? 'Today' : date.toLocaleDateString('en-IN', { weekday: 'short' })}</span>
                  <span className="block text-lg font-bold tabular-nums">{date.getDate()}</span>
                  <span className="block text-[10px] text-stone-500">{date.toLocaleDateString('en-IN', { month: 'short' })} · {count}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Filter Controls Bar */}
        <div className="p-4 md:p-5 rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {/* Search query input */}
            <div className="relative md:col-span-2">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search slot title or provider name..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                      className="w-full min-h-11 pl-10 pr-4 py-2 text-sm rounded-full bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-600/50"
              />
            </div>

            {/* City dropdown */}
            <div>
              <select
                value={selectedCity}
                onChange={(e) => {
                  setSelectedCity(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 text-sm rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Date Picker */}
            <div>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => {
                  setSelectedDate(e.target.value);
                  setPage(1);
                }}
                className="w-full px-3 py-2 text-sm rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              />
            </div>
          </div>

          {/* Active Filter Chips */}
          {(selectedCategory !== 'All' || selectedCity !== 'All Cities' || selectedDate || searchQuery) && (
            <div className="flex flex-wrap items-center gap-2">
              {selectedCategory !== 'All' && <button onClick={() => setSelectedCategory('All')} className="px-2.5 py-1 rounded-full border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40">Category: {selectedCategory} ×</button>}
              {selectedCity !== 'All Cities' && <button onClick={() => setSelectedCity('All Cities')} className="px-2.5 py-1 rounded-full border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40">City: {selectedCity} ×</button>}
              {selectedDate && <button onClick={() => setSelectedDate('')} className="px-2.5 py-1 rounded-full border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40">Date: {selectedDate} ×</button>}
              {searchQuery && <button onClick={() => setSearchQuery('')} className="px-2.5 py-1 rounded-full border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40">Search: {searchQuery} ×</button>}
            </div>
          )}

          {/* Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  setSelectedCategory(cat);
                  setPage(1);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedCategory === cat
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
                    : 'bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-700 dark:text-stone-300'
                }`}
              >
                {cat}
              </button>
            ))}
            {(selectedCategory !== 'All' || selectedCity !== 'All Cities' || selectedDate || searchQuery) && (
              <button
                onClick={() => {
                  setSelectedCategory('All');
                  setSelectedCity('All Cities');
                  setSelectedDate('');
                  setSearchQuery('');
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 underline whitespace-nowrap"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="space-y-6">
          {[1, 2].map((i) => (
            <div key={i} className="space-y-3">
              <div className="h-6 w-48 bg-surface-200 dark:bg-surface-800 rounded animate-pulse" />
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
                {[1, 2, 3].map((j) => (
                  <div
                    key={j}
                    className="h-48 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Error state */}
      {isError && (
        <div className="p-8 text-center rounded-2xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 space-y-3">
          <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
          <h3 className="font-bold text-red-900 dark:text-red-200">Failed to load slots</h3>
          <p className="text-xs text-red-700 dark:text-red-300">
            There was an error communicating with the booking database.
          </p>
          <button
            onClick={() => refetch()}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700"
          >
            Retry Query
          </button>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && slots.length === 0 && (
        <div className="p-16 text-center rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-4">
          <Calendar className="w-10 h-10 text-stone-400 mx-auto" />
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              No matching open slots found
            </h3>
            <p className="text-sm text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
              Try widening your search terms, changing the selected date, or selecting another industry category.
            </p>
            <button
              onClick={() => { setSelectedCategory('All'); setSelectedCity('All Cities'); setSelectedDate(''); setSearchQuery(''); setPage(1); }}
              className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold"
            >Clear filters</button>
          </div>
        </div>
      )}

      {/* Day-Grouped Schedule Layout */}
      {!isLoading && !isError && slots.length > 0 && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start pb-64 lg:pb-0">
        <div className="space-y-10">
          {Object.entries(groupedSlots).map(([dayLabel, daySlots]) => (
            <div key={dayLabel} className="space-y-4">
              {/* Day Header */}
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-600" />
                <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100 tracking-tight">
                  {dayLabel}
                </h2>
                <span className="text-xs font-medium text-stone-400 dark:text-stone-500">
                  ({daySlots.length} slot{daySlots.length === 1 ? '' : 's'})
                </span>
              </div>

              {/* Day Slots Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
                {daySlots.map((slot) => {
                  const isFull = slot.remaining_spots <= 0;
                  return (
                    <div
                      key={slot.id}
                      className={`p-5 rounded-3xl bg-surface-100 dark:bg-surface-900 border flex flex-col justify-between space-y-4 transition-all ${summarySlot?.id === slot.id ? 'border-brand-300 dark:border-brand-500' : 'border-surface-200 dark:border-surface-800'} hover:border-brand-300 dark:hover:border-brand-500 ${isFull ? 'opacity-65' : ''}`}
                    >
                      <div className="space-y-2">
                        {/* Time & Category Badge */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-200 dark:bg-surface-800 text-xs font-bold text-stone-800 dark:text-stone-200 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-stone-500" />
                            {formatTimeRange(slot.starts_at, slot.ends_at)}
                          </span>
                          <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                            {slot.category}
                          </span>
                        </div>

                        {/* Slot Title */}
                        <button type="button" aria-pressed={summarySlot?.id === slot.id} onClick={() => setSelectedSlot(slot)} className="min-h-8 text-left font-bold text-base text-stone-900 dark:text-stone-100 leading-snug focus-visible:outline-offset-2">
                          {slot.title}
                        </button>

                        {/* Provider & City */}
                        <div className="flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400">
                          <span className="font-medium text-stone-900 dark:text-stone-200">
                            {slot.business_name}
                          </span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-stone-400" />
                            {slot.city}
                          </span>
                        </div>

                        {/* Price Note if available */}
                        {slot.price_note && (
                          <p className="text-xs text-stone-500 dark:text-stone-400 italic">
                            {slot.price_note}
                          </p>
                        )}
                      </div>

                      {/* Capacity Bar & Action Button */}
                      <div className="space-y-3 pt-2 border-t border-surface-200/80 dark:border-surface-800/80">
                        <CapacityBar
                          capacity={slot.capacity}
                          remainingSpots={slot.remaining_spots}
                        />

                        {isFull ? (
                          <span className="block w-full py-2.5 px-4 rounded-xl bg-stone-200 dark:bg-surface-800 text-stone-400 dark:text-stone-600 text-center font-semibold text-xs">
                            Fully Booked
                          </span>
                        ) : isCustomer ? (
                          <button
                            onClick={() => handleStartBooking(slot)}
                            className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-200 font-semibold text-xs transition-all flex items-center justify-center gap-1.5"
                          >
                            <span>Book Slot</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : user ? (
                          <span className="block w-full py-2.5 text-center text-xs text-stone-500 dark:text-stone-400">View only</span>
                        ) : (
                          <button
                            onClick={() => navigate('/login')}
                            className="w-full py-2.5 text-center text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-brand-700 dark:hover:text-brand-300"
                          >
                            Log in to book
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <aside aria-label="Selected appointment summary" className="fixed bottom-0 inset-x-0 z-30 rounded-t-3xl border border-surface-200 dark:border-surface-700 bg-surface-100 dark:bg-surface-900 p-4 shadow-[var(--shadow-soft)] lg:sticky lg:top-28 lg:inset-auto lg:rounded-3xl lg:p-5">
          {summarySlot ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] uppercase tracking-[0.14em] font-bold text-stone-500">Selected appointment</p>
                <span className="text-[10px] rounded-full bg-brand-100 px-2.5 py-1 font-semibold text-stone-800 dark:text-stone-100">{summarySlot.remaining_spots > 0 ? `${summarySlot.remaining_spots} left` : 'Full'}</span>
              </div>
              <h3 className="font-display text-2xl leading-tight">{summarySlot.title}</h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">{summarySlot.business_name} · {summarySlot.city}</p>
              <div className="flex items-center gap-2 text-xs font-semibold tabular-nums text-stone-800 dark:text-stone-200">
                <Clock className="w-3.5 h-3.5 text-stone-500" />
                {formatTimeRange(summarySlot.starts_at, summarySlot.ends_at)}
              </div>
              <CapacityBar capacity={summarySlot.capacity} remainingSpots={summarySlot.remaining_spots} />
              {summarySlot.price_note && <p className="text-xs text-stone-500">{summarySlot.price_note}</p>}
              {summarySlot.remaining_spots <= 0 ? (
                <span className="block w-full min-h-11 py-3 rounded-full bg-surface-200 dark:bg-surface-800 text-center text-xs font-semibold text-stone-500">Fully booked</span>
              ) : isCustomer ? (
                <button type="button" onClick={() => handleStartBooking(summarySlot)} className="w-full min-h-11 rounded-full bg-stone-900 text-white hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 font-semibold text-xs">
                  Hold this slot
                </button>
              ) : user ? (
                <span className="block w-full py-3 text-center text-xs text-stone-500 dark:text-stone-400">View only</span>
              ) : (
                <button type="button" onClick={() => navigate('/login')} className="w-full min-h-11 text-center text-xs font-semibold text-stone-600 dark:text-stone-300 hover:text-brand-700 dark:hover:text-brand-300">
                  Log in to book
                </button>
              )}
              {slotConflictMessage && <p role="alert" className="text-xs text-status-warning" aria-live="assertive">{slotConflictMessage}</p>}
              <p className="hidden lg:block text-[10px] text-stone-500 text-center">A 10-minute hold gives you time to confirm.</p>
            </div>
          ) : null}
        </aside>
        </div>
      )}

      {/* Pagination Controls */}
      {data?.pagination && data.pagination.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-6">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-800 text-xs font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs font-medium text-stone-500">
            Page {page} of {data.pagination.totalPages}
          </span>
          <button
            disabled={page >= data.pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-800 text-xs font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {/* Booking Confirmation Modal with Live 10-Min Hold Countdown */}
      {isBooking && activeSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-3xl p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-brand-600 dark:text-brand-400">
                <CheckCircle className="w-5 h-5" />
                <span className="font-bold text-sm">Temporary Hold Active</span>
              </div>
              <button
                onClick={() => {
                  setIsBooking(false);
                  setActiveSlot(null);
                  setPendingBooking(null);
                }}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-xl font-bold text-stone-900 dark:text-stone-100">
                {activeSlot.title}
              </h3>
              <div className="p-3.5 rounded-xl bg-surface-100 dark:bg-surface-800 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-stone-500">Provider:</span>
                  <span className="font-semibold text-stone-900 dark:text-stone-100">
                    {activeSlot.business_name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-500">Timing:</span>
                  <span className="font-semibold tabular-nums text-stone-900 dark:text-stone-100">
                    {formatTimeRange(activeSlot.starts_at, activeSlot.ends_at)}
                  </span>
                </div>
                {activeSlot.price_note && (
                  <div className="flex justify-between">
                    <span className="text-stone-500">Pricing:</span>
                    <span className="font-semibold text-stone-900 dark:text-stone-100">
                      {activeSlot.price_note}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Hold Timer Banner */}
            {pendingBooking && (
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-brand-50/80 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-800/60">
                <HoldCountdown
                  holdSecondsRemaining={Number(pendingBooking.hold_seconds_remaining)}
                  fetchedAt={pendingBooking.hold_fetched_at}
                  onExpire={() => {
                    setHoldExpired(true);
                    showToast('Your 10-minute hold has elapsed', 'error');
                  }}
                />
              </div>
            )}

            {!holdExpired && (
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Clicking <strong>Confirm Booking</strong> secures this spot permanently. If not confirmed before the hold timer elapses, the spot returns to the open pool automatically.
              </p>
            )}

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsBooking(false);
                  setActiveSlot(null);
                  setPendingBooking(null);
                }}
                className="w-1/2 py-2.5 px-4 rounded-xl border border-surface-200 dark:border-surface-800 text-stone-700 dark:text-stone-300 font-semibold text-xs hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
              >
                Cancel Hold
              </button>
              {holdExpired ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsBooking(false);
                    setActiveSlot(null);
                    setPendingBooking(null);
                    setHoldExpired(false);
                  }}
                  className="w-1/2 py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs shadow-sm transition-all"
                >
                  Hold expired, book again
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isConfirming || !pendingBooking}
                  onClick={handleConfirmBooking}
                  className="w-1/2 py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isConfirming ? 'Confirming...' : 'Confirm Booking'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
