import React, { useEffect, useState } from 'react';
import { Calendar, X } from 'lucide-react';
import { addDaysToDateStr } from '../lib/format';

interface AllowanceSetupModalProps {
  open: boolean;
  todayManila: string;
  hasActivePeriod: boolean;
  onClose: () => void;
  onCreatePeriod: (payload: { amountPesos: number; nextPadalaDate: string }) => Promise<void>;
}

export function AllowanceSetupModal({
  open,
  todayManila,
  hasActivePeriod,
  onClose,
  onCreatePeriod,
}: AllowanceSetupModalProps) {
  const [amountPesos, setAmountPesos] = useState('1400');
  const [nextPadalaDate, setNextPadalaDate] = useState(addDaysToDateStr(todayManila, 7));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNextPadalaDate(addDaysToDateStr(todayManila, 7));
  }, [open, todayManila]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseFloat(amountPesos);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter a valid weekly allowance amount');
      return;
    }
    if (nextPadalaDate <= todayManila) {
      setError('Next padala date must be after today');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await onCreatePeriod({ amountPesos: parsed, nextPadalaDate });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create allowance period');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="allowance-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

        <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex items-center justify-between">
          <h2 id="allowance-modal-title" className="font-display text-lg font-bold text-slate-900">
            {hasActivePeriod ? 'Start New Baon Period' : 'Set Weekly Baon'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {hasActivePeriod && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Starting a new period will close your current active period. Closed periods cannot be edited or reopened.
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="padala-amount" className="block text-sm font-medium text-slate-700">
              Weekly allowance / padala (₱)
            </label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-mono text-lg font-bold text-slate-400">
                ₱
              </span>
              <input
                id="padala-amount"
                type="number"
                inputMode="decimal"
                step="1"
                min="1"
                required
                value={amountPesos}
                onChange={(e) => setAmountPesos(e.target.value)}
                className="w-full min-h-[48px] pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 font-mono text-xl font-bold tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="next-padala" className="block text-sm font-medium text-slate-700">
              Next padala date (Asia/Manila)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="next-padala"
                type="date"
                required
                min={addDaysToDateStr(todayManila, 1)}
                value={nextPadalaDate}
                onChange={(e) => setNextPadalaDate(e.target.value)}
                className="w-full min-h-[48px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[5, 7, 14].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setNextPadalaDate(addDaysToDateStr(todayManila, days))}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  +{days} days
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {busy ? 'Creating...' : 'Save Allowance Period'}
          </button>
        </form>
      </div>
    </div>
  );
}
