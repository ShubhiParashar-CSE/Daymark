import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../api/client';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, ShieldCheck, Zap, ArrowRight, Building2, MapPin, Users } from 'lucide-react';

const CATEGORIES = [
  { name: 'Health & Medical', icon: '🩺', desc: 'Clinics, dentists, pediatric consultations' },
  { name: 'Sports & Fitness', icon: '⚽', desc: 'Turfs, box cricket, courts, personal training' },
  { name: 'Beauty & Wellness', icon: '✂️', desc: 'Salons, hair studios, organic spa therapies' },
  { name: 'Education & Tutoring', icon: '📚', desc: 'Math mentors, science labs, test coaching' },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: upcoming, isLoading } = useQuery({
    queryKey: ['slots', 'landing', 6],
    queryFn: () => apiRequest<{ slots: any[] }>('/slots?limit=6'),
  });

  return (
    <div className="space-y-20 pb-20">
      {/* Hero Section */}
      <section className="relative pt-12 pb-16 md:pt-20 md:pb-24 border-b border-surface-200 dark:border-surface-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 border border-brand-200 dark:border-brand-800/60">
            <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            <span>Guaranteed Zero Double-Booking Core</span>
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100 leading-[1.15]">
            Precision appointment booking for clinics, salons & turfs.
          </h1>

          <p className="max-w-2xl mx-auto text-lg text-stone-600 dark:text-stone-400 leading-relaxed font-normal">
            Service providers publish real-time capacity. Customers claim slots with atomic row-level holds. No overbooking, no race conditions, no guesswork.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <Link
              to="/slots"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-base shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 group"
            >
              <span>Explore Available Slots</span>
              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </Link>
            <Link
              to="/signup?role=provider"
              className="w-full sm:w-auto px-6 py-3.5 rounded-xl bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-900 dark:text-stone-100 font-semibold text-base transition-all"
            >
              Register as Service Provider
            </Link>
          </div>
        </div>
      </section>

      {/* Upcoming Slots */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100">Upcoming slots</h2>
            <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">Available appointments you can book now.</p>
          </div>
          <Link to="/slots" className="text-sm font-semibold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1">View all <ArrowRight className="w-4 h-4" /></Link>
        </div>
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">{[1,2,3].map(i => <div key={i} className="h-36 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 animate-pulse" />)}</div>
        ) : upcoming?.slots?.length ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">{upcoming.slots.slice(0,6).map((slot:any) => (
            <Link key={slot.id} to="/slots" className="p-5 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 hover:border-brand-500/50 transition-all space-y-3">
              <h3 className="font-bold text-stone-900 dark:text-stone-100">{slot.title}</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" />{new Date(slot.starts_at).toLocaleString('en-IN')}</p>
              <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1"><Building2 className="w-3.5 h-3.5" />{slot.business_name}</p>
              <p className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{slot.city} • {slot.remaining_spots} spot{slot.remaining_spots === 1 ? '' : 's'} left</p>
            </Link>
          ))}</div>
        ) : (
          <div className="p-8 text-center rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-sm text-stone-500 dark:text-stone-400">No upcoming slots are available right now.</div>
        )}
      </section>

      {/* Category Explorer */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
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
              className="p-5 text-left rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 hover:border-brand-500/50 hover:shadow-md transition-all group flex flex-col justify-between h-44"
            >
              <div>
                <span className="text-3xl mb-3 block">{cat.icon}</span>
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
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-10 rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-8">
          <div className="max-w-xl">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              Under the Hood
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-stone-900 dark:text-stone-100 mt-1">
              Built for strict transactional concurrency.
            </h2>
            <p className="text-stone-500 dark:text-stone-400 text-sm mt-2">
              Why two customers can never accidentally book the final remaining spot on Daymark.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-surface-200 dark:bg-surface-800 flex items-center justify-center text-stone-900 dark:text-stone-100 font-bold">
                1
              </div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                Pessimistic Row Locking
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Slot reservations execute in an isolated transaction using PostgreSQL <code className="px-1 py-0.5 rounded bg-surface-200 dark:bg-surface-800 text-[11px] font-mono">SELECT ... FOR UPDATE</code> to serialize concurrent requests.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-surface-200 dark:bg-surface-800 flex items-center justify-center text-stone-900 dark:text-stone-100 font-bold">
                2
              </div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                10-Minute Hold Expiry
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Booking puts a 10-minute hold on the spot. Background workers reclaim elapsed holds, and capacity queries treat expired holds as instantly non-blocking.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-9 h-9 rounded-lg bg-surface-200 dark:bg-surface-800 flex items-center justify-center text-stone-900 dark:text-stone-100 font-bold">
                3
              </div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
                Deadlock-Free Reschedules
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Rescheduling locks both the source and target slots strictly in ascending ID order, making race conditions and circular deadlocks impossible.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
