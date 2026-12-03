import React, { useEffect } from 'react';
import { Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { LandingPage } from './pages/LandingPage';
import { BrowseSlotsPage } from './pages/BrowseSlotsPage';
import { CustomerBookingsPage } from './pages/CustomerBookingsPage';
import { ProviderDashboardPage } from './pages/ProviderDashboardPage';
import { AdminPage } from './pages/AdminPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { useAuth } from './context/AuthContext';

const pageTitles: Record<string, string> = {
  '/': 'Daymark - Appointment booking',
  '/slots': 'Browse slots - Daymark',
  '/login': 'Sign in - Daymark',
  '/signup': 'Create account - Daymark',
  '/my-bookings': 'My appointments - Daymark',
  '/provider': 'Provider dashboard - Daymark',
  '/admin': 'Admin console - Daymark',
};

const NotFoundPage: React.FC = () => (
  <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
    <h1 className="font-display text-4xl text-stone-900 dark:text-stone-100">Page not found</h1>
    <p className="mt-3 text-sm text-stone-600 dark:text-stone-400">The page you requested does not exist.</p>
    <Link to="/slots" className="inline-flex mt-6 min-h-11 items-center rounded-full bg-stone-900 px-5 text-sm font-semibold text-white dark:bg-stone-100 dark:text-stone-950">
      Browse slots
    </Link>
  </section>
);

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  allowedRoles?: ('customer' | 'provider' | 'admin')[];
}> = ({ children, allowedRoles }) => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-brand-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    document.title = pageTitles[location.pathname] ?? 'Page not found - Daymark';
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-surface-50 dark:bg-surface-950 text-stone-900 dark:text-stone-100 transition-colors">
      <Navbar />

      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/slots" element={<BrowseSlotsPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />

          <Route
            path="/my-bookings"
            element={
              <ProtectedRoute allowedRoles={['customer']}>
                <CustomerBookingsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/provider"
            element={
              <ProtectedRoute allowedRoles={['provider']}>
                <ProviderDashboardPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <footer className="mt-12 border-t border-surface-200 dark:border-surface-800 bg-surface-100 dark:bg-surface-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500 dark:text-stone-400">
          <div>
            <span className="font-display text-2xl text-stone-900 dark:text-stone-100">Daymark</span>
            <p className="mt-1">Book and manage appointments in one place.</p>
          </div>
          <p className="sm:text-right">Appointments for clinics, fitness, salons, and lessons.</p>
        </div>
      </footer>
    </div>
  );
};
