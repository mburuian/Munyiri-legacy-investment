// src/app/dashboards/drivers/earnings/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Wallet, TrendingUp, Route, Receipt, Loader2, AlertTriangle,
  CheckCircle, Clock, Gauge, Filter,
} from "lucide-react";
import DriverShell from "../..//components/driver/DriverShell";

interface EarningsResponse {
  driver: { fullName: string; driverCode: string };
  range: { from: string; to: string };
  totals: {
    rangeEarnings: number;
    rangeApproved: number;
    rangePaid: number;
    rangePending: number;
    rangeDistanceKm: number;
    rangeTripsCompleted: number;
    rangeEarningsPerKm: number | null;
    outstandingLifetime: number;
  };
  earnings: Array<{
    id: string;
    net_amount: number;
    earning_method: string;
    status: string;
    created_at: string;
    trips: { departure_location: string | null; destination: string | null; distance_km: number } | { departure_location: string | null; destination: string | null; distance_km: number }[] | null;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    payment_date: string;
    payment_method: string;
    reference: string | null;
    status: string;
    notes: string | null;
  }>;
  trips: Array<{ id: string; trip_date: string; distance_km: number; status: string; trip_reference: string }>;
}

const fmtKES = (n: number | null | undefined) =>
  `KES ${Number(n ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;

const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";

type RangeKey = "today" | "week" | "month" | "year";

function getRange(key: RangeKey): { from: string; to: string } {
  const today = new Date();
  const toISO = (d: Date) => d.toISOString().split("T")[0];
  if (key === "today") return { from: toISO(today), to: toISO(today) };
  if (key === "week") {
    const f = new Date(today); f.setDate(today.getDate() - 7);
    return { from: toISO(f), to: toISO(today) };
  }
  if (key === "month") {
    const f = new Date(today); f.setDate(1);
    return { from: toISO(f), to: toISO(today) };
  }
  const f = new Date(today); f.setMonth(0); f.setDate(1);
  return { from: toISO(f), to: toISO(today) };
}

export default function DriverEarningsPage() {
  const [data, setData] = useState<EarningsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rangeKey, setRangeKey] = useState<RangeKey>("month");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = getRange(rangeKey);
      const res = await fetch(`/api/driver/earnings?from=${from}&to=${to}`, { credentials: "include" });
      if (res.status === 401) { window.location.href = "/auth/login"; return; }
      if (!res.ok) throw new Error(`Failed to load (${res.status})`);
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load earnings");
    } finally {
      setLoading(false);
    }
  }, [rangeKey]);

  useEffect(() => { load(); }, [load]);

  return (
    <DriverShell
      pageTitle="Earnings"
      pageSubtitle={data ? `${data.driver.driverCode} · ${fmtDate(data.range.from)} – ${fmtDate(data.range.to)}` : "Loading…"}
    >
      {error && (
        <div className="mb-4 flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm flex-1">{error}</p>
          <button onClick={() => setError(null)} className="text-rose-500">✕</button>
        </div>
      )}

      {/* Range filter */}
      <div className="mb-5 flex flex-wrap gap-2 items-center">
        <Filter className="w-4 h-4 text-slate-400" />
        {(["today", "week", "month", "year"] as RangeKey[]).map((k) => (
          <button
            key={k}
            onClick={() => setRangeKey(k)}
            className={`px-3 py-1.5 text-sm rounded-md border transition ${
              rangeKey === k
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {k.charAt(0).toUpperCase() + k.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
        </div>
      ) : data ? (
        <div className="space-y-5">
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi label="Total earnings" value={fmtKES(data.totals.rangeEarnings)} icon={Wallet} tone="accent" />
            <Kpi label="Paid" value={fmtKES(data.totals.rangePaid)} icon={CheckCircle} tone="success" />
            <Kpi label="Pending" value={fmtKES(data.totals.rangePending)} icon={Clock} tone="warning" />
            <Kpi label="Outstanding" value={fmtKES(data.totals.outstandingLifetime)} icon={TrendingUp} tone={data.totals.outstandingLifetime > 0 ? "warning" : "neutral"} />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi label="Distance" value={`${data.totals.rangeDistanceKm.toLocaleString()} km`} icon={Route} tone="neutral" />
            <Kpi label="Trips" value={String(data.totals.rangeTripsCompleted)} icon={Gauge} tone="neutral" />
            <Kpi label="Avg per trip" value={data.totals.rangeTripsCompleted > 0 ? fmtKES(data.totals.rangeEarnings / data.totals.rangeTripsCompleted) : "—"} icon={Receipt} tone="neutral" />
            <Kpi label="Per km" value={data.totals.rangeEarningsPerKm != null ? fmtKES(data.totals.rangeEarningsPerKm) : "—"} icon={TrendingUp} tone="neutral" />
          </div>

          {/* Earnings list */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Earnings ({data.earnings.length})</h3>
            </div>
            {data.earnings.length === 0 ? (
              <div className="text-center py-10">
                <Wallet className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">No earnings in this period</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.earnings.map((e) => {
                  const trip = Array.isArray(e.trips) ? e.trips[0] : e.trips;
                  return (
                    <div key={e.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">
                          {trip ? `${trip.departure_location || "—"} → ${trip.destination || "—"}` : "Manual earning"}
                        </p>
                        <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-1">
                          <span>{fmtDate(e.created_at)}</span>
                          {trip && <span>{trip.distance_km} km</span>}
                          <StatusPill status={e.status} />
                        </div>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 flex-shrink-0">{fmtKES(e.net_amount)}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Payments */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Payments ({data.payments.length})</h3>
            </div>
            {data.payments.length === 0 ? (
              <div className="text-center py-10">
                <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-500">No payments in this period</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.payments.map((p) => (
                  <div key={p.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{fmtKES(p.amount)}</p>
                      <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-1">
                        <span>{fmtDate(p.payment_date)}</span>
                        <span className="capitalize">{p.payment_method}</span>
                        {p.reference && <span className="font-mono">{p.reference}</span>}
                        <StatusPill status={p.status} />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </DriverShell>
  );
}

const toneMap = {
  success: "bg-emerald-50 text-emerald-600",
  warning: "bg-amber-50 text-amber-600",
  accent: "bg-blue-50 text-blue-600",
  neutral: "bg-slate-100 text-slate-600",
};

function Kpi({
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

function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    estimated: "bg-blue-50 text-blue-700 border-blue-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
    cancelled: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${map[s] || "bg-slate-100 text-slate-600"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}