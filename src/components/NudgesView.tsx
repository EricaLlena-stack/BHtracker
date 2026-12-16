import React, { useEffect, useState } from 'react';
import { Bell, MessageSquare, Send } from 'lucide-react';
import type { NudgeSetting, SmsOutboxMessage } from '../types/domain';
import { apiRequest } from '../lib/apiClient';
import { formatManilaTimestamp } from '../lib/format';

interface NudgesViewProps {
  onSettingsUpdated: () => Promise<void>;
}

export function NudgesView({ onSettingsUpdated }: NudgesViewProps) {
  const [setting, setSetting] = useState<NudgeSetting | null>(null);
  const [outbox, setOutbox] = useState<SmsOutboxMessage[]>([]);
  const [thresholdDays, setThresholdDays] = useState(2);
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [weekendReminderEnabled, setWeekendReminderEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadNudges() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ setting: NudgeSetting; outbox: SmsOutboxMessage[] }>('/api/nudges');
      setSetting(res.setting);
      setThresholdDays(res.setting.thresholdDays);
      setSmsEnabled(res.setting.smsEnabled);
      setWeekendReminderEnabled(res.setting.weekendReminderEnabled);
      setOutbox(res.outbox);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load nudge settings');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadNudges();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await apiRequest<{ setting: NudgeSetting }>('/api/nudges', {
        method: 'PUT',
        body: { thresholdDays, smsEnabled, weekendReminderEnabled },
      });
      setSetting(res.setting);
      setFeedback('Nudge settings saved.');
      await onSettingsUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save nudge settings');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestWeekend() {
    setTesting(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await apiRequest<{ result: { sent: boolean; reason?: string }; outbox: SmsOutboxMessage[] }>(
        '/api/nudges/test-weekend',
        { method: 'POST' }
      );
      setOutbox(res.outbox);
      setFeedback(
        res.result.sent
          ? 'Weekend reminder logged to the Test Outbox below.'
          : res.result.reason || 'Reminder not sent.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not trigger test reminder');
    } finally {
      setTesting(false);
    }
  }

  if (loading && !setting) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="h-6 w-44 bg-slate-100 rounded-lg animate-pulse" />
        <div className="h-24 w-full bg-slate-100 rounded-xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">SMS Nudges & Reminders</h1>
        <p className="text-sm text-slate-600">
          Get alerted early when your baon drops below your threshold or on weekends.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {feedback}
        </div>
      )}

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="space-y-2">
          <label htmlFor="threshold-days" className="block text-sm font-semibold text-slate-900">
            Low-balance warning threshold (days left)
          </label>
          <p className="text-xs text-slate-500">
            Status turns LowBalance and sends one nudge when days covered is at or below this number and still less than days until padala.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setThresholdDays((d) => Math.max(1, d - 1))}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
              aria-label="Decrease threshold days"
            >
              -
            </button>
            <input
              id="threshold-days"
              type="number"
              min={1}
              max={14}
              value={thresholdDays}
              onChange={(e) => setThresholdDays(Math.max(1, Math.min(14, Number(e.target.value) || 1)))}
              className="w-20 min-h-[44px] text-center rounded-xl border border-slate-300 font-mono text-lg font-bold tabular-nums text-slate-900"
            />
            <button
              type="button"
              onClick={() => setThresholdDays((d) => Math.min(14, d + 1))}
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
              aria-label="Increase threshold days"
            >
              +
            </button>
            <span className="text-sm text-slate-600">
              {thresholdDays === 1 ? 'day' : 'days'}
            </span>
          </div>
        </div>

        <div className="divide-y divide-slate-100 border-t border-slate-100">
          <button
            type="button"
            role="switch"
            aria-checked={smsEnabled}
            onClick={() => setSmsEnabled((v) => !v)}
            className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">SMS notifications</p>
              <p className="text-xs text-slate-500">
                Send one SMS nudge if status becomes LowBalance or Depleted.
              </p>
            </div>
            <span
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                smsEnabled ? 'bg-blue-700 justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={weekendReminderEnabled}
            onClick={() => setWeekendReminderEnabled((v) => !v)}
            className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">Weekend reminders (Sat & Sun)</p>
              <p className="text-xs text-slate-500">
                Remind me on weekends so same-day logging stays consistent.
              </p>
            </div>
            <span
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                weekendReminderEnabled ? 'bg-blue-700 justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
          <button
            type="button"
            onClick={handleTestWeekend}
            disabled={testing || !smsEnabled || !weekendReminderEnabled}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{testing ? 'Sending...' : 'Preview Weekend SMS'}</span>
          </button>
        </div>
      </form>

      {/* SMSPort Test Outbox */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-base font-bold text-slate-900">Test Outbox</h2>
          </div>
          <span className="text-xs text-slate-500">
            Mock Philippine SMS log
          </span>
        </div>

        {outbox.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <Bell className="w-5 h-5 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-600">
              No SMS nudges logged yet. Trigger a LowBalance expense or click Preview Weekend SMS.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {outbox.map((msg) => (
              <li key={msg.id} className="px-5 py-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-slate-800">{msg.type}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{msg.recipientMobile}</span>
                    <span aria-hidden="true">·</span>
                    <span>{msg.deliveryStatus}</span>
                  </div>
                  <span>{formatManilaTimestamp(msg.createdAt)}</span>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed">{msg.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
