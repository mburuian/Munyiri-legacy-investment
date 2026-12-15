// src/app/admin/reports/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BarChart3, TrendingUp, TrendingDown, DollarSign, Receipt, Car,
  Users, Download, Filter, Loader2, AlertCircle, ArrowLeft,
  Percent, Route, Fuel, Wrench, Target, ArrowUpRight, ArrowDownRight,
  CircleDollarSign, PieChart,
} from "lucide-react";
import AdminShell from "../..//components/admin/AdminShell";

/* ==================== Types ==================== */

interface PL {
  revenue: number;
  pendingRevenue: number;
  expenses: number;
  pendingExpenses: number;
  driverEarnings: number;
  driverPayments: number;
  grossProfit: number;
  operatingProfit: number;
  netProfit: number;
  grossMargin: number;
  operatingMargin: number;
  netMargin: number;
}

interface Metrics {
  tripsCount: number;
  totalDistance: number;
  avgDistancePerTrip: number;
  revenuePerKm: number;
  expensePerKm: number;
}

interface MonthlyRow {
  month: string;
  revenue_confirmed: number;
  revenue_pending: number;
  driver_expenses: number;
  admin_expenses: number;
  driver_earnings: number;
  driver_payments: number;
}

interface TopVehicle {
  vehicle_id: string;
  vehicle_code: string;
  registration_number: string;
  make: string;
  model: string;
  status: string;
  revenue: number;
  expenses: number;
  maintenance: number;
  fuel_cost: number;
  net_profit: number;
}

interface TopDriver {
  driver_id: string;
  name: string;
  code: string;
  revenue: number;
  earnings: number;
  net: number;
}

interface ReportsData {
  range: { from: string; to: string; key: string };
  pl: PL;
  revenueBySource: Record<string, number>;
  expensesByCategory: Record<string, number>;
  expensesBySource: Record<string, number>;
  metrics: Metrics;
  monthly: MonthlyRow[];
  topVehicles: TopVehicle[];
  topDrivers: TopDriver[];
  vehicleCount: number;
}

type TabKey = "pl" | "revenue" | "expenses" | "vehicles" | "drivers";
type RangeKey = "today" | "week" | "month" | "last_month" | "quarter" | "year" | "custom";

const TABS: Array<{ key: TabKey; label: string; icon: React.ElementType }> = [
  { key: "pl",       label: "Profit & Loss", icon: Target },
  { key: "revenue",  label: "Revenue",        icon: DollarSign },
  { key: "expenses", label: "Expenses",       icon: Receipt },
  { key: "vehicles", label: "Vehicles",       icon: Car },
  { key: "drivers",  label: "Drivers",        icon: Users },
];

const RANGES: Array<{ key: RangeKey; label: string }> = [
  { key: "today",      label: "Today" },
  { key: "week",       label: "This week" },
  { key: "month",      label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "quarter",    label: "This quarter" },
  { key: "year",       label: "This year" },
  { key: "custom",     label: "Custom" },
];

const fmtKES = (n: number | null | undefined) =>
  `KES ${Number(n ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 0 })}`;

const fmtPct = (n: number) => `${Number(n).toFixed(1)}%`;

const fmtDate = (d: string | null) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";

const fmtMonth = (d: string) =>
  new Date(d).toLocaleDateString("en-KE", { month: "short", year: "numeric" });

export default function AdminReportsPage() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("pl");
  const [rangeKey, setRangeKey] = useState<RangeKey>("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ range: rangeKey });
      if (rangeKey === "custom" && customFrom && customTo) {
        params.set("from", customFrom);
        params.set("to", customTo);
      }
      const res = await fetch(`/api/admin/reports?${params}`, { credentials: "include" });
      if (res.status === 401) { window.location.href = "/auth/login"; return; }
      if (res.status === 403) { setError("You don't have permission to view reports"); return; }
      if (!res.ok) throw new Error(`Failed to load reports (${res.status})`);
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports");
    } finally {
      setLoading(false);
    }
  }, [rangeKey, customFrom, customTo]);

  useEffect(() => { load(); }, [load]);

  const exportCsv = () => {
    if (!data) return;
    const rows: Array<Array<string | number>> = [];

    if (tab === "pl") {
      rows.push(["Metric", "Value"]);
      rows.push(["Revenue (confirmed)", data.pl.revenue]);
      rows.push(["Revenue (pending)", data.pl.pendingRevenue]);
      rows.push(["Expenses (approved)", data.pl.expenses]);
      rows.push(["Expenses (pending)", data.pl.pendingExpenses]);
      rows.push(["Driver earnings", data.pl.driverEarnings]);
      rows.push(["Driver payments", data.pl.driverPayments]);
      rows.push(["Gross profit", data.pl.grossProfit]);
      rows.push(["Operating profit", data.pl.operatingProfit]);
      rows.push(["Net profit", data.pl.netProfit]);
      rows.push(["Gross margin %", data.pl.grossMargin.toFixed(2)]);
      rows.push(["Operating margin %", data.pl.operatingMargin.toFixed(2)]);
      rows.push(["Net margin %", data.pl.netMargin.toFixed(2)]);
    } else if (tab === "revenue") {
      rows.push(["Source", "Amount"]);
      Object.entries(data.revenueBySource).forEach(([src, amt]) => rows.push([src, amt]));
    } else if (tab === "expenses") {
      rows.push(["Category", "Amount"]);
      Object.entries(data.expensesByCategory).forEach(([cat, amt]) => rows.push([cat, amt]));
    } else if (tab === "vehicles") {
      rows.push(["Registration", "Make", "Model", "Revenue", "Expenses", "Maintenance", "Fuel", "Net profit"]);
      data.topVehicles.forEach((v) => rows.push([
        v.registration_number, v.make, v.model, v.revenue, v.expenses, v.maintenance, v.fuel_cost, v.net_profit,
      ]));
    } else if (tab === "drivers") {
      rows.push(["Driver ID", "Name", "Revenue", "Earnings", "Net"]);
      data.topDrivers.forEach((d) => rows.push([d.code, d.name, d.revenue, d.earnings, d.net]));
    }

    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `report-${tab}-${data.range.from}-to-${data.range.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <AdminShell pageTitle="Reports" pageSubtitle="Loading…">
        <div className="flex items-center justify-center py-24">
          <div className="text-center">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-500">Crunching numbers…</p>
          </div>
        </div>
      </AdminShell>
    );
  }

  if (error || !data) {
    return (
      <AdminShell pageTitle="Reports" pageSubtitle="Error">
        <div className="bg-white border border-rose-200 rounded-xl p-8 text-center max-w-md mx-auto">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <p className="text-sm text-rose-700 mb-4">{error || "Failed to load"}</p>
          <button onClick={load} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md">
            Try again
          </button>
        </div>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      pageTitle="Reports & Analytics"
      pageSubtitle={`${fmtDate(data.range.from)} – ${fmtDate(data.range.to)}`}
      pageActions={
        <div className="flex items-center gap-2">
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 text-slate-900 font-medium"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
        </div>
      }
    >
      {/* Range filter */}
      <div className="mb-5 flex flex-wrap gap-2 items-center">
        <Filter className="w-4 h-4 text-slate-400" />
        {RANGES.map((r) => (
          <button
            key={r.key}
            onClick={() => setRangeKey(r.key)}
            className={`px-3 py-1.5 text-sm rounded-md border transition ${
              rangeKey === r.key
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {r.label}
          </button>
        ))}
        {rangeKey === "custom" && (
          <div className="flex items-center gap-2 ml-2">
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="px-2 py-1 text-sm border border-slate-200 rounded-md"
            />
            <span className="text-slate-400 text-sm">→</span>
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="px-2 py-1 text-sm border border-slate-200 rounded-md"
            />
          </div>
        )}
      </div>

      {/* Top-level KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        <KpiStrip label="Revenue" value={fmtKES(data.pl.revenue)} hint={`+ ${fmtKES(data.pl.pendingRevenue)} pending`} tone="emerald" />
        <KpiStrip label="Expenses" value={fmtKES(data.pl.expenses)} hint={`+ ${fmtKES(data.pl.pendingExpenses)} pending`} tone="rose" />
        <KpiStrip label="Net profit" value={fmtKES(data.pl.netProfit)} hint={`${fmtPct(data.pl.netMargin)} margin`} tone={data.pl.netProfit >= 0 ? "emerald" : "rose"} />
        <KpiStrip label="Driver earnings" value={fmtKES(data.pl.driverEarnings)} hint={`${fmtKES(data.pl.driverPayments)} paid out`} tone="amber" />
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-200 mb-4 overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
                tab === t.key
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      {tab === "pl" && <PLTab data={data} />}
      {tab === "revenue" && <RevenueTab data={data} />}
      {tab === "expenses" && <ExpensesTab data={data} />}
      {tab === "vehicles" && <VehiclesTab data={data} />}
      {tab === "drivers" && <DriversTab data={data} />}
    </AdminShell>
  );
}

/* ==================== KPI Strip ==================== */

function KpiStrip({
  label, value, hint, tone,
}: { label: string; value: string; hint: string; tone: "emerald" | "rose" | "amber" | "blue" }) {
  const map = {
    emerald: "border-emerald-200 bg-emerald-50",
    rose: "border-rose-200 bg-rose-50",
    amber: "border-amber-200 bg-amber-50",
    blue: "border-blue-200 bg-blue-50",
  };
  const text = {
    emerald: "text-emerald-900",
    rose: "text-rose-900",
    amber: "text-amber-900",
    blue: "text-blue-900",
  };
  return (
    <div className={`border rounded-xl p-4 ${map[tone]}`}>
      <p className={`text-xs font-semibold uppercase tracking-wider ${text[tone]} opacity-70`}>{label}</p>
      <p className={`text-2xl font-bold mt-1 ${text[tone]}`}>{value}</p>
      <p className={`text-xs mt-1 ${text[tone]} opacity-60`}>{hint}</p>
    </div>
  );
}

/* ==================== PL TAB ==================== */

function PLTab({ data }: { data: ReportsData }) {
  const { pl, monthly, metrics } = data;

  return (
    <div className="space-y-5">
      {/* P&L Statement */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">
          Profit & Loss Statement
        </h3>
        <div className="space-y-3">
          {/* Revenue */}
          <PLRow
            label="Revenue (confirmed)"
            value={pl.revenue}
            bold
            tone="positive"
            icon={DollarSign}
          />
          <PLRow
            label="Revenue (pending)"
            value={pl.pendingRevenue}
            tone="muted"
            note="Not yet collected"
          />

          <div className="border-t border-slate-200 my-2" />

          {/* Expenses */}
          <PLRow
            label="Operating expenses"
            value={-pl.expenses}
            tone="negative"
            icon={Receipt}
            note="Approved expenses only"
          />
          <PLRow
            label="Pending expenses"
            value={-pl.pendingExpenses}
            tone="muted"
            note="Not yet approved"
          />

          <div className="border-t border-slate-200 my-2" />

          {/* Gross profit */}
          <PLRow
            label="GROSS PROFIT"
            value={pl.grossProfit}
            bold
            large
            tone={pl.grossProfit >= 0 ? "positive" : "negative"}
            note={`${fmtPct(pl.grossMargin)} gross margin`}
          />

          <div className="border-t border-slate-200 my-2" />

          {/* Driver earnings as cost */}
          <PLRow
            label="Driver earnings (approved)"
            value={-pl.driverEarnings}
            tone="negative"
            icon={Users}
            note={`${fmtKES(pl.driverPayments)} already paid out`}
          />

          <div className="border-t border-slate-200 my-2" />

          {/* Net profit */}
          <div className={`p-4 rounded-xl border-2 ${
            pl.netProfit >= 0 ? "bg-emerald-50 border-emerald-300" : "bg-rose-50 border-rose-300"
          }`}>
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-base font-bold ${pl.netProfit >= 0 ? "text-emerald-900" : "text-rose-900"}`}>
                  NET OPERATING PROFIT
                </p>
                <p className={`text-xs mt-0.5 ${pl.netProfit >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                  {fmtPct(pl.netMargin)} net margin
                </p>
              </div>
              <div className="text-right">
                <p className={`text-3xl font-bold ${pl.netProfit >= 0 ? "text-emerald-900" : "text-rose-900"}`}>
                  {fmtKES(pl.netProfit)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Margin cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MarginCard label="Gross margin" value={pl.grossMargin} sub="Revenue − expenses" />
        <MarginCard label="Operating margin" value={pl.operatingMargin} sub="After driver earnings" />
        <MarginCard label="Net margin" value={pl.netMargin} sub="Final profit ratio" />
      </div>

      {/* Operational metrics */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">
          Operational metrics
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <MetricBox label="Trips completed" value={String(metrics.tripsCount)} icon={Route} />
          <MetricBox label="Total distance" value={`${metrics.totalDistance.toLocaleString()} km`} icon={Route} />
          <MetricBox label="Revenue per km" value={fmtKES(metrics.revenuePerKm)} icon={TrendingUp} />
          <MetricBox label="Expense per km" value={fmtKES(metrics.expensePerKm)} icon={TrendingDown} />
        </div>
      </div>

      {/* Monthly trend */}
      {monthly.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">
            Monthly trend (last 12 months)
          </h3>
          <MonthlyChart monthly={monthly} />
        </div>
      )}
    </div>
  );
}

function PLRow({
  label, value, bold, large, tone, note, icon: Icon,
}: {
  label: string;
  value: number;
  bold?: boolean;
  large?: boolean;
  tone: "positive" | "negative" | "muted";
  note?: string;
  icon?: React.ElementType;
}) {
  const colorClass =
    tone === "positive" ? "text-emerald-700" :
    tone === "negative" ? "text-rose-700" :
    "text-slate-500";
  const sizeClass = large ? "text-2xl" : bold ? "text-base" : "text-sm";
  const weightClass = bold || large ? "font-bold" : "font-medium";

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        {Icon && <Icon className="w-4 h-4 text-slate-400 shrink-0" />}
        <span className={`${sizeClass} ${weightClass} ${tone === "muted" ? "text-slate-500" : "text-slate-900"} truncate`}>
          {label}
        </span>
      </div>
      <div className="text-right shrink-0">
        <span className={`${sizeClass} ${weightClass} ${colorClass}`}>
          {value >= 0 ? "" : "−"}{fmtKES(Math.abs(value))}
        </span>
        {note && <p className="text-xs text-slate-500 mt-0.5">{note}</p>}
      </div>
    </div>
  );
}

function MarginCard({ label, value, sub }: { label: string; value: number; sub: string }) {
  const positive = value >= 0;
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex items-start justify-between mb-2">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
        <Percent className={`w-4 h-4 ${positive ? "text-emerald-500" : "text-rose-500"}`} />
      </div>
      <p className={`text-3xl font-bold ${positive ? "text-emerald-600" : "text-rose-600"}`}>
        {fmtPct(value)}
      </p>
      <p className="text-xs text-slate-500 mt-1">{sub}</p>
    </div>
  );
}

function MetricBox({ label, value, icon: Icon }: { label: string; value: string; icon: React.ElementType }) {
  return (
    <div className="border border-slate-200 rounded-lg p-3">
      <div className="flex items-center gap-1.5 mb-1">
        <Icon className="w-3.5 h-3.5 text-slate-400" />
        <p className="text-xs text-slate-500">{label}</p>
      </div>
      <p className="text-sm font-bold text-slate-900">{value}</p>
    </div>
  );
}

function MonthlyChart({ monthly }: { monthly: MonthlyRow[] }) {
  const max = Math.max(1, ...monthly.map((m) => Math.max(m.revenue_confirmed, m.driver_expenses + m.admin_expenses)));
  return (
    <div>
      <div className="flex items-end gap-1 h-40">
        {monthly.map((m) => {
          const revH = Math.max(2, (m.revenue_confirmed / max) * 100);
          const expH = Math.max(2, ((m.driver_expenses + m.admin_expenses) / max) * 100);
          return (
            <div key={m.month} className="flex-1 flex items-end gap-0.5 group relative">
              <div className="flex-1 bg-emerald-500 hover:bg-emerald-600 rounded-t" style={{ height: `${revH}%` }} />
              <div className="flex-1 bg-rose-500 hover:bg-rose-600 rounded-t" style={{ height: `${expH}%` }} />
              <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block bg-slate-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap z-10">
                <p>{fmtMonth(m.month)}</p>
                <p className="text-emerald-300">Revenue: {fmtKES(m.revenue_confirmed)}</p>
                <p className="text-rose-300">Expenses: {fmtKES(m.driver_expenses + m.admin_expenses)}</p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[10px] text-slate-400 mt-2">
        <span>{monthly[0] ? fmtMonth(monthly[0].month) : ""}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500" /> Revenue</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-500" /> Expenses</span>
        </span>
        <span>{monthly[monthly.length - 1] ? fmtMonth(monthly[monthly.length - 1].month) : ""}</span>
      </div>
    </div>
  );
}

/* ==================== REVENUE TAB ==================== */

function RevenueTab({ data }: { data: ReportsData }) {
  const sources = Object.entries(data.revenueBySource).sort(([, a], [, b]) => b - a);
  const total = sources.reduce((s, [, v]) => s + v, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <BigStat label="Total confirmed" value={fmtKES(data.pl.revenue)} tone="emerald" />
        <BigStat label="Pending" value={fmtKES(data.pl.pendingRevenue)} tone="amber" />
        <BigStat label="Sources" value={String(sources.length)} tone="blue" />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 flex items-center gap-2">
          <PieChart className="w-4 h-4" /> Revenue by source
        </h3>
        {sources.length === 0 ? (
          <EmptyReportState message="No revenue recorded in this period" />
        ) : (
          <div className="space-y-3">
            {sources.map(([src, amt]) => {
              const pct = total > 0 ? (amt / total) * 100 : 0;
              return (
                <div key={src}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-slate-900 capitalize">{src}</span>
                    <span className="text-sm font-bold text-slate-900">
                      {fmtKES(amt)} <span className="text-xs text-slate-500 font-normal">({fmtPct(pct)})</span>
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== EXPENSES TAB ==================== */

function ExpensesTab({ data }: { data: ReportsData }) {
  const categories = Object.entries(data.expensesByCategory).sort(([, a], [, b]) => b - a);
  const sources = Object.entries(data.expensesBySource);
  const total = categories.reduce((s, [, v]) => s + v, 0);

  const categoryIcons: Record<string, React.ElementType> = {
    fuel: Fuel,
    repairs: Wrench,
    maintenance: Wrench,
    insurance: Receipt,
    parking: Car,
    tolls: Route,
    driver_allowance: Users,
    other: Receipt,
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <BigStat label="Approved expenses" value={fmtKES(data.pl.expenses)} tone="rose" />
        <BigStat label="Pending" value={fmtKES(data.pl.pendingExpenses)} tone="amber" />
        <BigStat label="Categories" value={String(categories.length)} tone="blue" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">
            By category
          </h3>
          {categories.length === 0 ? (
            <EmptyReportState message="No expenses in this period" />
          ) : (
            <div className="space-y-3">
              {categories.map(([cat, amt]) => {
                const pct = total > 0 ? (amt / total) * 100 : 0;
                const Icon = categoryIcons[cat] || Receipt;
                return (
                  <div key={cat}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="flex items-center gap-2 text-sm font-medium text-slate-900 capitalize">
                        <Icon className="w-3.5 h-3.5 text-slate-400" />
                        {cat.replace(/_/g, " ")}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {fmtKES(amt)} <span className="text-xs text-slate-500 font-normal">({fmtPct(pct)})</span>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-rose-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4">
            By source
          </h3>
          {sources.length === 0 ? (
            <EmptyReportState message="No expenses in this period" />
          ) : (
            <div className="space-y-3">
              {sources.map(([src, amt]) => {
                const pct = total > 0 ? (amt / total) * 100 : 0;
                return (
                  <div key={src}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium text-slate-900 capitalize">{src}</span>
                      <span className="text-sm font-bold text-slate-900">
                        {fmtKES(amt)} <span className="text-xs text-slate-500 font-normal">({fmtPct(pct)})</span>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${src === "driver" ? "bg-blue-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ==================== VEHICLES TAB ==================== */

function VehiclesTab({ data }: { data: ReportsData }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <BigStat label="Fleet size" value={String(data.vehicleCount)} tone="blue" />
        <BigStat
          label="Top profit"
          value={data.topVehicles[0] ? fmtKES(data.topVehicles[0].net_profit) : "—"}
          tone="emerald"
        />
        <BigStat
          label="Avg profit / vehicle"
          value={
            data.topVehicles.length > 0
              ? fmtKES(data.topVehicles.reduce((s, v) => s + Number(v.net_profit), 0) / data.topVehicles.length)
              : "—"
          }
          tone="emerald"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Vehicle profitability (top {data.topVehicles.length})
          </h3>
        </div>
        {data.topVehicles.length === 0 ? (
          <EmptyReportState message="No vehicle data yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr className="text-xs uppercase tracking-wider text-slate-600 text-left">
                  <th className="py-2.5 px-4 font-semibold">Vehicle</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Revenue</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Expenses</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Maintenance</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Fuel</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Net profit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.topVehicles.map((v) => (
                  <tr key={v.vehicle_id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-slate-900">{v.registration_number}</p>
                      <p className="text-xs text-slate-500">{v.make} {v.model}</p>
                    </td>
                    <td className="py-2.5 px-4 text-right text-emerald-700 font-medium">{fmtKES(v.revenue)}</td>
                    <td className="py-2.5 px-4 text-right text-slate-700">{fmtKES(v.expenses)}</td>
                    <td className="py-2.5 px-4 text-right text-slate-700">{fmtKES(v.maintenance)}</td>
                    <td className="py-2.5 px-4 text-right text-slate-700">{fmtKES(v.fuel_cost)}</td>
                    <td className={`py-2.5 px-4 text-right font-bold ${Number(v.net_profit) >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {fmtKES(v.net_profit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== DRIVERS TAB ==================== */

function DriversTab({ data }: { data: ReportsData }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <BigStat label="Active drivers" value={String(data.topDrivers.length)} tone="blue" />
        <BigStat
          label="Top revenue driver"
          value={data.topDrivers[0] ? data.topDrivers[0].name : "—"}
          tone="emerald"
        />
        <BigStat
          label="Total earnings"
          value={fmtKES(data.pl.driverEarnings)}
          tone="amber"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Driver performance (top {data.topDrivers.length})
          </h3>
        </div>
        {data.topDrivers.length === 0 ? (
          <EmptyReportState message="No driver data yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50">
                <tr className="text-xs uppercase tracking-wider text-slate-600 text-left">
                  <th className="py-2.5 px-4 font-semibold">Driver</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Revenue generated</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Driver earnings</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Net to company</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.topDrivers.map((d) => (
                  <tr key={d.driver_id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-slate-900">{d.name}</p>
                      <p className="text-xs text-slate-500 font-mono">{d.code}</p>
                    </td>
                    <td className="py-2.5 px-4 text-right text-emerald-700 font-medium">{fmtKES(d.revenue)}</td>
                    <td className="py-2.5 px-4 text-right text-amber-700 font-medium">{fmtKES(d.earnings)}</td>
                    <td className={`py-2.5 px-4 text-right font-bold ${d.net >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                      {fmtKES(d.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== Shared ==================== */

function BigStat({
  label, value, tone,
}: { label: string; value: string; tone: "emerald" | "rose" | "amber" | "blue" }) {
  const map = {
    emerald: "text-emerald-700",
    rose: "text-rose-700",
    amber: "text-amber-700",
    blue: "text-blue-700",
  };
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">{label}</p>
      <p className={`text-2xl font-bold ${map[tone]}`}>{value}</p>
    </div>
  );
}

function EmptyReportState({ message }: { message: string }) {
  return (
    <div className="text-center py-12">
      <BarChart3 className="w-10 h-10 text-slate-300 mx-auto mb-2" />
      <p className="text-sm text-slate-500">{message}</p>
    </div>
  );
}