// src/app/dashboards/admin/expenses/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Receipt, Wallet, AlertCircle, Clock, Filter, PlusCircle, X,
  ChevronLeft, ChevronRight, Loader2, CheckCircle, XCircle, TrendingUp, Car,
} from "lucide-react";
import AdminShell from "../../components/admin/AdminShell";
import { Card, KpiCard, EmptyState, LoadingState } from "../..//components/admin/ui";

interface Summary {
  totalApproved: number;
  paid: number;
  unpaid: number;
  pending: number;
  rejected: number;
  pendingCount: number;
  vehicleExpenses: number;
}

interface ExpenseRow {
  id: string;
  expense_reference: string | null;
  expense_date: string;
  amount: number;
  description: string | null;
  status: string;
  payment_status: string;
  source: "driver" | "admin";
  receipt_file_path: string | null;
  expense_categories: { name: string } | { name: string }[] | null;
  drivers: { id: string; driver_id: string; full_name: string } | { id: string; driver_id: string; full_name: string }[] | null;
  vehicles: { registration_number: string } | { registration_number: string }[] | null;
  trips: { trip_reference: string } | { trip_reference: string }[] | null;
}

interface CategoryOption {
  id: string;
  name: string;
  is_active: boolean;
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
  const f = new Date(today);
  if (key === "week") { f.setDate(today.getDate() - 7); return { from: toISO(f), to: toISO(today) }; }
  if (key === "month") { f.setDate(1); return { from: toISO(f), to: toISO(today) }; }
  f.setMonth(0); f.setDate(1);
  return { from: toISO(f), to: toISO(today) };
}

export default function AdminExpensesPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [byCategory, setByCategory] = useState<Record<string, number>>({});
  const [bySource, setBySource] = useState<{ driver: number; admin: number } | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [rangeKey, setRangeKey] = useState<RangeKey>("month");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { from, to } = getRange(rangeKey);
      const [sumRes, txRes] = await Promise.all([
        fetch(`/api/admin/expenses/summary?from=${from}&to=${to}`, { credentials: "include" }),
        fetch(
          `/api/admin/expenses/transactions?page=${page}&limit=20&from=${from}&to=${to}` +
            (statusFilter !== "all" ? `&status=${statusFilter}` : "") +
            (sourceFilter !== "all" ? `&source=${sourceFilter}` : ""),
          { credentials: "include" }
        ),
      ]);
      if (sumRes.ok) {
        const data = await sumRes.json();
        setSummary(data.summary);
        setByCategory(data.byCategory);
        setBySource(data.bySource);
      }
      if (txRes.ok) {
        const data = await txRes.json();
        setExpenses(data.expenses ?? []);
        setTotal(data.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, sourceFilter, rangeKey]);

  useEffect(() => { load(); }, [load]);

  const takeAction = async (id: string, action: "approve" | "reject" | "mark_paid") => {
    if (action === "reject" && !confirm("Reject this expense?")) return;
    setActionId(id);
    try {
      const res = await fetch(`/api/admin/expenses/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        alert(body.error || "Failed");
        return;
      }
      await load();
    } finally {
      setActionId(null);
    }
  };

  const txPages = Math.max(1, Math.ceil(total / 20));

  return (
    <AdminShell
      pageTitle="Expenses"
      pageSubtitle={summary ? `${summary.pendingCount} pending` : "Loading…"}
      pageActions={
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
        >
          <PlusCircle className="w-4 h-4" /> Record expense
        </button>
      }
    >
      <div className="mb-5 flex flex-wrap gap-2 items-center">
        <Filter className="w-4 h-4 text-slate-400" />
        {(["today", "week", "month", "year"] as RangeKey[]).map((k) => (
          <button
            key={k}
            onClick={() => { setRangeKey(k); setPage(1); }}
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
        <LoadingState label="Loading expenses…" />
      ) : (
        <div className="space-y-5">
          {summary && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <KpiCard label="Approved" value={fmtKES(summary.totalApproved)} icon={CheckCircle} tone="success" />
              <KpiCard label="Paid" value={fmtKES(summary.paid)} icon={Wallet} tone="success" />
              <KpiCard label="Unpaid" value={fmtKES(summary.unpaid)} icon={Clock} tone="warning" />
              <KpiCard label="Pending" value={fmtKES(summary.pending)} icon={AlertCircle} tone="warning" />
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <Receipt className="w-4 h-4" /> By category
              </h3>
              {Object.keys(byCategory).length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">No data</p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(byCategory).sort(([, a], [, b]) => b - a).map(([cat, amt]) => (
                    <div key={cat} className="flex justify-between text-sm py-1">
                      <span className="text-slate-700 capitalize">{cat.replace(/_/g, " ")}</span>
                      <span className="font-medium">{fmtKES(amt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" /> By source
              </h3>
              {!bySource ? (
                <p className="text-sm text-slate-500 py-6 text-center">No data</p>
              ) : (
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-700">Driver submitted</span>
                    <span className="font-medium">{fmtKES(bySource.driver)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-700">Admin recorded</span>
                    <span className="font-medium">{fmtKES(bySource.admin)}</span>
                  </div>
                  {summary && summary.vehicleExpenses > 0 && (
                    <div className="flex justify-between text-sm pt-2 border-t border-slate-100">
                      <span className="text-slate-700 flex items-center gap-1">
                        <Car className="w-3 h-3" /> Vehicle-linked
                      </span>
                      <span className="font-medium">{fmtKES(summary.vehicleExpenses)}</span>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>

          <Card>
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Expenses ({total})</h3>
              <div className="flex gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                  className="px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="paid">Paid</option>
                </select>
                <select
                  value={sourceFilter}
                  onChange={(e) => { setSourceFilter(e.target.value); setPage(1); }}
                  className="px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
                >
                  <option value="all">All sources</option>
                  <option value="driver">Driver</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            {expenses.length === 0 ? (
              <EmptyState icon={Receipt} title="No expenses" description="No expenses in this period." />
            ) : (
              <>
                <div className="divide-y divide-slate-100">
                  {expenses.map((e) => {
                    const cat = Array.isArray(e.expense_categories) ? e.expense_categories[0] : e.expense_categories;
                    const driver = Array.isArray(e.drivers) ? e.drivers[0] : e.drivers;
                    const vehicle = Array.isArray(e.vehicles) ? e.vehicles[0] : e.vehicles;
                    const trip = Array.isArray(e.trips) ? e.trips[0] : e.trips;
                    const isBusy = actionId === e.id;

                    return (
                      <div key={e.id} className="py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-medium text-slate-900 capitalize">
                                {cat?.name?.replace(/_/g, " ") || "Expense"}
                              </p>
                              <StatusPill status={e.status} />
                              <StatusPill status={e.payment_status} />
                              <span className="text-xs text-slate-500 uppercase">{e.source}</span>
                            </div>
                            <p className="text-sm text-slate-700 mt-0.5">{e.description || "—"}</p>
                            <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-1">
                              <span>{fmtDate(e.expense_date)}</span>
                              {e.expense_reference && <span className="font-mono">{e.expense_reference}</span>}
                              {driver && <span>{driver.full_name} ({driver.driver_id})</span>}
                              {vehicle && <span>{vehicle.registration_number}</span>}
                              {trip && <span>{trip.trip_reference}</span>}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-semibold text-slate-900">{fmtKES(e.amount)}</p>
                            <div className="flex gap-1 mt-1 justify-end">
                              {(e.status === "pending" || e.status === "recorded") && (
                                <>
                                  <button
                                    onClick={() => takeAction(e.id, "approve")}
                                    disabled={isBusy}
                                    className="px-2 py-1 text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 rounded hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center gap-1"
                                    title="Approve"
                                  >
                                    {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />}
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => takeAction(e.id, "reject")}
                                    disabled={isBusy}
                                    className="px-2 py-1 text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded hover:bg-rose-100 disabled:opacity-50 inline-flex items-center gap-1"
                                    title="Reject"
                                  >
                                    <XCircle className="w-3 h-3" /> Reject
                                  </button>
                                </>
                              )}
                              {e.status === "approved" && e.payment_status !== "paid" && (
                                <button
                                  onClick={() => takeAction(e.id, "mark_paid")}
                                  disabled={isBusy}
                                  className="px-2 py-1 text-xs bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 disabled:opacity-50 inline-flex items-center gap-1"
                                  title="Mark as paid"
                                >
                                  {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wallet className="w-3 h-3" />}
                                  Mark paid
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {txPages > 1 && (
                  <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
                    <p className="text-xs text-slate-500">Page {page} of {txPages}</p>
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
                        onClick={() => setPage((p) => Math.min(txPages, p + 1))}
                        disabled={page >= txPages}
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
      )}

      {showForm && <ExpenseFormModal onClose={() => setShowForm(false)} onCreated={load} />}
    </AdminShell>
  );
}

function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    recorded: "bg-blue-50 text-blue-700 border-blue-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
    cancelled: "bg-slate-100 text-slate-600 border-slate-200",
    unpaid: "bg-amber-50 text-amber-700 border-amber-200",
    partially_paid: "bg-blue-50 text-blue-700 border-blue-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${map[s] || "bg-slate-100 text-slate-600"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}

function ExpenseFormModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [form, setForm] = useState({
    category_id: "",
    amount: "",
    expense_date: new Date().toISOString().split("T")[0],
    description: "",
    payment_method: "cash",
    payment_status: "unpaid" as "unpaid" | "paid",
    vendor_name: "",
    notes: "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/driver/expenses/categories", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : { categories: [] }))
      .then((d: { categories?: CategoryOption[] }) => {
        const cats = (d.categories ?? []).filter((c) => c.is_active);
        setCategories(cats);
        if (cats.length > 0) {
          setForm((f) => (f.category_id ? f : { ...f, category_id: cats[0].id }));
        }
      });
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/expenses", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_id: form.category_id,
          amount: Number(form.amount),
          expense_date: form.expense_date,
          description: form.description,
          payment_method: form.payment_method,
          payment_status: form.payment_status,
          vendor_name: form.vendor_name || undefined,
          notes: form.notes || undefined,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed");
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
      <div className="bg-white rounded-xl p-5 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Record admin expense</h3>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <label className="block">
            <span className="block text-xs text-slate-600 mb-1">Category <span className="text-rose-500">*</span></span>
            <select
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              className={inputCls}
              required
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name.replace(/_/g, " ")}</option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-xs text-slate-600 mb-1">Amount (KES) <span className="text-rose-500">*</span></span>
              <input type="number" min={0} step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={inputCls} />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-600 mb-1">Date <span className="text-rose-500">*</span></span>
              <input type="date" required value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} className={inputCls} />
            </label>
          </div>

          <label className="block">
            <span className="block text-xs text-slate-600 mb-1">Description <span className="text-rose-500">*</span></span>
            <input type="text" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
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
              <select
                value={form.payment_status}
                onChange={(e) => setForm({ ...form, payment_status: e.target.value as "unpaid" | "paid" })}
                className={inputCls}
              >
                <option value="unpaid">Unpaid</option>
                <option value="paid">Paid</option>
              </select>
            </label>
          </div>

          <label className="block">
            <span className="block text-xs text-slate-600 mb-1">Vendor</span>
            <input type="text" value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} className={inputCls} />
          </label>

          <label className="block">
            <span className="block text-xs text-slate-600 mb-1">Notes</span>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={inputCls} />
          </label>

          {err && <p className="text-xs text-rose-600">{err}</p>}

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-md disabled:opacity-50">
              {busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const inputCls = "w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500";