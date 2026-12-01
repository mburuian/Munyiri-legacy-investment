'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import type { UserCredential } from 'firebase/auth';
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  Phone,
  ArrowRight,
  AlertCircle,
  Shield,
  Car,
  Navigation2,
  Radio,
  Users,
  Clock,
  FuelIcon,
  Wrench,
  CheckCircle,
  Sparkles,
} from 'lucide-react';

// Firebase will be dynamically imported on client side only
let signUp:
  | ((
      email: string,
      password: string,
      fullName: string,
      role: string,
      phone: string
    ) => Promise<UserCredential>)
  | null = null;

let signInWithGoogle: (() => Promise<UserCredential>) | null = null;

// Fixed building heights for city skyline
const buildingHeights = [45, 62, 38, 71, 53, 29, 64, 48, 55, 42, 67, 39, 58, 46, 51];

/**
 * Maps Firebase + app errors to clear, user-facing messages.
 * Logs the raw error so you can debug in the browser console.
 */
function getSignupErrorMessage(err: unknown): string {
  console.error('[Signup] Raw error:', err);

  // Non-Firebase Error (thrown by our auth.ts wrappers)
  if (err instanceof Error && !('code' in err)) {
    return err.message || 'Something went wrong. Please try again.';
  }

  const code = (err as { code?: string })?.code;
  const fallbackMsg = (err as { message?: string })?.message;

  switch (code) {
    case 'auth/email-already-in-use':
      return 'This email is already registered. Try signing in instead.';
    case 'auth/invalid-email':
      return "That email address doesn't look valid. Check it and try again.";
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 6 characters with letters and numbers.';
    case 'auth/missing-password':
      return 'Please enter a password.';
    case 'auth/operation-not-allowed':
      return 'Email/password sign-up is disabled. Contact your administrator.';
    case 'auth/invalid-api-key':
      return 'Firebase API key is missing or invalid. Check NEXT_PUBLIC_FIREBASE_API_KEY in .env.local and restart the dev server.';
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'Firebase API key is not valid. Verify it in Firebase Console.';
    case 'auth/configuration-not-found':
      return "Firebase Authentication isn't configured. Contact your administrator.";
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/timeout':
      return 'The request timed out. Please try again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-up was cancelled.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google popup. Allow popups and try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-up popup was already open. Close it and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'This email is already linked to a different sign-in method. Sign in with that method instead.';
    default:
      if (fallbackMsg) return fallbackMsg;
      if (code) return `Sign-up failed (${code}). Please try again.`;
      return 'Sign-up failed. Please try again.';
  }
}

/** Password strength helper */
function getPasswordStrength(pw: string) {
  return {
    length: pw.length >= 6,
    upper: /[A-Z]/.test(pw),
    number: /[0-9]/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
  };
}

function RegisterForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  // Load Firebase dynamically
  useEffect(() => {
    const loadFirebase = async () => {
      try {
        const authModule = await import('../../../lib/firebase/auth');
        signUp = authModule.signUp;
        signInWithGoogle = authModule.signInWithGoogle;
        setFirebaseReady(true);
      } catch (err: unknown) {
        console.error('Failed to load Firebase:', err);
        setError(
          'Failed to initialize authentication. Check the browser console and your .env.local file.'
        );
        setFirebaseReady(true);
      }
    };
    loadFirebase();
  }, []);

  const isAdminEmail = (email: string): boolean => {
    const adminEmailsString = process.env.NEXT_PUBLIC_ADMIN_EMAILS || '';
    const adminEmails = adminEmailsString.split(',').map((e) => e.trim());
    return adminEmails.includes(email);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const validateForm = (): string | null => {
    if (!formData.fullName.trim()) return 'Please enter your full name.';
    if (!formData.email.includes('@')) return 'Please enter a valid email address.';
    if (formData.password.length < 6) return 'Password must be at least 6 characters.';
    if (formData.password !== formData.confirmPassword)
      return 'Passwords do not match. Please check both fields.';
    return null;
  };

  /**
   * After Firebase signup succeeds, we DON'T redirect directly.
   * We establish the session cookie first (Firebase → Supabase session row),
   * then go to /auth/login so the user can sign in cleanly.
   *
   * (Alternatively, auto sign-in + redirect could be done here — but signing in
   *  right after signup is simpler and more predictable for the first login flow.)
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!firebaseReady || !signUp) {
      setError('Authentication is still initializing. Please wait a moment and try again.');
      return;
    }

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      const role = isAdminEmail(formData.email) ? 'admin' : 'driver';

      await signUp(
        formData.email,
        formData.password,
        formData.fullName,
        role,
        formData.phone
      );

      setSuccess('Account created successfully! Redirecting to login…');

      setTimeout(() => {
        router.replace('/auth/login');
      }, 1800);
    } catch (err: unknown) {
      setError(getSignupErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    setError('');
    setSuccess('');

    if (!firebaseReady || !signInWithGoogle) {
      setError('Authentication is still initializing. Please wait a moment and try again.');
      return;
    }

    setGoogleLoading(true);

    try {
      const userCredential = await signInWithGoogle();
      const user = userCredential.user;

      // Establish session cookie so the server knows who this is
      const idToken = await user.getIdToken(true);
      const sessionRes = await fetch('/api/auth/session-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, userAgent: navigator.userAgent }),
      });

      if (!sessionRes.ok) {
        const body = await sessionRes.json().catch(() => ({}));
        throw new Error(body.error || 'Failed to establish secure session');
      }

      setSuccess('Account ready! Redirecting to your dashboard…');

      const role = user.email && isAdminEmail(user.email) ? 'admin' : 'driver';
      setTimeout(() => {
        router.replace(role === 'admin' ? '/dashboards/admin' : '/dashboards/drivers');
      }, 1500);
    } catch (err: unknown) {
      setError(getSignupErrorMessage(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const strength = getPasswordStrength(formData.password);

  if (!firebaseReady) {
    return (
      <div className="min-h-screen bg-linear-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-yellow-400/20 border-t-yellow-400 rounded-full animate-spin mx-auto mb-4" />
            <Car className="w-6 h-6 text-yellow-400 absolute top-5 left-1/2 -translate-x-1/2 animate-pulse" />
          </div>
          <p className="text-gray-400 text-sm animate-pulse">Preparing secure signup…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-5xl">
      {/* Glow behind card */}
      <div className="absolute -inset-1 bg-linear-to-r from-yellow-400/20 via-amber-500/10 to-yellow-400/20 rounded-3xl blur-2xl animate-glow" />

      <div className="relative bg-slate-900/80 backdrop-blur-xl rounded-3xl shadow-2xl border border-yellow-500/20 overflow-hidden animate-fadeInUp">
        <div className="grid md:grid-cols-2 min-h-162.5">
          {/* ================= LEFT: Branding ================= */}
          <div className="relative bg-linear-to-br from-slate-900 to-slate-800 p-8 md:p-12 flex flex-col items-center justify-center overflow-hidden border-r border-yellow-500/20">
            {/* Animated orbs */}
            <div className="absolute inset-0 opacity-20">
              <div className="absolute top-0 -left-40 w-80 h-80 bg-yellow-500/20 rounded-full blur-3xl animate-float" />
              <div className="absolute bottom-0 -right-20 w-60 h-60 bg-amber-500/20 rounded-full blur-3xl animate-float-delayed" />
            </div>

            {/* Moving pulse dots */}
            <div className="absolute inset-0 opacity-5">
              {[...Array(20)].map((_, i) => (
                <div
                  key={i}
                  className="absolute w-1 h-1 bg-yellow-400 rounded-full"
                  style={{
                    left: `${(i * 17) % 100}%`,
                    top: `${(i * 23) % 100}%`,
                    animation: `pulseDot ${3 + (i % 5)}s ease-in-out infinite`,
                    animationDelay: `${i * 0.2}s`,
                  }}
                />
              ))}
            </div>

            <div className="absolute bottom-0 left-0 w-full h-2 bg-linear-to-r from-yellow-400 via-amber-400 to-yellow-400">
              <div className="absolute inset-0 bg-white/20 animate-slide-right" />
            </div>

            <div className="relative text-center md:text-left flex flex-col items-center md:items-start">
              {/* Logo with pulse rings */}
              <div className="mb-8 relative">
                <div className="absolute inset-0 rounded-full border-2 border-yellow-400/30 animate-ping-slow" />
                <div className="absolute inset-0 rounded-full border border-yellow-400/20 animate-ping-slower" />
                <div className="relative w-48 h-48 md:w-56 md:h-56 lg:w-64 lg:h-64 group">
                  <div className="absolute inset-0 bg-linear-to-r from-yellow-400 to-amber-500 rounded-full blur-2xl opacity-30 group-hover:opacity-60 transition-opacity duration-500" />
                  <div className="relative w-full h-full bg-slate-800 rounded-full p-4 border-4 border-yellow-400/30">
                    <Image
                      src="/logo.png"
                      alt="MLI Logo"
                      fill
                      sizes="(max-width: 768px) 224px, 256px"
                      className="object-contain drop-shadow-2xl p-4"
                      priority
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="text-4xl md:text-5xl lg:text-6xl font-bold bg-linear-to-r from-yellow-400 via-amber-400 to-orange-400 bg-clip-text text-transparent animate-shimmer bg-[length:200%_auto]">
                  Munyiri Legacy
                </h2>
                <p className="text-lg md:text-xl lg:text-2xl text-gray-300 font-light flex items-center gap-2 justify-center md:justify-start">
                  <Navigation2 className="w-5 h-5 text-yellow-400 animate-bounce-subtle" />
                  Driving Excellence, Delivering Legacy
                </p>
              </div>

              <div className="w-32 h-1 bg-linear-to-r from-yellow-400 to-amber-400 rounded-full my-8 relative overflow-hidden">
                <div className="absolute inset-0 bg-white/20 animate-slide-right" />
              </div>

              <p className="text-gray-400 text-sm md:text-base max-w-sm text-center md:text-left leading-relaxed">
                Join East Africa&apos;s leading <span className="text-yellow-400">fleet management platform</span>. Track vehicles, manage drivers, and optimize your operations with real-time insights.
              </p>

              <div className="mt-6 flex flex-wrap gap-2 justify-center md:justify-start">
                {[
                  { icon: <Radio className="w-3 h-3" />, label: 'Live Tracking' },
                  { icon: <FuelIcon className="w-3 h-3" />, label: 'Fuel Mgmt' },
                  { icon: <Wrench className="w-3 h-3" />, label: 'Maintenance' },
                ].map((tag) => (
                  <span
                    key={tag.label}
                    className="inline-flex items-center gap-1 bg-slate-800/50 px-3 py-1 rounded-full text-xs text-gray-300 border border-yellow-500/20 hover:border-yellow-400/50 transition-colors"
                  >
                    <span className="text-yellow-400">{tag.icon}</span> {tag.label}
                  </span>
                ))}
              </div>

              <div className="mt-10 grid grid-cols-2 gap-8 w-full">
                <div className="text-center md:text-left p-4 bg-slate-800/30 rounded-xl border border-yellow-500/10 hover:border-yellow-500/40 transition-colors">
                  <div className="text-3xl md:text-4xl font-bold text-white flex items-center gap-2 justify-center md:justify-start">
                    <Car className="w-6 h-6 text-yellow-400" />
                    500+
                  </div>
                  <div className="text-xs md:text-sm text-gray-500 mt-1">Fleets Managed</div>
                </div>
                <div className="text-center md:text-left p-4 bg-slate-800/30 rounded-xl border border-yellow-500/10 hover:border-yellow-500/40 transition-colors">
                  <div className="text-3xl md:text-4xl font-bold text-white flex items-center gap-2 justify-center md:justify-start">
                    <Users className="w-6 h-6 text-yellow-400" />
                    10k+
                  </div>
                  <div className="text-xs md:text-sm text-gray-500 mt-1">Vehicles Tracked</div>
                </div>
              </div>

              <div className="mt-8 inline-flex items-center gap-3 bg-slate-800/50 backdrop-blur-sm px-4 py-2 rounded-full border border-yellow-500/20">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-yellow-500" />
                </span>
                <span className="text-xs md:text-sm text-gray-300">2,847 vehicles online now</span>
              </div>
            </div>
          </div>

          {/* ================= RIGHT: Form ================= */}
          <div className="p-8 md:p-10">
            <div className="max-w-md mx-auto">
              <div className="mb-8 animate-fadeInUp">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-8 h-8 bg-linear-to-br from-yellow-400 to-amber-500 rounded-lg flex items-center justify-center shadow-lg shadow-yellow-500/30">
                    <Car className="w-4 h-4 text-black" />
                  </div>
                  <h1 className="text-3xl font-bold text-white">Create Account</h1>
                </div>
                <p className="text-gray-400 flex items-center gap-2">
                  <span className="w-1 h-1 bg-yellow-400 rounded-full" />
                  Join Munyiri Legacy Investments
                </p>
              </div>

              {error && (
                <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-3 animate-shake" role="alert">
                  <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-red-400 text-sm">{error}</p>
                    {process.env.NODE_ENV === 'development' && (
                      <p className="text-red-400/60 text-xs mt-1">
                        Open the browser console (F12) for the full error details.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {success && (
                <div className="mb-6 p-4 bg-green-500/10 border border-green-500/30 rounded-xl flex items-start gap-3 animate-fadeInUp" role="status">
                  <CheckCircle className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
                  <p className="text-green-400 text-sm">{success}</p>
                </div>
              )}

              {formData.email && isAdminEmail(formData.email) && (
                <div className="mb-6 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-xl flex items-center gap-2 animate-fadeInUp">
                  <Shield className="w-4 h-4 text-yellow-400" />
                  <p className="text-yellow-400 text-xs">
                    Admin email detected. You&apos;ll be registered as an administrator.
                  </p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5" autoComplete="on">
                <div className="animate-fadeInUp" style={{ animationDelay: '0.05s' }}>
                  <label htmlFor="fullName" className="block text-sm font-medium text-gray-300 mb-2">
                    Full Name
                  </label>
                  <div className="relative group">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-yellow-400 transition-colors" />
                    <input
                      id="fullName"
                      type="text"
                      name="fullName"
                      value={formData.fullName}
                      onChange={handleChange}
                      required
                      autoComplete="name"
                      className="w-full bg-slate-800/50 border border-gray-700 rounded-xl py-3 pl-10 pr-4 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/30 focus:border-yellow-500 transition-all"
                      placeholder="John Doe"
                    />
                  </div>
                </div>

                <div className="animate-fadeInUp" style={{ animationDelay: '0.1s' }}>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-300 mb-2">
                    Email Address
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-yellow-400 transition-colors" />
                    <input
                      id="email"
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      required
                      autoComplete="email"
                      className="w-full bg-slate-800/50 border border-gray-700 rounded-xl py-3 pl-10 pr-4 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/30 focus:border-yellow-500 transition-all"
                      placeholder="driver@example.com"
                    />
                  </div>
                </div>

                <div className="animate-fadeInUp" style={{ animationDelay: '0.15s' }}>
                  <label htmlFor="phone" className="block text-sm font-medium text-gray-300 mb-2">
                    Phone Number <span className="text-gray-500 text-xs">(optional)</span>
                  </label>
                  <div className="relative group">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-yellow-400 transition-colors" />
                    <input
                      id="phone"
                      type="tel"
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      autoComplete="tel"
                      className="w-full bg-slate-800/50 border border-gray-700 rounded-xl py-3 pl-10 pr-4 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/30 focus:border-yellow-500 transition-all"
                      placeholder="+254 712 345 678"
                    />
                  </div>
                </div>

                <div className="animate-fadeInUp" style={{ animationDelay: '0.2s' }}>
                  <label htmlFor="password" className="block text-sm font-medium text-gray-300 mb-2">
                    Password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-yellow-400 transition-colors" />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      required
                      autoComplete="new-password"
                      className="w-full bg-slate-800/50 border border-gray-700 rounded-xl py-3 pl-10 pr-12 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/30 focus:border-yellow-500 transition-all"
                      placeholder="Create a password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-yellow-400 transition-colors"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div className="animate-fadeInUp" style={{ animationDelay: '0.25s' }}>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-300 mb-2">
                    Confirm Password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-yellow-400 transition-colors" />
                    <input
                      id="confirmPassword"
                      type={showConfirmPassword ? 'text' : 'password'}
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      required
                      autoComplete="new-password"
                      className="w-full bg-slate-800/50 border border-gray-700 rounded-xl py-3 pl-10 pr-12 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/30 focus:border-yellow-500 transition-all"
                      placeholder="Confirm your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-yellow-400 transition-colors"
                      aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {formData.password && (
                  <div className="space-y-2 animate-fadeInUp">
                    <div className="flex gap-1 h-1">
                      <div className={`flex-1 h-full rounded-full transition-all duration-300 ${strength.length ? 'bg-yellow-400' : 'bg-gray-700'}`} />
                      <div className={`flex-1 h-full rounded-full transition-all duration-300 ${strength.upper ? 'bg-yellow-400' : 'bg-gray-700'}`} />
                      <div className={`flex-1 h-full rounded-full transition-all duration-300 ${strength.number ? 'bg-yellow-400' : 'bg-gray-700'}`} />
                      <div className={`flex-1 h-full rounded-full transition-all duration-300 ${strength.symbol ? 'bg-yellow-400' : 'bg-gray-700'}`} />
                    </div>
                    <p className="text-xs text-gray-500">
                      Use 6+ characters with mix of letters, numbers &amp; symbols
                    </p>
                  </div>
                )}

                <div className="flex items-start animate-fadeInUp" style={{ animationDelay: '0.3s' }}>
                  <input
                    type="checkbox"
                    required
                    id="terms"
                    className="w-4 h-4 mt-1 bg-slate-800 border-gray-700 rounded text-yellow-400 focus:ring-yellow-500 focus:ring-offset-0"
                  />
                  <label htmlFor="terms" className="ml-2 text-sm text-gray-400 cursor-pointer">
                    I agree to the{' '}
                    <Link href="/terms" className="text-yellow-400 hover:text-yellow-300 font-medium">
                      Terms of Service
                    </Link>{' '}
                    and{' '}
                    <Link href="/privacy" className="text-yellow-400 hover:text-yellow-300 font-medium">
                      Privacy Policy
                    </Link>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={loading || googleLoading}
                  className="w-full bg-linear-to-r from-yellow-400 to-amber-500 hover:from-yellow-300 hover:to-amber-400 text-black font-semibold py-3 rounded-xl transition-all shadow-lg shadow-yellow-500/30 hover:shadow-yellow-500/50 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed animate-fadeInUp group"
                  style={{ animationDelay: '0.35s' }}
                >
                  {loading ? (
                    <div className="w-6 h-6 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      Create Account
                      <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-6 text-center animate-fadeInUp" style={{ animationDelay: '0.4s' }}>
                <p className="text-gray-400">
                  Already have an account?{' '}
                  <Link href="/auth/login" className="text-yellow-400 hover:text-yellow-300 font-medium transition-colors">
                    Sign In
                  </Link>
                </p>
              </div>

              <div className="mt-8 animate-fadeInUp" style={{ animationDelay: '0.45s' }}>
                <div className="relative mb-6">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-yellow-500/20" />
                  </div>
                  <div className="relative flex justify-center text-sm">
                    <span className="px-4 bg-slate-900 text-gray-500">Or continue with</span>
                  </div>
                </div>

                <button
                  onClick={handleGoogleSignUp}
                  disabled={googleLoading || loading}
                  className="w-full bg-slate-800 hover:bg-slate-700 text-white font-semibold py-3 rounded-xl transition-all shadow-md flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed border border-yellow-500/20 hover:border-yellow-400/50 hover:shadow-lg hover:shadow-yellow-500/10"
                >
                  {googleLoading ? (
                    <div className="w-6 h-6 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                      </svg>
                      <span>Sign up with Google</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-6 flex items-center justify-center gap-4 text-xs text-gray-600 animate-fadeInUp" style={{ animationDelay: '0.5s' }}>
                <span className="flex items-center gap-1">
                  <Shield className="w-3 h-3 text-yellow-400/50" /> Secure
                </span>
                <span className="w-1 h-1 bg-yellow-500/30 rounded-full" />
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3 text-yellow-400/50" /> 24/7 Support
                </span>
                <span className="w-1 h-1 bg-yellow-500/30 rounded-full" />
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-yellow-400/50" /> Free Trial
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="text-center mt-6 animate-fadeInUp" style={{ animationDelay: '0.55s' }}>
        <Link
          href="/"
          className="text-gray-500 hover:text-yellow-400 text-sm transition-colors inline-flex items-center gap-2 group"
        >
          <ArrowRight className="w-4 h-4 rotate-180 group-hover:-translate-x-1 transition-transform" />
          Back to Home
        </Link>
      </div>
    </div>
  );
}

function RegisterFallback() {
  return (
    <div className="min-h-screen bg-linear-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
      <div className="text-center">
        <div className="relative">
          <div className="w-16 h-16 border-4 border-yellow-400/20 border-t-yellow-400 rounded-full animate-spin mx-auto mb-4" />
          <Car className="w-6 h-6 text-yellow-400 absolute top-5 left-1/2 -translate-x-1/2 animate-pulse" />
        </div>
        <p className="text-gray-400 text-sm">Loading…</p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-linear-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-4 font-sans overflow-x-hidden">
      {/* Animated background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        {/* Moving road lines */}
        <div className="absolute top-0 left-0 w-full h-full opacity-5 sm:opacity-10">
          <div className="relative w-full h-full">
            {[...Array(20)].map((_, i) => (
              <div
                key={i}
                className="absolute w-full h-0.5 bg-yellow-400"
                style={{
                  top: `${i * 5}%`,
                  transform: `translateX(${i % 2 === 0 ? '-50%' : '0'})`,
                  animation: `moveRoad ${15 + i}s linear infinite`,
                  opacity: 0.3,
                }}
              />
            ))}
          </div>
        </div>

        {/* City skyline */}
        <div className="absolute bottom-0 left-0 w-full h-32 bg-linear-to-t from-yellow-500/5 to-transparent">
          <div className="flex justify-around items-end h-full">
            {buildingHeights.map((height, i) => (
              <div
                key={i}
                className="w-16 bg-yellow-500/10"
                style={{
                  height: `${height}px`,
                  transform: `skewX(-10deg)`,
                  animation: `buildingGlow ${4 + (i % 5)}s ease-in-out infinite`,
                  animationDelay: `${i * 0.3}s`,
                }}
              />
            ))}
          </div>
        </div>

        {/* Moving cars */}
        <div className="absolute bottom-20 left-0 w-full opacity-10">
          <div className="relative w-full h-16">
            <div className="absolute" style={{ animation: 'moveCar 20s linear infinite' }}>
              <Car className="w-10 h-10 text-yellow-400" />
            </div>
            <div className="absolute" style={{ animation: 'moveCar 25s linear infinite reverse', top: '-30px' }}>
              <Car className="w-8 h-8 text-yellow-400" />
            </div>
          </div>
        </div>

        {/* Ambient glow */}
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-yellow-500/10 rounded-full blur-3xl animate-pulse" />
        <div
          className="absolute -bottom-40 -left-40 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl animate-pulse"
          style={{ animationDelay: '2s' }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-yellow-500/5 rounded-full blur-3xl animate-pulse"
          style={{ animationDelay: '1s' }}
        />
      </div>

      <Suspense fallback={<RegisterFallback />}>
        <RegisterForm />
      </Suspense>

      <style jsx global>{`
        @keyframes moveRoad {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes moveCar {
          0% { transform: translateX(-100px); }
          100% { transform: translateX(calc(100vw + 100px)); }
        }
        @keyframes buildingGlow {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 0.7; }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0px) translateX(0px); }
          50% { transform: translateY(-20px) translateX(10px); }
        }
        @keyframes float-delayed {
          0%, 100% { transform: translateY(0px) translateX(0px); }
          50% { transform: translateY(20px) translateX(-10px); }
        }
        @keyframes pulseDot {
          0%, 100% { opacity: 0.2; transform: scale(1); }
          50% { opacity: 0.8; transform: scale(1.5); }
        }
        @keyframes ping-slow {
          0% { transform: scale(1); opacity: 0.5; }
          100% { transform: scale(1.5); opacity: 0; }
        }
        @keyframes ping-slower {
          0% { transform: scale(1); opacity: 0.3; }
          100% { transform: scale(1.8); opacity: 0; }
        }
        @keyframes shimmer {
          0% { background-position: 0% center; }
          100% { background-position: 200% center; }
        }
        @keyframes slide-right {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes glow {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 0.6; }
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-5px); }
          40% { transform: translateX(5px); }
          60% { transform: translateX(-3px); }
          80% { transform: translateX(3px); }
        }
        @keyframes bounce-subtle {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-3px); }
        }

        .animate-float { animation: float 6s ease-in-out infinite; }
        .animate-float-delayed { animation: float-delayed 7s ease-in-out infinite; }
        .animate-ping-slow { animation: ping-slow 3s cubic-bezier(0, 0, 0.2, 1) infinite; }
        .animate-ping-slower { animation: ping-slower 4s cubic-bezier(0, 0, 0.2, 1) infinite; }
        .animate-shimmer {
          background-size: 200% auto;
          animation: shimmer 3s linear infinite;
        }
        .animate-slide-right { animation: slide-right 3s linear infinite; }
        .animate-fadeInUp { animation: fadeInUp 0.5s ease-out forwards; opacity: 0; }
        .animate-glow { animation: glow 4s ease-in-out infinite; }
        .animate-shake { animation: shake 0.5s ease-in-out; }
        .animate-bounce-subtle { animation: bounce-subtle 2s ease-in-out infinite; }

        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        }
      `}</style>
    </div>
  );
}