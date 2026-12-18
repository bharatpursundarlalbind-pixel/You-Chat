import { ShieldAlert } from 'lucide-react';
import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, profile, siteSettings, isAdmin, logout } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070B14] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
          <p className="text-sm text-slate-500 dark:text-slate-400">Loading workspace...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (siteSettings.maintenanceMode && !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070B14] flex items-center justify-center px-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            Scheduled Maintenance
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            {siteSettings.maintenanceMessage || 'YOU CHAT is temporarily offline for maintenance.'}
          </p>
          <button
            type="button"
            onClick={() => logout()}
            className="mt-6 px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-sm font-medium"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (profile && profile.status !== 'active') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070B14] flex items-center justify-center px-6">
        <div className="max-w-md w-full rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#0D1322] p-8 text-center">
          <ShieldAlert className="w-10 h-10 text-red-500 mx-auto" />
          <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
            Account {profile.status === 'blocked' ? 'Blocked' : 'Suspended'}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Your access to {siteSettings.siteName} has been restricted by an administrator.
          </p>
          <button
            type="button"
            onClick={() => logout()}
            className="mt-6 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { authReady, firebaseUser, isAdmin } = useAuth();
  const location = useLocation();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070B14] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-purple-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !isAdmin) {
    return <Navigate to="/admin/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
}
