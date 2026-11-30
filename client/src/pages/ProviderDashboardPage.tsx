import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CapacityBar } from '../components/CapacityBar';
import {
  CalendarDays,
  Plus,
  Users,
  Clock,
  CheckCircle,
  AlertTriangle,
  X,
  Edit2,
  Trash2,
} from 'lucide-react';

export const ProviderDashboardPage: React.FC = () => {
  const { provider } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  // Create slot state
  const [isCreatingSlot, setIsCreatingSlot] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newStartTime, setNewStartTime] = useState('09:00');
  const [newEndTime, setNewEndTime] = useState('10:00');
  const [newCapacity, setNewCapacity] = useState(3);
  const [newPriceNote, setNewPriceNote] = useState('');
  const [slotTimeError, setSlotTimeError] = useState('');

  // Edit slot state
  const [editingSlot, setEditingSlot] = useState<any | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCapacity, setEditCapacity] = useState(1);
  const [editPriceNote, setEditPriceNote] = useState('');

  // Attendees modal state
  const [viewingSlotAttendees, setViewingSlotAttendees] = useState<any | null>(null);

  // Fetch dashboard
  const { data: dashboard, isLoading: loadingDash } = useQuery({
    queryKey: ['provider-dashboard'],
    queryFn: () => apiRequest('/provider/dashboard'),
  });

  // Fetch provider slots
  const { data: slotsData, isLoading: loadingSlots, refetch: refetchSlots } = useQuery({
    queryKey: ['provider-slots'],
    queryFn: () => apiRequest<{ slots: any[] }>('/provider/slots'),
  });

  // Fetch attendees for selected slot
  const { data: attendeesData, refetch: refetchAttendees } = useQuery({
    queryKey: ['slot-attendees', viewingSlotAttendees?.id],
    queryFn: () => apiRequest<{ bookings: any[] }>(`/provider/slots/${viewingSlotAttendees.id}/bookings`),
    enabled: !!viewingSlotAttendees,
  });

  // Create slot handler
  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDate || !newStartTime || !newEndTime || !newTitle.trim()) {
      showToast('Please fill all required slot fields', 'error');
      return;
    }

    const starts_at = new Date(`${newDate}T${newStartTime}:00`).toISOString();
    const ends_at = new Date(`${newDate}T${newEndTime}:00`).toISOString();
    if (new Date(starts_at) <= new Date()) {
      setSlotTimeError('Choose a start time in the future.');
      showToast('Slot start time must be in the future', 'error');
      return;
    }
    setSlotTimeError('');

    if (new Date(ends_at) <= new Date(starts_at)) {
      showToast('End time must be after start time', 'error');
      return;
    }

    try {
      await apiRequest('/provider/slots', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          starts_at,
          ends_at,
          capacity: Number(newCapacity),
          price_note: newPriceNote.trim() || null,
        }),
      });
      showToast('Slot created successfully!', 'success');
      setIsCreatingSlot(false);
      setNewTitle('');
      refetchSlots();
      queryClient.invalidateQueries({ queryKey: ['provider-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['slots'] });
    } catch (err: any) {
      showToast(err.message || 'Failed to create slot', 'error');
    }
  };

  // Edit slot handler
  const handleEditSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;

    try {
      await apiRequest(`/provider/slots/${editingSlot.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editTitle.trim(),
          capacity: Number(editCapacity),
          price_note: editPriceNote.trim() || null,
        }),
      });
      showToast('Slot updated successfully!', 'success');
      setEditingSlot(null);
      refetchSlots();
      queryClient.invalidateQueries({ queryKey: ['provider-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['slots'] });
    } catch (err: any) {
      showToast(err.message || 'Failed to update slot', 'error');
    }
  };

  // Cancel slot handler
  const handleCancelSlot = async (slotId: string) => {
    if (
      !window.confirm(
        'Are you sure you want to cancel this slot? Any active customer bookings on this slot will be cancelled.'
      )
    ) {
      return;
    }

    try {
      const res = await apiRequest(`/provider/slots/${slotId}/cancel`, { method: 'POST' });
      showToast(
        `Slot cancelled. ${res.cancelledBookingsCount || 0} active bookings were cancelled.`,
        'info'
      );
      refetchSlots();
      queryClient.invalidateQueries({ queryKey: ['provider-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['slots'] });
    } catch (err: any) {
      showToast(err.message || 'Failed to cancel slot', 'error');
    }
  };

  // Mark confirmed booking completed
  const handleMarkCompleted = async (bookingId: string) => {
    try {
      await apiRequest(`/provider/bookings/${bookingId}/complete`, { method: 'POST' });
      showToast('Booking marked as completed', 'success');
      refetchAttendees();
      refetchSlots();
      queryClient.invalidateQueries({ queryKey: ['provider-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['slots'] });
    } catch (err: any) {
      showToast(err.message || 'Failed to mark completed', 'error');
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

  const slots = slotsData?.slots || [];
  const metrics = dashboard?.metrics || {
    upcomingSlotsCount: 0,
    todayBookingsCount: 0,
    totalActiveBookingsCount: 0,
  };
  const activeSlots = slots.filter((slot: any) => slot.status !== 'cancelled');
  const totalCapacity = activeSlots.reduce((total: number, slot: any) => total + slot.capacity, 0);
  const occupiedCapacity = activeSlots.reduce((total: number, slot: any) => total + slot.capacity - slot.remaining_spots, 0);
  const fillRate = totalCapacity ? Math.round((occupiedCapacity / totalCapacity) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-10">
      {/* Studio Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
            Provider Studio
          </span>
          <h1 className="font-display text-5xl md:text-6xl text-stone-900 dark:text-stone-100">
            {provider?.business_name || 'Business Dashboard'}
          </h1>
          <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">
            {provider?.category} • {provider?.city}
          </p>
        </div>

        <button
          onClick={() => {
            const tmrw = new Date();
            tmrw.setDate(tmrw.getDate() + 1);
            setNewDate(tmrw.toISOString().split('T')[0]);
            setIsCreatingSlot(true);
          }}
          className="min-h-11 px-5 py-2.5 rounded-full bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 font-semibold text-xs flex items-center gap-2 self-start md:self-auto transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Publish New Slot</span>
        </button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-3xl bg-stone-900 text-white dark:bg-black border border-stone-900 space-y-2">
          <div className="flex items-center justify-between text-white/65">
            <span className="text-xs font-bold uppercase tracking-wider">Upcoming Open Slots</span>
            <CalendarDays className="w-4 h-4 text-brand-300" />
          </div>
          <p className="text-4xl font-bold text-white tabular-nums">
            {metrics.upcomingSlotsCount}
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-xs font-bold uppercase tracking-wider">Today's Appointments</span>
            <Clock className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
            {metrics.todayBookingsCount}
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-2">
          <div className="flex items-center justify-between text-stone-500 dark:text-stone-400">
            <span className="text-xs font-bold uppercase tracking-wider">Total Active Bookings</span>
            <Users className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-3xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">
            {metrics.totalActiveBookingsCount}
          </p>
        </div>

        <div className="p-5 rounded-3xl bg-brand-100 dark:bg-[#292536] border border-brand-200 dark:border-surface-800 space-y-2">
          <div className="flex items-center justify-between text-stone-600 dark:text-stone-300">
            <span className="text-xs font-bold uppercase tracking-wider">Fill Rate</span>
            <Users className="w-4 h-4 text-brand-700 dark:text-brand-300" />
          </div>
          <p className="text-3xl font-extrabold text-stone-900 dark:text-stone-100 tabular-nums">{fillRate}%</p>
        </div>
      </div>

      {/* Slot Management Table / Schedule */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            Published Slots & Attendees
          </h2>
          <span className="text-xs text-stone-500 font-medium">{slots.length} total slots</span>
        </div>

        {loadingSlots && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-20 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 animate-pulse"
              />
            ))}
          </div>
        )}

        {!loadingSlots && slots.length === 0 && (
          <div className="p-12 text-center rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-3">
            <CalendarDays className="w-8 h-8 text-stone-400 mx-auto" />
            <h3 className="font-bold text-stone-900 dark:text-stone-100">No slots published yet</h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Click the "Publish New Slot" button above to open appointment capacity.
            </p>
          </div>
        )}

        {!loadingSlots && slots.length > 0 && (
          <div className="space-y-3">
            {slots.map((slot) => {
              const isCancelled = slot.status === 'cancelled';
              return (
                <div
                  key={slot.id}
                  className={`p-5 rounded-3xl bg-surface-100 dark:bg-surface-900 border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    isCancelled
                      ? 'border-surface-200 dark:border-surface-800 opacity-60'
                      : 'border-surface-200 dark:border-surface-800 shadow-sm'
                  }`}
                >
                  <div className="space-y-1.5 md:w-1/3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                          isCancelled
                            ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-400'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400'
                        }`}
                      >
                        {slot.status}
                      </span>
                      <span className="text-xs font-semibold text-stone-500 tabular-nums">
                        {formatDateTime(slot.starts_at)}
                      </span>
                    </div>
                    <h3 className="font-bold text-base text-stone-900 dark:text-stone-100">
                      {slot.title}
                    </h3>
                    {slot.price_note && (
                      <p className="text-xs text-stone-500 dark:text-stone-400 italic">
                        {slot.price_note}
                      </p>
                    )}
                  </div>

                  {/* Capacity Info */}
                  <div className="md:w-1/3 space-y-1">
                    <CapacityBar
                      capacity={slot.capacity}
                      remainingSpots={slot.remaining_spots}
                    />
                    <div className="flex items-center gap-3 text-[11px] text-stone-500 pt-1">
                      <span>Confirmed: {slot.confirmed_bookings_count || 0}</span>
                      <span>•</span>
                      <span>Completed: {slot.completed_bookings_count || 0}</span>
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center gap-2 md:w-1/3 md:justify-end">
                    <button
                      onClick={() => setViewingSlotAttendees(slot)}
                      className="min-h-11 px-4 py-2 rounded-full bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-800 dark:text-stone-200 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Attendees ({slot.active_bookings_count || 0})</span>
                    </button>

                    {!isCancelled && (
                      <button
                        onClick={() => {
                          setEditingSlot(slot);
                          setEditTitle(slot.title);
                          setEditCapacity(slot.capacity);
                          setEditPriceNote(slot.price_note || '');
                        }}
                        className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-surface-200 dark:hover:bg-surface-800 transition-colors"
                        title="Edit slot"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {!isCancelled && (
                      <button
                        onClick={() => handleCancelSlot(slot.id)}
                        className="p-2 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
                        title="Cancel slot"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Slot Modal */}
      {isCreatingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-3xl p-6 shadow-[var(--shadow-soft)] space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                Publish Appointment Slot
              </h3>
              <button
                onClick={() => setIsCreatingSlot(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSlot} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-stone-700 dark:text-stone-300">Slot Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. General Consultation, Box Cricket Slot"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-stone-700 dark:text-stone-300">Date *</label>
                <input
                  type="date"
                  required
                  min={new Date().toLocaleDateString("en-CA")}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>

              <p className="text-[11px] text-stone-500 dark:text-stone-400">Customers will see this slot on the Browse page once it is in the future.</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700 dark:text-stone-300">Start Time *</label>
                  <input
                    type="time"
                    required
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700 dark:text-stone-300">End Time *</label>
                  <input
                    type="time"
                    required
                    value={newEndTime}
                    onChange={(e) => setNewEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                  />
                </div>
              </div>
              {slotTimeError && <p className="text-xs text-red-600 dark:text-red-400">{slotTimeError}</p>}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-stone-700 dark:text-stone-300">Capacity (spots) *</label>
                  <input
                    type="number"
                    min="1"
                    max="1000"
                    required
                    value={newCapacity}
                    onChange={(e) => setNewCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-bold text-stone-700 dark:text-stone-300">Price Note</label>
                  <input
                    type="text"
                    placeholder="e.g. ₹500 fee, ₹1200 / hr"
                    value={newPriceNote}
                    onChange={(e) => setNewPriceNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsCreatingSlot(false)}
                  className="w-1/2 py-2.5 px-4 rounded-xl border border-surface-200 dark:border-surface-800 font-semibold hover:bg-surface-100 dark:hover:bg-surface-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold shadow-sm"
                >
                  Publish Slot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Slot Modal */}
      {editingSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-3xl p-6 shadow-[var(--shadow-soft)] space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                Edit Slot Details
              </h3>
              <button
                onClick={() => setEditingSlot(null)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSlot} className="space-y-4 text-xs">
              <div className="text-[11px] text-stone-500 dark:text-stone-400">Current local time: {formatDateTime(editingSlot.starts_at)}</div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">Customers will see this slot on the Browse page once it is in the future.</p>
              <div className="space-y-1">
                <label className="font-bold text-stone-700 dark:text-stone-300">Title</label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-stone-700 dark:text-stone-300">Capacity</label>
                  <span className="text-[10px] text-amber-600 dark:text-amber-400">
                    Min allowed: {editingSlot.active_bookings_count || 0} (active bookings)
                  </span>
                </div>
                <input
                  type="number"
                  min={editingSlot.active_bookings_count || 1}
                  required
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-stone-700 dark:text-stone-300">Price Note</label>
                <input
                  type="text"
                  value={editPriceNote}
                  onChange={(e) => setEditPriceNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>

              <div className="flex items-center gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="w-1/2 py-2.5 px-4 rounded-xl border border-surface-200 dark:border-surface-800 font-semibold hover:bg-surface-100 dark:hover:bg-surface-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-1/2 py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold shadow-sm"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attendees Drawer / Modal */}
      {viewingSlotAttendees && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-lg bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-3xl p-6 shadow-[var(--shadow-soft)] space-y-5">
            <div className="-m-6 mb-0 rounded-t-3xl bg-stone-900 text-white p-6 flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.14em] font-bold text-white/55">Attendee list</p>
                <h3 className="text-lg font-bold mt-1">{viewingSlotAttendees.title}</h3>
              </div>
              <button
                onClick={() => setViewingSlotAttendees(null)}
                className="w-11 h-11 rounded-full text-white/70 hover:bg-white/10 hover:text-white"
                aria-label="Close attendee list"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              {attendeesData?.bookings?.length === 0 ? (
                <div className="py-8 text-center text-stone-400 text-xs">
                  No attendees have booked this slot yet.
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {attendeesData?.bookings?.map((b: any) => {
                    const isConfirmed = b.status === 'confirmed';
                    return (
                      <div
                        key={b.id}
                        className="p-3 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 flex items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-stone-900 dark:text-stone-100">
                            {b.customer_name}
                          </p>
                          <p className="text-stone-500">{b.customer_email}</p>
                          <span
                            className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              b.status === 'confirmed'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : b.status === 'completed'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                : 'bg-stone-200 text-stone-700 dark:bg-stone-700 dark:text-stone-300'
                            }`}
                          >
                            {b.status}
                          </span>
                        </div>

                        {isConfirmed && (
                          <button
                            onClick={() => handleMarkCompleted(b.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] shadow-sm flex items-center gap-1 transition-all"
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                            <span>Mark Completed</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
