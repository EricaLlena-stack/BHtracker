import React, { useEffect, useState } from 'react';
import { BarChart3, RefreshCw } from 'lucide-react';
import type { PilotMetricsSummary } from '../types/domain';
import { apiRequest } from '../lib/apiClient';

export function AdminPilotMetricsView() {
  const [metrics, setMetrics] = useState<PilotMetricsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadMetrics() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ metrics: PilotMetricsSummary }>('/api/admin/metrics');
      setMetrics(res.metrics);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load pilot metrics');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMetrics();
  }, []);

  if (loading && !metrics) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="h-6 w-48 bg-slate-100 rounded-lg animate-pulse" />
        <div className="h-32 w-full bg-slate-100 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !metrics) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
        <h1 className="font-display text-lg font-bold text-slate-900">Pilot Metrics (Admin Only)</h1>
        <p className="text-sm text-red-600">{error || 'Access denied'}</p>
      </div>
    );
  }

  const totalConsentGranted =
    metrics.consentsByDetailLevel.totalsOnly + metrics.consentsByDetailLevel.fullTransactions;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-blue-700 text-xs font-semibold">
            <BarChart3 className="w-4 h-4" />
            <span>Admin Pilot Metrics · Anonymous Counts</span>
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            SSU Bulan Pilot Progress
          </h1>
        </div>
        <button
          type="button"
          onClick={() => loadMetrics()}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Pilot Targets Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500">Same-day logging (5+ of 7 days)</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.sameDay5PlusOf7Days} / {metrics.totalStudents}
          </p>
          <p className="text-xs text-blue-700 font-medium">
            Pilot target: {metrics.targets.studentsEngagedTarget} of {metrics.targets.studentsCohortSize} students
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500">Parents accepted summary</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.parentsAccepted}
          </p>
          <p className="text-xs text-blue-700 font-medium">
            Pilot target: {metrics.targets.parentsWantSummaryTarget} of {metrics.targets.parentsCohortSize} parents
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500">Parents receiving 2+ weeks</p>
          <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {metrics.parentsReceivingTwoWeeks}
          </p>
          <p className="text-xs text-blue-700 font-medium">
            Pilot target: {metrics.targets.parentsTwoWeeksTarget} parents
          </p>
        </div>
      </div>

      {/* Detailed Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Student Logging & Retention
          </h2>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Total active students</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">{metrics.totalStudents}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Weekday expense logs</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">{metrics.weekdayLogsTotal}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Weekend expense logs (Sat/Sun)</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">{metrics.weekendLogsTotal}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Week-2 return students</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">{metrics.week2Returns}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Students who customized nudges</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">{metrics.studentsWithNudgeSet}</dd>
            </div>
          </dl>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Consent by Detail Level
          </h2>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Granted (Total links)</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">{totalConsentGranted}</dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Totals only (Granted)</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">
                {metrics.consentsByDetailLevel.totalsOnly}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Full transactions (Granted)</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">
                {metrics.consentsByDetailLevel.fullTransactions}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Pending invite</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">
                {metrics.consentsByDetailLevel.pending}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between">
              <dt className="text-slate-600">Revoked</dt>
              <dd className="font-mono font-bold text-slate-900 tabular-nums">
                {metrics.consentsByDetailLevel.revoked}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
