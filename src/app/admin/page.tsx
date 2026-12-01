// src/app/dashboards/admin/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DollarSign, Receipt, TrendingUp, Users, Car, Wrench, Route, Gauge,
  AlertTriangle, ArrowRight, Loader2,
} from "lucide-react";
import AdminShell from "../components/admin/AdminShell";
import {
  KpiCard, Card, StatusBadge, EmptyState, LoadingState, ErrorState,
} from "../components/admin/ui";

interface Stats {
  incomeToday: number;
  expensesToday: number;
  totalVehicles: number;
  availableVehicles: number;
  vehiclesInMaintenance: number;
  activeDrivers: number;
  tripsToday: number;
  kmToday: number;
}
interface FinancePoint { day: string; revenue: number; expenses: number; net: number; }
interface VehicleRow { id: string; plateNumber: string; model: string; status: string; }
interface DriverRow { id: string; name: string; tripsCompleted: number; totalRevenue: number; status: string; }
interface AlertRow { id: string; vehicle_reg: string; severity: string; description: string; due_date: string; }

const fmtKES = (n: number | null | undefined) =>
  `KES ${Number(n ?? 0).toLocaleString("en-KE")}`;

export default function AdminDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [finance, setFinance] = useState<FinancePoint[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [drivers, setDrivers] = useState<DriverRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [statsRes, vehRes, drvRes, alertRes] = await Promise.all([
        fetch("/api/admin/stats",    { credentials: "include" }),
        fetch("/api/admin/vehicles", { credentials: "include" }),
        fetch("/api/admin/drivers",  { credentials: "include" }),
        fetch("/api/admin/alerts",   { credentials: "include" }),
      ]);
      if (statsRes.status === 401) { router.replace("/auth/login"); return; }

      const statsJson = statsRes.ok ? await statsRes.json() : null;
      const vehJson   = vehRes.ok   ? await vehRes.json()   : { items: [] };
      const drvJson   = drvRes.ok   ? await drvRes.json()   : { items: [] };
      const alertJson = alertRes.ok ? await alertRes.json() : { items: [] };

      const s = statsJson?.stats ?? {};
      setStats({
        incomeToday:         Number(s.incomeToday ?? 0),
        expensesToday:       Number(s.expensesToday ?? 0),
        totalVehicles:       Number(s.totalVehicles ?? 0),
        availableVehicles:   Number(s.activeVehicles ?? 0),
        vehiclesInMaintenance: Number(s.maintenanceVehicles ?? 0),
        activeDrivers:       Number(s.activeDrivers ?? 0),
        tripsToday:          Number(s.tripsToday ?? 0),
        kmToday:             Number(s.kmToday ?? 0),
      });
      setFinance(statsJson?.finance ?? []);
      setVehicles(vehJson.items ?? []);
      setDrivers(drvJson.items ?? []);
      setAlerts(alertJson.items ?? []);
    } catch (err) {
      console.error("dashboard load error:", err);
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  const netToday = (stats?.incomeToday ?? 0) - (stats?.expensesToday ?? 0);

  return (
    <AdminShell
      pageTitle="Dashboard"
      pageSubtitle={`${new Date().toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`}
      pageActions={
        <button
          onClick={load}
          className="px-3 py-2 text-sm bg-slate-900 text-white rounded-md hover:bg-slate-800"
        >
          Refresh
        </button>
      }
    >
      {loading ? (
        <LoadingState label="Loading dashboard…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          {/* KPI row 1 — money */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Revenue today"   value={fmtKES(stats?.incomeToday)}   icon={DollarSign} tone="success" />
            <KpiCard label="Expenses today"  value={fmtKES(stats?.expensesToday)} icon={Receipt}    tone="warning" />
            <KpiCard label="Net today"       value={fmtKES(netToday)}             icon={TrendingUp} tone={netToday >= 0 ? "success" : "danger"} />
            <KpiCard label="Active drivers"  value={String(stats?.activeDrivers ?? 0)} icon={Users} tone="accent" />
          </div>

          {/* KPI row 2 — fleet */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Total vehicles"     value={String(stats?.totalVehicles ?? 0)}           icon={Car}     tone="accent" />
            <KpiCard label="Available"          value={String(stats?.availableVehicles ?? 0)}       icon={Car}     tone="success" />
            <KpiCard label="In maintenance"     value={String(stats?.vehiclesInMaintenance ?? 0)}   icon={Wrench}  tone="warning" />
            <KpiCard label="Trips today · km"   value={`${stats?.tripsToday ?? 0} · ${stats?.kmToday ?? 0} km`} icon={Route} tone="neutral" />
          </div>

          {/* Two-column: chart + fleet activity */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">Revenue vs Expenses — last 30 days</h3>
              </div>
              <FinanceChart data={finance.slice(-30)} />
            </Card>

            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Fleet status</h3>
              <div className="space-y-3">
                <StatRow label="Available"       value={stats?.availableVehicles ?? 0}     total={stats?.totalVehicles ?? 0} tone="emerald" />
                <StatRow label="In maintenance"  value={stats?.vehiclesInMaintenance ?? 0} total={stats?.totalVehicles ?? 0} tone="amber" />
                <StatRow label="Other"           value={Math.max(0, (stats?.totalVehicles ?? 0) - (stats?.availableVehicles ?? 0) - (stats?.vehiclesInMaintenance ?? 0))} total={stats?.totalVehicles ?? 0} tone="slate" />
              </div>
            </Card>
          </div>

          {/* Alerts */}
          {alerts.length > 0 && (
            <Card>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Operational alerts ({alerts.length})
                </h3>
                <Link href="/dashboards/admin/maintenance" className="text-sm text-blue-600 hover:underline">
                  View all
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {alerts.slice(0, 4).map((a) => (
                  <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900">{a.vehicle_reg}</p>
                      <p className="text-xs text-slate-500 truncate">{a.description}</p>
                    </div>
                    <span className={`text-xs font-medium px-2 py-1 rounded ${
                      a.severity === "high"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-amber-50 text-amber-700"
                    }`}>
                      {a.severity === "high" ? "Overdue" : "Due soon"}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Recent vehicles / drivers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">Fleet ({vehicles.length})</h3>
                <Link href="/dashboards/admin/vehicles" className="text-sm text-blue-600 hover:underline">
                  View all
                </Link>
              </div>
              {vehicles.length === 0 ? (
                <EmptyState
                  icon={Car}
                  title="No vehicles yet"
                  description="Register your first vehicle to start tracking the fleet."
                  action={
                    <Link
                      href="/dashboards/admin/vehicles/add-vehicle"
                      className="px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
                    >
                      Register vehicle
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {vehicles.slice(0, 5).map((v) => (
                    <div key={v.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{v.plateNumber}</p>
                        <p className="text-xs text-slate-500 truncate">{v.model}</p>
                      </div>
                      <StatusBadge status={v.status} />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">Drivers ({drivers.length})</h3>
                <Link href="/dashboards/admin/driver" className="text-sm text-blue-600 hover:underline">
                  View all
                </Link>
              </div>
              {drivers.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No drivers yet"
                  description="Add your first driver to start tracking operations."
                  action={
                    <Link
                      href="/dashboards/admin/admit-driver"
                      className="px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
                    >
                      Add driver
                    </Link>
                  }
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {drivers.slice(0, 5).map((d) => (
                    <div key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{d.name}</p>
                        <p className="text-xs text-slate-500">
                          {d.tripsCompleted} trips · {fmtKES(d.totalRevenue)}
                        </p>
                      </div>
                      <StatusBadge status={d.status} />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

/* -------- Local subcomponents -------- */

function FinanceChart({ data }: { data: FinancePoint[] }) {
  if (data.length === 0) {
    return (
      <EmptyState
        icon={Gauge}
        title="No financial data yet"
        description="Record revenue and expenses to see this chart populate."
      />
    );
  }
  const w = 600, h = 220, pad = 24;
  const max = Math.max(1, ...data.map((d) => Math.max(d.revenue, d.expenses)));
  const step = (w - pad * 2) / Math.max(1, data.length - 1);
  const y = (v: number) => h - pad - (v / max) * (h - pad * 2);
  const path = (key: "revenue" | "expenses") =>
    data.map((d, i) => `${i === 0 ? "M" : "L"} ${pad + i * step} ${y(d[key])}`).join(" ");

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Revenue vs expenses">
      <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="#e2e8f0" />
      <path d={path("revenue")}  fill="none" stroke="#059669" strokeWidth={2} />
      <path d={path("expenses")} fill="none" stroke="#dc2626" strokeWidth={2} />
      <text x={pad} y={pad - 8} className="fill-emerald-600 text-[10px]">Revenue</text>
      <text x={pad + 60} y={pad - 8} className="fill-rose-600 text-[10px]">Expenses</text>
    </svg>
  );
}

function StatRow({ label, value, total, tone }: {
  label: string; value: number; total: number; tone: "emerald" | "amber" | "slate";
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const color =
    tone === "emerald" ? "bg-emerald-500" :
    tone === "amber"   ? "bg-amber-500"   : "bg-slate-400";
  return (
    <div>
      <div className="flex items-center justify-between text-sm mb-1">
        <span className="text-slate-600">{label}</span>
        <span className="font-medium text-slate-900">{value} <span className="text-slate-400">({pct}%)</span></span>
      </div>
      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}