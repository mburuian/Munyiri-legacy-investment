// src/app/dashboards/drivers/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Route, Fuel, Receipt, Wallet, Car, Clock, MapPin, Loader2,
  PlusCircle, ArrowRight, TrendingUp, AlertTriangle,
} from "lucide-react";
import DriverShell from "../components/driver/DriverShell";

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

const fmtKES = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

export default function DriverDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const driverName = data?.driver.fullName?.split(" ")[0] ?? "Driver";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <DriverShell
      pageTitle={`${greeting}, ${driverName}`}
      pageSubtitle={`${new Date().toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long" })}`}
      pageActions={
        <Link
          href="/dashboards/drivers/trips"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
        >
          <PlusCircle className="w-4 h-4" /> Record trip
        </Link>
      }
    >
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
        </div>
      ) : error ? (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-sm">
          {error}
          <button onClick={load} className="ml-3 underline">Retry</button>
        </div>
      ) : data ? (
        <div className="space-y-5">
          {/* Today's KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card label="Today's revenue" value={fmtKES(data.today.revenue)} icon={Wallet} tone="success" />
            <Card label="Today's trips" value={String(data.today.tripCount)} icon={Route} tone="accent" />
            <Card label="Distance today" value={`${data.today.distanceKm} km`} icon={TrendingUp} tone="neutral" />
            <Card label="Today's expenses" value={fmtKES(data.today.expenses)} icon={Receipt} tone="warning" />
          </div>

          {/* Session status */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-500" /> Work session
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {data.activeSession
                    ? `Started at ${new Date(data.activeSession.start_time).toLocaleTimeString("en-KE")} · Vehicle ${data.vehicle?.registration_number ?? "—"}`
                    : "No active session. Start one to record trips."}
                </p>
              </div>
              <Link
                href="/dashboards/drivers/vehicle"
                className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md ${
                  data.activeSession
                    ? "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                {data.activeSession ? "End session" : "Start session"}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          {/* Vehicle + earnings grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Vehicle */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Car className="w-4 h-4 text-slate-500" /> Assigned vehicle
              </h2>
              {data.vehicle ? (
                <div className="space-y-2">
                  <p className="text-lg font-semibold text-slate-900">
                    {data.vehicle.registration_number}
                  </p>
                  <p className="text-sm text-slate-600">
                    {data.vehicle.make} {data.vehicle.model} {data.vehicle.year ? `· ${data.vehicle.year}` : ""}
                  </p>
                  <div className="flex items-center gap-4 text-xs text-slate-500 pt-2 border-t border-slate-100 mt-3">
                    <span>{data.vehicle.current_odometer.toLocaleString()} km</span>
                    <span className="capitalize">{data.vehicle.status.replace(/_/g, " ")}</span>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500">
                  No vehicle assigned. Your administrator will assign one.
                </p>
              )}
            </div>

            {/* Earnings */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-slate-500" /> Earnings
              </h2>
              <div className="space-y-2 text-sm">
                <Row label="Approved" value={fmtKES(data.earnings.approved)} />
                <Row label="Paid" value={fmtKES(data.earnings.paid)} />
                <Row
                  label="Outstanding"
                  value={fmtKES(data.earnings.outstanding)}
                  highlight={data.earnings.outstanding > 0}
                />
              </div>
            </div>
          </div>

          {/* Recent trips + expenses */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <ListCard
              title="Recent trips"
              icon={Route}
              empty="No trips yet"
              emptyHint="Record your first trip to get started"
              items={data.recentTrips.slice(0, 5).map((t) => ({
                id: t.id,
                primary: `${t.departure_location || "—"} → ${t.destination || "—"}`,
                secondary: `${t.trip_date} · ${t.distance_km} km`,
                badge: t.status,
              }))}
              viewAllHref="/dashboards/drivers/trips"
            />
            <ListCard
              title="Recent expenses"
              icon={Receipt}
              empty="No expenses yet"
              emptyHint="Log fuel or other expenses"
              items={data.recentExpenses.slice(0, 5).map((e) => ({
                id: e.id,
                primary: e.description || "Expense",
                secondary: e.expense_date,
                trailing: fmtKES(Number(e.amount)),
                badge: e.status,
              }))}
              viewAllHref="/dashboards/drivers/expenses"
            />
          </div>

          {/* License expiry warning */}
          {data.driver.licenseExpiry && new Date(data.driver.licenseExpiry) < new Date(Date.now() + 30 * 86400000) && (
            <div className="flex items-start gap-3 p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-amber-900">License expiring soon</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  Your license expires on {new Date(data.driver.licenseExpiry).toLocaleDateString("en-KE")}. Contact your administrator.
                </p>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </DriverShell>
  );
}

/* ---------- Helpers ---------- */

const toneMap = {
  success: "bg-emerald-50 text-emerald-600",
  accent: "bg-blue-50 text-blue-600",
  warning: "bg-amber-50 text-amber-600",
  neutral: "bg-slate-100 text-slate-600",
};

function Card({
  label, value, icon: Icon, tone,
}: { label: string; value: string; icon: React.ElementType; tone: keyof typeof toneMap }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex items-start justify-between mb-2">
        <span className="text-xs text-slate-500">{label}</span>
        <div className={`p-1.5 rounded ${toneMap[tone]}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <p className="text-lg font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500">{label}</span>
      <span className={highlight ? "text-amber-600 font-medium" : "text-slate-900 font-medium"}>
        {value}
      </span>
    </div>
  );
}

function ListCard({
  title, icon: Icon, items, empty, emptyHint, viewAllHref,
}: {
  title: string;
  icon: React.ElementType;
  items: Array<{ id: string; primary: string; secondary?: string; trailing?: string; badge?: string }>;
  empty: string;
  emptyHint?: string;
  viewAllHref: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Icon className="w-4 h-4 text-slate-500" /> {title}
        </h2>
        <Link href={viewAllHref} className="text-xs text-blue-600 hover:underline">
          View all
        </Link>
      </div>
      {items.length === 0 ? (
        <div className="text-center py-6">
          <p className="text-sm text-slate-500">{empty}</p>
          {emptyHint && <p className="text-xs text-slate-400 mt-1">{emptyHint}</p>}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((it) => (
            <div key={it.id} className="py-2.5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-slate-900 truncate">{it.primary}</p>
                {it.secondary && <p className="text-xs text-slate-500">{it.secondary}</p>}
              </div>
              <div className="flex-shrink-0 text-right">
                {it.trailing && <p className="text-sm font-medium text-slate-900">{it.trailing}</p>}
                {it.badge && (
                  <span className="inline-block mt-1 text-[10px] uppercase tracking-wider text-slate-500">
                    {it.badge.replace(/_/g, " ")}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}