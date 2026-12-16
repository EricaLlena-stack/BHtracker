import React from 'react';
import { Lock, Plus } from 'lucide-react';
import type { AllowancePeriod } from '../types/domain';
import { formatPhp, formatShortDate } from '../lib/format';

interface PeriodsViewProps {
  activePeriod: AllowancePeriod | null;
  pastPeriods: AllowancePeriod[];
  onOpenSetupPeriod: () => void;
}

export function PeriodsView({ activePeriod, pastPeriods, onOpenSetupPeriod }: PeriodsViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Allowance Periods</h1>
          <p className="text-sm text-slate-600">
            Track your active padala cycle and review past closed weeks.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenSetupPeriod}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Baon Period</span>
        </button>
      </div>

      {/* Active Period Summary */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-base font-bold text-slate-900">Current Active Period</h2>
        {activePeriod ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
            <div>
              <p className="text-xs text-slate-500">Window</p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5">
                {formatShortDate(activePeriod.startDate)} – {formatShortDate(activePeriod.nextPadalaDate)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Starting Baon</p>
              <p className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {formatPhp(activePeriod.startingAmountCentavos)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Spent</p>
              <p className="font-mono text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {formatPhp(activePeriod.totalSpentCentavos)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Status</p>
              <p className="text-sm font-semibold text-blue-700 mt-0.5">{activePeriod.status}</p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            No active period right now. Click New Baon Period to start one.
          </p>
        )}
      </section>

      {/* Past Closed Periods */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">Past Closed Periods</h2>
          <span className="text-xs text-slate-500 flex items-center gap-1">
            <Lock className="w-3.5 h-3.5" />
            Read-only archive
          </span>
        </div>

        {pastPeriods.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Completed periods will appear here automatically once their next padala date arrives.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pastPeriods.map((p) => (
              <li key={p.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900">
                    {formatShortDate(p.startDate)} – {formatShortDate(p.nextPadalaDate)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Closed · Starting {formatPhp(p.startingAmountCentavos, 0)}
                  </p>
                </div>
                <div className="flex items-center gap-6 text-right">
                  <div>
                    <p className="text-xs text-slate-500">Spent</p>
                    <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      {formatPhp(p.totalSpentCentavos)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Left at close</p>
                    <p className="font-mono text-sm font-bold text-slate-700 tabular-nums">
                      {formatPhp(p.remainingCentavos)}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
