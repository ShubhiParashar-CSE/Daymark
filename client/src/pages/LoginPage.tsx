import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ArrowRight, Lock, Mail, Sparkles } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await login({ email, password });
      showToast('Signed in.', 'success');
      navigate('/slots');
    } catch (err: any) {
      showToast(err.message || 'Invalid email or password', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const fillDemo = (e: string, p: string) => {
    setEmail(e);
    setPassword(p);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-14">
      <div className="grid lg:grid-cols-2 overflow-hidden rounded-3xl border border-surface-200 dark:border-surface-800 bg-surface-100 dark:bg-surface-900">
      <div className="max-w-md w-full mx-auto p-6 sm:p-10 lg:p-12 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-5xl text-stone-900 dark:text-stone-100">Sign in</h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">Enter the email and password for your account.</p>
      </div>

      <div className="p-4 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700 dark:text-stone-300">
          <Sparkles className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
          <span>Demo accounts:</span>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => fillDemo('rhea@example.com', 'password123')}
            className="px-2.5 py-1 rounded-lg bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-800 dark:text-stone-200 font-medium transition-colors"
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => fillDemo('meera@raintreeclinic.in', 'password123')}
            className="px-2.5 py-1 rounded-lg bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-800 dark:text-stone-200 font-medium transition-colors"
          >
            Provider (Doctor)
          </button>
          <button
            type="button"
            onClick={() => fillDemo('aarav@eastsidefootball.in', 'password123')}
            className="px-2.5 py-1 rounded-lg bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-800 dark:text-stone-200 font-medium transition-colors"
          >
            Provider (Turf)
          </button>
          <button
            type="button"
            onClick={() => fillDemo('admin@daymark.com', 'admin123')}
            className="px-2.5 py-1 rounded-lg bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-800 dark:text-stone-200 font-medium transition-colors"
          >
            Admin
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1">
          <label className="text-xs font-bold text-stone-700 dark:text-stone-300">Email Address</label>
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
          <label className="text-xs font-bold text-stone-700 dark:text-stone-300">Password</label>
          <div className="relative">
            <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-brand-500/50"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-200 font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <span>{isSubmitting ? 'Signing in...' : 'Sign In'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <p className="text-center text-xs text-stone-500 dark:text-stone-400">
        Don't have an account yet?{' '}
        <Link to="/signup" className="font-bold text-brand-600 dark:text-brand-400 hover:underline">
          Sign up
        </Link>
      </p>
      </div>
      <aside className="hidden lg:flex flex-col justify-between min-h-[620px] bg-brand-100 dark:bg-[#292536] p-10 xl:p-14">
        <div><p className="font-display text-2xl text-stone-900 dark:text-stone-100">Daymark</p><h2 className="font-display text-5xl leading-tight mt-4 max-w-sm">Book appointments in one place.</h2><p className="text-sm text-stone-600 dark:text-stone-300 mt-4 max-w-sm">Manage upcoming appointments and pending holds from your account.</p></div>
        <div className="grid grid-cols-8 gap-2 max-w-[330px]" aria-hidden="true">{Array.from({ length: 48 }, (_, index) => <span key={index} className={`aspect-square rounded-md ${index % 11 === 0 || index % 13 === 0 ? 'bg-stone-900' : index % 5 === 0 ? 'bg-brand-500' : 'bg-white/80 dark:bg-white/10'}`} />)}</div>
        <p className="text-xs text-stone-600 dark:text-stone-300">Open times and clear booking status.</p>
      </aside>
      </div>
    </div>
  );
};
