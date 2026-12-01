// src/app/dashboards/admin/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DollarSign, Receipt, TrendingUp, Users, Car, Wrench, Route,
  AlertTriangle, Loader2, ArrowRight, Clock, Activity, Zap,
  CircleCheck, CircleAlert, CircleX, Fuel, Gauge, PlusCircle,
  UserPlus, FileText, BarChart3, ChevronRight, RefreshCw,
} from "lucide-react";
import AdminShell from "..//components/admin/AdminShell";

/* ---------- Types ---------- */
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
const fmtTime = (d: Date) =>
  d.toLocaleTimeString("en-KE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const fmtDate = (d: Date) =>
  d.toLocaleDateString("en-KE", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default function AdminDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [finance, setFinance] = useState<FinancePoint[]>([]);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [drivers, setDrivers] = useState<DriverRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [now, setNow] = useState(new Date());
  const [refreshing, setRefreshing] = useState(false);

  // Live clock
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const load = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const [statsRes, vehRes, drvRes, alertRes] = await Promise.all([
        fetch("/api/admin/stats", { credentials: "include" }),
        fetch("/api/admin/vehicles", { credentials: "include" }),
        fetch("/api/admin/drivers", { credentials: "include" }),
        fetch("/api/admin/alerts", { credentials: "include" }),
      ]);
      if (statsRes.status === 401) { router.replace("/auth/login"); return; }

      const statsJson = statsRes.ok ? await statsRes.json() : null;
      const vehJson = vehRes.ok ? await vehRes.json() : { items: [] };
      const drvJson = drvRes.ok ? await drvRes.json() : { items: [] };
      const alertJson = alertRes.ok ? await alertRes.json() : { items: [] };

      const s = statsJson?.stats ?? {};
      setStats({
        incomeToday: Number(s.incomeToday ?? 0),
        expensesToday: Number(s.expensesToday ?? 0),
        totalVehicles: Number(s.totalVehicles ?? 0),
        availableVehicles: Number(s.activeVehicles ?? 0),
        vehiclesInMaintenance: Number(s.maintenanceVehicles ?? 0),
        activeDrivers: Number(s.activeDrivers ?? 0),
        tripsToday: Number(s.tripsToday ?? 0),
        kmToday: Number(s.kmToday ?? 0),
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
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  const netToday = (stats?.incomeToday ?? 0) - (stats?.expensesToday ?? 0);
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  if (loading) {
    return (
      <AdminShell pageTitle="Dashboard">
        <div className="flex items-center justify-center py-24">
          <div className="text-center">
            <div className="relative">
              <div className="w-16 h-16 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin mx-auto" />
              <Activity className="w-6 h-6 text-blue-600 absolute top-5 left-1/2 -translate-x-1/2 animate-pulse" />
            </div>
            <p className="mt-4 text-sm text-slate-500">Loading your command center…</p>
          </div>
        </div>
      </AdminShell>
    );
  }

  if (error) {
    return (
      <AdminShell pageTitle="Dashboard">
        <div className="bg-white border border-rose-200 rounded-xl p-8 text-center max-w-md mx-auto">
          <CircleAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <p className="text-sm text-rose-700 mb-4">{error}</p>
          <button onClick={() => load()} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md">
            Try again
          </button>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      pageTitle={`${greeting}, Admin`}
      pageSubtitle={`${fmtDate(now)} · ${fmtTime(now)} EAT`}
      pageActions={
        <div className="flex items-center gap-2">
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/dashboards/admin/vehicles/add-vehicle"
            className="inline-flex items-center gap-2 px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            <PlusCircle className="w-4 h-4" /> Add vehicle
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Live status strip */}
        <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 bg-gradient-to-r from-emerald-50 via-emerald-50/50 to-transparent border border-emerald-200 rounded-lg">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <p className="text-sm text-emerald-900 font-medium">
            All systems operational
          </p>
          <span className="text-emerald-600">·</span>
          <p className="text-xs text-emerald-700">
            {stats?.tripsToday ?? 0} trips recorded today · {stats?.kmToday ?? 0} km covered
          </p>
        </div>

        {/* KPI row 1 — Money */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <BigKpi
            label="Revenue today"
            value={fmtKES(stats?.incomeToday)}
            icon={DollarSign}
            tone="emerald"
            trend={finance.slice(-7).map((f) => f.revenue)}
          />
          <BigKpi
            label="Expenses today"
            value={fmtKES(stats?.expensesToday)}
            icon={Receipt}
            tone="rose"
            trend={finance.slice(-7).map((f) => f.expenses)}
          />
          <BigKpi
            label="Net today"
            value={fmtKES(netToday)}
            icon={TrendingUp}
            tone={netToday >= 0 ? "emerald" : "rose"}
            trend={finance.slice(-7).map((f) => f.net)}
          />
          <BigKpi
            label="Active drivers"
            value={String(stats?.activeDrivers ?? 0)}
            icon={Users}
            tone="blue"
            subtitle={`${stats?.tripsToday ?? 0} trips today`}
          />
        </div>

        {/* KPI row 2 — Fleet */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <SmallKpi label="Total vehicles" value={stats?.totalVehicles ?? 0} icon={Car} tone="blue" />
          <SmallKpi label="Available" value={stats?.availableVehicles ?? 0} icon={CircleCheck} tone="emerald" />
          <SmallKpi label="Maintenance" value={stats?.vehiclesInMaintenance ?? 0} icon={Wrench} tone="amber" />
          <SmallKpi label="Trips today" value={stats?.tripsToday ?? 0} icon={Route} tone="slate" />
        </div>

        {/* Chart + fleet donut */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Revenue vs Expenses</h3>
                <p className="text-xs text-slate-500 mt-0.5">Last 30 days</p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" /> Revenue
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" /> Expenses
                </span>
              </div>
            </div>
            <AreaChart data={finance.slice(-30)} />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Fleet health</h3>
            <FleetDonut stats={stats} />
            <div className="mt-4 space-y-2 pt-4 border-t border-slate-100">
              <DonutLegend color="bg-emerald-500" label="Available" value={stats?.availableVehicles ?? 0} total={stats?.totalVehicles ?? 0} />
              <DonutLegend color="bg-amber-500" label="In maintenance" value={stats?.vehiclesInMaintenance ?? 0} total={stats?.totalVehicles ?? 0} />
              <DonutLegend
                color="bg-slate-400"
                label="Assigned"
                value={Math.max(0, (stats?.totalVehicles ?? 0) - (stats?.availableVehicles ?? 0) - (stats?.vehiclesInMaintenance ?? 0))}
                total={stats?.totalVehicles ?? 0}
              />
            </div>
          </div>
        </div>

        {/* Alerts + Recent activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <CircleAlert className="w-4 h-4 text-amber-600" />
                Operational alerts
                {alerts.length > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] bg-amber-100 text-amber-700 rounded-full font-medium">
                    {alerts.length}
                  </span>
                )}
              </h3>
              {alerts.length > 0 && (
                <Link href="/dashboards/admin/maintenance" className="text-xs text-blue-600 hover:underline">
                  View all →
                </Link>
              )}
            </div>
            {alerts.length === 0 ? (
              <div className="text-center py-8">
                <CircleCheck className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
                <p className="text-sm text-slate-500">All clear — no active alerts</p>
              </div>
            ) : (
              <div className="space-y-2">
                {alerts.slice(0, 4).map((a) => (
                  <div
                    key={a.id}
                    className={`p-3 rounded-lg border ${
                      a.severity === "high"
                        ? "bg-rose-50 border-rose-200"
                        : "bg-amber-50 border-amber-200"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {a.severity === "high" ? (
                        <CircleX className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      ) : (
                        <CircleAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900">{a.vehicle_reg}</p>
                        <p className="text-xs text-slate-600 truncate">{a.description}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Zap className="w-4 h-4 text-blue-600" />
                Quick actions
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <QuickAction icon={PlusCircle} label="Add vehicle" href="/dashboards/admin/vehicles/add-vehicle" tone="blue" />
              <QuickAction icon={UserPlus} label="Add driver" href="/dashboards/admin/admit-driver" tone="violet" />
              <QuickAction icon={Receipt} label="Record expense" href="/dashboards/admin/expenses" tone="rose" />
              <QuickAction icon={DollarSign} label="Record revenue" href="/dashboards/admin/revenue" tone="emerald" />
              <QuickAction icon={BarChart3} label="View reports" href="/dashboards/admin/reports" tone="slate" />
              <QuickAction icon={FileText} label="Audit logs" href="/dashboards/admin/audit-logs" tone="slate" />
            </div>
          </div>
        </div>

        {/* Recent lists */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <RecentList
            title="Recent vehicles"
            count={vehicles.length}
            viewAllHref="/dashboards/admin/vehicles"
            emptyIcon={Car}
            emptyTitle="No vehicles yet"
            emptyDescription="Register your first vehicle"
            emptyActionHref="/dashboards/admin/vehicles/add-vehicle"
            emptyActionLabel="Register vehicle"
            items={vehicles.slice(0, 5).map((v) => ({
              id: v.id,
              primary: v.plateNumber,
              secondary: v.model,
              status: v.status,
            }))}
          />
          <RecentList
            title="Recent drivers"
            count={drivers.length}
            viewAllHref="/dashboards/admin/driver"
            emptyIcon={Users}
            emptyTitle="No drivers yet"
            emptyDescription="Add your first driver"
            emptyActionHref="/dashboards/admin/admit-driver"
            emptyActionLabel="Add driver"
            items={drivers.slice(0, 5).map((d) => ({
              id: d.id,
              primary: d.name,
              secondary: `${d.tripsCompleted} trips · ${fmtKES(d.totalRevenue)}`,
              status: d.status,
            }))}
          />
        </div>
      </div>
    </AdminShell>
  );
}

/* ============ Subcomponents ============ */

const toneMap = {
  emerald: { bg: "bg-emerald-50", text: "text-emerald-600", ring: "ring-emerald-100" },
  rose:    { bg: "bg-rose-50",    text: "text-rose-600",    ring: "ring-rose-100" },
  blue:    { bg: "bg-blue-50",    text: "text-blue-600",    ring: "ring-blue-100" },
  amber:   { bg: "bg-amber-50",   text: "text-amber-600",   ring: "ring-amber-100" },
  violet:  { bg: "bg-violet-50",  text: "text-violet-600",  ring: "ring-violet-100" },
  slate:   { bg: "bg-slate-100",  text: "text-slate-600",   ring: "ring-slate-100" },
};

function BigKpi({
  label, value, icon: Icon, tone, trend, subtitle,
}: {
  label: string;
  value: string;
  icon: React.ElementType;
  tone: keyof typeof toneMap;
  trend?: number[];
  subtitle?: string;
}) {
  const t = toneMap[tone];
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 hover:shadow-md hover:border-slate-300 transition-all">
      <div className="flex items-start justify-between mb-3">
        <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</span>
        <div className={`p-2 rounded-lg ${t.bg} ring-1 ${t.ring}`}>
          <Icon className={`w-4 h-4 ${t.text}`} />
        </div>
      </div>
      <p className="text-2xl font-semibold text-slate-900 leading-tight">{value}</p>
      {trend && trend.length > 0 ? (
        <Sparkline data={trend} tone={tone} />
      ) : subtitle ? (
        <p className="text-xs text-slate-500 mt-2">{subtitle}</p>
      ) : null}
    </div>
  );
}

function Sparkline({ data, tone }: { data: number[]; tone: keyof typeof toneMap }) {
  if (data.length < 2) return null;
  const w = 100, h = 24;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const range = max - min || 1;
  const step = w / (data.length - 1);
  const y = (v: number) => h - ((v - min) / range) * h;
  const path = data.map((v, i) => `${i === 0 ? "M" : "L"} ${i * step} ${y(v)}`).join(" ");
  const color =
    tone === "emerald" ? "#059669" :
    tone === "rose" ? "#dc2626" :
    tone === "blue" ? "#2563eb" :
    tone === "amber" ? "#d97706" :
    "#64748b";

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-6 mt-3" preserveAspectRatio="none">
      <path d={path} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function SmallKpi({
  label, value, icon: Icon, tone,
}: { label: string; value: number; icon: React.ElementType; tone: keyof typeof toneMap }) {
  const t = toneMap[tone];
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 transition-colors">
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-slate-500">{label}</span>
        <Icon className={`w-3.5 h-3.5 ${t.text}`} />
      </div>
      <p className="text-xl font-semibold text-slate-900">{value}</p>
    </div>
  );
}

function AreaChart({ data }: { data: FinancePoint[] }) {
  if (!data || data.length === 0) {
    return (
      <div className="text-center py-12">
        <BarChart3 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
        <p className="text-sm text-slate-500">No financial data yet</p>
        <p className="text-xs text-slate-400 mt-1">Record revenue and expenses to populate this chart</p>
      </div>
    );
  }

  const w = 600, h = 200, pad = 24;
  const max = Math.max(1, ...data.map((d) => Math.max(d.revenue, d.expenses)));
  const step = (w - pad * 2) / Math.max(1, data.length - 1);
  const y = (v: number) => h - pad - (v / max) * (h - pad * 2);

  const revenuePath = data.map((d, i) => `${i === 0 ? "M" : "L"} ${pad + i * step} ${y(d.revenue)}`).join(" ");
  const expensesPath = data.map((d, i) => `${i === 0 ? "M" : "L"} ${pad + i * step} ${y(d.expenses)}`).join(" ");
  const revenueArea = `${revenuePath} L ${pad + (data.length - 1) * step} ${h - pad} L ${pad} ${h - pad} Z`;
  const expensesArea = `${expensesPath} L ${pad + (data.length - 1) * step} ${h - pad} L ${pad} ${h - pad} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="Revenue vs expenses">
      <defs>
        <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#10b981" stopOpacity={0.25} />
          <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
        </linearGradient>
        <linearGradient id="expensesGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ef4444" stopOpacity={0.2} />
          <stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
        </linearGradient>
      </defs>

      {/* Grid lines */}
      {[0, 0.25, 0.5, 0.75, 1].map((p) => (
        <line
          key={p}
          x1={pad}
          x2={w - pad}
          y1={h - pad - p * (h - pad * 2)}
          y2={h - pad - p * (h - pad * 2)}
          stroke="#f1f5f9"
          strokeWidth={1}
        />
      ))}

      {/* Areas */}
      <path d={revenueArea} fill="url(#revenueGrad)" />
      <path d={expensesArea} fill="url(#expensesGrad)" />

      {/* Lines */}
      <path d={revenuePath} fill="none" stroke="#10b981" strokeWidth={2} strokeLinejoin="round" />
      <path d={expensesPath} fill="none" stroke="#ef4444" strokeWidth={2} strokeLinejoin="round" />

      {/* X-axis labels (first, middle, last) */}
      <text x={pad} y={h - 6} className="fill-slate-400 text-[9px]">
        {new Date(data[0].day).toLocaleDateString("en-KE", { day: "numeric", month: "short" })}
      </text>
      {data.length > 2 && (
        <text x={w / 2 - 20} y={h - 6} className="fill-slate-400 text-[9px]">
          {new Date(data[Math.floor(data.length / 2)].day).toLocaleDateString("en-KE", { day: "numeric", month: "short" })}
        </text>
      )}
      <text x={w - pad - 40} y={h - 6} className="fill-slate-400 text-[9px]">
        {new Date(data[data.length - 1].day).toLocaleDateString("en-KE", { day: "numeric", month: "short" })}
      </text>
    </svg>
  );
}

function FleetDonut({ stats }: { stats: Stats | null }) {
  const total = stats?.totalVehicles ?? 0;
  const available = stats?.availableVehicles ?? 0;
  const maintenance = stats?.vehiclesInMaintenance ?? 0;
  const other = Math.max(0, total - available - maintenance);

  if (total === 0) {
    return (
      <div className="flex items-center justify-center h-40">
        <div className="text-center">
          <Car className="w-8 h-8 text-slate-300 mx-auto mb-1" />
          <p className="text-xs text-slate-400">No fleet data</p>
        </div>
      </div>
    );
  }

  const r = 60, cx = 80, cy = 80;
  const circumference = 2 * Math.PI * r;
  const availablePct = available / total;
  const maintenancePct = maintenance / total;
  const otherPct = other / total;

  const seg1 = availablePct * circumference;
  const seg2 = maintenancePct * circumference;
  const seg3 = otherPct * circumference;

  return (
    <div className="flex items-center justify-center">
      <svg viewBox="0 0 160 160" className="w-40 h-40 -rotate-90">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth={16} />
        <circle
          cx={cx} cy={cy} r={r} fill="none" stroke="#10b981" strokeWidth={16}
          strokeDasharray={`${seg1} ${circumference - seg1}`}
          strokeDashoffset={0}
        />
        <circle
          cx={cx} cy={cy} r={r} fill="none" stroke="#f59e0b" strokeWidth={16}
          strokeDasharray={`${seg2} ${circumference - seg2}`}
          strokeDashoffset={-seg1}
        />
        <circle
          cx={cx} cy={cy} r={r} fill="none" stroke="#94a3b8" strokeWidth={16}
          strokeDasharray={`${seg3} ${circumference - seg3}`}
          strokeDashoffset={-(seg1 + seg2)}
        />
      </svg>
      <div className="absolute text-center">
        <p className="text-2xl font-bold text-slate-900">{total}</p>
        <p className="text-[10px] text-slate-500 uppercase tracking-wider">Vehicles</p>
      </div>
    </div>
  );
}

function DonutLegend({ color, label, value, total }: { color: string; label: string; value: number; total: number }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="flex items-center gap-2 text-slate-600">
        <span className={`w-2 h-2 rounded-full ${color}`} />
        {label}
      </span>
      <span className="font-medium text-slate-900">
        {value} <span className="text-xs text-slate-400">({pct}%)</span>
      </span>
    </div>
  );
}

function QuickAction({
  icon: Icon, label, href, tone,
}: { icon: React.ElementType; label: string; href: string; tone: keyof typeof toneMap }) {
  const t = toneMap[tone];
  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-2 p-3 rounded-lg border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-all group"
    >
      <div className={`p-2 rounded-lg ${t.bg} group-hover:scale-110 transition-transform`}>
        <Icon className={`w-4 h-4 ${t.text}`} />
      </div>
      <span className="text-xs font-medium text-slate-700 text-center">{label}</span>
    </Link>
  );
}

function RecentList({
  title, count, viewAllHref, emptyIcon: EmptyIcon, emptyTitle, emptyDescription,
  emptyActionHref, emptyActionLabel, items,
}: {
  title: string;
  count: number;
  viewAllHref: string;
  emptyIcon: React.ElementType;
  emptyTitle: string;
  emptyDescription: string;
  emptyActionHref: string;
  emptyActionLabel: string;
  items: Array<{ id: string; primary: string; secondary: string; status: string }>;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title} ({count})</h3>
        <Link href={viewAllHref} className="text-xs text-blue-600 hover:underline inline-flex items-center gap-0.5">
          View all <ChevronRight className="w-3 h-3" />
        </Link>
      </div>
      {items.length === 0 ? (
        <div className="text-center py-8">
          <EmptyIcon className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-700">{emptyTitle}</p>
          <p className="text-xs text-slate-500 mt-1 mb-3">{emptyDescription}</p>
          <Link
            href={emptyActionHref}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            <PlusCircle className="w-3 h-3" /> {emptyActionLabel}
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((it) => (
            <div key={it.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{it.primary}</p>
                <p className="text-xs text-slate-500 truncate">{it.secondary}</p>
              </div>
              <StatusPill status={it.status} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    available: "bg-emerald-50 text-emerald-700 border-emerald-200",
    assigned: "bg-blue-50 text-blue-700 border-blue-200",
    on_trip: "bg-cyan-50 text-cyan-700 border-cyan-200",
    maintenance: "bg-amber-50 text-amber-700 border-amber-200",
    out_of_service: "bg-rose-50 text-rose-700 border-rose-200",
    retired: "bg-slate-100 text-slate-600 border-slate-200",
    active: "bg-emerald-50 text-emerald-700 border-emerald-200",
    inactive: "bg-slate-100 text-slate-600 border-slate-200",
    suspended: "bg-rose-50 text-rose-700 border-rose-200",
    on_leave: "bg-amber-50 text-amber-700 border-amber-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap ${map[s] || "bg-slate-100 text-slate-600 border-slate-200"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}