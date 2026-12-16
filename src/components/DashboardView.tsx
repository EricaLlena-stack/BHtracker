import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  XCircle,
} from 'lucide-react';
import type { DashboardPayload, Expense, PeriodStatus } from '../types/domain';
import { formatPhp, formatShortDate } from '../lib/format';

interface DashboardViewProps {
  data: DashboardPayload;
  onOpenAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onOpenSetupPeriod: () => void;
  onLoadSampleData: () => Promise<void>;
}

function getStatusBanner(status: PeriodStatus) {
  switch (status) {
    case 'Depleted':
      return {
        cardBg: 'bg-red-950 text-white border-red-900',
        labelText: 'Depleted · Baon exhausted',
        labelColor: 'text-red-200',
        Icon: XCircle,
        subText: 'No baon remaining before your next padala.',
      };
    case 'LowBalance':
      return {
        cardBg: 'bg-amber-600 text-white border-amber-500',
        labelText: 'Low balance · Tipid mode',
        labelColor: 'text-amber-50',
        Icon: AlertTriangle,
        subText: 'Your days covered dropped below your padala countdown.',
      };
    case 'Closed':
      return {
        cardBg: 'bg-slate-800 text-white border-slate-700',
        labelText: 'Closed · Period ended',
        labelColor: 'text-slate-300',
        Icon: CalendarClock,
        subText: 'Set a new weekly baon to keep tracking.',
      };
    case 'Active':
    default:
      return {
        cardBg: 'bg-slate-900 text-white border-slate-800',
        labelText: 'Active · On track',
        labelColor: 'text-blue-200',
        Icon: CheckCircle2,
        subText: 'Your baon covers your days until next padala.',
      };
  }
}

export function DashboardView({
  data,
  onOpenAddExpense,
  onEditExpense,
  onDeleteExpense,
  onOpenSetupPeriod,
  onLoadSampleData,
}: DashboardViewProps) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const period = data.activePeriod;

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await onDeleteExpense(id);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSeed() {
    setSeeding(true);
    try {
      await onLoadSampleData();
    } finally {
      setSeeding(false);
    }
  }

  if (!period) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <Wallet className="w-6 h-6" />
          </div>
          <div className="space-y-2 max-w-lg">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Set your weekly baon to get started
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Enter how much allowance you received and when your next padala arrives so we can calculate how many days your baon has left.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenSetupPeriod}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Set Weekly Baon
            </button>
            {data.pastPeriods.length === 0 && (
              <button
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                {seeding ? 'Loading...' : 'Load Sample Data'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const comp = period.computation;
  const banner = getStatusBanner(comp.status);
  const StatusIcon = banner.Icon;
  const spentPct = Math.min(
    100,
    Math.round((comp.totalSpentCentavos / Math.max(1, period.startingAmountCentavos)) * 100)
  );

  return (
    <div className="space-y-6">
      {/* Primary Hero Anchor */}
      <section
        className={`rounded-3xl border p-6 sm:p-8 transition-colors ${banner.cardBg}`}
        aria-label="Baon status overview"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className={`flex items-center gap-2 text-xs font-semibold ${banner.labelColor}`}>
            <StatusIcon className="w-4 h-4 shrink-0" />
            <span>{banner.labelText}</span>
          </div>
          <button
            type="button"
            onClick={onOpenSetupPeriod}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          >
            New Period
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-end">
          <div className="md:col-span-7 space-y-2">
            <p className="text-xs font-medium text-white/80">
              Days your baon has left
            </p>
            <div className="flex items-baseline gap-3">
              <span className="font-display text-6xl sm:text-7xl font-extrabold tracking-tight tabular-nums leading-none">
                {comp.daysCovered}
              </span>
              <span className="text-lg sm:text-xl font-semibold text-white/85">
                {comp.daysCovered === 1 ? 'day' : 'days'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-white/80 pt-1">
              {banner.subText}
            </p>
          </div>

          <div className="md:col-span-5 grid grid-cols-2 gap-4 pt-4 md:pt-0 border-t md:border-t-0 md:border-l border-white/15 md:pl-6">
            <div>
              <p className="text-xs text-white/75">Remaining baon</p>
              <p className="font-mono text-2xl font-bold tabular-nums mt-0.5">
                {formatPhp(comp.remainingCentavos, 0)}
              </p>
            </div>
            <div>
              <p className="text-xs text-white/75">Next padala in</p>
              <p className="font-mono text-2xl font-bold tabular-nums mt-0.5">
                {comp.daysUntilPadala} {comp.daysUntilPadala === 1 ? 'day' : 'days'}
              </p>
            </div>
          </div>
        </div>

        {/* Clean Progress Bar */}
        <div className="mt-6 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-white/75">
            <span>
              Started {formatShortDate(period.startDate)} · Padala {formatShortDate(period.nextPadalaDate)}
            </span>
            <span className="font-mono tabular-nums">{spentPct}% used</span>
          </div>
          <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${spentPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Secondary Metrics + Primary Log CTA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 grid grid-cols-3 gap-4 divide-x divide-slate-100">
          <div>
            <p className="text-xs text-slate-500">Daily budget</p>
            <p className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {formatPhp(comp.dailyBudgetCentavos, 0)}
            </p>
          </div>
          <div className="pl-4">
            <p className="text-xs text-slate-500">Total spent</p>
            <p className="font-mono text-base sm:text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {formatPhp(comp.totalSpentCentavos, 0)}
            </p>
          </div>
          <div className="pl-4">
            <p className="text-xs text-amber-700 font-medium">Biglaang gastos</p>
            <p className="font-mono text-base sm:text-lg font-bold text-amber-700 tabular-nums mt-0.5">
              {formatPhp(comp.unexpectedTotalCentavos, 0)}
            </p>
          </div>
        </div>

        <div className="lg:col-span-4 flex">
          <button
            type="button"
            onClick={onOpenAddExpense}
            className="w-full min-h-[56px] px-5 py-3.5 rounded-2xl bg-blue-700 hover:bg-blue-800 active:scale-[0.99] text-white font-semibold text-base flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Plus className="w-5 h-5" />
            <span>Log Expense</span>
          </button>
        </div>
      </div>

      {/* Recent Expenses */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Recent Expenses
          </h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {data.recentExpenses.length} {data.recentExpenses.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {data.recentExpenses.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No expenses logged in this period yet.
            </p>
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Log First Expense
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.recentExpenses.map((exp) => (
              <li
                key={exp.id}
                className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {exp.note || exp.category}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span>{exp.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatShortDate(exp.expenseDate)}</span>
                    {exp.isBiglaangGastos && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-amber-700">Biglaang gastos</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums mr-2">
                    {formatPhp(exp.amountCentavos)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onEditExpense(exp)}
                    aria-label={`Edit ${exp.note || exp.category}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(exp.id)}
                    disabled={deletingId === exp.id}
                    aria-label={`Delete ${exp.note || exp.category}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
