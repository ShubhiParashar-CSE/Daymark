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
  Menu,
  X,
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    <header className="sticky top-0 z-40 w-full bg-surface-50/95 dark:bg-surface-950/95 border-b border-surface-200 dark:border-surface-800 transition-colors">
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="flex flex-col">
            <span className="font-display text-[30px] leading-none text-stone-900 dark:text-stone-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
              Daymark
            </span>
            <span className="text-[9px] uppercase tracking-[0.16em] text-stone-500 dark:text-stone-400 font-bold mt-1">
              Appointments, considered
            </span>
          </div>
        </Link>

        {/* Navigation links */}
        <nav className={`${mobileMenuOpen ? 'flex' : 'hidden'} absolute left-4 right-4 top-[64px] z-50 flex-col gap-1 rounded-2xl border border-surface-200 bg-surface-100 p-2 text-sm font-medium shadow-[var(--shadow-soft)] dark:border-surface-800 dark:bg-surface-900 md:static md:flex md:flex-row md:items-center md:gap-1 md:border-0 md:bg-transparent md:p-0 md:shadow-none md:dark:bg-transparent`}>
          <Link
            to="/slots"
            className={`px-4 py-2 rounded-full transition-colors flex items-center gap-1.5 ${
              isActive('/slots')
                ? 'bg-brand-100 dark:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold'
                : 'text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span>Browse Slots</span>
          </Link>

          {user && user.role === 'customer' && (
            <Link
              to="/my-bookings"
              className={`px-4 py-2 rounded-full transition-colors flex items-center gap-1.5 ${
                isActive('/my-bookings')
                  ? 'bg-brand-100 dark:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold'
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
              className={`px-4 py-2 rounded-full transition-colors flex items-center gap-1.5 ${
                isActive('/provider')
                  ? 'bg-brand-100 dark:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold'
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
              className={`px-4 py-2 rounded-full transition-colors flex items-center gap-1.5 ${
                isActive('/admin')
                  ? 'bg-brand-100 dark:bg-surface-800 text-stone-900 dark:text-stone-100 font-semibold'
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
          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            className="md:hidden w-11 h-11 rounded-full flex items-center justify-center text-stone-600 hover:bg-surface-200 dark:text-stone-300 dark:hover:bg-surface-800"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          {/* Theme switcher */}
          <button
            onClick={() => setIsDark(!isDark)}
                className="w-11 h-11 rounded-full text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-surface-200 dark:hover:bg-surface-800 transition-colors"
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
                className="w-11 h-11 rounded-full text-stone-500 hover:text-red-600 dark:text-stone-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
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
                className="px-5 py-2.5 text-sm font-semibold rounded-full bg-stone-900 hover:bg-stone-800 text-white dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-200 transition-all"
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
