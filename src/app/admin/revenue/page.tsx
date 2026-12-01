// src/app/dashboards/admin/revenue/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import {
  DollarSign, Wallet, AlertCircle, Receipt, TrendingUp, Loader2,
  Filter, PlusCircle, X, ChevronLeft, ChevronRight, Calendar,
} from "lucide-react";
import AdminShell from "../..//components/admin/AdminShell";
import { Card, KpiCard, EmptyState, LoadingState, ErrorState } from "../../components/admin/ui";

interface Summary {
  grossRevenue: number;
  revenueCollected: number;
  outstandingReceivables: number;
  operatingExpenses: number;
  driverEarningsPayable: number;
  netOperatingResult: number;
  pendingRevenue: number;
  reversedRevenue: number;
  earningsApproved: number;
  earningsPaid: number;
  earningsPending: number;
  expensesPaid: number;
  expensesPending: number;
  driverPaymentsPaid: number;
  tripsCompleted: number;
  tripsPending: number;
}

interface DailyRow {
  day: string;
  revenue_confirmed: number;
  revenue_pending: number;
  driver_expenses: number;
  admin_expenses: number;
  driver_earnings_earned: number;
  driver_payments_paid: number;
}

interface SummaryResponse {
  range: { from: string; to: string };
  summary: Summary;
  bySource: Record<string, number>;
  byCategory: Record<string, number>;
  dailySeries: DailyRow[];
  reconciliation: Record<string, number>;
}

interface TxRow {
  id: string;
  type: "revenue" | "expense" | "driver_earning" | "driver_payment";
  reference: string | null;
  date: string;
  description: string;
  amount: number;
  status: string;
  party: string | null;
}

const fmtKES = (n: number | null | undefined) =>
  `KES ${Number(n ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";

type RangeKey = "today" | "week" | "month" | "last_month" | "year" | "custom";

function getRange(key: RangeKey, customFrom?: string, customTo?: string): { from: string; to: string } {
  const today = new Date();
  const toISO = (d: Date) => d.toISOString().split("T")[0];
  if (key === "custom") return { from: customFrom || toISO(today), to: customTo || toISO(today) };
  if (key === "today") return { from: toISO(today), to: toISO(today) };
  const f = new Date(today);
  if (key === "week") { f.setDate(today.getDate() - 7); return { from: toISO(f), to: toISO(today) }; }
  if (key === "month") { f.setDate(1); return { from: toISO(f), to: toISO(today) }; }
  if (key === "last_month") {
    const lm = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lme = new Date(today.getFullYear(), today.getMonth(), 0);
    return { from: toISO(lm), to: toISO(lme) };
  }
  f.setMonth(0); f.setDate(1);
  return { from: toISO(f), to: toISO(today) };
}

export default function AdminRevenuePage() {
  const [data, setData] = useState<SummaryResponse | null>(null);
  const [txs, setTxs] = useState<TxRow[]>([]);
  const [txTotal, setTxTotal] = useState(0);
  const [txPage, setTxPage] = useState(1);
  const [txType, setTxType] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRevenueForm, setShowRevenueForm] = useState(false);

  const [rangeKey, setRangeKey] = useState<RangeKey>("month");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = getRange(rangeKey, customFrom, customTo);

      const sumRes = await fetch(`/api/admin/revenue/summary?from=${from}&to=${to}`, { credentials: "include" });
      if (!sumRes.ok) throw new Error(`Failed to load summary (${sumRes.status})`);
      setData(await sumRes.json());

      const txParams = new URLSearchParams({ page: String(txPage), limit: "20", from, to });
      if (txType !== "all") txParams.set("type", txType);
      const txRes = await fetch(`/api/admin/revenue/transactions?${txParams}`, { credentials: "include" });
      if (txRes.ok) {
        const txData = await txRes.json();
        setTxs(txData.transactions ?? []);
        setTxTotal(txData.total ?? 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load revenue");
    } finally {
      setLoading(false);
    }
  }, [rangeKey, customFrom, customTo, txPage, txType]);

  useEffect(() => { load(); }, [load]);

  const txPages = Math.max(1, Math.ceil(txTotal / 20));

  return (
    <AdminShell
      pageTitle="Revenue"
      pageSubtitle={data ? `${fmtDate(data.range.from)} – ${fmtDate(data.range.to)}` : "Loading…"}
      pageActions={
        <button
          onClick={() => setShowRevenueForm(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
        >
          <PlusCircle className="w-4 h-4" /> Record revenue
        </button>
      }
    >
      {error && (
        <div className="mb-4 flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm flex-1">{error}</p>
          <button onClick={() => setError(null)} className="text-rose-500">✕</button>
        </div>
      )}

      {/* Range filter */}
      <div className="mb-5 flex flex-wrap gap-2 items-center">
        <Filter className="w-4 h-4 text-slate-400" />
        {(["today", "week", "month", "last_month", "year", "custom"] as RangeKey[]).map((k) => (
          <button
            key={k}
            onClick={() => { setRangeKey(k); setTxPage(1); }}
            className={`px-3 py-1.5 text-sm rounded-md border transition ${
              rangeKey === k
                ? "bg-blue-600 text-white border-blue-600"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {k === "last_month" ? "Last month" : k.charAt(0).toUpperCase() + k.slice(1)}
          </button>
        ))}
        {rangeKey === "custom" && (
          <div className="flex items-center gap-2 ml-2">
            <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="px-2 py-1 text-sm border border-slate-200 rounded-md" />
            <span className="text-slate-400 text-sm">→</span>
            <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="px-2 py-1 text-sm border border-slate-200 rounded-md" />
          </div>
        )}
      </div>

      {loading ? (
        <LoadingState label="Loading financial data…" />
      ) : data ? (
        <div className="space-y-5">
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label="Gross revenue" value={fmtKES(data.summary.grossRevenue)} icon={DollarSign} tone="accent" />
            <KpiCard label="Collected" value={fmtKES(data.summary.revenueCollected)} icon={Wallet} tone="success" />
            <KpiCard label="Outstanding" value={fmtKES(data.summary.outstandingReceivables)} icon={AlertCircle} tone="warning" />
            <KpiCard label="Operating expenses" value={fmtKES(data.summary.operatingExpenses)} icon={Receipt} tone="warning" />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label="Driver earnings payable" value={fmtKES(data.summary.driverEarningsPayable)} icon={Wallet} tone="warning" />
            <KpiCard label={`Net result ${data.summary.netOperatingResult >= 0 ? "▲" : "▼"}`} value={fmtKES(Math.abs(data.summary.netOperatingResult))} icon={TrendingUp} tone={data.summary.netOperatingResult >= 0 ? "success" : "danger"} />
            <KpiCard label="Pending revenue" value={fmtKES(data.summary.pendingRevenue)} icon={Calendar} tone="neutral" />
            <KpiCard label="Trips completed" value={String(data.summary.tripsCompleted)} icon={Receipt} tone="neutral" />
          </div>

          {/* Chart */}
          <Card>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Revenue vs expenses — daily</h3>
            <RevenueChart data={data.dailySeries} />
          </Card>

          {/* Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">By revenue source</h3>
              {Object.keys(data.bySource).length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No revenue recorded</p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(data.bySource).sort(([, a], [, b]) => b - a).map(([source, amount]) => (
                    <div key={source} className="flex justify-between items-center text-sm py-1.5">
                      <span className="text-slate-700 capitalize">{source}</span>
                      <span className="font-medium">{fmtKES(amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">By expense category</h3>
              {Object.keys(data.byCategory).length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No expenses recorded</p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(data.byCategory).sort(([, a], [, b]) => b - a).map(([cat, amount]) => (
                    <div key={cat} className="flex justify-between items-center text-sm py-1.5">
                      <span className="text-slate-700 capitalize">{cat.replace(/_/g, " ")}</span>
                      <span className="font-medium">{fmtKES(amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Transactions */}
          <Card>
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Transactions</h3>
              <select
                value={txType}
                onChange={(e) => { setTxType(e.target.value); setTxPage(1); }}
                className="px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
              >
                <option value="all">All types</option>
                <option value="revenue">Revenue</option>
                <option value="expense">Expense</option>
                <option value="driver_earning">Driver earning</option>
                <option value="driver_payment">Driver payment</option>
              </select>
            </div>

            {txs.length === 0 ? (
              <EmptyState icon={Receipt} title="No transactions" description="No financial activity in this period." />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 text-left">
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Description</th>
                        <th className="py-2 pr-3">Party</th>
                        <th className="py-2 pr-3 text-right">Amount</th>
                        <th className="py-2 pr-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {txs.map((tx) => (
                        <tr key={`${tx.type}-${tx.id}`}>
                          <td className="py-2 pr-3">
                            <TypePill type={tx.type} />
                          </td>
                          <td className="py-2 pr-3 text-slate-600">{fmtDate(tx.date)}</td>
                          <td className="py-2 pr-3 text-slate-900">{tx.description}</td>
                          <td className="py-2 pr-3 text-slate-600">{tx.party || "—"}</td>
                          <td className={`py-2 pr-3 text-right font-medium ${tx.amount >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                            {tx.amount >= 0 ? "+" : ""}{fmtKES(tx.amount)}
                          </td>
                          <td className="py-2 pr-3"><StatusPill status={tx.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {txPages > 1 && (
                  <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
                    <p className="text-xs text-slate-500">Page {txPage} of {txPages}</p>
                    <div className="flex gap-1">
                      <button
                        onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                        disabled={txPage <= 1}
                        className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-50"
                        aria-label="Previous"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setTxPage((p) => Math.min(txPages, p + 1))}
                        disabled={txPage >= txPages}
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
          </Card>
        </div>
      ) : null}

      {showRevenueForm && (
        <RevenueFormModal onClose={() => setShowRevenueForm(false)} onCreated={load} />
      )}
    </AdminShell>
  );
}

/* ---------- Subcomponents ---------- */
function RevenueChart({ data }: { data: DailyRow[] }) {
  if (!data || data.length === 0) {
    return <EmptyState icon={TrendingUp} title="No data yet" description="Record revenue and expenses to see this chart." />;
  }
  const shown = data.slice(-30);
  const maxVal = Math.max(
    1,
    ...shown.map((d) => Math.max(d.revenue_confirmed, d.driver_expenses + d.admin_expenses))
  );

  return (
    <div>
      <div className="flex items-end gap-1 h-40">
        {shown.map((d) => {
          const revH = Math.max(2, (d.revenue_confirmed / maxVal) * 100);
          const expH = Math.max(2, ((d.driver_expenses + d.admin_expenses) / maxVal) * 100);
          return (
            <div key={d.day} className="flex-1 flex items-end gap-0.5 group relative">
              <div className="flex-1 bg-emerald-500 hover:bg-emerald-600 rounded-t" style={{ height: `${revH}%` }} title={`Revenue: ${fmtKES(d.revenue_confirmed)}`} />
              <div className="flex-1 bg-rose-500 hover:bg-rose-600 rounded-t" style={{ height: `${expH}%` }} title={`Expenses: ${fmtKES(d.driver_expenses + d.admin_expenses)}`} />
            </div>
          );
        })}
      </div>
      <div className="flex justify-between text-[10px] text-slate-400 mt-2">
        <span>{fmtDate(shown[0]?.day)}</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500" /> Revenue</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-500" /> Expenses</span>
        </span>
        <span>{fmtDate(shown[shown.length - 1]?.day)}</span>
      </div>
    </div>
  );
}

function TypePill({ type }: { type: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    revenue: { label: "Revenue", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
    expense: { label: "Expense", cls: "bg-rose-50 text-rose-700 border-rose-200" },
    driver_earning: { label: "Earning", cls: "bg-amber-50 text-amber-700 border-amber-200" },
    driver_payment: { label: "Payment", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  };
  const cfg = map[type] || { label: type, cls: "bg-slate-100 text-slate-600" };
  return <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${cfg.cls}`}>{cfg.label}</span>;
}

function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    recorded: "bg-blue-50 text-blue-700 border-blue-200",
    estimated: "bg-blue-50 text-blue-700 border-blue-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
    reversed: "bg-slate-100 text-slate-600 border-slate-200",
    cancelled: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${map[s] || "bg-slate-100 text-slate-600"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}

/* ---------- Manual revenue form ---------- */
function RevenueFormModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    amount: "",
    revenue_date: new Date().toISOString().split("T")[0],
    source: "contract",
    description: "",
    payment_method: "cash",
    payment_status: "confirmed",
    reference_number: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/revenue", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(form.amount),
          revenue_date: form.revenue_date,
          source: form.source,
          description: form.description || undefined,
          payment_method: form.payment_method,
          payment_status: form.payment_status,
          reference_number: form.reference_number || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to record revenue");
      }
      onCreated();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-xl p-5 w-full max-w-md">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Record revenue</h3>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-xs text-slate-600 mb-1">Amount (KES) <span className="text-rose-500">*</span></span>
              <input type="number" min={0} step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputCls} />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-600 mb-1">Date <span className="text-rose-500">*</span></span>
              <input type="date" required value={form.revenue_date} onChange={(e) => setForm({ ...form, revenue_date: e.target.value })} className={inputCls} />
            </label>
          </div>

          <label className="block">
            <span className="block text-xs text-slate-600 mb-1">Source</span>
            <select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className={inputCls}>
              <option value="fare">Fare</option>
              <option value="charter">Charter</option>
              <option value="contract">Contract</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-xs text-slate-600 mb-1">Description</span>
            <input type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} placeholder="e.g. Monthly contract with Acme Ltd" />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-xs text-slate-600 mb-1">Payment method</span>
              <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className={inputCls}>
                <option value="cash">Cash</option>
                <option value="mpesa">M-Pesa</option>
                <option value="bank">Bank</option>
                <option value="card">Card</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs text-slate-600 mb-1">Payment status</span>
              <select value={form.payment_status} onChange={(e) => setForm({ ...form, payment_status: e.target.value })} className={inputCls}>
                <option value="confirmed">Confirmed (collected)</option>
                <option value="pending">Pending (not yet collected)</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="block text-xs text-slate-600 mb-1">Reference number</span>
            <input type="text" value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} className={inputCls} />
          </label>

          {err && <p className="text-xs text-rose-600">{err}</p>}

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md">Cancel</button>
            <button type="submit" disabled={busy} className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-md disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Record revenue"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const inputCls = "w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500";