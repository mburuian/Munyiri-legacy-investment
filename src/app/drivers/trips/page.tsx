// src/app/dashboards/drivers/trips/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  Route, PlusCircle, Clock, MapPin, Loader2, Play, Square, Gauge,
  AlertTriangle, Calendar, Filter, ChevronLeft, ChevronRight,
  Eye, Receipt, X, Wallet, Map,
} from "lucide-react";
import DriverShell from "../../components/driver/DriverShell";

const TripMap = dynamic(() => import("../../components/driver/TripMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-64 bg-slate-100 rounded-lg flex items-center justify-center">
      <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
    </div>
  ),
});

/* ---------- Constants ---------- */
const RATE_PER_KM = 65;

/* ---------- Types ---------- */
interface WorkSession {
  id: string;
  session_date: string;
  start_time: string;
  end_time: string | null;
  starting_odometer: number;
  ending_odometer: number | null;
  total_km: number;
  trip_count: number;
  status: "open" | "closed";
}

interface Trip {
  id: string;
  trip_reference: string | null;
  trip_date: string;
  departure_location: string | null;
  destination: string | null;
  start_odometer: number;
  end_odometer: number;
  distance_km: number;
  status: string;
  review_status: string;
  trip_purpose: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  vehicles?: { registration_number: string; make: string; model: string };
}

interface Summary {
  today: { tripCount: number; distanceKm: number };
  month: { tripCount: number; distanceKm: number; earningsTotal: number };
  pendingApprovalCount: number;
  activeSession: WorkSession | null;
  earningConfig: { earning_method: string | null; per_trip_rate: number | null; per_km_rate: number | null } | null;
}

interface MapData {
  origin: { address: string; lat: number; lng: number };
  destination: { address: string; lat: number; lng: number };
  route: {
    distanceKm: number;
    durationMinutes: number;
    geometry: Array<[number, number]>;
  } | null;
}

const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtTime = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit" }) : "—";
const fmtKES = (n: number | null | undefined) =>
  `KES ${Number(n ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

const PAGE_SIZE = 15;

export default function DriverTripsPage() {
  const [session, setSession] = useState<WorkSession | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [dateRange, setDateRange] = useState<"today" | "week" | "month" | "all">("all");
  const [showTripForm, setShowTripForm] = useState(false);

  const [startingSession, setStartingSession] = useState(false);
  const [showEndSession, setShowEndSession] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sessRes = await fetch("/api/driver/work-sessions", { credentials: "include" });
      if (sessRes.status === 401) { window.location.href = "/auth/login"; return; }
      if (sessRes.ok) {
        const data = await sessRes.json();
        setSession(data.session);
      }

      const sumRes = await fetch("/api/driver/trips/summary", { credentials: "include" });
      if (sumRes.ok) {
        const data = await sumRes.json();
        setSummary(data);
        if (data.activeSession) setSession(data.activeSession);
      }

      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (statusFilter !== "all") params.set("status", statusFilter);

      const now = new Date();
      if (dateRange === "today") {
        const d = now.toISOString().split("T")[0];
        params.set("from", d); params.set("to", d);
      } else if (dateRange === "week") {
        const w = new Date(now.getTime() - 7 * 86400000);
        params.set("from", w.toISOString().split("T")[0]);
        params.set("to", now.toISOString().split("T")[0]);
      } else if (dateRange === "month") {
        const m = new Date(now.getTime() - 30 * 86400000);
        params.set("from", m.toISOString().split("T")[0]);
        params.set("to", now.toISOString().split("T")[0]);
      }

      const tripsRes = await fetch(`/api/driver/trips?${params}`, { credentials: "include" });
      if (tripsRes.ok) {
        const data = await tripsRes.json();
        setTrips(data.trips ?? []);
        setTotal(data.total ?? 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load trips");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, dateRange]);

  useEffect(() => { load(); }, [load]);

  const startSession = async () => {
    setStartingSession(true);
    try {
      const res = await fetch("/api/driver/work-sessions", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to start session");
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start session");
    } finally {
      setStartingSession(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <DriverShell
      pageTitle="Trips"
      pageSubtitle={session ? `Session active · ${session.trip_count} trips` : "Start a session to record trips"}
      pageActions={
        session ? (
          <button
            onClick={() => setShowTripForm(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
          >
            <PlusCircle className="w-4 h-4" /> Record trip
          </button>
        ) : null
      }
    >
      <div className="text-slate-900">
        {error && (
          <div className="mb-4 flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-800">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-sm flex-1">{error}</p>
            <button onClick={() => setError(null)} className="text-rose-500">✕</button>
          </div>
        )}

        {/* Summary cards */}
        {summary && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <SummaryCard label="Trips today" value={String(summary.today.tripCount)} icon={Route} tone="accent" />
            <SummaryCard label="Trips this month" value={String(summary.month.tripCount)} icon={Calendar} tone="accent" />
            <SummaryCard label="Distance this month" value={`${summary.month.distanceKm.toLocaleString()} km`} icon={Gauge} tone="neutral" />
            <SummaryCard
              label="Earnings this month"
              value={fmtKES(summary.month.earningsTotal)}
              icon={Wallet}
              tone="success"
              hint={`@ KES ${RATE_PER_KM}/km`}
            />
          </div>
        )}

        {/* Session banner */}
        {!session ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center mb-5">
            <Play className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-semibold text-slate-900 mb-1">Start your work session</h3>
            <p className="text-sm text-slate-600 mb-4">You need an open session to record trips.</p>
            <button
              onClick={startSession}
              disabled={startingSession}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-md hover:bg-emerald-700 disabled:opacity-50 text-sm font-medium"
            >
              {startingSession ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              Start session
            </button>
          </div>
        ) : (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 mb-5">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <p className="text-xs uppercase tracking-wider text-emerald-700 font-semibold mb-1">Session active</p>
                <p className="text-base font-semibold text-emerald-900">
                  Started {fmtTime(session.start_time)} · {session.trip_count} trip{session.trip_count !== 1 ? "s" : ""}
                </p>
                <p className="text-xs text-emerald-700 mt-1">
                  Starting odometer: {session.starting_odometer.toLocaleString()} km
                </p>
              </div>
              <button
                onClick={() => setShowEndSession(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 text-white rounded-md hover:bg-rose-700 text-sm font-medium"
              >
                <Square className="w-4 h-4" /> End session
              </button>
            </div>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 flex flex-wrap gap-2 items-center">
          <Filter className="w-4 h-4 text-slate-500" />
          <select
            value={dateRange}
            onChange={(e) => { setDateRange(e.target.value as typeof dateRange); setPage(1); }}
            className="px-3 py-1.5 text-sm text-slate-900 border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="px-3 py-1.5 text-sm text-slate-900 border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All statuses</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="cancelled">Cancelled</option>
          </select>
          {(dateRange !== "all" || statusFilter !== "all") && (
            <button
              onClick={() => { setDateRange("all"); setStatusFilter("all"); setPage(1); }}
              className="text-xs text-slate-600 hover:text-slate-900 ml-auto"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Trip list */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">
              {total === 0 ? "No trips" : `${total} trip${total !== 1 ? "s" : ""}`}
            </h3>
          </div>

          {loading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            </div>
          ) : trips.length === 0 ? (
            <div className="text-center py-12">
              <Route className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-600">
                {dateRange !== "all" || statusFilter !== "all"
                  ? "No trips match these filters"
                  : "No trips recorded yet"}
              </p>
              {session && (
                <button
                  onClick={() => setShowTripForm(true)}
                  className="mt-3 text-sm text-blue-600 hover:underline"
                >
                  Record your first trip
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100">
                {trips.map((t) => (
                  <TripRow key={t.id} trip={t} />
                ))}
              </div>
              {totalPages > 1 && (
                <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
                  <p className="text-xs text-slate-600">Page {page} of {totalPages}</p>
                  <div className="flex gap-1">
                    <button
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={page <= 1}
                      className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-50"
                      aria-label="Previous"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      disabled={page >= totalPages}
                      className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-50"
                      aria-label="Next"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {showTripForm && session && (
          <TripFormModal
            session={session}
            onClose={() => setShowTripForm(false)}
            onCreated={load}
          />
        )}
        {showEndSession && session && (
          <EndSessionModal
            session={session}
            onClose={() => setShowEndSession(false)}
            onEnded={load}
          />
        )}
      </div>
    </DriverShell>
  );
}

/* ---------- Trip row ---------- */
function TripRow({ trip }: { trip: Trip }) {
  const [showDetail, setShowDetail] = useState(false);

  return (
    <>
      <div className="p-4 hover:bg-slate-50 transition">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-mono text-xs text-slate-600">{trip.trip_reference || "—"}</p>
              <StatusPill status={trip.status} />
            </div>
            <div className="flex items-center gap-1.5 mt-1">
              <MapPin className="w-3.5 h-3.5 text-slate-500" />
              <p className="text-sm font-medium text-slate-900 truncate">
                {trip.departure_location || "—"} → {trip.destination || "—"}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs text-slate-600 mt-1.5">
              <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{fmtDate(trip.trip_date)}</span>
              {trip.started_at && (
                <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{fmtTime(trip.started_at)}</span>
              )}
              <span className="flex items-center gap-1"><Gauge className="w-3 h-3" />{trip.distance_km} km</span>
              <span className="flex items-center gap-1 text-emerald-700 font-medium">
                <Wallet className="w-3 h-3" />{fmtKES(trip.distance_km * RATE_PER_KM)}
              </span>
              {trip.vehicles && <span>{trip.vehicles.registration_number}</span>}
            </div>
          </div>
          <button
            onClick={() => setShowDetail(true)}
            className="p-2 hover:bg-slate-100 rounded-md shrink-0"
            aria-label="View trip"
          >
            <Eye className="w-4 h-4 text-slate-500" />
          </button>
        </div>
      </div>
      {showDetail && (
        <TripDetailModal tripId={trip.id} onClose={() => setShowDetail(false)} />
      )}
    </>
  );
}

/* ---------- Trip detail modal ---------- */
interface TripDetailData {
  trip: Trip & { notes?: string | null };
  expenses: Array<{ id: string; amount: number; description: string | null; expense_date: string; status: string; expense_categories: { name: string } | { name: string }[] | null }>;
  revenue: Array<{ id: string; amount: number; payment_status: string }>;
}

function TripDetailModal({ tripId, onClose }: { tripId: string; onClose: () => void }) {
  const [data, setData] = useState<TripDetailData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/driver/trips/${tripId}`, { credentials: "include" });
        if (res.ok) setData(await res.json());
      } finally {
        setLoading(false);
      }
    })();
  }, [tripId]);

  const totalExpenses = data?.expenses.reduce((s, e) => s + Number(e.amount), 0) ?? 0;
  const totalRevenue = data?.revenue.reduce((s, r) => s + Number(r.amount), 0) ?? 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white text-slate-900 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white px-5 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Trip details</h3>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded" aria-label="Close">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          </div>
        ) : !data ? (
          <p className="p-5 text-sm text-slate-600">Failed to load trip</p>
        ) : (
          <div className="p-5 space-y-4">
            <div>
              <p className="text-xs font-mono text-slate-600">{data.trip.trip_reference}</p>
              <p className="text-base font-semibold text-slate-900 mt-1">
                {data.trip.departure_location} → {data.trip.destination}
              </p>
              <div className="flex gap-2 mt-2">
                <StatusPill status={data.trip.status} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <InfoField label="Date" value={fmtDate(data.trip.trip_date)} />
              <InfoField label="Distance" value={`${data.trip.distance_km} km`} />
              <InfoField label="Start odo" value={`${data.trip.start_odometer.toLocaleString()} km`} />
              <InfoField label="End odo" value={`${data.trip.end_odometer.toLocaleString()} km`} />
              {data.trip.started_at && <InfoField label="Started" value={fmtTime(data.trip.started_at)} />}
              {data.trip.completed_at && <InfoField label="Completed" value={fmtTime(data.trip.completed_at)} />}
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              <p className="text-xs text-emerald-700 mb-1 flex items-center gap-1">
                <Wallet className="w-3 h-3" /> Trip earning
              </p>
              <p className="text-lg font-bold text-emerald-900">{fmtKES(data.trip.distance_km * RATE_PER_KM)}</p>
              <p className="text-xs text-emerald-700 mt-0.5">@ KES {RATE_PER_KM}/km × {data.trip.distance_km} km</p>
            </div>

            <div className="border-t border-slate-100 pt-3">
              <p className="text-sm font-medium text-slate-900 mb-2 flex items-center gap-2">
                <Receipt className="w-4 h-4" /> Expenses ({data.expenses.length})
              </p>
              {data.expenses.length === 0 ? (
                <p className="text-xs text-slate-600">No expenses</p>
              ) : (
                <div className="space-y-1">
                  {data.expenses.map((e) => {
                    const cat = Array.isArray(e.expense_categories) ? e.expense_categories[0] : e.expense_categories;
                    return (
                      <div key={e.id} className="flex justify-between text-sm">
                        <span className="text-slate-700">
                          {cat?.name || "Other"} · {e.description || "—"}
                        </span>
                        <span className="font-medium">{fmtKES(Number(e.amount))}</span>
                      </div>
                    );
                  })}
                </div>
              )}
              {totalExpenses > 0 && (
                <p className="text-xs text-slate-600 mt-2 pt-2 border-t border-slate-100">
                  Total expenses: <span className="font-medium text-slate-900">{fmtKES(totalExpenses)}</span>
                </p>
              )}
            </div>

            {totalRevenue > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-sm font-medium text-slate-900 mb-2">Revenue</p>
                {data.revenue.map((r) => (
                  <div key={r.id} className="flex justify-between text-sm">
                    <span className="text-slate-700 capitalize">{r.payment_status}</span>
                    <span className="font-medium">{fmtKES(Number(r.amount))}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Trip form (with map) ---------- */
function TripFormModal({
  session, onClose, onCreated,
}: {
  session: WorkSession;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [startOdo, setStartOdo] = useState(String(session.starting_odometer));
  const [endOdo, setEndOdo] = useState("");
  const [revenue, setRevenue] = useState("");
  const [purpose, setPurpose] = useState("business");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [mapData, setMapData] = useState<MapData | null>(null);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const distance = endOdo && startOdo ? Math.max(0, Number(endOdo) - Number(startOdo)) : 0;
  const estimatedEarning = distance * RATE_PER_KM;

  const odoError = endOdo && Number(endOdo) < Number(startOdo)
    ? "End odometer must be ≥ start odometer"
    : null;

  const previewRoute = async () => {
    if (!from.trim() || !to.trim()) {
      setMapError("Enter both locations first");
      return;
    }
    setMapLoading(true);
    setMapError(null);
    try {
      const res = await fetch("/api/maps", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origin: from, destination: to }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to load route");
      }
      const data = await res.json();
      setMapData(data);
    } catch (e) {
      setMapError(e instanceof Error ? e.message : "Failed to load route");
    } finally {
      setMapLoading(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (odoError) return;
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch("/api/driver/trips", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          departure_location: from,
          destination: to,
          start_odometer: Number(startOdo),
          end_odometer: Number(endOdo),
          trip_purpose: purpose,
          revenue_amount: revenue ? Number(revenue) : undefined,
          notes: notes || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to record trip");
      }
      onCreated();
      onClose();
    } catch (err) {
      setErr(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white text-slate-900 rounded-xl p-5 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <Route className="w-4 h-4 text-blue-600" />
          Record trip
        </h3>
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="From" required>
              <input type="text" value={from} onChange={(e) => setFrom(e.target.value)} required className={inputCls} placeholder="Nairobi CBD" />
            </Field>
            <Field label="To" required>
              <input type="text" value={to} onChange={(e) => setTo(e.target.value)} required className={inputCls} placeholder="Westlands" />
            </Field>
          </div>

          <div>
            <button
              type="button"
              onClick={previewRoute}
              disabled={mapLoading || !from.trim() || !to.trim()}
              className="inline-flex items-center gap-2 px-3 py-1.5 text-xs border border-blue-200 text-blue-700 rounded-md hover:bg-blue-50 disabled:opacity-50"
            >
              {mapLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Map className="w-3 h-3" />}
              {mapData ? "Refresh route" : "Preview route on map"}
            </button>

            {mapError && <p className="text-xs text-rose-600 mt-1">{mapError}</p>}

            {mapData && (
              <div className="mt-2 space-y-2">
                <TripMap
                  origin={{ lat: mapData.origin.lat, lng: mapData.origin.lng }}
                  destination={{ lat: mapData.destination.lat, lng: mapData.destination.lng }}
                  routeGeometry={mapData.route?.geometry ?? null}
                />
                {mapData.route && (
                  <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs flex justify-between">
                    <span className="text-slate-700">Route: <strong className="text-slate-900">{mapData.route.distanceKm.toFixed(1)} km</strong></span>
                    <span className="text-slate-700">Est. time: <strong className="text-slate-900">{Math.round(mapData.route.durationMinutes)} min</strong></span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Start odometer" required>
              <input type="number" value={startOdo} onChange={(e) => setStartOdo(e.target.value)} required className={inputCls} />
            </Field>
            <Field label="End odometer" required>
              <input type="number" value={endOdo} onChange={(e) => setEndOdo(e.target.value)} required min={startOdo} className={inputCls} />
            </Field>
          </div>

          {odoError && <p className="text-xs text-rose-600">{odoError}</p>}

          <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-slate-700">Distance</span>
              <span className="font-semibold text-slate-900">{distance} km</span>
            </div>
            <div className="flex justify-between text-sm pt-1 border-t border-slate-200">
              <span className="text-slate-700">Estimated earning</span>
              <span className="font-bold text-emerald-700">{fmtKES(estimatedEarning)}</span>
            </div>
            <p className="text-[10px] text-slate-600 text-right">@ KES {RATE_PER_KM}/km</p>
          </div>

          <Field label="Trip purpose">
            <select value={purpose} onChange={(e) => setPurpose(e.target.value)} className={inputCls}>
              <option value="business">Business transport</option>
              <option value="delivery">Delivery / dispatch</option>
              <option value="relocation">Vehicle relocation</option>
              <option value="maintenance">Maintenance / inspection</option>
              <option value="other">Other</option>
            </select>
          </Field>

          <Field label="Revenue (KES, optional)">
            <input type="number" value={revenue} onChange={(e) => setRevenue(e.target.value)} step="0.01" className={inputCls} placeholder="0" />
          </Field>

          <Field label="Notes (optional)">
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={inputCls} />
          </Field>

          {err && <p className="text-xs text-rose-600">{err}</p>}

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={busy || !!odoError} className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-md disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Record trip"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------- End session ---------- */
function EndSessionModal({
  session, onClose, onEnded,
}: {
  session: WorkSession;
  onClose: () => void;
  onEnded: () => void;
}) {
  const [endingOdo, setEndingOdo] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/driver/work-sessions/${session.id}/end`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ending_odometer: Number(endingOdo), notes: notes || undefined }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to end session");
      }
      onEnded();
      onClose();
    } catch (err) {
      setErr(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white text-slate-900 rounded-xl p-5 w-full max-w-sm">
        <h3 className="text-sm font-semibold mb-3">End work session</h3>
        <form onSubmit={submit} className="space-y-3">
          <Field label="Ending odometer" required>
            <input type="number" value={endingOdo} onChange={(e) => setEndingOdo(e.target.value)} min={session.starting_odometer} required className={inputCls} placeholder={String(session.starting_odometer)} />
            <p className="text-xs text-slate-600 mt-1">Minimum: {session.starting_odometer.toLocaleString()} km</p>
          </Field>
          <Field label="Notes (optional)">
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />
          </Field>
          {err && <p className="text-xs text-rose-600">{err}</p>}
          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="flex-1 px-3 py-2 text-sm bg-rose-600 text-white rounded-md disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "End session"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------- Helpers ---------- */
const inputCls = "w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-md placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500";

const toneMap = {
  accent: "bg-blue-50 text-blue-600",
  success: "bg-emerald-50 text-emerald-600",
  neutral: "bg-slate-100 text-slate-600",
};

function SummaryCard({
  label, value, icon: Icon, tone, hint,
}: { label: string; value: string; icon: React.ElementType; tone: keyof typeof toneMap; hint?: string }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex items-start justify-between mb-2">
        <span className="text-xs text-slate-600">{label}</span>
        <div className={`p-1.5 rounded ${toneMap[tone]}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <p className="text-lg font-semibold text-slate-900">{value}</p>
      {hint && <p className="text-[10px] text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs text-slate-700 mb-1">
        {label}{required && <span className="text-rose-500 ml-0.5">*</span>}
      </span>
      {children}
    </label>
  );
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-600 mb-0.5">{label}</p>
      <p className="text-sm font-medium text-slate-900">{value}</p>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    in_progress: "bg-blue-50 text-blue-700 border-blue-200",
    requires_correction: "bg-amber-50 text-amber-700 border-amber-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
    cancelled: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${map[s] || "bg-slate-100 text-slate-600"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}