// src/app/dashboards/drivers/expenses/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Receipt, PlusCircle, Loader2, AlertTriangle, Filter, X, Camera,
  DollarSign, Fuel, Wrench, Coffee, ParkingSquare, TrendingUp, AlertCircle,
  FileText, Eye, Calendar, Send, Upload, ChevronLeft, ChevronRight,
} from "lucide-react";
import DriverShell from "../../components/driver/DriverShell";

/* ---------- Types ---------- */
interface ExpenseRow {
  id: string;
  expense_reference: string | null;
  expense_date: string;
  amount: number;
  description: string | null;
  status: string;
  payment_status: string;
  receipt_file_path: string | null;
  vendor_name: string | null;
  payment_method: string | null;
  category_id: string;
  expense_categories: { name: string } | { name: string }[] | null;
  vehicles: { registration_number: string } | { registration_number: string }[] | null;
  trips: { trip_reference: string } | { trip_reference: string }[] | null;
  created_at: string;
}

interface Category {
  id: string;
  name: string;
  requires_receipt: boolean;
  spending_limit: number | null;
  is_active: boolean;
}

interface Stats {
  totalSubmitted: number;
  pendingApproval: number;
  approvedUnpaid: number;
  paidTotal: number;
  rejectedCount: number;
}

const fmtKES = (n: number | null | undefined) =>
  `KES ${Number(n ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";

const CATEGORY_ICONS: Record<string, React.ElementType> = {
  fuel: Fuel,
  repairs: Wrench,
  maintenance: Wrench,
  parking: ParkingSquare,
  tolls: TrendingUp,
  driver_allowance: DollarSign,
  accommodation: Coffee,
  meals: Coffee,
  other: Receipt,
};

export default function DriverExpensesPage() {
  const [data, setData] = useState<{ expenses: ExpenseRow[]; total: number; stats: Stats } | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;

  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateRange, setDateRange] = useState<"today" | "week" | "month" | "all">("all");

  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (categoryFilter !== "all") params.set("category", categoryFilter);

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

      const res = await fetch(`/api/driver/expenses?${params}`, { credentials: "include" });
      if (res.status === 401) { window.location.href = "/auth/login"; return; }
      if (!res.ok) throw new Error(`Failed to load expenses (${res.status})`);
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, categoryFilter, dateRange]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/driver/expenses/categories", { credentials: "include" });
      if (res.ok) {
        const json = await res.json();
        setCategories((json.categories ?? []).filter((c: Category) => c.is_active));
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadCategories(); }, [loadCategories]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <DriverShell
      pageTitle="Expenses"
      pageSubtitle={data ? `${data.total} expense${data.total !== 1 ? "s" : ""} recorded` : "Loading…"}
      pageActions={
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
        >
          <PlusCircle className="w-4 h-4" /> Record expense
        </button>
      }
    >
      {error && (
        <div className="mb-4 flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm flex-1">{error}</p>
          <button onClick={() => setError(null)} className="text-rose-500">✕</button>
        </div>
      )}

      {/* KPI cards */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <Stat label="Total submitted" value={fmtKES(data.stats.totalSubmitted)} tone="accent" icon={DollarSign} />
          <Stat label="Pending" value={fmtKES(data.stats.pendingApproval)} tone="warning" icon={Calendar} />
          <Stat label="Approved unpaid" value={fmtKES(data.stats.approvedUnpaid)} tone="warning" icon={FileText} />
          <Stat label="Paid" value={fmtKES(data.stats.paidTotal)} tone="success" icon={Receipt} />
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 flex flex-wrap gap-2 items-center">
        <Filter className="w-4 h-4 text-slate-400" />

        <select
          value={dateRange}
          onChange={(e) => { setDateRange(e.target.value as typeof dateRange); setPage(1); }}
          className="px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
        >
          <option value="all">All time</option>
          <option value="today">Today</option>
          <option value="week">Last 7 days</option>
          <option value="month">Last 30 days</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
        >
          <option value="all">All statuses</option>
          <option value="recorded">Recorded</option>
          <option value="reimbursed">Reimbursed</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
          className="px-3 py-1.5 text-sm border border-slate-200 rounded-md bg-white"
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name.replace(/_/g, " ")}</option>
          ))}
        </select>

        {(dateRange !== "all" || statusFilter !== "all" || categoryFilter !== "all") && (
          <button
            onClick={() => { setDateRange("all"); setStatusFilter("all"); setCategoryFilter("all"); setPage(1); }}
            className="text-xs text-slate-500 hover:text-slate-900 ml-auto"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          </div>
        ) : !data || data.expenses.length === 0 ? (
          <div className="text-center py-12">
            <Receipt className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-500">
              {dateRange !== "all" || statusFilter !== "all" || categoryFilter !== "all"
                ? "No expenses match these filters"
                : "No expenses recorded yet"}
            </p>
            <button
              onClick={() => setShowForm(true)}
              className="mt-3 text-sm text-blue-600 hover:underline"
            >
              Record your first expense
            </button>
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100">
              {data.expenses.map((e) => (
                <ExpenseRowItem key={e.id} expense={e} />
              ))}
            </div>
            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between">
                <p className="text-xs text-slate-500">Page {page} of {totalPages}</p>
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

      {showForm && (
        <ExpenseFormModal
          categories={categories}
          onClose={() => setShowForm(false)}
          onCreated={load}
        />
      )}
    </DriverShell>
  );
}

/* ---------- Row ---------- */
function ExpenseRowItem({ expense }: { expense: ExpenseRow }) {
  const cat = Array.isArray(expense.expense_categories)
    ? expense.expense_categories[0]
    : expense.expense_categories;
  const veh = Array.isArray(expense.vehicles) ? expense.vehicles[0] : expense.vehicles;
  const trip = Array.isArray(expense.trips) ? expense.trips[0] : expense.trips;

  const catName = (cat?.name || "other").toLowerCase();
  const Icon = CATEGORY_ICONS[catName] || Receipt;

  return (
    <div className="p-4 hover:bg-slate-50">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
            <Icon className="w-4 h-4 text-blue-600" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">
              {cat?.name?.replace(/_/g, " ") || "Expense"} · {expense.description || "—"}
            </p>
            <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-1">
              <span>{fmtDate(expense.expense_date)}</span>
              {expense.expense_reference && <span className="font-mono">{expense.expense_reference}</span>}
              {veh?.registration_number && <span>{veh.registration_number}</span>}
              {trip?.trip_reference && <span>{trip.trip_reference}</span>}
              {expense.vendor_name && <span>{expense.vendor_name}</span>}
            </div>
          </div>
        </div>
        <div className="text-right flex-shrink-0">
          <p className="text-sm font-semibold text-slate-900">{fmtKES(expense.amount)}</p>
          <div className="flex items-center gap-1 justify-end mt-1">
            <StatusPill status={expense.status} />
            {expense.payment_status !== "unpaid" && (
              <StatusPill status={expense.payment_status} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Form modal ---------- */
function ExpenseFormModal({
  categories, onClose, onCreated,
}: {
  categories: Category[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    category_id: categories[0]?.id || "",
    amount: "",
    expense_date: new Date().toISOString().split("T")[0],
    description: "",
    payment_method: "cash",
    vendor_name: "",
    receipt_number: "",
    transaction_reference: "",
    notes: "",
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedCategory = categories.find((c) => c.id === form.category_id);

  const uploadReceipt = async (file: File) => {
    setUploadingReceipt(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/driver/expenses/receipt", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Upload failed");
      }
      const data = await res.json();
      setReceiptFile(file);
      setForm((f) => ({ ...f, receipt_number: f.receipt_number || data.url }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploadingReceipt(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);

    if (selectedCategory?.requires_receipt && !receiptFile) {
      setErr("A receipt is required for this category");
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        category_id: form.category_id,
        amount: Number(form.amount),
        expense_date: form.expense_date,
        description: form.description,
        payment_method: form.payment_method,
      };
      if (form.vendor_name) payload.vendor_name = form.vendor_name;
      if (form.receipt_number) payload.receipt_number = form.receipt_number;
      if (form.transaction_reference) payload.transaction_reference = form.transaction_reference;
      if (form.notes) payload.notes = form.notes;
      if (receiptFile) payload.receipt_file_path = form.receipt_number;

      const res = await fetch("/api/driver/expenses", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to record");
      }
      onCreated();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to record");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-xl p-5 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Record expense</h3>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <Field label="Category" required>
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
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Amount (KES)" required>
              <input
                type="number"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                min={0}
                step="0.01"
                required
                className={inputCls}
              />
            </Field>
            <Field label="Date" required>
              <input
                type="date"
                value={form.expense_date}
                onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                required
                className={inputCls}
              />
            </Field>
          </div>

          <Field label="Description" required>
            <input
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
              className={inputCls}
              placeholder="e.g. Fuel at Shell Mombasa Rd"
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Payment method">
              <select
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                className={inputCls}
              >
                <option value="cash">Cash</option>
                <option value="mpesa">M-Pesa</option>
                <option value="card">Card</option>
                <option value="bank">Bank</option>
                <option value="other">Other</option>
              </select>
            </Field>
            <Field label="Vendor">
              <input
                type="text"
                value={form.vendor_name}
                onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
                className={inputCls}
                placeholder="e.g. Shell"
              />
            </Field>
          </div>

          <Field label={`Receipt ${selectedCategory?.requires_receipt ? "(required for this category)" : "(optional)"}`}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadReceipt(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingReceipt}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-sm border border-dashed border-slate-300 rounded-md hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50"
            >
              {uploadingReceipt ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</>
              ) : receiptFile ? (
                <><FileText className="w-4 h-4 text-emerald-600" /> {receiptFile.name}</>
              ) : (
                <><Upload className="w-4 h-4" /> Upload receipt</>
              )}
            </button>
          </Field>

          <Field label="Notes (optional)">
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
            />
          </Field>

          {err && <p className="text-xs text-rose-600">{err}</p>}

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingReceipt}
              className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-md disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Save expense
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------- Helpers ---------- */
const inputCls = "w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500";

const toneMap = {
  accent: "bg-blue-50 text-blue-600",
  success: "bg-emerald-50 text-emerald-600",
  warning: "bg-amber-50 text-amber-600",
  neutral: "bg-slate-100 text-slate-600",
};

function Stat({
  label, value, tone, icon: Icon,
}: { label: string; value: string; tone: keyof typeof toneMap; icon: React.ElementType }) {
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

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs text-slate-600 mb-1">
        {label}{required && <span className="text-rose-500 ml-0.5">*</span>}
      </span>
      {children}
    </label>
  );
}

function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    recorded: "bg-blue-50 text-blue-700 border-blue-200",
    reimbursed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
    cancelled: "bg-slate-100 text-slate-600 border-slate-200",
    unpaid: "bg-amber-50 text-amber-700 border-amber-200",
    paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
    partially_paid: "bg-blue-50 text-blue-700 border-blue-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${map[s] || "bg-slate-100 text-slate-600"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}