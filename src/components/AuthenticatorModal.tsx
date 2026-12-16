import React, { useEffect, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import { Check, Copy, KeyRound, ShieldCheck, ShieldOff, X } from 'lucide-react';
import type { TotpSetupPayload } from '../types/domain';
import { auth } from '../lib/firebase';
import { apiRequest, setTotpSessionToken } from '../lib/apiClient';

interface TotpChallengeScreenProps {
  user: User;
  onVerified: (totpSessionToken: string) => void;
}

export function TotpChallengeScreen({ user, onVerified }: TotpChallengeScreenProps) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Enter the 6-digit code from your authenticator app.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{ verified: true; totpSessionToken: string }>(
        '/api/auth/totp/verify',
        {
          method: 'POST',
          body: { code: cleaned },
        }
      );
      setTotpSessionToken(res.totpSessionToken);
      onVerified(res.totpSessionToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid authenticator code');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
          <ShieldCheck className="w-5 h-5" />
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Authenticator verification
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Open Google Authenticator, Microsoft Authenticator, or Authy and enter the 6-digit code for{' '}
            <span className="font-semibold text-slate-900">{user.email}</span>.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="totp-login-code" className="block text-sm font-medium text-slate-700">
              6-digit verification code
            </label>
            <input
              id="totp-login-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full min-h-[52px] px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-2xl font-bold tracking-[0.35em] text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={busy || code.length !== 6}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {busy ? 'Verifying...' : 'Verify & Continue'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setTotpSessionToken(null);
            void signOut(auth);
          }}
          className="w-full min-h-[40px] text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          Sign out and use another account
        </button>
      </div>
    </div>
  );
}

interface AuthenticatorModalProps {
  open: boolean;
  enabled: boolean;
  onClose: () => void;
  onStatusChanged: (enabled: boolean) => void;
}

export function AuthenticatorModal({
  open,
  enabled,
  onClose,
  onStatusChanged,
}: AuthenticatorModalProps) {
  const [setup, setSetup] = useState<TotpSetupPayload | null>(null);
  const [loadingSetup, setLoadingSetup] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCode('');
      setError(null);
      setNotice(null);
      setCopied(false);
      return;
    }

    if (!enabled) {
      setLoadingSetup(true);
      setError(null);
      apiRequest<TotpSetupPayload>('/api/auth/totp/setup', { method: 'POST' })
        .then((payload) => {
          setSetup(payload);
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : 'Unable to generate authenticator QR code');
        })
        .finally(() => {
          setLoadingSetup(false);
        });
    } else {
      setSetup(null);
    }
  }, [open, enabled]);

  if (!open) return null;

  async function handleCopySecret() {
    if (!setup?.secretBase32) return;
    try {
      await navigator.clipboard.writeText(setup.secretBase32);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy setup key automatically. Copy the code shown above manually.');
    }
  }

  async function handleEnable(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Enter the 6-digit code generated by your authenticator app.');
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ enabled: true; totpSessionToken: string }>(
        '/api/auth/totp/enable',
        {
          method: 'POST',
          body: { code: cleaned },
        }
      );
      setTotpSessionToken(res.totpSessionToken);
      setCode('');
      onStatusChanged(true);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Enter your current 6-digit authenticator code to turn off 2FA.');
      return;
    }

    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest<{ enabled: false }>('/api/auth/totp/disable', {
        method: 'POST',
        body: { code: cleaned },
      });
      setTotpSessionToken(null);
      setCode('');
      onStatusChanged(false);
      setNotice('Authenticator app protection has been turned off.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disable authenticator');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="authenticator-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

        <div className="px-6 pt-5 pb-3 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 id="authenticator-modal-title" className="font-display text-base font-bold text-slate-900">
                Authenticator App (2FA)
              </h2>
              <p className="text-xs text-slate-500">
                {enabled ? 'Active on your student account' : 'Protect your baon records with a 6-digit code'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close authenticator settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed">
              {error}
            </div>
          )}
          {notice && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 leading-relaxed">
              {notice}
            </div>
          )}

          {!enabled ? (
            <>
              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-slate-900">1. Scan with your authenticator app</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Use Google Authenticator, Microsoft Authenticator, or Authy to scan this QR code or enter the setup key manually.
                </p>
              </div>

              {loadingSetup ? (
                <div className="h-48 rounded-2xl bg-slate-100 animate-pulse" />
              ) : setup ? (
                <div className="space-y-3">
                  <div className="flex justify-center py-2">
                    <img
                      src={setup.qrDataUrl}
                      alt="Authenticator QR code for Allowance Tracker"
                      className="w-44 h-44 rounded-2xl border border-slate-200 p-2 bg-white"
                    />
                  </div>

                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                        <KeyRound className="w-3 h-3" />
                        <span>Manual setup key</span>
                      </p>
                      <p className="font-mono text-xs font-semibold text-slate-900 break-all mt-0.5">
                        {setup.secretBase32}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              ) : null}

              <form onSubmit={handleEnable} className="space-y-4 pt-1 border-t border-slate-100">
                <div className="space-y-1.5">
                  <label htmlFor="totp-enable-code" className="block text-sm font-semibold text-slate-900">
                    2. Enter the 6-digit code to activate
                  </label>
                  <input
                    id="totp-enable-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-mono text-xl font-bold tracking-[0.3em] text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy || loadingSetup || !setup || code.length !== 6}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {busy ? 'Activating...' : 'Verify & Enable Authenticator'}
                </button>
              </form>
            </>
          ) : (
            <div className="space-y-5">
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-emerald-950">
                    Authenticator protection is enabled
                  </p>
                  <p className="text-xs text-emerald-800 leading-relaxed">
                    Every login now requires a 6-digit code from your authenticator app before your allowance and expense records can be accessed.
                  </p>
                </div>
              </div>

              <form onSubmit={handleDisable} className="space-y-4 pt-2 border-t border-slate-100">
                <div className="space-y-1.5">
                  <label htmlFor="totp-disable-code" className="block text-sm font-medium text-slate-700">
                    Need to turn off 2FA? Enter your current 6-digit code
                  </label>
                  <input
                    id="totp-disable-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-900 font-mono text-xl font-bold tracking-[0.3em] text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy || code.length !== 6}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-xl border border-red-300 bg-red-50 hover:bg-red-100 disabled:opacity-60 text-red-700 text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <ShieldOff className="w-4 h-4" />
                  <span>{busy ? 'Disabling...' : 'Disable Authenticator App'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
