import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ArrowRight, Lock, Mail, User, Building2, MapPin } from 'lucide-react';

const CATEGORIES = [
  'Health & Medical',
  'Sports & Fitness',
  'Beauty & Wellness',
  'Education & Tutoring',
];

export const SignupPage: React.FC = () => {
  const { signup } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [role, setRole] = useState<'customer' | 'provider'>('customer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Provider details
  const [businessName, setBusinessName] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [city, setCity] = useState('Bengaluru');
  const [description, setDescription] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (searchParams.get('role') === 'provider') {
      setRole('provider');
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await signup({
        name,
        email,
        password,
        role,
        ...(role === 'provider'
          ? {
              business_name: businessName,
              category,
              city,
              description,
            }
          : {}),
      });
      showToast('Account created successfully!', 'success');
      navigate(role === 'provider' ? '/provider' : '/slots');
    } catch (err: any) {
      showToast(err.message || 'Signup failed', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12">
      <div className="grid lg:grid-cols-2 overflow-hidden rounded-3xl border border-surface-200 dark:border-surface-800 bg-surface-100 dark:bg-surface-900">
      <div className="max-w-lg w-full mx-auto p-6 sm:p-10 lg:p-12 space-y-7">
      <div className="space-y-2">
        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-700 dark:text-brand-400">Make it yours</span>
        <h1 className="font-display text-5xl text-stone-900 dark:text-stone-100">Create an account</h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">Choose how you’ll use Daymark to get started.</p>
      </div>

      {/* Role Selector Pill */}
      <div className="grid grid-cols-2 p-1 rounded-full bg-surface-200 dark:bg-surface-800 border border-surface-300 dark:border-surface-800 text-xs font-bold">
        <button
          type="button"
          onClick={() => setRole('customer')}
          className={`py-2.5 rounded-xl transition-all ${
            role === 'customer'
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          Customer (Book Slots)
        </button>
        <button
          type="button"
          onClick={() => setRole('provider')}
          className={`py-2.5 rounded-xl transition-all ${
            role === 'provider'
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
              : 'text-stone-600 dark:text-stone-400'
          }`}
        >
          Service Provider (Host Slots)
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="text-xs font-bold text-stone-700 dark:text-stone-300">Full Name *</label>
          <div className="relative">
            <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dr. Priya Sharma or Rohit Verma"
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-stone-700 dark:text-stone-300">Email Address *</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-bold text-stone-700 dark:text-stone-300">Password *</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
            />
          </div>
        </div>

        {/* Provider Specific Section */}
        {role === 'provider' && (
          <div className="p-4 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-4 animate-in fade-in">
            <div className="flex items-center gap-1.5 text-xs font-bold text-brand-600 dark:text-brand-400">
              <Building2 className="w-4 h-4" />
              <span>Business Profile Details</span>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Business / Facility Name *
              </label>
              <input
                type="text"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g. Apex Sports Turf, CarePlus Clinic"
                className="w-full px-3 py-2 text-sm rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700 dark:text-stone-300">City *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Bengaluru, Mumbai"
                  className="w-full px-3 py-2 text-sm rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700 dark:text-stone-300">
                Short Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of your venue or practice"
                className="w-full px-3 py-2 text-sm rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full min-h-12 py-3 px-4 rounded-full bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 font-semibold text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <span>{isSubmitting ? 'Creating account...' : 'Create Account'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <p className="text-center text-xs text-stone-500 dark:text-stone-400">
        Already have an account?{' '}
        <Link to="/login" className="font-bold text-brand-600 dark:text-brand-400 hover:underline">
          Sign in
        </Link>
      </p>
      </div>
      <aside className="hidden lg:flex flex-col justify-between min-h-[720px] bg-brand-100 dark:bg-[#292536] p-10 xl:p-14">
        <div><p className="text-[10px] uppercase tracking-[0.16em] font-bold text-brand-700 dark:text-brand-300">Daymark</p><h2 className="font-display text-5xl leading-tight mt-4 max-w-sm">A good time is worth keeping.</h2><p className="text-sm text-stone-600 dark:text-stone-300 mt-4 max-w-sm">Book a visit, find a session, or make your own schedule available.</p></div>
        <div className="grid grid-cols-8 gap-2 max-w-[330px]" aria-hidden="true">{Array.from({ length: 48 }, (_, index) => <span key={index} className={`aspect-square rounded-md ${index % 11 === 0 || index % 13 === 0 ? 'bg-stone-900' : index % 5 === 0 ? 'bg-brand-500' : 'bg-white/80 dark:bg-white/10'}`} />)}</div>
        <p className="text-xs text-stone-600 dark:text-stone-300">Appointments, without the back-and-forth.</p>
      </aside>
      </div>
    </div>
  );
};
