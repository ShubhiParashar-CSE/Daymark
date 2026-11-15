import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  CalendarDays,
  Clock,
  LayoutDashboard,
  ShieldAlert,
  LogOut,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [isDark, setIsDark] = useState(() => {
    return (
      localStorage.getItem('daymark_theme') === 'dark' ||
      (!('daymark_theme' in localStorage) &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  });

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('daymark_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('daymark_theme', 'light');
    }
  }, [isDark]);

  const handleLogout = async () => {
    try {
      await logout();
      showToast('Logged out successfully', 'info');
      navigate('/');
    } catch {
      showToast('Logout failed', 'error');
    }
  };

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-surface-50/80 dark:bg-surface-950/80 border-b border-surface-200 dark:border-surface-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center font-black tracking-tighter text-sm shadow-md group-hover:bg-brand-500 transition-colors">
            DM
          </div>
          <div className="flex flex-col">
            <span className="font-extrabold tracking-tight text-lg text-stone-900 dark:text-stone-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
              Daymark
            </span>
            <span className="text-[10px] uppercase tracking-widest text-stone-500 dark:text-stone-400 font-semibold -mt-1">
              Booking Core
            </span>
          </div>
        </Link>

        {/* Navigation links */}
        <nav className="hidden md:flex items-center gap-1 text-sm font-medium">
          <Link
            to="/slots"
            className={`px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 ${
              isActive('/slots')
                ? 'bg-surface-200 dark:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Browse Slots</span>
          </Link>

          {user && user.role === 'customer' && (
            <Link
              to="/my-bookings"
              className={`px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 ${
                isActive('/my-bookings')
                  ? 'bg-surface-200 dark:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold'
                  : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>My Bookings</span>
            </Link>
          )}

          {user && user.role === 'provider' && (
            <Link
              to="/provider"
              className={`px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 ${
                isActive('/provider')
                  ? 'bg-surface-200 dark:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold'
                  : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
              }`}
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Provider Studio</span>
            </Link>
          )}

          {user && user.role === 'admin' && (
            <Link
              to="/admin"
              className={`px-3.5 py-2 rounded-lg transition-colors flex items-center gap-1.5 ${
                isActive('/admin')
                  ? 'bg-surface-200 dark:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold'
                  : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>Admin Console</span>
            </Link>
          )}
        </nav>

        {/* Right action group */}
        <div className="flex items-center gap-3">
          {/* Theme switcher */}
          <button
            onClick={() => setIsDark(!isDark)}
            className="p-2 rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-surface-200 dark:hover:bg-surface-800 transition-colors"
            title="Toggle color mode"
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex flex-col text-right">
                <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                  {user.name}
                </span>
                <span className="text-[10px] text-brand-600 dark:text-brand-400 font-bold uppercase tracking-wider">
                  {user.role}
                </span>
              </div>
              <button
                onClick={handleLogout}
                className="p-2 rounded-lg text-stone-500 hover:text-red-600 dark:text-stone-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                to="/login"
                className="px-3 py-1.5 text-sm font-semibold text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                className="px-4 py-1.5 text-sm font-semibold rounded-lg bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-200 shadow-sm transition-all"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
