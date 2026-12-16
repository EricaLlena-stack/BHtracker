import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, Wallet, XCircle } from 'lucide-react';
import type { ParentInviteView } from '../types/domain';
import { apiRequest } from '../lib/apiClient';
import { formatPhp, formatShortDate } from '../lib/format';

type PublicInviteData = Omit<ParentInviteView, 'studentId' | 'linkId' | 'tokenHash'>;

interface ParentPublicViewProps {
  token: string;
}

export function ParentPublicView({ token }: ParentPublicViewProps) {
  const [invite, setInvite] = useState<PublicInviteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [responding, setResponding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function fetchInvite() {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{ invite: PublicInviteData }>(
          `/api/parent/invite/${encodeURIComponent(token)}`,
          { publicRoute: true }
        );
        if (active) setInvite(res.invite);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'This invite link is invalid or has been revoked.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void fetchInvite();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleDecision(decision: 'Accepted' | 'Declined') {
    setResponding(true);
    setError(null);
    try {
      const res = await apiRequest<{ invite: PublicInviteData }>(
        `/api/parent/invite/${encodeURIComponent(token)}/respond`,
        {
          method: 'POST',
          body: { decision },
          publicRoute: true,
        }
      );
      setInvite(res.invite);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save response');
    } finally {
      setResponding(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-3xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="font-display text-base font-bold text-slate-900">
              Allowance Tracker
            </span>
          </div>
          <span className="text-xs text-slate-500">Parent Summary View</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 py-8">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
            <div className="h-6 w-52 bg-slate-100 rounded-lg animate-pulse" />
            <div className="h-28 w-full bg-slate-100 rounded-2xl animate-pulse" />
          </div>
        ) : error || !invite ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-3 text-center">
            <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
            <h1 className="font-display text-xl font-bold text-slate-900">
              Link Unavailable
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              {error || 'This invite link is no longer active.'}
            </p>
          </div>
        ) : invite.parentResponse === 'Declined' ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-3 text-center">
            <XCircle className="w-8 h-8 text-slate-500 mx-auto" />
            <h1 className="font-display text-xl font-bold text-slate-900">
              Invitation Declined
            </h1>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              You chose not to receive weekly baon summaries from {invite.studentFirstName}.
            </p>
          </div>
        ) : invite.parentResponse === 'Waiting' ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-blue-700">
                Parent / Guardian Invitation
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Hi {invite.parentName}, view {invite.studentFirstName}’s weekly baon summary?
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                {invite.studentFirstName} invited you as their {invite.relationship} to receive a weekly summary of their boarding-house allowance. No account or password is required.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs font-semibold text-slate-700">Agreed detail level</p>
              <p className="text-sm font-medium text-slate-900">
                {invite.detailLevel === 'FullTransactions'
                  ? 'Full transactions (total spent, biglaang gastos, and itemized expenses)'
                  : 'Totals only (total spent, biglaang gastos total, and remaining days)'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={responding}
                onClick={() => handleDecision('Accepted')}
                className="min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {responding ? 'Saving...' : 'Accept & View Summary'}
              </button>
              <button
                type="button"
                disabled={responding}
                onClick={() => handleDecision('Declined')}
                className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-200">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Weekly Summary · {invite.studentFirstName}</span>
                </div>
                <span className="text-xs text-white/75">
                  Week of {formatShortDate(invite.weekStart)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
                <div>
                  <p className="text-xs text-white/70">Total spent</p>
                  <p className="font-mono text-2xl font-bold tabular-nums mt-0.5">
                    {formatPhp(invite.totalSpentCentavos)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-amber-300">Biglaang gastos</p>
                  <p className="font-mono text-2xl font-bold tabular-nums text-amber-200 mt-0.5">
                    {formatPhp(invite.unexpectedTotalCentavos)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-white/70">Remaining baon</p>
                  <p className="font-mono text-2xl font-bold tabular-nums mt-0.5">
                    {formatPhp(invite.remainingCentavos, 0)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-white/70">Days left</p>
                  <p className="font-mono text-2xl font-bold tabular-nums mt-0.5">
                    {invite.daysLeft} {invite.daysLeft === 1 ? 'day' : 'days'}
                  </p>
                </div>
              </div>
            </div>

            {invite.detailLevel === 'FullTransactions' ? (
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Expenses Logged
                  </h2>
                  <span className="text-xs text-slate-500">
                    {invite.transactions.length} entries
                  </span>
                </div>
                {invite.transactions.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    No expenses logged in this period yet.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {invite.transactions.map((tx, idx) => (
                      <li key={idx} className="px-5 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {tx.note || tx.category}
                          </p>
                          <p className="text-xs text-slate-500">
                            {tx.category} · {formatShortDate(tx.expenseDate)}
                            {tx.isBiglaangGastos ? ' · Biglaang gastos' : ''}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                          {formatPhp(tx.amountCentavos)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : (
              <div className="bg-white border border-slate-200 rounded-2xl p-5 text-sm text-slate-600">
                {invite.studentFirstName} selected <span className="font-semibold text-slate-900">Totals only</span> privacy mode, so individual expense notes are not shared.
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
