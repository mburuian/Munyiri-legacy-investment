"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type {
  User,
  UserCredential,
  Auth,
  AuthProvider,
  Persistence,
  PopupRedirectResolver,
} from "firebase/auth";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  ArrowRight,
  AlertCircle,
  Shield,
  Car,
  Navigation2,
  Clock,
  KeyRound,
  UserCheck,
  Smartphone,
} from "lucide-react";

// ---------- Dynamically imported Firebase pieces (client-only) ----------
let signInWithEmailAndPassword:
  | ((auth: Auth, email: string, password: string) => Promise<UserCredential>)
  | null = null;
let signInWithPopup:
  | ((
      auth: Auth,
      provider: AuthProvider,
      resolver?: PopupRedirectResolver
    ) => Promise<UserCredential>)
  | null = null;
let GoogleAuthProviderCtor: (new () => AuthProvider) | null = null;
let authInstance: Auth | null = null;
let setPersistenceFn:
  | ((auth: Auth, persistence: Persistence) => Promise<void>)
  | null = null;
let browserSessionPersistence: Persistence | null = null;
let browserLocalPersistence: Persistence | null = null;

const buildingHeights = [45, 62, 38, 71, 53, 29, 64, 48, 55, 42, 67, 39, 58, 46, 51];

/** Safe, non-leaky error messages. */
function getLoginErrorMessage(err: unknown): string {
  const code = (err as { code?: string })?.code;
  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Invalid email or password.";
    case "auth/invalid-email":
      return "That email address doesn't look valid.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact your administrator.";
    case "auth/too-many-requests":
      return "Too many failed attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your connection and try again.";
    case "auth/popup-closed-by-user":
      return "Google sign-in was cancelled.";
    case "auth/popup-blocked":
      return "Your browser blocked the Google popup. Allow popups and try again.";
    case "auth/unauthorized-domain":
      return "This domain isn't authorized for Google sign-in. Contact your administrator.";
    case "auth/operation-not-allowed":
      return "This sign-in method is disabled. Contact your administrator.";
    default:
      return "Sign-in failed. Please try again.";
  }
}

function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [formData, setFormData] = useState({ email: "", password: "" });
  const [rememberMe, setRememberMe] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [mounted, setMounted] = useState(false);

  // Load Firebase on client only
  useEffect(() => {
    setMounted(true);

    const load = async () => {
      try {
        const firebaseClient = await import("../../../lib/firebase/client");
        const authMod = await import("firebase/auth");

        authInstance = firebaseClient.auth;
        signInWithEmailAndPassword = authMod.signInWithEmailAndPassword;
        signInWithPopup = authMod.signInWithPopup;
        GoogleAuthProviderCtor = authMod.GoogleAuthProvider;
        setPersistenceFn = authMod.setPersistence;
        browserSessionPersistence = authMod.browserSessionPersistence;
        browserLocalPersistence = authMod.browserLocalPersistence;

        setFirebaseReady(true);

        const savedEmail = localStorage.getItem("rememberedEmail");
        if (savedEmail) {
          setFormData((p) => ({ ...p, email: savedEmail }));
          setRememberMe(true);
        }
      } catch (err) {
        console.error("Failed to load Firebase:", err);
        setError("Failed to initialize authentication. Check your connection.");
        setFirebaseReady(true);
      }
    };
    load();
  }, []);

  // Cooldown countdown after too-many-requests
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  /**
   * 1. Exchange the Firebase ID token for a server-side session cookie
   *    (POST /api/auth/session-login).
   * 2. Ask the server (GET /api/auth/role) for the authoritative role.
   * 3. Redirect based on that role.
   */
  const establishSessionAndRedirect = async (user: User) => {
    const idToken = await user.getIdToken(true);

    // 1. Create the HttpOnly session cookie + log the session row in Supabase
    const sessionRes = await fetch("/api/auth/session-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken,
        userAgent: navigator.userAgent,
      }),
    });

    if (!sessionRes.ok) {
      const body = await sessionRes.json().catch(() => ({}));
      throw new Error(body.error || "Failed to establish secure session");
    }

    // 2. Ask the server for the authoritative role
    const roleRes = await fetch("/api/auth/role", {
      method: "GET",
      credentials: "include",
    });

    if (!roleRes.ok) {
      throw new Error("Could not verify your role. Please try again.");
    }
    const { role, mustChangePassword } = (await roleRes.json()) as {
      role: "admin" | "manager" | "driver";
      mustChangePassword?: boolean;
    };

    // 3. Redirect
    if (mustChangePassword) {
      router.replace("/auth/change-password");
      return;
    }
    if (role === "admin" || role === "manager") {
      router.replace("/admin");
    } else {
      router.replace("/drivers");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!firebaseReady || !authInstance || !signInWithEmailAndPassword) {
      setError("Authentication is still initializing. Please wait.");
      return;
    }
    if (cooldown > 0) {
      setError(`Too many attempts. Please wait ${cooldown}s.`);
      return;
    }

    setLoading(true);

    try {
      if (rememberMe) localStorage.setItem("rememberedEmail", formData.email);
      else localStorage.removeItem("rememberedEmail");

      // Session vs local persistence
      if (
        setPersistenceFn &&
        authInstance &&
        browserLocalPersistence &&
        browserSessionPersistence
      ) {
        await setPersistenceFn(
          authInstance,
          rememberMe ? browserLocalPersistence : browserSessionPersistence
        );
      }

      const cred = await signInWithEmailAndPassword(
        authInstance,
        formData.email.trim(),
        formData.password
      );

      await establishSessionAndRedirect(cred.user);
    } catch (err: unknown) {
      console.error("Login error:", err);
      const code = (err as { code?: string })?.code;
      if (code === "auth/too-many-requests") setCooldown(120);
      setError(getLoginErrorMessage(err));
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    if (!firebaseReady || !authInstance || !signInWithPopup || !GoogleAuthProviderCtor) {
      setError("Authentication is still initializing. Please wait.");
      return;
    }
    if (cooldown > 0) {
      setError(`Too many attempts. Please wait ${cooldown}s.`);
      return;
    }

    setGoogleLoading(true);

    try {
      const provider = new GoogleAuthProviderCtor();
      const cred = await signInWithPopup(authInstance, provider);
      await establishSessionAndRedirect(cred.user);
    } catch (err: unknown) {
      console.error("Google sign-in error:", err);
      const code = (err as { code?: string })?.code;
      if (code === "auth/too-many-requests") setCooldown(120);
      setError(getLoginErrorMessage(err));
      setGoogleLoading(false);
    }
  };

  if (!firebaseReady) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-yellow-400/20 border-t-yellow-400 rounded-full animate-spin mx-auto mb-4" />
            <Car className="w-6 h-6 text-yellow-400 absolute top-5 left-1/2 -translate-x-1/2 animate-pulse" />
          </div>
          <p className="text-gray-400 text-sm animate-pulse">Loading secure login…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-5xl px-3 sm:px-4">
      {/* Glow behind card */}
      <div className="absolute -inset-1 bg-gradient-to-r from-yellow-400/20 via-amber-500/10 to-yellow-400/20 rounded-3xl blur-2xl animate-glow" />

      <div className="relative bg-slate-900/80 backdrop-blur-xl rounded-2xl sm:rounded-3xl shadow-2xl border border-yellow-500/20 overflow-hidden animate-fadeInUp">
        <div className="flex flex-col md:flex-row min-h-[auto] md:min-h-[650px]">
          {/* Branding Column */}
          <div className="relative bg-gradient-to-br from-slate-900 to-slate-800 p-6 sm:p-8 md:p-10 lg:p-12 flex flex-col items-center justify-center overflow-hidden border-b md:border-b-0 md:border-r border-yellow-500/20">
            {/* Animated orbs */}
            <div className="absolute inset-0 opacity-20">
              <div className="absolute top-0 -left-40 w-60 h-60 sm:w-80 sm:h-80 bg-yellow-500/20 rounded-full blur-3xl animate-float" />
              <div className="absolute bottom-0 -right-20 w-40 h-40 sm:w-60 sm:h-60 bg-amber-500/20 rounded-full blur-3xl animate-float-delayed" />
            </div>

            {/* Moving dots pattern */}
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

            <div className="relative text-center flex flex-col items-center">
              {/* Logo with pulse ring */}
              <div className="mb-4 sm:mb-6 md:mb-8 relative">
                <div className="absolute inset-0 rounded-full border-2 border-yellow-400/30 animate-ping-slow" />
                <div className="absolute inset-0 rounded-full border border-yellow-400/20 animate-ping-slower" />
                <div className="relative w-28 h-28 sm:w-36 sm:h-36 md:w-44 md:h-44 lg:w-56 lg:h-56 group">
                  <div className="absolute inset-0 bg-gradient-to-r from-yellow-400 to-amber-500 rounded-full blur-2xl opacity-30 group-hover:opacity-60 transition-opacity duration-500" />
                  <div className="relative w-full h-full bg-slate-800 rounded-full p-3 sm:p-4 border-4 border-yellow-400/30">
                    <Image
                      src="/logo.png"
                      alt="MLI Logo"
                      fill
                      sizes="(max-width: 768px) 144px, 224px"
                      className="object-contain drop-shadow-2xl p-2 sm:p-3"
                      priority
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1 sm:space-y-2">
                <h2 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold bg-gradient-to-r from-yellow-400 via-amber-400 to-orange-400 bg-clip-text text-transparent animate-shimmer bg-[length:200%_auto]">
                  Munyiri Legacy
                </h2>
                <p className="text-sm sm:text-base md:text-lg lg:text-xl text-gray-300 font-light flex items-center gap-1 sm:gap-2 justify-center">
                  <Navigation2 className="w-3 h-3 sm:w-4 sm:h-4 text-yellow-400 animate-bounce-subtle" />
                  Driving Excellence, Delivering Legacy
                </p>
              </div>

              <div className="w-20 sm:w-24 md:w-32 h-0.5 bg-gradient-to-r from-yellow-400 to-amber-400 rounded-full my-4 sm:my-6 md:my-8 relative overflow-hidden">
                <div className="absolute inset-0 bg-white/30 animate-slide-right" />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full max-w-xs sm:max-w-sm">
                <div className="text-center p-2 sm:p-3 bg-slate-800/30 rounded-lg border border-yellow-500/10 hover:border-yellow-500/40 transition-colors">
                  <div className="text-xl sm:text-2xl md:text-3xl font-bold text-white flex items-center gap-1 sm:gap-2 justify-center">
                    <Car className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-400" />
                    500+
                  </div>
                  <div className="text-[10px] sm:text-xs text-gray-500 mt-0.5 sm:mt-1">Fleets Managed</div>
                </div>
                <div className="text-center p-2 sm:p-3 bg-slate-800/30 rounded-lg border border-yellow-500/10 hover:border-yellow-500/40 transition-colors">
                  <div className="text-xl sm:text-2xl md:text-3xl font-bold text-white flex items-center gap-1 sm:gap-2 justify-center">
                    <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-yellow-400" />
                    Secure
                  </div>
                  <div className="text-[10px] sm:text-xs text-gray-500 mt-0.5 sm:mt-1">Session Tracked</div>
                </div>
              </div>

              <div className="hidden sm:flex mt-4 sm:mt-6 md:mt-8 items-center gap-2 bg-slate-800/50 backdrop-blur-sm px-3 py-1.5 sm:px-4 sm:py-2 rounded-full border border-yellow-500/20">
                <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-yellow-500" />
                </span>
                <span className="text-[10px] sm:text-xs text-gray-300">All systems operational</span>
              </div>
            </div>
          </div>

          {/* Form Column */}
          <div className="p-5 sm:p-6 md:p-8 lg:p-10">
            <div className="max-w-md mx-auto">
              <div className="mb-4 sm:mb-6 md:mb-8">
                <div className="flex items-center gap-1.5 sm:gap-2 mb-1 sm:mb-2">
                  <div className="w-6 h-6 sm:w-7 sm:h-7 md:w-8 md:h-8 bg-gradient-to-br from-yellow-400 to-amber-500 rounded-lg flex items-center justify-center shadow-lg shadow-yellow-500/30">
                    <KeyRound className="w-3 h-3 sm:w-3.5 sm:h-3.5 md:w-4 md:h-4 text-black" />
                  </div>
                  <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-white">Welcome Back</h1>
                </div>
                <p className="text-xs sm:text-sm text-gray-400 flex items-center gap-1 sm:gap-2">
                  <span className="w-1 h-1 bg-yellow-400 rounded-full" />
                  Sign in securely to your fleet dashboard
                </p>
              </div>

              {error && (
                <div
                  className="mb-4 sm:mb-6 p-3 sm:p-4 bg-red-500/10 border border-red-500/20 rounded-lg sm:rounded-xl flex items-start gap-2 sm:gap-3 animate-shake"
                  role="alert"
                >
                  <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-400 flex-shrink-0 mt-0.5" />
                  <p className="text-red-400 text-xs sm:text-sm">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4 md:space-y-5" autoComplete="on">
                <div className="animate-fadeInUp" style={{ animationDelay: "0.1s" }}>
                  <label htmlFor="email" className="block text-xs sm:text-sm font-medium text-gray-300 mb-1 sm:mb-2">
                    Email Address
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-gray-500 group-focus-within:text-yellow-400 transition-colors" />
                    <input
                      id="email"
                      type="email"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      required
                      autoComplete="email"
                      className="w-full bg-slate-800/50 border border-gray-700 rounded-lg sm:rounded-xl py-2.5 sm:py-3 pl-9 sm:pl-10 pr-3 sm:pr-4 text-white text-sm sm:text-base placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/30 focus:border-yellow-500 transition-all"
                      placeholder="Enter your email"
                      disabled={loading || googleLoading}
                    />
                  </div>
                </div>

                <div className="animate-fadeInUp" style={{ animationDelay: "0.2s" }}>
                  <label htmlFor="password" className="block text-xs sm:text-sm font-medium text-gray-300 mb-1 sm:mb-2">
                    Password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-gray-500 group-focus-within:text-yellow-400 transition-colors" />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      required
                      autoComplete="current-password"
                      className="w-full bg-slate-800/50 border border-gray-700 rounded-lg sm:rounded-xl py-2.5 sm:py-3 pl-9 sm:pl-10 pr-9 sm:pr-12 text-white text-sm sm:text-base placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-yellow-500/30 focus:border-yellow-500 transition-all"
                      placeholder="Enter your password"
                      disabled={loading || googleLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-yellow-400 transition-colors"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4 sm:w-5 sm:h-5" /> : <Eye className="w-4 h-4 sm:w-5 sm:h-5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs sm:text-sm animate-fadeInUp" style={{ animationDelay: "0.3s" }}>
                  <label className="flex items-center cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-3.5 h-3.5 sm:w-4 sm:h-4 bg-slate-800 border-gray-700 rounded text-yellow-400 focus:ring-yellow-500"
                    />
                    <span className="ml-1.5 sm:ml-2 text-gray-400 group-hover:text-gray-300 transition-colors">Keep me signed in</span>
                  </label>
                  <Link href="/auth/forgot-password" className="text-yellow-400 hover:text-yellow-300 transition-colors text-xs sm:text-sm">
                    Forgot Password?
                  </Link>
                </div>

                <button
                  type="submit"
                  disabled={loading || googleLoading || cooldown > 0}
                  className="w-full bg-gradient-to-r from-yellow-400 to-amber-500 hover:from-yellow-300 hover:to-amber-400 text-black font-semibold py-2.5 sm:py-3 rounded-lg sm:rounded-xl transition-all shadow-lg shadow-yellow-500/30 hover:shadow-yellow-500/50 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed text-sm sm:text-base animate-fadeInUp group"
                  style={{ animationDelay: "0.4s" }}
                >
                  {loading ? (
                    <div className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : cooldown > 0 ? (
                    <>Try again in {cooldown}s</>
                  ) : (
                    <>
                      Sign In
                      <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 group-hover:translate-x-1 transition-transform" />
                    </>
                  )}
                </button>
              </form>

              <div className="mt-4 sm:mt-6 text-center animate-fadeInUp" style={{ animationDelay: "0.5s" }}>
                <p className="text-xs sm:text-sm text-gray-400">
                  Don&apos;t have an account?{" "}
                  <Link href="/auth/signup" className="text-yellow-400 hover:text-yellow-300 font-medium transition-colors">
                    Request Access
                  </Link>
                </p>
              </div>

              <div className="mt-5 sm:mt-6 md:mt-8 animate-fadeInUp" style={{ animationDelay: "0.6s" }}>
                <div className="relative mb-4 sm:mb-6">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-yellow-500/20" />
                  </div>
                  <div className="relative flex justify-center text-xs sm:text-sm">
                    <span className="px-3 sm:px-4 bg-slate-900 text-gray-500">Or continue with</span>
                  </div>
                </div>

                <button
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading || loading || cooldown > 0}
                  className="w-full bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2.5 sm:py-3 rounded-lg sm:rounded-xl transition-all shadow-md flex items-center justify-center gap-2 sm:gap-3 disabled:opacity-50 disabled:cursor-not-allowed border border-yellow-500/20 hover:border-yellow-400/50 text-sm sm:text-base hover:shadow-lg hover:shadow-yellow-500/10"
                >
                  {googleLoading ? (
                    <div className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <svg className="w-4 h-4 sm:w-5 sm:h-5" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                      </svg>
                      <span>Sign in with Google</span>
                    </>
                  )}
                </button>
              </div>

              <div className="mt-4 sm:mt-6 pt-4 sm:pt-6 border-t border-yellow-500/20 animate-fadeInUp" style={{ animationDelay: "0.7s" }}>
                <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs text-gray-500">
                  <UserCheck className="w-3 h-3 sm:w-4 sm:h-4 text-yellow-400" />
                  <span className="leading-tight">Drivers: use credentials issued by your administrator.</span>
                </div>
              </div>

              <div className="mt-4 sm:mt-5 flex items-center justify-center gap-2 sm:gap-3 text-[10px] sm:text-xs text-gray-600 animate-fadeInUp" style={{ animationDelay: "0.8s" }}>
                <span className="flex items-center gap-0.5 sm:gap-1"><Shield className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-yellow-400/50" /> Encrypted session</span>
                <span className="w-0.5 h-0.5 bg-yellow-500/30 rounded-full" />
                <span className="flex items-center gap-0.5 sm:gap-1"><Clock className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-yellow-400/50" /> 24/7 Monitoring</span>
                <span className="hidden xs:inline-flex items-center gap-0.5 sm:gap-1"><Smartphone className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-yellow-400/50" /> Mobile Ready</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LoginFallback() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center">
      <div className="text-center">
        <div className="w-10 h-10 sm:w-12 sm:h-12 border-4 border-yellow-400/20 border-t-yellow-400 rounded-full animate-spin mx-auto mb-3" />
        <p className="text-gray-400 text-sm">Loading…</p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center p-3 sm:p-4 font-sans overflow-x-hidden">
      {/* Animated background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        {/* Moving road lines */}
        <div className="absolute top-0 left-0 w-full h-full opacity-5 sm:opacity-10">
          <div className="relative w-full h-full">
            {[...Array(10)].map((_, i) => (
              <div
                key={i}
                className="absolute w-full h-0.5 bg-yellow-400 hidden sm:block"
                style={{
                  top: `${i * 10}%`,
                  transform: `translateX(${i % 2 === 0 ? "-50%" : "0"})`,
                  animation: `moveRoad ${15 + i}s linear infinite`,
                  opacity: 0.3,
                }}
              />
            ))}
          </div>
        </div>

        {/* City skyline */}
        <div className="absolute bottom-0 left-0 w-full h-20 sm:h-32 bg-gradient-to-t from-yellow-500/5 to-transparent">
          <div className="flex justify-around items-end h-full">
            {buildingHeights.slice(0, 8).map((height, i) => (
              <div
                key={i}
                className="w-8 sm:w-12 md:w-16 bg-yellow-500/10 hidden sm:block"
                style={{
                  height: `${height * 0.6}px`,
                  transform: "skewX(-10deg)",
                  animation: `buildingGlow ${4 + i}s ease-in-out infinite`,
                  animationDelay: `${i * 0.3}s`,
                }}
              />
            ))}
          </div>
        </div>

        {/* Moving car silhouettes */}
        <div className="absolute bottom-20 left-0 w-full opacity-10">
          <div className="relative w-full h-16">
            <div
              className="absolute"
              style={{ animation: "moveCar 20s linear infinite" }}
            >
              <Car className="w-10 h-10 text-yellow-400" />
            </div>
            <div
              className="absolute"
              style={{ animation: "moveCar 25s linear infinite reverse", top: "-30px" }}
            >
              <Car className="w-8 h-8 text-yellow-400" />
            </div>
          </div>
        </div>

        {/* Ambient glow orbs */}
        <div className="absolute -top-40 -right-40 w-64 h-64 sm:w-96 sm:h-96 bg-yellow-500/10 rounded-full blur-3xl animate-pulse" />
        <div
          className="absolute -bottom-40 -left-40 w-64 h-64 sm:w-96 sm:h-96 bg-amber-500/10 rounded-full blur-3xl animate-pulse"
          style={{ animationDelay: "2s" }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-yellow-500/5 rounded-full blur-3xl animate-pulse"
          style={{ animationDelay: "1s" }}
        />
      </div>

      <Suspense fallback={<LoginFallback />}>
        <LoginForm />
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

        @media (max-width: 480px) {
          .xs\\:inline-flex { display: inline-flex; }
        }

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