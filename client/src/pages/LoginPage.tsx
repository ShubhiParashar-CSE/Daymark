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
      showToast('Welcome back to Daymark!', 'success');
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
    <div className="max-w-md mx-auto px-4 py-16 space-y-8">
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100">
          Sign In
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Enter your credentials to access your Daymark account.
        </p>
      </div>

      {/* Demo Account Quick-Fill Pills */}
      <div className="p-4 rounded-2xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700 dark:text-stone-300">
          <Sparkles className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
          <span>Quick Fill Demo Accounts:</span>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => fillDemo('rohit@example.com', 'password123')}
            className="px-2.5 py-1 rounded-lg bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-800 dark:text-stone-200 font-medium transition-colors"
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => fillDemo('priya@careplus.in', 'password123')}
            className="px-2.5 py-1 rounded-lg bg-surface-200 hover:bg-surface-300 dark:bg-surface-800 dark:hover:bg-surface-700 text-stone-800 dark:text-stone-200 font-medium transition-colors"
          >
            Provider (Doctor)
          </button>
          <button
            type="button"
            onClick={() => fillDemo('rajesh@velocityturf.in', 'password123')}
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
  );
};
