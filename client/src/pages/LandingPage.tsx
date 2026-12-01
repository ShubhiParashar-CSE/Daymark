import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../api/client';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, ShieldCheck, ArrowRight, Building2, MapPin, Clock, HeartPulse, Dumbbell, Scissors, BookOpen, MoveRight } from 'lucide-react';

const CATEGORIES = [
  { name: 'Health & Medical', icon: HeartPulse, desc: 'Clinics, dentists, and consultations' },
  { name: 'Sports & Fitness', icon: Dumbbell, desc: 'Courts, training, and turf sessions' },
  { name: 'Beauty & Wellness', icon: Scissors, desc: 'Salons, studios, and spa therapies' },
  { name: 'Education & Tutoring', icon: BookOpen, desc: 'Tutors, lessons, and test coaching' },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: upcoming, isLoading } = useQuery({
    queryKey: ['slots', 'landing', 50],
    queryFn: () => apiRequest<{ slots: any[] }>('/slots?limit=50'),
  });
  const availableSlots = (upcoming?.slots || []).filter((slot: any) => slot.remaining_spots > 0);
  const formatSlotDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const day = date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${day} · ${time}`;
  };

  return (
    <div className="space-y-20 md:space-y-28 pb-20">
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 md:pt-16">
        <div className="grid lg:grid-cols-[0.88fr_1.12fr] gap-10 lg:gap-16 items-center">
          <div className="space-y-7">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] bg-brand-100 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800/60">
              <ShieldCheck className="w-3.5 h-3.5" /> Appointments, kept simple
            </div>
            <h1 className="font-display text-[58px] sm:text-[72px] leading-[0.98] text-stone-900 dark:text-stone-100">
              Make time for <span className="italic text-brand-700 dark:text-brand-400">what matters.</span>
            </h1>
            <p className="max-w-md text-base leading-7 text-stone-600 dark:text-stone-400">
              Find a clinic visit, a training session, or a quiet hour at the salon. Choose a time with room and keep your plans in one place.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link to="/slots" className="min-h-12 px-6 rounded-full bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 font-semibold text-sm flex items-center justify-center gap-2">
                Browse appointments <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/signup?role=provider" className="min-h-12 px-6 rounded-full border border-surface-300 dark:border-surface-700 hover:bg-surface-200 dark:hover:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold text-sm flex items-center justify-center">
                List your business
              </Link>
            </div>
            <p className="text-xs text-stone-500">A short hold gives you time to confirm before the spot returns to the schedule.</p>
          </div>

          <div className="relative rounded-[28px] bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 p-4 sm:p-6 shadow-[var(--shadow-soft)]">
            <div className="flex items-center justify-between px-1 pb-5">
              <div><p className="text-[10px] uppercase tracking-[0.15em] font-bold text-stone-500">A little look ahead</p><h2 className="font-display text-3xl mt-1">Find your next opening</h2></div>
              <Link to="/slots" aria-label="Browse all appointments" className="w-11 h-11 rounded-full bg-surface-200 dark:bg-surface-800 flex items-center justify-center"><ArrowRight className="w-4 h-4" /></Link>
            </div>
            <div className="grid grid-cols-7 gap-1.5 mb-4">
              {Array.from({ length: 7 }, (_, index) => {
                const day = new Date(); day.setDate(day.getDate() + index);
                return <div key={index} className={`rounded-xl py-2 text-center ${index === 0 ? 'bg-brand-100 text-stone-900 dark:text-stone-900' : 'bg-surface-50 dark:bg-surface-800'}`}><span className="block text-[9px] uppercase font-semibold">{index === 0 ? 'Today' : day.toLocaleDateString('en-IN', { weekday: 'short' })}</span><span className="block text-sm font-bold tabular-nums">{day.getDate()}</span></div>;
              })}
            </div>
            <div className="grid md:grid-cols-[1fr_0.78fr] gap-3">
              <div className="space-y-2">
                {availableSlots.slice(0, 3).map((slot: any, index: number) => (
                  <Link to="/slots" key={slot.id} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 p-3.5 hover:border-brand-300">
                    <div className="min-w-0"><p className="text-xs font-bold truncate">{slot.title}</p><p className="text-[10px] text-stone-500 truncate mt-1">{slot.business_name} · {slot.city}</p></div>
                    <span className={`shrink-0 rounded-full px-3 py-1.5 text-[10px] font-bold tabular-nums ${index === 0 ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950' : 'bg-brand-100 text-stone-900 dark:text-stone-100'}`}>{formatSlotDateTime(slot.starts_at)}</span>
                  </Link>
                ))}
                {!availableSlots.length && <div className="rounded-2xl bg-surface-50 dark:bg-surface-800 p-5 text-xs text-stone-500">New appointment times will appear here.</div>}
                <div className="flex items-center gap-2 rounded-2xl bg-stone-900 text-white dark:bg-black p-3.5"><Clock className="w-4 h-4 text-brand-300" /><p className="text-[11px]">A 10-minute hold while you confirm your plans.</p></div>
              </div>
              <div className="rounded-2xl bg-[#17171c] p-4 text-white flex flex-col justify-between min-h-44">
                <div><p className="text-[9px] font-bold tracking-[0.14em] text-white/55 uppercase">Capacity preview</p><p className="font-display text-xl mt-1">A few places left</p></div>
                <div className="grid grid-cols-6 gap-1.5 max-w-[190px]" aria-label="Illustration of available appointment capacity">{Array.from({ length: 18 }, (_, index) => <span key={index} className={`aspect-square rounded-[5px] ${index < 7 ? 'bg-white/90' : index < 11 ? 'bg-[#a79ddb]' : 'border border-white/30'}`} />)}</div>
                <div className="flex items-center justify-between text-[10px] text-white/65"><span>Limited availability</span><MoveRight className="w-4 h-4" /></div>
              </div>
            </div>
            {isLoading && <div className="absolute inset-x-6 top-[100px] h-[190px] rounded-2xl bg-surface-200/50 dark:bg-surface-700/40 animate-pulse pointer-events-none" />}
          </div>
        </div>
      </section>

      {/* Upcoming Slots */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-4xl text-stone-900 dark:text-stone-100">Upcoming appointments</h2>
            <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">Times with space on the schedule right now.</p>
          </div>
          <Link to="/slots" className="text-sm font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1">View all <ArrowRight className="w-4 h-4" /></Link>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">{[1,2,3].map(i => <div key={i} className="h-36 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 animate-pulse" />)}</div>
        ) : availableSlots.length ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">{availableSlots.slice(0,6).map((slot:any) => (
            <Link key={slot.id} to="/slots" className="p-5 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 hover:border-brand-500/50 transition-all space-y-3">
              <h3 className="font-bold text-stone-900 dark:text-stone-100">{slot.title}</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{formatSlotDateTime(slot.starts_at)}</p>
              <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1"><Building2 className="w-3.5 h-3.5" />{slot.business_name}</p>
              <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{slot.city} • {slot.remaining_spots} spot{slot.remaining_spots === 1 ? '' : 's'} left</p>
            </Link>
          ))}</div>
        ) : (
          <div className="p-8 text-center rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-sm text-stone-500 dark:text-stone-400">No upcoming slots are available right now.</div>
        )}
      </section>

      {/* Category Explorer */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
              Browse by Industry
            </h2>
            <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">
              Select a category to discover open appointment slots in your area.
            </p>
          </div>
          <Link
            to="/slots"
            className="text-sm font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
          >
            <span>View all categories</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.name}
              onClick={() => navigate(`/slots?category=${encodeURIComponent(cat.name)}`)}
              className="p-5 text-left rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 hover:border-brand-300 hover:shadow-[var(--shadow-soft)] transition-all group flex flex-col justify-between min-h-44"
            >
              <div>
                <span className="w-11 h-11 mb-4 rounded-2xl bg-brand-100 dark:bg-surface-800 text-brand-700 dark:text-brand-300 flex items-center justify-center"><cat.icon className="w-5 h-5" /></span>
                <h3 className="font-bold text-stone-900 dark:text-stone-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                  {cat.name}
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1 leading-relaxed">
                  {cat.desc}
                </p>
              </div>
              <div className="text-xs font-semibold text-brand-600 dark:text-brand-400 flex items-center gap-1">
                <span>View open slots</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Engineering Highlights */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-10 rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-8">
          <div className="max-w-xl">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              A calmer way to book
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100 mt-1">
              Your time is held while you decide.
            </h2>
            <p className="text-stone-500 dark:text-stone-400 text-sm mt-2">
              Each opening has a clear capacity. A temporary hold gives you ten minutes to confirm, and your bookings stay easy to find.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-2">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-surface-200 dark:bg-surface-800 flex items-center justify-center text-stone-900 dark:text-stone-100 font-bold">
                1
              </div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                No double-booking
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Capacity is checked as you book, so the final opening cannot be promised twice.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-surface-200 dark:bg-surface-800 flex items-center justify-center text-stone-900 dark:text-stone-100 font-bold">
                2
              </div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                Ten-minute hold
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Your chosen time stays aside briefly while you review the appointment details.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-surface-200 dark:bg-surface-800 flex items-center justify-center text-stone-900 dark:text-stone-100 font-bold">
                3
              </div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                Easy rescheduling
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Plans change. Move an upcoming booking to another available time from your bookings list.
              </p>
            </div>
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-surface-200 dark:bg-surface-800 flex items-center justify-center text-stone-900 dark:text-stone-100"><Building2 className="w-4 h-4" /></div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">Provider schedule</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">A clear view of upcoming sessions, remaining capacity, and attendee lists.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
