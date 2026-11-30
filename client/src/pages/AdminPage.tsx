import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../api/client';
import { useToast } from '../context/ToastContext';
import { ShieldCheck, Users, Building2, Calendar, Search, X } from 'lucide-react';

export const AdminPage: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'users' | 'providers' | 'bookings'>('users');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingToggle, setPendingToggle] = useState<{ id: string; name: string; isActive: boolean } | null>(null);

  // Fetch users
  const { data: usersData, refetch: refetchUsers } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiRequest<{ users: any[] }>('/admin/users'),
  });

  // Fetch providers
  const { data: providersData } = useQuery({
    queryKey: ['admin-providers'],
    queryFn: () => apiRequest<{ providers: any[] }>('/admin/providers'),
  });

  // Fetch bookings
  const { data: bookingsData } = useQuery({
    queryKey: ['admin-bookings'],
    queryFn: () => apiRequest<{ bookings: any[] }>('/admin/bookings'),
  });

  // Toggle user active status
  const handleToggleUser = async (userId: string, currentActive: boolean) => {
    try {
      await apiRequest(`/admin/users/${userId}/toggle-active`, { method: 'PATCH' });
      showToast(`User successfully ${currentActive ? 'deactivated' : 'reactivated'}`, 'success');
      refetchUsers();
    } catch (err: any) {
      showToast(err.message || 'Action failed', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 space-y-8">
      <div>
        <div className="flex items-center gap-2 text-brand-600 dark:text-brand-400">
          <ShieldCheck className="w-5 h-5" />
          <span className="text-xs font-bold uppercase tracking-wider">Administration</span>
        </div>
        <h1 className="font-display text-5xl md:text-6xl text-stone-900 dark:text-stone-100 mt-1">
          Platform overview
        </h1>
        <p className="text-stone-500 dark:text-stone-400 text-sm mt-1">
          Audit users, provider directories, and global platform bookings.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full bg-surface-200 dark:bg-surface-900 p-1">
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeTab === 'users'
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
              : 'text-stone-600 dark:text-stone-400 hover:bg-surface-200 dark:hover:bg-surface-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Users Directory</span>
        </button>

        <button
          onClick={() => setActiveTab('providers')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeTab === 'providers'
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
              : 'text-stone-600 dark:text-stone-400 hover:bg-surface-200 dark:hover:bg-surface-800'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Providers & Venues</span>
        </button>

        <button
          onClick={() => setActiveTab('bookings')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
            activeTab === 'bookings'
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
              : 'text-stone-600 dark:text-stone-400 hover:bg-surface-200 dark:hover:bg-surface-800'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Global Bookings</span>
        </button>
      </div>

      <label className="relative block max-w-lg">
        <Search className="w-4 h-4 absolute left-4 top-3.5 text-stone-400" aria-hidden="true" />
        <input aria-label={`Search ${activeTab}`} value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} placeholder={`Search ${activeTab}...`} className="w-full min-h-11 rounded-full border border-surface-200 bg-surface-100 pl-11 pr-4 text-sm dark:border-surface-800 dark:bg-surface-900" />
      </label>

      {/* Tab: Users */}
      {activeTab === 'users' && (
        <div className="rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-200 dark:bg-surface-800 text-stone-600 dark:text-stone-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Name</th>
                  <th className="px-5 py-3.5">Email</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200 dark:divide-surface-800">
                {usersData?.users?.filter((u: any) => `${u.name} ${u.email} ${u.role} ${u.is_active ? 'active' : 'deactivated'}`.toLowerCase().includes(searchQuery.toLowerCase())).map((u: any) => (
                  <tr key={u.id} className="hover:bg-surface-50 dark:hover:bg-surface-850">
                    <td className="px-5 py-3.5 font-bold text-stone-900 dark:text-stone-100">
                      {u.name}
                    </td>
                    <td className="px-5 py-3.5 text-stone-500">{u.email}</td>
                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-surface-200 dark:bg-surface-800 text-stone-800 dark:text-stone-200">
                        {u.role}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          u.is_active
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            u.is_active ? 'bg-emerald-500' : 'bg-red-500'
                          }`}
                        />
                        {u.is_active ? 'Active' : 'Deactivated'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {u.role !== 'admin' && (
                        <button
                          onClick={() => setPendingToggle({ id: u.id, name: u.name, isActive: u.is_active })}
                          className={`min-h-10 px-4 py-1 rounded-full font-semibold text-[11px] transition-colors ${
                            u.is_active
                              ? 'text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30'
                              : 'text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                          }`}
                        >
                          {u.is_active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Providers */}
      {activeTab === 'providers' && (
        <div className="rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-200 dark:bg-surface-800 text-stone-600 dark:text-stone-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Business Name</th>
                  <th className="px-5 py-3.5">Category</th>
                  <th className="px-5 py-3.5">City</th>
                  <th className="px-5 py-3.5">Owner</th>
                  <th className="px-5 py-3.5 text-center">Published Slots</th>
                  <th className="px-5 py-3.5 text-center">Total Bookings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200 dark:divide-surface-800">
                {providersData?.providers?.filter((p: any) => `${p.business_name} ${p.category} ${p.city} ${p.owner_name} ${p.owner_email}`.toLowerCase().includes(searchQuery.toLowerCase())).map((p: any) => (
                  <tr key={p.id} className="hover:bg-surface-50 dark:hover:bg-surface-850">
                    <td className="px-5 py-3.5 font-bold text-stone-900 dark:text-stone-100">
                      {p.business_name}
                    </td>
                    <td className="px-5 py-3.5 text-stone-500">{p.category}</td>
                    <td className="px-5 py-3.5 text-stone-500">{p.city}</td>
                    <td className="px-5 py-3.5">
                      <span className="font-medium text-stone-900 dark:text-stone-100">
                        {p.owner_name}
                      </span>
                      <p className="text-[11px] text-stone-400">{p.owner_email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-center font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                      {p.total_slots}
                    </td>
                    <td className="px-5 py-3.5 text-center font-bold text-stone-900 dark:text-stone-100 tabular-nums">
                      {p.total_bookings}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab: Bookings */}
      {activeTab === 'bookings' && (
        <div className="rounded-3xl bg-surface-100 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-200 dark:bg-surface-800 text-stone-600 dark:text-stone-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Customer</th>
                  <th className="px-5 py-3.5">Slot Title</th>
                  <th className="px-5 py-3.5">Provider & City</th>
                  <th className="px-5 py-3.5">Starts At</th>
                  <th className="px-5 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200 dark:divide-surface-800">
                {bookingsData?.bookings?.filter((b: any) => `${b.customer_name} ${b.customer_email} ${b.slot_title} ${b.business_name} ${b.city} ${b.status}`.toLowerCase().includes(searchQuery.toLowerCase())).map((b: any) => (
                  <tr key={b.id} className="hover:bg-surface-50 dark:hover:bg-surface-850">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-stone-900 dark:text-stone-100">
                        {b.customer_name}
                      </p>
                      <p className="text-[11px] text-stone-500">{b.customer_email}</p>
                    </td>
                    <td className="px-5 py-3.5 font-medium text-stone-900 dark:text-stone-100">
                      {b.slot_title}
                    </td>
                    <td className="px-5 py-3.5 text-stone-500">
                      {b.business_name} ({b.city})
                    </td>
                    <td className="px-5 py-3.5 text-stone-500 tabular-nums">
                      {new Date(b.starts_at).toLocaleString('en-IN', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                      })}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          b.status === 'confirmed'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                            : b.status === 'pending'
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                            : b.status === 'completed'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400'
                            : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-400'
                        }`}
                      >
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pendingToggle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="user-toggle-title" className="w-full max-w-md rounded-3xl border border-surface-200 bg-surface-100 p-6 shadow-[var(--shadow-soft)] dark:border-surface-800 dark:bg-surface-900">
            <div className="flex items-start justify-between gap-4">
              <div><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-400">Account access</p><h2 id="user-toggle-title" className="font-display text-3xl mt-1">{pendingToggle.isActive ? 'Deactivate this account?' : 'Reactivate this account?'}</h2></div>
              <button type="button" aria-label="Close confirmation" onClick={() => setPendingToggle(null)} className="w-11 h-11 rounded-full text-stone-500 hover:bg-surface-200 dark:hover:bg-surface-800"><X className="w-4 h-4 mx-auto" /></button>
            </div>
            <p className="text-sm text-stone-600 dark:text-stone-400 mt-4">{pendingToggle.name} will {pendingToggle.isActive ? 'no longer be able to sign in' : 'be able to sign in again'}.</p>
            <div className="flex gap-3 mt-6">
              <button type="button" onClick={() => setPendingToggle(null)} className="min-h-11 flex-1 rounded-full border border-surface-300 dark:border-surface-700 font-semibold text-xs">Keep account</button>
              <button type="button" onClick={() => { void handleToggleUser(pendingToggle.id, pendingToggle.isActive); setPendingToggle(null); }} className="min-h-11 flex-1 rounded-full bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950 font-semibold text-xs">{pendingToggle.isActive ? 'Deactivate' : 'Reactivate'}</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
