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

interface SlotGroup {
  groupKey: string;
  dayKey: string;
  dayLabel: string;
  provider_id: string;
  title: string;
  business_name: string;
  category: string;
  city: string;
  price_note: string | null;
  slots: SlotItem[];
}

const GROUPS_PER_PAGE = 12;
const SLOTS_FETCH_LIMIT = 50;
const MAX_FETCH_PAGES = 10;

function getLocalDayKey(dateStr: string): string {
  const date = new Date(dateStr);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatFilterDate(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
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
  const [selectedGroupKey, setSelectedGroupKey] = useState<string | null>(null);
  const [selectedSlotByGroup, setSelectedSlotByGroup] = useState<Record<string, string>>({});

  const [activeSlot, setActiveSlot] = useState<SlotItem | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const [pendingBooking, setPendingBooking] = useState<any | null>(null);
  const [holdExpired, setHoldExpired] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [slotConflictMessage, setSlotConflictMessage] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['slots', selectedCategory, selectedCity, selectedDate, searchQuery],
    queryFn: async () => {
      const fetchPage = async (pageNum: number) => {
        const params = new URLSearchParams();
        if (selectedCategory !== 'All') params.append('category', selectedCategory);
        if (selectedCity !== 'All Cities') params.append('city', selectedCity);
        if (selectedDate) params.append('date', selectedDate);
        if (searchQuery.trim()) params.append('search', searchQuery.trim());
        params.append('page', String(pageNum));
        params.append('limit', String(SLOTS_FETCH_LIMIT));

        return apiRequest<{
          slots: SlotItem[];
          pagination: { total: number; page: number; totalPages: number };
        }>(`/slots?${params.toString()}`);
      };

      const firstPage = await fetchPage(1);
      const totalPages = Math.min(firstPage.pagination.totalPages || 1, MAX_FETCH_PAGES);
      if (totalPages <= 1) {
        return firstPage;
      }

      const remainingPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, idx) => fetchPage(idx + 2))
      );

      return {
        slots: [
          ...firstPage.slots,
          ...remainingPages.flatMap((res) => res.slots),
        ],
        pagination: firstPage.pagination,
      };
    },
  });

  const slots = data?.slots || [];

  const allGroups: SlotGroup[] = (() => {
    const groupsByKey = new Map<string, SlotGroup>();
    for (const slot of slots) {
      const dateObj = new Date(slot.starts_at);
      const dayKey = getLocalDayKey(slot.starts_at);
      const dayLabel = dateObj.toLocaleDateString('en-IN', {
        weekday: 'long',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
      const groupKey = `${dayKey}::${slot.provider_id}::${slot.title}`;
      const existing = groupsByKey.get(groupKey);
      if (existing) {
        existing.slots.push(slot);
      } else {
        groupsByKey.set(groupKey, {
          groupKey,
          dayKey,
          dayLabel,
          provider_id: slot.provider_id,
          title: slot.title,
          business_name: slot.business_name,
          category: slot.category,
          city: slot.city,
          price_note: slot.price_note,
          slots: [slot],
        });
      }
    }
    return Array.from(groupsByKey.values());
  })();

  const totalPages = Math.max(1, Math.ceil(allGroups.length / GROUPS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const paginatedGroups = allGroups.slice(
    (currentPage - 1) * GROUPS_PER_PAGE,
    currentPage * GROUPS_PER_PAGE
  );

  const getGroupActiveSlot = (group: SlotGroup): SlotItem => {
    const selectedId = selectedSlotByGroup[group.groupKey];
    if (selectedId) {
      const chosen = group.slots.find((slot) => slot.id === selectedId && slot.remaining_spots > 0);
      if (chosen) return chosen;
    }
    return group.slots.find((slot) => slot.remaining_spots > 0) || group.slots[0];
  };

  const summaryGroup =
    paginatedGroups.find((group) => group.groupKey === selectedGroupKey) ||
    paginatedGroups.find((group) => group.slots.some((slot) => slot.remaining_spots > 0)) ||
    paginatedGroups[0];
  const summarySlot = summaryGroup ? getGroupActiveSlot(summaryGroup) : undefined;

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

  const groupedDays = paginatedGroups.reduce((acc, group) => {
    const existingDay = acc.find((day) => day.dayKey === group.dayKey);
    if (existingDay) {
      existingDay.groups.push(group);
      existingDay.slotCount += group.slots.length;
    } else {
      acc.push({
        dayKey: group.dayKey,
        dayLabel: group.dayLabel,
        groups: [group],
        slotCount: group.slots.length,
      });
    }
    return acc;
  }, [] as Array<{ dayKey: string; dayLabel: string; groups: SlotGroup[]; slotCount: number }>);

  const handleSelectChip = (group: SlotGroup, slot: SlotItem) => {
    if (slot.remaining_spots <= 0) return;
    setSelectedSlotByGroup((prev) => ({ ...prev, [group.groupKey]: slot.id }));
    setSelectedGroupKey(group.groupKey);
  };

  const handleChipKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    group: SlotGroup,
    currentSlotId: string
  ) => {
    const availableSlots = group.slots.filter((slot) => slot.remaining_spots > 0);
    if (availableSlots.length === 0) return;

    const currentIndex = availableSlots.findIndex((slot) => slot.id === currentSlotId);
    let nextIndex = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      nextIndex = currentIndex >= 0 ? (currentIndex + 1) % availableSlots.length : 0;
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      nextIndex = currentIndex >= 0
        ? (currentIndex - 1 + availableSlots.length) % availableSlots.length
        : availableSlots.length - 1;
    }

    if (nextIndex >= 0) {
      e.preventDefault();
      const targetSlot = availableSlots[nextIndex];
      handleSelectChip(group, targetSlot);
      const targetButton = e.currentTarget.querySelector<HTMLButtonElement>(
        `[data-slot-id="${targetSlot.id}"]`
      );
      targetButton?.focus();
    }
  };

  const handleStartBooking = async (slot: SlotItem) => {
    if (!user) {
      showToast('Sign in with a customer account to book this slot.', 'info');
      return;
    }
    if (user.role !== 'customer') {
      showToast('Only customer accounts can book slots.', 'error');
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
      showToast('The slot is held for 10 minutes. Confirm it before the timer ends.', 'success');
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      queryClient.invalidateQueries({ queryKey: ['slots'] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
      refetch();
    } catch (err: any) {
      if (err.status === 409) {
        setSlotConflictMessage('That time was just taken. Choose another opening from the schedule.');
      } else {
        showToast(err.message || 'The hold could not be created. Choose another slot and try again.', 'error');
      }
      setIsBooking(false);
      setActiveSlot(null);
    }
  };

  const handleConfirmBooking = async () => {
    if (!pendingBooking) return;
    setIsConfirming(true);
    try {
      await apiRequest(`/bookings/${pendingBooking.id}/confirm`, {
        method: 'POST',
      });
      showToast('Booking confirmed. It is listed under My Bookings.', 'success');
      setIsBooking(false);
      setActiveSlot(null);
      setPendingBooking(null);
      refetch();
    } catch (err: any) {
      showToast(err.message || 'The booking was not confirmed. Check the hold timer and try again.', 'error');
    } finally {
      setIsConfirming(false);
    }
  };

  const formatTimeChip = (startStr: string) => {
    return new Date(startStr).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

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
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-5xl md:text-6xl text-stone-900 dark:text-stone-100 mt-1">
            Find an appointment.
          </h1>
          <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">
            Search open appointments by date, city, category, or provider.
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

        <div className="p-4 md:p-5 rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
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
                      className="w-full min-h-11 pl-10 pr-4 py-2 text-sm rounded-xl bg-surface-50 dark:bg-surface-850 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-600/50"
              />
            </div>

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

          {(selectedCategory !== 'All' || selectedCity !== 'All Cities' || selectedDate || searchQuery) && (
            <div className="flex flex-wrap items-center gap-2">
              {selectedCategory !== 'All' && <button type="button" onClick={() => { setSelectedCategory('All'); setPage(1); }} className="px-2.5 py-1 rounded-full border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40">Category: {selectedCategory} ×</button>}
              {selectedCity !== 'All Cities' && <button type="button" onClick={() => { setSelectedCity('All Cities'); setPage(1); }} className="px-2.5 py-1 rounded-full border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40">City: {selectedCity} ×</button>}
              {selectedDate && <button type="button" onClick={() => { setSelectedDate(''); setPage(1); }} className="px-2.5 py-1 rounded-full border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40">{formatFilterDate(selectedDate)} ×</button>}
              {searchQuery && <button type="button" onClick={() => { setSearchQuery(''); setPage(1); }} className="px-2.5 py-1 rounded-full border border-brand-200 dark:border-brand-800 text-xs text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40">Search: {searchQuery} ×</button>}
            </div>
          )}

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

      {isError && (
        <div className="p-8 text-center rounded-2xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 space-y-3">
          <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
          <h3 className="font-bold text-red-900 dark:text-red-200">Slots could not be loaded</h3>
          <p className="text-xs text-red-700 dark:text-red-300">
            Check your connection, then try loading the schedule again.
          </p>
          <button
            onClick={() => refetch()}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700"
          >
            Reload slots
          </button>
        </div>
      )}

      {!isLoading && !isError && slots.length === 0 && (
        <div className="p-16 text-center rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-4">
          <Calendar className="w-10 h-10 text-stone-400 mx-auto" />
          <div className="space-y-3">
            <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              No slots match these filters
            </h3>
            <p className="text-sm text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
              Clear one or more filters to see other available appointment times.
            </p>
            <button
              onClick={() => { setSelectedCategory('All'); setSelectedCity('All Cities'); setSelectedDate(''); setSearchQuery(''); setPage(1); }}
              className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold"
            >Clear filters</button>
          </div>
        </div>
      )}

      {!isLoading && !isError && slots.length > 0 && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start pb-64 lg:pb-0">
        <div className="space-y-10 min-w-0">
          {groupedDays.map(({ dayKey, dayLabel, groups, slotCount }) => (
            <div key={dayKey} className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-600" />
                <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100 tracking-tight">
                  {dayLabel}
                </h2>
                <span className="text-xs font-medium text-stone-400 dark:text-stone-500">
                  ({slotCount} slot{slotCount === 1 ? '' : 's'})
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
                {groups.map((group) => {
                  const groupActiveSlot = getGroupActiveSlot(group);
                  const isCardSelected = summaryGroup?.groupKey === group.groupKey;
                  const isGroupFull = groupActiveSlot.remaining_spots <= 0;

                  return (
                    <div
                      key={group.groupKey}
                      onClick={() => setSelectedGroupKey(group.groupKey)}
                      className={`min-w-0 p-5 rounded-3xl bg-surface-100 dark:bg-surface-900 border flex flex-col justify-between space-y-4 transition-all cursor-pointer ${isCardSelected ? 'border-brand-300 dark:border-brand-500' : 'border-surface-200 dark:border-surface-800'} hover:border-brand-300 dark:hover:border-brand-500 ${isGroupFull ? 'opacity-65' : ''}`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                            {group.category}
                          </span>
                          <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 tabular-nums">
                            {group.slots.length} {group.slots.length === 1 ? 'time' : 'times'}
                          </span>
                        </div>

                        <button
                          type="button"
                          aria-pressed={isCardSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedGroupKey(group.groupKey);
                          }}
                          className="min-h-8 text-left font-bold text-base text-stone-900 dark:text-stone-100 leading-snug focus-visible:outline-offset-2"
                        >
                          {group.title}
                        </button>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400">
                          <span className="font-medium text-stone-900 dark:text-stone-200">
                            {group.business_name}
                          </span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-stone-400" />
                            {group.city}
                          </span>
                        </div>

                        {group.price_note && (
                          <p className="text-xs text-stone-500 dark:text-stone-400">
                            {group.price_note}
                          </p>
                        )}

                        <div
                          role="radiogroup"
                          aria-label={`Available times for ${group.title}`}
                          onKeyDown={(e) => handleChipKeyDown(e, group, groupActiveSlot.id)}
                          className="flex flex-wrap gap-2 pt-1"
                        >
                          {group.slots.map((slot) => {
                            const isChipFull = slot.remaining_spots <= 0;
                            const isChipSelected = !isChipFull && groupActiveSlot.id === slot.id;
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                role="radio"
                                data-slot-id={slot.id}
                                aria-checked={isChipSelected}
                                disabled={isChipFull}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleSelectChip(group, slot);
                                }}
                                className={`px-3 py-1.5 rounded-full border text-xs font-semibold tabular-nums transition-colors ${
                                  isChipFull
                                    ? 'border-surface-200 bg-surface-200/70 text-stone-400 opacity-55 cursor-not-allowed dark:border-surface-800 dark:bg-surface-800/70 dark:text-stone-500'
                                    : isChipSelected
                                    ? 'border-brand-600 bg-brand-100 text-stone-900 dark:border-brand-400 dark:bg-brand-100 dark:text-stone-100'
                                    : 'border-surface-200 bg-surface-50 text-stone-700 hover:border-brand-300 dark:border-surface-700 dark:bg-surface-850 dark:text-stone-200 dark:hover:border-brand-400'
                                }`}
                              >
                                {formatTimeChip(slot.starts_at)} - {isChipFull ? 'Full' : `${slot.remaining_spots} left`}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-surface-200/80 dark:border-surface-800/80">
                        <CapacityBar
                          capacity={groupActiveSlot.capacity}
                          remainingSpots={groupActiveSlot.remaining_spots}
                        />

                        {isGroupFull ? (
                          <span className="block w-full py-2.5 px-4 rounded-xl bg-stone-200 dark:bg-surface-800 text-stone-400 dark:text-stone-600 text-center font-semibold text-xs">
                            Fully Booked
                          </span>
                        ) : isCustomer ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedGroupKey(group.groupKey);
                              handleStartBooking(groupActiveSlot);
                            }}
                            className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-200 font-semibold text-xs transition-all flex items-center justify-center gap-1.5"
                          >
                            <span>Book Slot</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : user ? (
                          <span className="block w-full py-2.5 text-center text-xs text-stone-500 dark:text-stone-400">View only</span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate('/login');
                            }}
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

      {!isLoading && !isError && totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-6">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-800 text-xs font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs font-medium text-stone-500">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-800 text-xs font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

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
