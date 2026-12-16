import React, { useEffect, useState } from 'react';
import { Check, Copy, Eye, Link2, Share2, ShieldAlert, UserCheck } from 'lucide-react';
import type { DetailLevel, ParentConsentPayload } from '../types/domain';
import { apiRequest } from '../lib/apiClient';
import { formatPhp, formatShortDate } from '../lib/format';

interface ParentConsentViewProps {
  onConsentChanged: () => Promise<void>;
}

const LOCAL_LINK_STORAGE_PREFIX = 'allowance_tracker_invite_path_';

export function ParentConsentView({ onConsentChanged }: ParentConsentViewProps) {
  const [data, setData] = useState<ParentConsentPayload | null>(null);
  const [parentName, setParentName] = useState('');
  const [relationship, setRelationship] = useState('Mother');
  const [detailLevel, setDetailLevel] = useState<DetailLevel>('TotalsOnly');
  const [savedInvitePath, setSavedInvitePath] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<'link' | 'msg' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadConsent() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<ParentConsentPayload>('/api/parent-consent');
      setData(res);
      if (res.guardian) {
        setParentName(res.guardian.name);
        setRelationship(res.guardian.relationship);
      }
      if (res.link) {
        setDetailLevel(res.link.detailLevel);
        if (res.link.consentStatus !== 'Revoked') {
          const cached = localStorage.getItem(LOCAL_LINK_STORAGE_PREFIX + res.link.id);
          if (cached) setSavedInvitePath(cached);
        } else {
          localStorage.removeItem(LOCAL_LINK_STORAGE_PREFIX + res.link.id);
          setSavedInvitePath(null);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load parent consent settings');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadConsent();
  }, []);

  async function handleCreateOrRotateInvite(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<ParentConsentPayload>('/api/parent-consent/invite', {
        method: 'POST',
        body: {
          parentName,
          relationship,
          detailLevel,
          grantImmediately: true,
        },
      });
      setData(res);
      if (res.link && res.invitePath) {
        localStorage.setItem(LOCAL_LINK_STORAGE_PREFIX + res.link.id, res.invitePath);
        setSavedInvitePath(res.invitePath);
      }
      setNotice('Private invite link created and consent granted.');
      await onConsentChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create invite');
    } finally {
      setBusy(false);
    }
  }

  async function handleDetailLevelChange(nextLevel: DetailLevel) {
    setDetailLevel(nextLevel);
    if (!data?.link || data.link.consentStatus === 'Revoked') return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<ParentConsentPayload>('/api/parent-consent', {
        method: 'PATCH',
        body: { detailLevel: nextLevel },
      });
      setData(res);
      setNotice(`Updated parent view to ${nextLevel === 'TotalsOnly' ? 'Totals only' : 'Full transactions'}.`);
      await onConsentChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update detail level');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/parent-consent/revoke', { method: 'POST' });
      if (data?.link) {
        localStorage.removeItem(LOCAL_LINK_STORAGE_PREFIX + data.link.id);
      }
      setSavedInvitePath(null);
      await loadConsent();
      setNotice('Parent access revoked immediately. The old invite link no longer works.');
      await onConsentChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke consent');
    } finally {
      setBusy(false);
    }
  }

  const fullInviteUrl = savedInvitePath ? `${window.location.origin}${savedInvitePath}` : null;
  const effectiveShareText =
    data?.messengerShareText && fullInviteUrl
      ? data.messengerShareText.replace(`${window.location.origin}/parent/<your-invite-token>`, fullInviteUrl)
      : data?.messengerShareText || null;

  async function copyText(text: string, which: 'link' | 'msg') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(which);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setError('Clipboard permission denied. Copy the link manually.');
    }
  }

  async function handleNativeShare() {
    if (!effectiveShareText) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Weekly Baon Summary',
          text: effectiveShareText,
          ...(fullInviteUrl ? { url: fullInviteUrl } : {}),
        });
        return;
      } catch {
        // User cancelled or unsupported; fallback to copy
      }
    }
    await copyText(effectiveShareText, 'msg');
  }

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="h-6 w-48 bg-slate-100 rounded-lg animate-pulse" />
        <div className="h-32 w-full bg-slate-100 rounded-xl animate-pulse" />
      </div>
    );
  }

  const link = data?.link;
  const preview = data?.preview;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Parent Consent & Summary</h1>
        <p className="text-sm text-slate-600">
          Share a weekly summary using a private, revocable link. Parents never need an account.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Consent Configuration */}
        <div className="lg:col-span-7 space-y-5">
          <form
            onSubmit={handleCreateOrRotateInvite}
            className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                Parent / Guardian Details
              </h2>
              {link && (
                <span className="text-xs font-semibold text-slate-600">
                  {link.consentStatus} · Parent {link.parentResponse}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="parent-name" className="block text-xs font-medium text-slate-700">
                  Parent / Guardian Name
                </label>
                <input
                  id="parent-name"
                  type="text"
                  required
                  maxLength={100}
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder="e.g. Nanay Elena"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="parent-rel" className="block text-xs font-medium text-slate-700">
                  Relationship
                </label>
                <input
                  id="parent-rel"
                  type="text"
                  required
                  maxLength={40}
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value)}
                  placeholder="Mother, Father, Ate, Guardian"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            {/* Detail Level Segmented Control */}
            <div className="space-y-2 pt-1">
              <span className="block text-xs font-medium text-slate-700">
                What your parent can see (default: Totals only)
              </span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleDetailLevelChange('TotalsOnly')}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    detailLevel === 'TotalsOnly'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Totals only
                </button>
                <button
                  type="button"
                  onClick={() => handleDetailLevelChange('FullTransactions')}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    detailLevel === 'FullTransactions'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Full transactions
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Link2 className="w-4 h-4" />
                <span>{link && link.consentStatus !== 'Revoked' ? 'Generate Fresh Invite Link' : 'Grant Consent & Create Link'}</span>
              </button>

              {link && link.consentStatus !== 'Revoked' && (
                <button
                  type="button"
                  onClick={handleRevoke}
                  disabled={busy}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-red-300 bg-white hover:bg-red-50 text-red-700 text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Revoke Consent</span>
                </button>
              )}
            </div>
          </form>

          {/* MessengerPort Share Card */}
          {link && link.consentStatus === 'Granted' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Send via Messenger
                </h2>
                <UserCheck className="w-4 h-4 text-blue-700" />
              </div>

              {fullInviteUrl ? (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-700 break-all">
                    {fullInviteUrl}
                  </div>
                  {effectiveShareText && (
                    <pre className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed">
                      {effectiveShareText}
                    </pre>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => copyText(fullInviteUrl, 'link')}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'link' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedKey === 'link' ? 'Link Copied' : 'Copy Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => effectiveShareText && copyText(effectiveShareText, 'msg')}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === 'msg' ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedKey === 'msg' ? 'Message Copied' : 'Copy Summary'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleNativeShare}
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" />
                      <span>Share</span>
                    </button>
                  </div>
                  <p className="text-xs text-slate-500">
                    Tip: You can open{' '}
                    <a
                      href={savedInvitePath!}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-700 underline font-medium"
                    >
                      the parent invite link
                    </a>{' '}
                    in a new tab to test accepting or declining.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Invite tokens are stored hashed for privacy. Click Generate Fresh Invite Link above to get a shareable URL in this browser.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Exact Live Preview of Parent View */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 text-slate-900">
            <Eye className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-base font-bold">
              Exact Parent View Preview
            </h2>
          </div>

          {!preview || link?.consentStatus === 'Revoked' ? (
            <p className="text-sm text-slate-500">
              {link?.consentStatus === 'Revoked'
                ? 'Consent is currently revoked. Nothing is visible to your parent.'
                : 'Create a parent invite to preview what they will see.'}
            </p>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-3">
                <p className="text-xs text-blue-200 font-medium">
                  {preview.studentFirstName}’s Weekly Summary · Week of {formatShortDate(preview.weekStart)}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-white/70">Total spent</p>
                    <p className="font-mono text-lg font-bold tabular-nums">
                      {formatPhp(preview.totalSpentCentavos)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-amber-300">Biglaang gastos</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-amber-200">
                      {formatPhp(preview.unexpectedTotalCentavos)}
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-white/15 flex items-center justify-between text-xs text-white/80">
                  <span>Remaining: {formatPhp(preview.remainingCentavos, 0)}</span>
                  <span>{preview.daysLeft} {preview.daysLeft === 1 ? 'day' : 'days'} left</span>
                </div>
              </div>

              {detailLevel === 'TotalsOnly' ? (
                <p className="text-xs text-slate-500">
                  Totals only is active — individual expense notes and categories are hidden from your parent.
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Itemized Expenses ({preview.transactions.length})
                  </p>
                  {preview.transactions.length === 0 ? (
                    <p className="text-xs text-slate-500">No expenses in this period yet.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
                      {preview.transactions.slice(0, 5).map((tx, idx) => (
                        <li key={idx} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 truncate">{tx.note || tx.category}</p>
                            <p className="text-slate-500">
                              {tx.category} · {formatShortDate(tx.expenseDate)}
                              {tx.isBiglaangGastos ? ' · Biglaang gastos' : ''}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                            {formatPhp(tx.amountCentavos)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
