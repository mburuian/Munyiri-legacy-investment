// src/app/dashboards/drivers/page.tsx
"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Route, Fuel, Receipt, Wallet, Car, Clock, MapPin, Loader2,
  PlusCircle, ArrowRight, TrendingUp, AlertTriangle, Play, Square,
  ChevronRight, Calendar, Gauge, ShieldAlert, CheckCircle2, X,
  Navigation, Banknote,
} from "lucide-react";
import DriverShell from "../components/driver/DriverShell";

/* ----------------------------- Types ----------------------------- */
interface DashboardData {
  driver: {
    fullName: string;
    driverCode: string;
    phone: string | null;
    licenseNumber: string;
    licenseExpiry: string | null;
  };
  activeSession: {
    id: string;
    session_date: string;
    start_time: string;
    vehicle_id: string;
    starting_odometer: number;
  } | null;
  vehicle: {
    id: string;
    registration_number: string;
    make: string;
    model: string;
    year: number | null;
    current_odometer: number;
    status: string;
    insurance_expiry: string | null;
    inspection_expiry: string | null;
  } | null;
  today: { tripCount: number; distanceKm: number; revenue: number; expenses: number };
  earnings: { total: number; approved: number; paid: number; outstanding: number };
  recentTrips: Array<{
    id: string;
    trip_date: string;
    departure_location: string | null;
    destination: string | null;
    distance_km: number;
    status: string;
  }>;
  recentExpenses: Array<{
    id: string;
    amount: number;
    description: string | null;
    expense_date: string;
    status: string;
  }>;
}

/* --------------------------- Utilities --------------------------- */
const fmtKES = (n: number) => `KES ${n.toLocaleString("en-KE")}`;
const fmtKESShort = (n: number) => {
  if (Math.abs(n) >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `KES ${(n / 1_000).toFixed(1)}K`;
  return fmtKES(n);
};
const fmtTime = (d: string | Date) =>
  new Date(d).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" });
const fmtDateShort = (d: string) =>
  new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short" });

function daysUntil(date: string | null): number | null {
  if (!date) return null;
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000);
}

/* ----------------------------- Page ------------------------------ */
export default function DriverDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sessionElapsed, setSessionElapsed] = useState<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/driver/dashboard", { credentials: "include" });
      if (!res.ok) throw new Error(`Failed to load dashboard (${res.status})`);
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* Live session timer */
  useEffect(() => {
    if (!data?.activeSession) { setSessionElapsed(""); return; }
    const start = new Date(data.activeSession.start_time).getTime();
    const tick = () => {
      const ms = Date.now() - start;
      const h = Math.floor(ms / 3_600_000);
      const m = Math.floor((ms % 3_600_000) / 60_000);
      const s = Math.floor((ms % 60_000) / 1000);
      setSessionElapsed(
        `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      );
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [data?.activeSession]);

  /* Derived */
  const driverName = data?.driver.fullName?.split(" ")[0] ?? "Driver";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const licenceDays = daysUntil(data?.driver.licenseExpiry ?? null);
  const insuranceDays = daysUntil(data?.vehicle?.insurance_expiry ?? null);
  const inspectionDays = daysUntil(data?.vehicle?.inspection_expiry ?? null);

  const alerts = useMemo(() => {
    const list: { tone: "danger" | "warning"; title: string; message: string }[] = [];
    if (licenceDays !== null && licenceDays <= 30) {
      list.push({
        tone: licenceDays < 0 ? "danger" : "warning",
        title: licenceDays < 0 ? "Licence expired" : "Licence expiring soon",
        message:
          licenceDays < 0
            ? `Your licence expired ${Math.abs(licenceDays)} days ago. Contact your administrator immediately.`
            : `Your licence expires in ${licenceDays} day${licenceDays === 1 ? "" : "s"}. Contact your administrator.`,
      });
    }
    if (insuranceDays !== null && insuranceDays <= 30) {
      list.push({
        tone: insuranceDays < 0 ? "danger" : "warning",
        title: insuranceDays < 0 ? "Insurance expired" : "Insurance expiring soon",
        message:
          insuranceDays < 0
            ? `Vehicle insurance expired ${Math.abs(insuranceDays)} days ago.`
            : `Vehicle insurance expires in ${insuranceDays} day${insuranceDays === 1 ? "" : "s"}.`,
      });
    }
    if (inspectionDays !== null && inspectionDays <= 30) {
      list.push({
        tone: inspectionDays < 0 ? "danger" : "warning",
        title: inspectionDays < 0 ? "Inspection expired" : "Inspection expiring soon",
        message:
          inspectionDays < 0
            ? `Vehicle inspection expired ${Math.abs(inspectionDays)} days ago.`
            : `Vehicle inspection expires in ${inspectionDays} day${inspectionDays === 1 ? "" : "s"}.`,
      });
    }
    return list;
  }, [licenceDays, insuranceDays, inspectionDays]);

  return (
    <DriverShell
      pageTitle={`${greeting}, ${driverName}`}
      pageSubtitle={new Date().toLocaleDateString("en-KE", {
        weekday: "long", day: "numeric", month: "long",
      })}
      pageActions={
        <Link
          href="/dashboards/drivers/trips"
          className="hidden sm:inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 text-sm font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        >
          <PlusCircle className="w-4 h-4" /> Record trip
        </Link>
      }
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
          <p className="text-sm text-slate-500">Loading your dashboard…</p>
        </div>
      ) : error ? (
        <div className="p-5 bg-rose-50 border border-rose-200 rounded-xl text-rose-700">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-medium">Something went wrong</p>
              <p className="text-xs mt-1">{error}</p>
              <button
                onClick={load}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-rose-200 rounded-lg hover:bg-rose-50"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      ) : data ? (
        <div className="space-y-4 md:space-y-5 pb-24 md:pb-6">
          {/* ---------- Alerts (license / insurance / inspection) ---------- */}
          {alerts.length > 0 && (
            <div className="space-y-2">
              {alerts.map((a, i) => (
                <AlertBanner key={i} {...a} />
              ))}
            </div>
          )}

          {/* ---------- HERO: Session card ---------- */}
          <SessionHero
            activeSession={data.activeSession}
            vehicle={data.vehicle}
            elapsed={sessionElapsed}
          />

          {/* ---------- Today's KPIs ---------- */}
          <div>
            <SectionLabel>Today</SectionLabel>
            <div className="grid grid-cols-2 gap-2.5 md:gap-3">
              <KpiTile
                label="Revenue"
                value={fmtKESShort(data.today.revenue)}
                icon={Wallet}
                tone="success"
                href="/dashboards/drivers/earnings"
              />
              <KpiTile
                label="Trips"
                value={String(data.today.tripCount)}
                icon={Route}
                tone="accent"
                href="/dashboards/drivers/trips"
              />
              <KpiTile
                label="Distance"
                value={`${data.today.distanceKm} km`}
                icon={Navigation}
                tone="neutral"
                href="/dashboards/drivers/trips"
              />
              <KpiTile
                label="Expenses"
                value={fmtKESShort(data.today.expenses)}
                icon={Receipt}
                tone="warning"
                href="/dashboards/drivers/expenses"
              />
            </div>
          </div>

          {/* ---------- Vehicle + earnings ---------- */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <VehicleCard vehicle={data.vehicle} activeSession={data.activeSession} />
            <EarningsCard earnings={data.earnings} />
          </div>

          {/* ---------- Recent activity ---------- */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <ListCard
              title="Recent trips"
              icon={Route}
              empty="No trips yet"
              emptyHint="Record your first trip to get started"
              items={data.recentTrips.slice(0, 5).map((t) => ({
                id: t.id,
                primary: `${t.departure_location || "—"} → ${t.destination || "—"}`,
                secondary: `${fmtDateShort(t.trip_date)} · ${t.distance_km} km`,
                badge: t.status,
              }))}
              viewAllHref="/dashboards/drivers/trips"
              ctaLabel="Record a trip"
              ctaHref="/dashboards/drivers/trips"
              ctaIcon={PlusCircle}
            />
            <ListCard
              title="Recent expenses"
              icon={Receipt}
              empty="No expenses yet"
              emptyHint="Log fuel or other expenses"
              items={data.recentExpenses.slice(0, 5).map((e) => ({
                id: e.id,
                primary: e.description || "Expense",
                secondary: fmtDateShort(e.expense_date),
                trailing: fmtKES(Number(e.amount)),
                badge: e.status,
              }))}
              viewAllHref="/dashboards/drivers/expenses"
              ctaLabel="Log expense"
              ctaHref="/dashboards/drivers/expenses"
              ctaIcon={Fuel}
            />
          </div>
        </div>
      ) : null}

      {/* ---------- Mobile bottom action bar ---------- */}
      {data && (
        <div className="fixed bottom-0 left-0 right-0 md:hidden z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="flex gap-2">
            <Link
              href="/dashboards/drivers/trips"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-3 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 min-h-[48px] transition-colors"
            >
              <PlusCircle className="w-4 h-4" /> Record trip
            </Link>
            <Link
              href="/dashboards/drivers/expenses"
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-3 text-sm font-medium border border-slate-200 bg-white rounded-lg hover:bg-slate-50 min-h-[48px] transition-colors"
            >
              <Receipt className="w-4 h-4" /> Log expense
            </Link>
          </div>
        </div>
      )}
    </DriverShell>
  );
}

/* -------------------------- Sub-components -------------------------- */

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 px-0.5">
      {children}
    </h2>
  );
}

function AlertBanner({ tone, title, message }: { tone: "danger" | "warning"; title: string; message: string }) {
  const isDanger = tone === "danger";
  return (
    <div
      className={`flex items-start gap-3 p-3.5 rounded-xl border ${
        isDanger
          ? "bg-rose-50 border-rose-200 text-rose-900"
          : "bg-amber-50 border-amber-200 text-amber-900"
      }`}
    >
      <AlertTriangle className={`w-5 h-5 flex-shrink-0 mt-0.5 ${isDanger ? "text-rose-600" : "text-amber-600"}`} />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className={`text-xs mt-0.5 ${isDanger ? "text-rose-700" : "text-amber-700"}`}>{message}</p>
      </div>
    </div>
  );
}

function SessionHero({
  activeSession, vehicle, elapsed,
}: {
  activeSession: DashboardData["activeSession"];
  vehicle: DashboardData["vehicle"];
  elapsed: string;
}) {
  const isActive = !!activeSession;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl p-5 text-white shadow-lg ${
        isActive
          ? "bg-gradient-to-br from-emerald-600 to-emerald-700"
          : "bg-gradient-to-br from-slate-800 to-slate-900"
      }`}
    >
      {/* Background glow */}
      <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-white/10 blur-2xl" />

      <div className="relative">
        {/* Header row */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-white/15 backdrop-blur flex items-center justify-center">
              {isActive ? <Clock className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </div>
            <div>
              <p className="text-xs font-medium text-white/70">Work session</p>
              <p className="text-sm font-semibold">
                {isActive ? "Active now" : "Not started"}
              </p>
            </div>
          </div>
          {isActive && (
            <span className="inline-flex items-center gap-1.5 px-2 py-1 bg-white/20 backdrop-blur rounded-full text-[10px] font-semibold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
              Live
            </span>
          )}
        </div>

        {/* Session timer or CTA */}
        {isActive ? (
          <>
            <p className="text-4xl font-bold tabular-nums tracking-tight mb-1">{elapsed}</p>
            <p className="text-xs text-white/70 mb-4">
              Started {fmtTime(activeSession!.start_time)}
              {vehicle && ` · ${vehicle.registration_number}`}
            </p>
            <div className="flex gap-2">
              <Link
                href="/dashboards/drivers/trips"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-white text-slate-900 text-sm font-semibold rounded-lg hover:bg-slate-50 min-h-[48px] transition-colors"
              >
                <PlusCircle className="w-4 h-4" /> Record trip
              </Link>
              <Link
                href="/dashboards/drivers/vehicle"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 bg-rose-500 text-white text-sm font-medium rounded-lg hover:bg-rose-600 min-h-[48px] transition-colors"
              >
                <Square className="w-4 h-4" /> End
              </Link>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-white/80 mb-4 leading-relaxed">
              {vehicle
                ? `Start a session to record trips on ${vehicle.registration_number}`
                : "Start a session to begin recording trips"}
            </p>
            <Link
              href="/dashboards/drivers/vehicle"
              className="inline-flex w-full items-center justify-center gap-2 px-4 py-3.5 bg-emerald-500 text-white text-sm font-semibold rounded-lg hover:bg-emerald-400 min-h-[52px] transition-colors shadow-lg"
            >
              <Play className="w-4 h-4" /> Start session
              <ArrowRight className="w-4 h-4 ml-1" />
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

function KpiTile({
  label, value, icon: Icon, tone, href,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "success" | "accent" | "warning" | "neutral";
  href: string;
}) {
  const toneMap = {
    success: "bg-emerald-50 text-emerald-600",
    accent: "bg-blue-50 text-blue-600",
    warning: "bg-amber-50 text-amber-600",
    neutral: "bg-slate-100 text-slate-600",
  };
  return (
    <Link
      href={href}
      className="group bg-white border border-slate-200 rounded-xl p-3.5 md:p-4 hover:border-slate-300 hover:shadow-sm active:bg-slate-50 transition-all"
    >
      <div className="flex items-start justify-between mb-2">
        <span className="text-xs text-slate-500 font-medium">{label}</span>
        <div className={`p-1.5 rounded-md ${toneMap[tone]}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <p className="text-xl md:text-2xl font-bold text-slate-900 tabular-nums leading-tight">{value}</p>
      <ChevronRight className="w-3.5 h-3.5 text-slate-300 mt-1 group-hover:text-slate-500 transition-colors" />
    </Link>
  );
}

function VehicleCard({
  vehicle, activeSession,
}: { vehicle: DashboardData["vehicle"]; activeSession: DashboardData["activeSession"] }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 md:p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Car className="w-4 h-4 text-slate-500" /> Assigned vehicle
        </h2>
        {activeSession && (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
            <CheckCircle2 className="w-2.5 h-2.5" /> In use
          </span>
        )}
      </div>

      {vehicle ? (
        <>
          <div className="mb-3">
            <p className="text-2xl font-bold text-slate-900 font-mono tracking-tight">
              {vehicle.registration_number}
            </p>
            <p className="text-sm text-slate-600 mt-0.5">
              {vehicle.make} {vehicle.model}
              {vehicle.year ? ` · ${vehicle.year}` : ""}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-2 text-xs">
              <Gauge className="w-3.5 h-3.5 text-slate-400" />
              <div>
                <p className="text-slate-500 text-[10px] uppercase tracking-wider">Odometer</p>
                <p className="text-slate-900 font-semibold tabular-nums">
                  {vehicle.current_odometer.toLocaleString()} km
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
              <div>
                <p className="text-slate-500 text-[10px] uppercase tracking-wider">Status</p>
                <p className="text-slate-900 font-semibold capitalize">
                  {vehicle.status.replace(/_/g, " ")}
                </p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="text-center py-6">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
            <Car className="w-5 h-5 text-slate-400" />
          </div>
          <p className="text-sm text-slate-600 font-medium">No vehicle assigned</p>
          <p className="text-xs text-slate-500 mt-1">Your administrator will assign one</p>
        </div>
      )}
    </div>
  );
}

function EarningsCard({ earnings }: { earnings: DashboardData["earnings"] }) {
  const hasOutstanding = earnings.outstanding > 0;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 md:p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Wallet className="w-4 h-4 text-slate-500" /> Earnings
        </h2>
        <Link
          href="/dashboards/drivers/earnings"
          className="text-xs font-medium text-blue-600 hover:underline flex items-center gap-0.5"
        >
          Details <ChevronRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Total — hero number */}
      <div className="mb-4 pb-4 border-b border-slate-100">
        <p className="text-xs text-slate-500 font-medium">Total earned</p>
        <p className="text-2xl md:text-3xl font-bold text-slate-900 tabular-nums mt-0.5">
          {fmtKES(earnings.total)}
        </p>
      </div>

      <div className="space-y-2.5">
        <EarningRow label="Approved" value={fmtKES(earnings.approved)} tone="emerald" />
        <EarningRow label="Paid out" value={fmtKES(earnings.paid)} tone="emerald" />
        <EarningRow
          label="Outstanding"
          value={fmtKES(earnings.outstanding)}
          tone={hasOutstanding ? "amber" : "neutral"}
          emphasized={hasOutstanding}
        />
      </div>
    </div>
  );
}

function EarningRow({
  label, value, tone, emphasized,
}: {
  label: string;
  value: string;
  tone: "emerald" | "amber" | "neutral";
  emphasized?: boolean;
}) {
  const dot = { emerald: "bg-emerald-500", amber: "bg-amber-500", neutral: "bg-slate-300" }[tone];
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="flex items-center gap-2 text-slate-600">
        <span className={`w-1.5 h-1.5 rounded-full ${dot}`} />
        {label}
      </span>
      <span className={`tabular-nums ${emphasized ? "font-bold text-amber-700" : "font-medium text-slate-900"}`}>
        {value}
      </span>
    </div>
  );
}

function ListCard({
  title, icon: Icon, items, empty, emptyHint, viewAllHref, ctaLabel, ctaHref, ctaIcon: CtaIcon,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: Array<{ id: string; primary: string; secondary?: string; trailing?: string; badge?: string }>;
  empty: string;
  emptyHint?: string;
  viewAllHref: string;
  ctaLabel: string;
  ctaHref: string;
  ctaIcon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 md:px-5 pt-4 md:pt-5 pb-3">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Icon className="w-4 h-4 text-slate-500" /> {title}
        </h2>
        {items.length > 0 && (
          <Link href={viewAllHref} className="text-xs font-medium text-blue-600 hover:underline flex items-center gap-0.5">
            View all <ChevronRight className="w-3 h-3" />
          </Link>
        )}
      </div>

      {items.length === 0 ? (
        <div className="px-4 md:px-5 pb-5">
          <div className="text-center py-4 bg-slate-50 rounded-lg">
            <p className="text-sm text-slate-600 font-medium">{empty}</p>
            {emptyHint && <p className="text-xs text-slate-500 mt-0.5">{emptyHint}</p>}
          </div>
          <Link
            href={ctaHref}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[44px] transition-colors"
          >
            <CtaIcon className="w-4 h-4" /> {ctaLabel}
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((it) => (
            <div key={it.id} className="px-4 md:px-5 py-3 flex items-start justify-between gap-3 hover:bg-slate-50/50 transition-colors">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-900 font-medium truncate">{it.primary}</p>
                {it.secondary && <p className="text-xs text-slate-500 mt-0.5">{it.secondary}</p>}
              </div>
              <div className="flex-shrink-0 text-right">
                {it.trailing && (
                  <p className="text-sm font-semibold text-slate-900 tabular-nums">{it.trailing}</p>
                )}
                {it.badge && <StatusChip status={it.badge} />}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const s = status.toLowerCase();
  const map: Record<string, string> = {
    completed: "bg-emerald-50 text-emerald-700",
    approved: "bg-emerald-50 text-emerald-700",
    paid: "bg-emerald-50 text-emerald-700",
    pending: "bg-amber-50 text-amber-700",
    recorded: "bg-blue-50 text-blue-700",
    rejected: "bg-rose-50 text-rose-700",
    cancelled: "bg-slate-100 text-slate-600",
  };
  return (
    <span className={`inline-block mt-1 px-1.5 py-0.5 text-[10px] font-medium rounded capitalize ${map[s] || "bg-slate-100 text-slate-600"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}