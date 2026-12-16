import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  History,
  Home,
  LogOut,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  DashboardPayload,
  Expense,
  ExpenseCategory,
  TotpStatusPayload,
} from './types/domain';
import { auth } from './lib/firebase';
import { ApiError, apiRequest, setTotpSessionToken } from './lib/apiClient';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EmailVerificationScreen, OnboardingScreen, SignInScreen } from './components/AuthGate';
import { AuthenticatorModal, TotpChallengeScreen } from './components/AuthenticatorModal';
import { DashboardView } from './components/DashboardView';
import { ExpenseModal } from './components/ExpenseModal';
import { AllowanceSetupModal } from './components/AllowanceSetupModal';
import { PeriodsView } from './components/PeriodsView';
import { NudgesView } from './components/NudgesView';
import { ParentConsentView } from './components/ParentConsentView';
import { ParentPublicView } from './components/ParentPublicView';
import { AdminPilotMetricsView } from './components/AdminPilotMetricsView';

type TabKey = 'home' | 'periods' | 'nudges' | 'parent' | 'pilot';

function getParentTokenFromPath(): string | null {
  const match = window.location.pathname.match(/^\/parent\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function StudentWorkspace({
  user,
  totpEnabled,
  onTotpStatusChanged,
  onRequireTotpChallenge,
}: {
  user: User;
  totpEnabled: boolean;
  onTotpStatusChanged: (enabled: boolean) => void;
  onRequireTotpChallenge: () => void;
}) {
  const [tab, setTab] = useState<TabKey>('home');
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [setupPeriodOpen, setSetupPeriodOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const refreshDashboard = useCallback(async () => {
    setError(null);
    try {
      const data = await apiRequest<DashboardPayload>('/api/dashboard');
      setDashboard(data);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TOTP_REQUIRED') {
        setTotpSessionToken(null);
        onRequireTotpChallenge();
        return;
      }
      setError(err instanceof Error ? err.message : 'Unable to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [onRequireTotpChallenge]);

  useEffect(() => {
    void refreshDashboard();
  }, [refreshDashboard]);

  async function handleSubmitExpense(payload: {
    expenseId?: string;
    amountPesos: number;
    category: ExpenseCategory;
    note: string;
    isBiglaangGastos: boolean;
    expenseDate: string;
  }) {
    if (payload.expenseId) {
      await apiRequest(`/api/expenses/${encodeURIComponent(payload.expenseId)}`, {
        method: 'PATCH',
        body: payload,
      });
    } else {
      await apiRequest('/api/expenses', {
        method: 'POST',
        body: payload,
      });
    }
  }

  async function handleDeleteExpense(expenseId: string) {
    await apiRequest(`/api/expenses/${encodeURIComponent(expenseId)}`, {
      method: 'DELETE',
    });
    await refreshDashboard();
  }

  async function handleCreatePeriod(payload: { amountPesos: number; nextPadalaDate: string }) {
    await apiRequest('/api/periods', {
      method: 'POST',
      body: payload,
    });
    await refreshDashboard();
  }

  async function handleLoadSampleData() {
    await apiRequest('/api/demo/seed', { method: 'POST' });
    await refreshDashboard();
  }

  if (loading && !dashboard) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-4">
          <div className="h-8 w-44 bg-slate-200 rounded-lg animate-pulse" />
          <div className="h-44 w-full bg-slate-200 rounded-3xl animate-pulse" />
          <div className="h-32 w-full bg-slate-200 rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (dashboard && !dashboard.student) {
    return <OnboardingScreen user={user} onCompleted={refreshDashboard} />;
  }

  const navItems: Array<{ key: TabKey; label: string; Icon: typeof Home }> = [
    { key: 'home', label: 'Home', Icon: Home },
    { key: 'periods', label: 'Periods', Icon: History },
    { key: 'nudges', label: 'Nudges', Icon: Bell },
    { key: 'parent', label: 'Parent', Icon: Users },
    ...(dashboard?.isAdmin ? [{ key: 'pilot' as TabKey, label: 'Pilot', Icon: BarChart3 }] : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-20 md:pb-10">
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setTab('home')}
            className="flex items-center gap-2.5 text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="font-display text-base font-bold tracking-tight">
              Allowance Tracker
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
            {navItems.map(({ key, label }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    active
                      ? 'text-slate-900 border-blue-700'
                      : 'text-slate-500 border-transparent hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              aria-label="Authenticator 2FA settings"
              className={`min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                totpEnabled
                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span className="hidden sm:inline">{totpEnabled ? '2FA On' : '2FA'}</span>
              <span className="sm:hidden">2FA</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTotpSessionToken(null);
                void signOut(auth);
              }}
              className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        {error && (
          <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => refreshDashboard()}
              className="font-semibold underline shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {dashboard && tab === 'home' && (
          <DashboardView
            data={dashboard}
            onOpenAddExpense={() => {
              setEditingExpense(null);
              setExpenseModalOpen(true);
            }}
            onEditExpense={(exp) => {
              setEditingExpense(exp);
              setExpenseModalOpen(true);
            }}
            onDeleteExpense={handleDeleteExpense}
            onOpenSetupPeriod={() => setSetupPeriodOpen(true)}
            onLoadSampleData={handleLoadSampleData}
          />
        )}

        {dashboard && tab === 'periods' && (
          <PeriodsView
            activePeriod={dashboard.activePeriod}
            pastPeriods={dashboard.pastPeriods}
            onOpenSetupPeriod={() => setSetupPeriodOpen(true)}
          />
        )}

        {dashboard && tab === 'nudges' && (
          <NudgesView onSettingsUpdated={refreshDashboard} />
        )}

        {dashboard && tab === 'parent' && (
          <ParentConsentView onConsentChanged={refreshDashboard} />
        )}

        {dashboard?.isAdmin && tab === 'pilot' && <AdminPilotMetricsView />}
      </main>

      {/* Mobile Fixed Bottom Navigation (thumb-zone ergonomic, <=15% sticky height) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200"
        aria-label="Mobile navigation"
      >
        <div
          className={`grid h-16 items-center ${
            navItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {navItems.map(({ key, label, Icon }) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[11px] font-medium tracking-tight">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {dashboard && (
        <>
          <ExpenseModal
            open={expenseModalOpen}
            todayManila={dashboard.todayManila}
            editingExpense={editingExpense}
            onClose={() => {
              setExpenseModalOpen(false);
              setEditingExpense(null);
            }}
            onSaved={refreshDashboard}
            onSubmitExpense={handleSubmitExpense}
          />

          <AllowanceSetupModal
            open={setupPeriodOpen}
            todayManila={dashboard.todayManila}
            hasActivePeriod={Boolean(dashboard.activePeriod)}
            onClose={() => setSetupPeriodOpen(false)}
            onCreatePeriod={handleCreatePeriod}
          />
        </>
      )}

      <AuthenticatorModal
        open={authModalOpen}
        enabled={totpEnabled}
        onClose={() => setAuthModalOpen(false)}
        onStatusChanged={onTotpStatusChanged}
      />
    </div>
  );
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [verifiedCheck, setVerifiedCheck] = useState(0);
  const [totpState, setTotpState] = useState<{
    checkedUid: string | null;
    loading: boolean;
    enabled: boolean;
    verified: boolean;
  }>({
    checkedUid: null,
    loading: false,
    enabled: false,
    verified: true,
  });
  const parentToken = getParentTokenFromPath();

  useEffect(() => {
    if (parentToken) return;
    const unsub = onAuthStateChanged(auth, (u) => {
      if (!u) {
        setTotpSessionToken(null);
        setTotpState({ checkedUid: null, loading: false, enabled: false, verified: true });
      }
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, [parentToken, verifiedCheck]);

  const isEmailVerified = Boolean(auth.currentUser?.emailVerified ?? user?.emailVerified);

  useEffect(() => {
    if (parentToken || !user || !isEmailVerified) return;
    if (totpState.checkedUid === user.uid) return;

    let cancelled = false;
    setTotpState((prev) => ({ ...prev, loading: true }));
    apiRequest<TotpStatusPayload>('/api/auth/totp/status')
      .then((status) => {
        if (cancelled) return;
        setTotpState({
          checkedUid: user.uid,
          loading: false,
          enabled: status.enabled,
          verified: status.verified,
        });
      })
      .catch(() => {
        if (cancelled) return;
        setTotpState({
          checkedUid: user.uid,
          loading: false,
          enabled: false,
          verified: true,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [parentToken, user, isEmailVerified, totpState.checkedUid]);

  if (parentToken) {
    return (
      <ErrorBoundary>
        <ParentPublicView token={parentToken} />
      </ErrorBoundary>
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const waitingForTotpStatus =
    Boolean(user) &&
    isEmailVerified &&
    (totpState.loading || totpState.checkedUid !== user?.uid);

  return (
    <ErrorBoundary>
      {!user ? (
        <SignInScreen />
      ) : !isEmailVerified ? (
        <EmailVerificationScreen
          user={user}
          onVerified={async () => {
            setUser(auth.currentUser);
            setVerifiedCheck((c) => c + 1);
          }}
        />
      ) : waitingForTotpStatus ? (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : totpState.enabled && !totpState.verified ? (
        <TotpChallengeScreen
          user={user}
          onVerified={() => {
            setTotpState({
              checkedUid: user.uid,
              loading: false,
              enabled: true,
              verified: true,
            });
          }}
        />
      ) : (
        <StudentWorkspace
          user={user}
          totpEnabled={totpState.enabled}
          onTotpStatusChanged={(enabled) => {
            setTotpState({
              checkedUid: user.uid,
              loading: false,
              enabled,
              verified: true,
            });
          }}
          onRequireTotpChallenge={() => {
            setTotpState({
              checkedUid: user.uid,
              loading: false,
              enabled: true,
              verified: false,
            });
          }}
        />
      )}
    </ErrorBoundary>
  );
}
