import React, { useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  MailCheck,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import { apiRequest } from '../lib/apiClient';

interface SignInScreenProps {
  onError?: (msg: string) => void;
}

type AuthMode = 'login' | 'signup';

const CAMPUS_PHOTO_PATH = '/assets/aistudio/e4c84386-2c8d-415a-a6b9-52fa637500d1_f3771aa7.jpg';

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet for peaceful-bedrock-sv0ns in Firebase Console (Authentication → Sign-in method → Email/Password). Use Continue with Google below or enable Email/Password first.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in popup was closed before completing sign-in.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters (8+ characters recommended).';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export function SignInScreen({ onError }: SignInScreenProps) {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  // Interactive landing estimator so students can see how biglaang gastos affects days left
  const [simWeeklyBaon, setSimWeeklyBaon] = useState(1400);
  const [simExtraGastos, setSimExtraGastos] = useState(350);

  const dailyBudget = Math.max(1, Math.round(simWeeklyBaon / 7));
  const simRemaining = Math.max(0, simWeeklyBaon - 400 - simExtraGastos);
  const simDaysLeft = Math.floor((simRemaining * 7) / Math.max(1, simWeeklyBaon));
  const simIsLow = simDaysLeft <= 2 && simRemaining > 0;
  const simIsDepleted = simRemaining <= 0;

  function openAuth(mode: AuthMode) {
    setAuthMode(mode);
    setError(null);
    setNotice(null);
    setPassword('');
    setConfirmPassword('');
    setAuthModalOpen(true);
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email address.');
      return;
    }

    if (authMode === 'signup') {
      if (password.length < 8) {
        setError('Use a password of at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (authMode === 'login') {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await sendEmailVerification(cred.user).catch(() => null);
      }
      setAuthModalOpen(false);
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setError(msg);
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleSignIn() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
      setAuthModalOpen(false);
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setError(msg);
      onError?.(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleForgotPassword() {
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Enter your email above first, then click Forgot password.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setNotice(`Password reset link sent to ${trimmedEmail}.`);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones (wordmark — nav links — primary action) */}
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Allowance Tracker
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600" aria-label="Landing navigation">
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#biglaang-gastos" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Baon Math
            </a>
            <a href="#parent-consent" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Parent Consent
            </a>
            <a href="#campus" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Campus Pilot
            </a>
          </nav>

          <button
            type="button"
            onClick={() => openAuth('login')}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Log in
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section with Full-Bleed Campus Background */}
        <section className="relative overflow-hidden bg-slate-900 text-white">
          {!imgFailed ? (
            <img
              src={CAMPUS_PHOTO_PATH}
              alt="Sorsogon State University, Bulan Campus main gate"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900 opacity-30">
              <Wallet className="w-24 h-24 text-blue-400" />
            </div>
          )}

          {/* Measured Contrast Scrim */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/75 to-slate-950/40"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/30"
          />

          <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24 lg:py-28">
            <div className="max-w-2xl space-y-6">
              <p className="text-sm font-semibold text-blue-300 tracking-wide">
                Sorsogon State University · Bulan Campus
              </p>

              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.1] [text-wrap:balance]">
                Know how many days your baon has left before a biglaang gastos eats it.
              </h1>

              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
                Built for boarding-house students managing a weekly padala. Log daily gastos in under 10 seconds, catch low-balance days early, and share a consent-based summary with your parents.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={() => openAuth('signup')}
                  className="min-h-[50px] px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm sm:text-base inline-flex items-center gap-2.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Create account</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="min-h-[50px] px-5 py-3.5 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm sm:text-base transition-colors whitespace-nowrap cursor-pointer"
                >
                  Log in
                </button>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300">
                <span>Weekly padala countdown</span>
                <span aria-hidden="true">·</span>
                <span>Philippine peso (₱) centavo math</span>
                <span aria-hidden="true">·</span>
                <span>No parent account required</span>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — Asymmetric Bento Layout */}
        <section id="how-it-works" className="border-t border-slate-200 bg-white py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-blue-700">How Allowance Tracker Works</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 [text-wrap:balance]">
                Four steps from padala day to peace of mind
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-7 bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-3">
                <p className="font-mono text-xs font-bold text-blue-700">01. Set weekly padala</p>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Lock in your allowance amount and next padala date
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Your daily budget is calculated automatically in centavos using Asia/Manila calendar days. When the next padala date arrives, the old period closes cleanly into your archive so past weeks stay intact.
                </p>
              </div>

              <div className="md:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-3">
                <p className="font-mono text-xs font-bold text-amber-700">02. Flag biglaang gastos</p>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Log expenses in under 10 seconds
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Tap quick peso buttons, pick from Food, Transport, School Requirement, Social, Emergency, or Other, and toggle Biglaang gastos when sudden fees hit.
                </p>
              </div>

              <div className="md:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-3">
                <p className="font-mono text-xs font-bold text-blue-700">03. Early SMS nudges</p>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Low-balance alerts & weekend reminders
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Set your threshold in days left. Get one alert before money runs out and optional Saturday/Sunday reminders so weekend spending never slips through.
                </p>
              </div>

              <div className="md:col-span-7 bg-slate-900 text-white border border-slate-800 rounded-2xl p-6 sm:p-7 space-y-3">
                <p className="font-mono text-xs font-bold text-blue-300">04. Consent-first parent summary</p>
                <h3 className="font-display text-xl font-bold">
                  Share totals only or full expenses—and revoke anytime
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Generate a private, hashed invite link to send over Messenger. Your parent can accept or decline without creating an account, and revoking consent disables the link immediately.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Baon Math Proof Section */}
        <section id="biglaang-gastos" className="border-t border-slate-200 bg-slate-50 py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-4">
              <p className="text-xs font-semibold text-amber-700">Why Days Left Matters</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 [text-wrap:balance]">
                See how one biglaang gastos shifts your week
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Knowing you have ₱500 left feels safe—until you realize your next padala is still 5 days away. Adjust the numbers to preview how Allowance Tracker calculates your status.
              </p>

              <div className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium text-slate-700">
                    <span>Weekly padala (7 days)</span>
                    <span className="font-mono font-bold tabular-nums">₱{simWeeklyBaon.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min={700}
                    max={2800}
                    step={100}
                    value={simWeeklyBaon}
                    onChange={(e) => setSimWeeklyBaon(Number(e.target.value))}
                    aria-label="Simulate weekly padala amount"
                    className="w-full accent-slate-900 cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-medium text-slate-700">
                    <span>Unexpected biglaang gastos (after ₱400 meals/fare)</span>
                    <span className="font-mono font-bold text-amber-700 tabular-nums">₱{simExtraGastos.toLocaleString()}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1400}
                    step={50}
                    value={simExtraGastos}
                    onChange={(e) => setSimExtraGastos(Number(e.target.value))}
                    aria-label="Simulate biglaang gastos amount"
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div
                className={`rounded-3xl border p-6 sm:p-8 text-white transition-colors ${
                  simIsDepleted
                    ? 'bg-red-950 border-red-900'
                    : simIsLow
                    ? 'bg-amber-600 border-amber-500'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold mb-4">
                  {simIsDepleted || simIsLow ? (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-blue-300 shrink-0" />
                  )}
                  <span>
                    {simIsDepleted
                      ? 'Depleted · Baon exhausted'
                      : simIsLow
                      ? 'Low balance · Tipid mode (SMS nudge triggered)'
                      : 'Active · On track'}
                  </span>
                </div>

                <p className="text-xs text-white/75">Days your baon has left</p>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="font-display text-6xl font-extrabold tabular-nums leading-none">
                    {simDaysLeft}
                  </span>
                  <span className="text-lg font-semibold text-white/85">
                    {simDaysLeft === 1 ? 'day' : 'days'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-4 mt-6 pt-5 border-t border-white/15">
                  <div>
                    <p className="text-xs text-white/70">Daily budget</p>
                    <p className="font-mono text-base font-bold tabular-nums mt-0.5">
                      ₱{dailyBudget}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-white/70">Remaining</p>
                    <p className="font-mono text-base font-bold tabular-nums mt-0.5">
                      ₱{simRemaining.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-white/70">To padala</p>
                    <p className="font-mono text-base font-bold tabular-nums mt-0.5">
                      4 days
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Parent Consent & Final CTA */}
        <section id="parent-consent" className="border-t border-slate-200 bg-white py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700">
                <ShieldCheck className="w-4 h-4" />
                <span>Built on Student Consent</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 [text-wrap:balance]">
                Keep parents informed without giving up your privacy
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                By default, parents only see your weekly total spent, biglaang gastos total, and days left. Preview the exact page before sending, switch to full transactions only if you choose, and revoke the link anytime.
              </p>
            </div>

            <div id="campus" className="lg:col-span-5 bg-slate-900 text-white rounded-3xl p-6 sm:p-8 space-y-5">
              <h3 className="font-display text-xl font-bold">
                Ready to track this week’s baon?
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Create an account or log in, set your weekly padala, or load sample SSU Bulan boarding-house data in one tap.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => openAuth('signup')}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>Create account</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="min-h-[48px] px-5 py-3 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  Log in
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="space-y-1">
            <p className="font-display font-bold text-slate-900">Allowance Tracker</p>
            <p>Sorsogon State University, Bulan Campus · Boarding-House Student Pilot</p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#how-it-works" className="hover:text-slate-900">How It Works</a>
            <a href="#biglaang-gastos" className="hover:text-slate-900">Baon Math</a>
            <a href="#parent-consent" className="hover:text-slate-900">Parent Consent</a>
          </div>
        </div>
      </footer>

      {/* Log in / Create account Modal */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
        >
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-slate-200 overflow-hidden">
            <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

            <div className="px-6 pt-5 pb-3 border-b border-slate-100 flex items-center justify-between">
              <h2 id="auth-modal-title" className="font-display text-lg font-bold text-slate-900">
                {authMode === 'login' ? 'Log in to your account' : 'Create your student account'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="Close authentication modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Segmented mode switch */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    authMode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create account
                </button>
              </div>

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

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700">
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700">
                      Password
                    </label>
                    {authMode === 'login' && (
                      <button
                        type="button"
                        onClick={handleForgotPassword}
                        className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                      required
                      minLength={authMode === 'signup' ? 8 : 6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={authMode === 'signup' ? 'At least 8 characters' : 'Enter your password'}
                      className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {authMode === 'signup' && (
                  <div className="space-y-1.5">
                    <label htmlFor="auth-confirm" className="block text-sm font-medium text-slate-700">
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
                >
                  {busy
                    ? authMode === 'login'
                      ? 'Logging in...'
                      : 'Creating account...'
                    : authMode === 'login'
                    ? 'Log in'
                    : 'Create account'}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="shrink-0 mx-3 text-[11px] font-medium text-slate-400">or</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busy}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface EmailVerificationScreenProps {
  user: User;
  onVerified: () => Promise<void>;
}

export function EmailVerificationScreen({ user, onVerified }: EmailVerificationScreenProps) {
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCheckVerified() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await user.reload();
      await user.getIdToken(true);
      if (auth.currentUser?.emailVerified) {
        await onVerified();
      } else {
        setError('Your email is not verified yet. Click the verification link in your inbox, then tap again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check verification status');
    } finally {
      setBusy(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setError(null);
    setMessage(null);
    try {
      await sendEmailVerification(user);
      setMessage(`Verification link sent to ${user.email}.`);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
          <MailCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Verify your email
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            We sent a verification link to <span className="font-semibold text-slate-900">{user.email}</span>. Open your inbox and verify your email to protect your baon records.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        {message && (
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">
            {message}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            onClick={handleCheckVerified}
            disabled={busy || resending}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {busy ? 'Checking...' : "I've verified my email"}
          </button>

          <button
            type="button"
            onClick={handleResend}
            disabled={busy || resending}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-sm font-medium transition-colors cursor-pointer"
          >
            {resending ? 'Sending...' : 'Resend verification email'}
          </button>

          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full min-h-[40px] text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            Sign out and use another email
          </button>
        </div>
      </div>
    </div>
  );
}

interface OnboardingScreenProps {
  user: User;
  onCompleted: () => Promise<void>;
}

export function OnboardingScreen({ user, onCompleted }: OnboardingScreenProps) {
  const [name, setName] = useState(user.displayName || '');
  const [mobileNumber, setMobileNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiRequest('/api/me/profile', {
        method: 'PUT',
        body: { name, mobileNumber },
      });
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile');
    } finally {
      setBusy(false);
    }
  }

  async function handleLoadSample() {
    setSeeding(true);
    setError(null);
    try {
      await apiRequest('/api/demo/seed', { method: 'POST' });
      await onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample data');
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mb-3">
            <Smartphone className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Finish your student profile
          </h1>
          <p className="text-sm text-slate-600">
            One-time setup for your boarding-house baon alerts.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="student-name" className="block text-sm font-medium text-slate-700">
              Full name
            </label>
            <input
              id="student-name"
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Marco Villanueva"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="student-mobile" className="block text-sm font-medium text-slate-700">
              Philippine mobile number
            </label>
            <input
              id="student-mobile"
              type="tel"
              required
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              placeholder="09171234567"
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
            <p className="text-xs text-slate-500">
              Used for low-balance and weekend SMS nudges (09XXXXXXXXX or +639XXXXXXXXX).
            </p>
          </div>

          <button
            type="submit"
            disabled={busy || seeding}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            {busy ? 'Saving...' : 'Save & Continue'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-100 space-y-2">
          <p className="text-xs text-slate-500 text-center">
            Testing or presenting a demo?
          </p>
          <button
            type="button"
            onClick={handleLoadSample}
            disabled={busy || seeding}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors cursor-pointer"
          >
            {seeding ? 'Loading sample data...' : 'Load Sample Boarding-House Data'}
          </button>
        </div>
      </div>
    </div>
  );
}
