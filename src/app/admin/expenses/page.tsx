// src/app/dashboards/admin/expenses/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  Receipt, Wallet, AlertCircle, Clock, Filter, PlusCircle, X,
  ChevronLeft, ChevronRight, Loader2, CheckCircle, XCircle, TrendingUp,
  Car, ChevronDown, Check, MoreHorizontal, FileText, Paperclip, User,
} from "lucide-react";
import AdminShell from "../../components/admin/AdminShell";
import { Card, KpiCard, EmptyState, LoadingState, ErrorState } from "../../components/admin/ui";

/* ----------------------------- Types ----------------------------- */
interface Summary {
  totalApproved: number;
  paid: number;
  unpaid: number;
  pending: number;
  rejected: number;
  pendingCount: number;
  vehicleExpenses: number;
}

type Rel<T> = T | T[] | null;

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
  expense_categories: Rel<{ name: string }>;
  drivers: Rel<{ id: string; driver_id: string; full_name: string }>;
  vehicles: Rel<{ registration_number: string }>;
  trips: Rel<{ trip_reference: string }>;
}

interface CategoryOption {
  id: string;
  name: string;
  is_active: boolean;
}

type RangeKey = "today" | "week" | "month" | "year";

/* --------------------------- Utilities --------------------------- */
const fmtKES = (n: number | null | undefined) =>
  `KES ${Number(n ?? 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
const fmtKESShort = (n: number | null | undefined) => {
  const v = Number(n ?? 0);
  if (Math.abs(v) >= 1_000_000) return `KES ${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 1_000) return `KES ${(v / 1_000).toFixed(1)}K`;
  return fmtKES(v);
};
const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtDateShort = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short" }) : "—";

const one = <T,>(v: Rel<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v);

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

const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "7 days" },
  { key: "month", label: "This month" },
  { key: "year", label: "This year" },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "paid", label: "Paid" },
];

const SOURCE_OPTIONS = [
  { value: "all", label: "All sources" },
  { value: "driver", label: "Driver" },
  { value: "admin", label: "Admin" },
];

/* ----------------------------- Page ------------------------------ */
export default function AdminExpensesPage() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rangeKey = (searchParams.get("range") as RangeKey) || "month";
  const statusFilter = searchParams.get("status") || "all";
  const sourceFilter = searchParams.get("source") || "all";
  const page = Number(searchParams.get("page") || 1);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      Object.entries(patch).forEach(([k, v]) => {
        if (v === null || v === "" || v === "all" || v === "1") next.delete(k);
        else next.set(k, v);
      });
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [searchParams, pathname, router]
  );

  const [summary, setSummary] = useState<Summary | null>(null);
  const [byCategory, setByCategory] = useState<Record<string, number>>({});
  const [bySource, setBySource] = useState<{ driver: number; admin: number } | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [confirmReject, setConfirmReject] = useState<ExpenseRow | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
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

      if (sumRes.status === 401) { router.replace("/auth/login"); return; }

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
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load expenses");
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, sourceFilter, rangeKey, router]);

  useEffect(() => { load(); }, [load]);

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const takeAction = async (id: string, action: "approve" | "reject" | "mark_paid") => {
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
        setToast(body.error || "Action failed");
        return;
      }
      const label =
        action === "approve" ? "approved" : action === "reject" ? "rejected" : "marked as paid";
      setToast(`Expense ${label}`);
      await load();
    } finally {
      setActionId(null);
      setConfirmReject(null);
    }
  };

  const txPages = Math.max(1, Math.ceil(total / 20));
  const hasFilters = statusFilter !== "all" || sourceFilter !== "all";

  return (
    <AdminShell
      pageTitle="Expenses"
      pageSubtitle={
        summary
          ? summary.pendingCount > 0
            ? `${summary.pendingCount} pending approval`
            : "All caught up"
          : "Loading…"
      }
      pageActions={
        <button
          onClick={() => setShowForm(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 text-sm font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        >
          <PlusCircle className="w-4 h-4" />
          <span className="hidden sm:inline">Record expense</span>
          <span className="sm:hidden">Record</span>
        </button>
      }
    >
      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 bg-slate-900 text-white text-sm rounded-lg shadow-lg flex items-center gap-2 animate-in slide-in-from-bottom"
        >
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          {toast}
        </div>
      )}

      {/* Sticky range filter */}
      <div className="sticky top-0 z-20 -mx-4 md:-mx-6 px-4 md:px-6 py-3 mb-4 bg-white/95 backdrop-blur border-b border-slate-100">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1">
          {RANGE_OPTIONS.map((o) => (
            <button
              key={o.key}
              onClick={() => updateParams({ range: o.key, page: null })}
              className={`flex-shrink-0 px-3 py-2 text-sm rounded-lg border transition-colors whitespace-nowrap min-h-[38px] ${
                rangeKey === o.key
                  ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading expenses…" />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (
        <div className="space-y-5">
          {/* KPIs */}
          {summary && (
            <div>
              <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                Approval status
              </h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <KpiCard label="Approved" value={fmtKESShort(summary.totalApproved)} icon={CheckCircle} tone="success" />
                <KpiCard label="Paid" value={fmtKESShort(summary.paid)} icon={Wallet} tone="success" />
                <KpiCard label="Unpaid" value={fmtKESShort(summary.unpaid)} icon={Clock} tone="warning" />
                <KpiCard
                  label={`Pending${summary.pendingCount > 0 ? ` (${summary.pendingCount})` : ""}`}
                  value={fmtKESShort(summary.pending)}
                  icon={AlertCircle}
                  tone={summary.pendingCount > 0 ? "danger" : "neutral"}
                />
              </div>
            </div>
          )}

          {/* Breakdowns */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <BreakdownCard
              title="By category"
              icon={Receipt}
              data={byCategory}
              formatKey={(k) => k.replace(/_/g, " ")}
              emptyLabel="No data"
              tone="rose"
            />

            <Card>
              <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" /> By source
              </h3>
              {!bySource ? (
                <p className="text-sm text-slate-500 py-6 text-center">No data</p>
              ) : (
                <div className="space-y-3">
                  <SourceBar label="Driver submitted" value={bySource.driver} total={bySource.driver + bySource.admin} color="bg-blue-500" />
                  <SourceBar label="Admin recorded" value={bySource.admin} total={bySource.driver + bySource.admin} color="bg-slate-500" />
                  {summary && summary.vehicleExpenses > 0 && (
                    <div className="flex justify-between text-sm pt-3 border-t border-slate-100">
                      <span className="text-slate-700 flex items-center gap-1.5">
                        <Car className="w-3.5 h-3.5" /> Vehicle-linked
                      </span>
                      <span className="font-medium tabular-nums">{fmtKESShort(summary.vehicleExpenses)}</span>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>

          {/* Expenses list */}
          <Card>
            <div className="flex flex-col gap-3 mb-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Expenses <span className="text-slate-400 font-normal">({total})</span>
                  </h3>
                </div>
              </div>

              {/* Filters */}
              <div className="flex gap-2 -mx-1 px-1 overflow-x-auto scrollbar-hide">
                <FilterSelect
                  value={statusFilter}
                  onChange={(v) => updateParams({ status: v, page: null })}
                  options={STATUS_OPTIONS}
                  label="Status"
                />
                <FilterSelect
                  value={sourceFilter}
                  onChange={(v) => updateParams({ source: v, page: null })}
                  options={SOURCE_OPTIONS}
                  label="Source"
                />
                {hasFilters && (
                  <button
                    onClick={() => updateParams({ status: null, source: null, page: null })}
                    className="flex-shrink-0 inline-flex items-center gap-1 px-3 py-2 text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
                  >
                    <X className="w-3.5 h-3.5" /> Clear
                  </button>
                )}
              </div>
            </div>

            {expenses.length === 0 ? (
              <EmptyState
                icon={Receipt}
                title={hasFilters ? "No expenses match" : "No expenses"}
                description={hasFilters ? "Try clearing filters." : "No expenses in this period."}
                action={
                  hasFilters ? (
                    <button
                      onClick={() => updateParams({ status: null, source: null, page: null })}
                      className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium"
                    >
                      <X className="w-4 h-4" /> Clear filters
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500 text-left">
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Date</th>
                        <th className="py-2 pr-3">Description</th>
                        <th className="py-2 pr-3">Party</th>
                        <th className="py-2 pr-3 text-right">Amount</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expenses.map((e) => (
                        <ExpenseTableRow
                          key={e.id}
                          expense={e}
                          busy={actionId === e.id}
                          onApprove={() => takeAction(e.id, "approve")}
                          onReject={() => setConfirmReject(e)}
                          onMarkPaid={() => takeAction(e.id, "mark_paid")}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card list */}
                <div className="md:hidden divide-y divide-slate-100">
                  {expenses.map((e) => (
                    <ExpenseMobileCard
                      key={e.id}
                      expense={e}
                      busy={actionId === e.id}
                      onApprove={() => takeAction(e.id, "approve")}
                      onReject={() => setConfirmReject(e)}
                      onMarkPaid={() => takeAction(e.id, "mark_paid")}
                    />
                  ))}
                </div>

                {/* Pagination */}
                {txPages > 1 && (
                  <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between">
                    <p className="text-xs text-slate-500">
                      Page <span className="font-medium text-slate-700">{page}</span> of {txPages}
                    </p>
                    <div className="flex gap-1">
                      <button
                        onClick={() => updateParams({ page: String(Math.max(1, page - 1)) })}
                        disabled={page <= 1}
                        className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => updateParams({ page: String(Math.min(txPages, page + 1)) })}
                        disabled={page >= txPages}
                        className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        aria-label="Next page"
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

      {/* Reject confirmation */}
      {confirmReject && (
        <ConfirmDialog
          title="Reject this expense?"
          description={`${confirmReject.expense_reference || "This expense"} for ${fmtKES(confirmReject.amount)} will be marked as rejected.`}
          confirmLabel="Reject"
          danger
          onCancel={() => setConfirmReject(null)}
          onConfirm={() => takeAction(confirmReject.id, "reject")}
          busy={actionId === confirmReject.id}
        />
      )}

      {showForm && (
        <ExpenseFormModal onClose={() => setShowForm(false)} onCreated={load} />
      )}
    </AdminShell>
  );
}

/* --------------------------- Sub-components --------------------------- */

function ExpenseTableRow({
  expense: e, busy, onApprove, onReject, onMarkPaid,
}: {
  expense: ExpenseRow;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onMarkPaid: () => void;
}) {
  const cat = one(e.expense_categories);
  const driver = one(e.drivers);
  const vehicle = one(e.vehicles);
  const trip = one(e.trips);

  return (
    <tr className="hover:bg-slate-50/70 transition-colors">
      <td className="py-2.5 pr-3">
        <p className="text-sm font-medium text-slate-900 capitalize whitespace-nowrap">
          {cat?.name?.replace(/_/g, " ") || "Expense"}
        </p>
        <div className="flex gap-1 mt-0.5">
          <SourceBadge source={e.source} />
          {e.receipt_file_path && (
            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
              <Paperclip className="w-2.5 h-2.5" /> Receipt
            </span>
          )}
        </div>
      </td>
      <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap tabular-nums text-xs">
        {fmtDate(e.expense_date)}
      </td>
      <td className="py-2.5 pr-3 text-slate-900 max-w-[240px]">
        <p className="truncate">{e.description || "—"}</p>
        {e.expense_reference && (
          <p className="text-[10px] font-mono text-slate-400">{e.expense_reference}</p>
        )}
      </td>
      <td className="py-2.5 pr-3 text-slate-600 max-w-[160px]">
        {driver ? (
          <>
            <p className="truncate text-xs">{driver.full_name}</p>
            {vehicle && <p className="text-[10px] text-slate-400 font-mono">{vehicle.registration_number}</p>}
          </>
        ) : vehicle ? (
          <p className="text-xs font-mono">{vehicle.registration_number}</p>
        ) : (
          <span className="text-slate-400">—</span>
        )}
        {trip && <p className="text-[10px] text-slate-400 font-mono">{trip.trip_reference}</p>}
      </td>
      <td className="py-2.5 pr-3 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
        {fmtKES(e.amount)}
      </td>
      <td className="py-2.5 pr-3">
        <div className="flex flex-col gap-1 items-start">
          <StatusPill status={e.status} />
          <StatusPill status={e.payment_status} />
        </div>
      </td>
      <td className="py-2.5 pr-3">
        <div className="flex items-center justify-end gap-1">
          <RowActions
            expense={e}
            busy={busy}
            onApprove={onApprove}
            onReject={onReject}
            onMarkPaid={onMarkPaid}
            compact
          />
        </div>
      </td>
    </tr>
  );
}

function ExpenseMobileCard({
  expense: e, busy, onApprove, onReject, onMarkPaid,
}: {
  expense: ExpenseRow;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onMarkPaid: () => void;
}) {
  const cat = one(e.expense_categories);
  const driver = one(e.drivers);
  const vehicle = one(e.vehicles);

  return (
    <div className="py-3.5 first:pt-0 last:pb-0">
      {/* Header row: category + amount */}
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <p className="text-sm font-semibold text-slate-900 capitalize">
              {cat?.name?.replace(/_/g, " ") || "Expense"}
            </p>
            <SourceBadge source={e.source} />
          </div>
          <p className="text-sm text-slate-700 line-clamp-2">{e.description || "—"}</p>
        </div>
        <p className="text-base font-bold text-slate-900 tabular-nums whitespace-nowrap">
          {fmtKES(e.amount)}
        </p>
      </div>

      {/* Metadata */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mb-2.5">
        <span className="tabular-nums">{fmtDateShort(e.expense_date)}</span>
        {driver && (
          <span className="flex items-center gap-1">
            <User className="w-3 h-3" />
            {driver.full_name}
          </span>
        )}
        {vehicle && (
          <span className="flex items-center gap-1 font-mono">
            <Car className="w-3 h-3" />
            {vehicle.registration_number}
          </span>
        )}
        {e.expense_reference && (
          <span className="font-mono text-slate-400">{e.expense_reference}</span>
        )}
      </div>

      {/* Status + actions row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <StatusPill status={e.status} />
          <StatusPill status={e.payment_status} />
        </div>
        <RowActions
          expense={e}
          busy={busy}
          onApprove={onApprove}
          onReject={onReject}
          onMarkPaid={onMarkPaid}
        />
      </div>
    </div>
  );
}

function RowActions({
  expense: e, busy, onApprove, onReject, onMarkPaid, compact = false,
}: {
  expense: ExpenseRow;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onMarkPaid: () => void;
  compact?: boolean;
}) {
  const btnBase =
    "inline-flex items-center justify-center gap-1 font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1";
  const size = compact ? "px-2 py-1 text-xs" : "px-3 py-2 text-xs min-h-[36px]";

  const canApprove = e.status === "pending" || e.status === "recorded";
  const canMarkPaid = e.status === "approved" && e.payment_status !== "paid";

  if (!canApprove && !canMarkPaid) {
    return <span className="text-xs text-slate-400 italic">No actions</span>;
  }

  return (
    <div className="flex items-center gap-1.5">
      {canApprove && (
        <>
          <button
            onClick={onApprove}
            disabled={busy}
            className={`${btnBase} ${size} bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 focus-visible:ring-emerald-500`}
            aria-label="Approve expense"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            {!compact && <span>Approve</span>}
            {compact && <span className="hidden lg:inline">Approve</span>}
          </button>
          <button
            onClick={onReject}
            disabled={busy}
            className={`${btnBase} ${size} bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 focus-visible:ring-rose-500`}
            aria-label="Reject expense"
          >
            <XCircle className="w-3.5 h-3.5" />
            {!compact && <span>Reject</span>}
            {compact && <span className="hidden lg:inline">Reject</span>}
          </button>
        </>
      )}
      {canMarkPaid && (
        <button
          onClick={onMarkPaid}
          disabled={busy}
          className={`${btnBase} ${size} bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 focus-visible:ring-blue-500`}
          aria-label="Mark as paid"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wallet className="w-3.5 h-3.5" />}
          {!compact && <span>Mark paid</span>}
          {compact && <span className="hidden lg:inline">Mark paid</span>}
        </button>
      )}
    </div>
  );
}

function SourceBadge({ source }: { source: "driver" | "admin" }) {
  return (
    <span
      className={`inline-flex px-1.5 py-0.5 text-[10px] font-medium rounded uppercase tracking-wide ${
        source === "driver"
          ? "bg-blue-50 text-blue-700"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {source}
    </span>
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
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border capitalize whitespace-nowrap ${map[s] || "bg-slate-100 text-slate-600 border-slate-200"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}

function FilterSelect({
  value, onChange, options, label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
}) {
  return (
    <div className="relative flex-shrink-0">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none pl-3 pr-8 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
        aria-label={label}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
    </div>
  );
}

function SourceBar({
  label, value, total, color,
}: { label: string; value: number; total: number; color: string }) {
  const pct = total > 0 ? (value / total) * 100 : 0;
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-slate-700">{label}</span>
        <span className="font-medium tabular-nums">{fmtKESShort(value)}</span>
      </div>
      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
        <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function BreakdownCard({
  title, icon: Icon, data, emptyLabel, formatKey, tone,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  data: Record<string, number>;
  emptyLabel: string;
  formatKey: (k: string) => string;
  tone: "rose" | "emerald";
}) {
  const entries = Object.entries(data).sort(([, a], [, b]) => b - a);
  const total = entries.reduce((s, [, v]) => s + v, 0);

  return (
    <Card>
      <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
        <Icon className="w-4 h-4" /> {title}
      </h3>
      {entries.length === 0 ? (
        <p className="text-sm text-slate-500 py-6 text-center">{emptyLabel}</p>
      ) : (
        <div className="space-y-2.5">
          {entries.map(([key, amount]) => {
            const pct = total > 0 ? (amount / total) * 100 : 0;
            return (
              <div key={key}>
                <div className="flex justify-between items-center text-sm mb-1">
                  <span className="text-slate-700 capitalize truncate pr-2">{formatKey(key)}</span>
                  <span className="font-medium tabular-nums whitespace-nowrap">{fmtKESShort(amount)}</span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${tone === "rose" ? "bg-rose-500" : "bg-emerald-500"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

/* --------------------------- Confirm dialog --------------------------- */
function ConfirmDialog({
  title, description, confirmLabel, danger, onCancel, onConfirm, busy,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onCancel()}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white w-full md:max-w-sm rounded-t-2xl md:rounded-2xl p-5 shadow-2xl animate-in slide-in-from-bottom md:zoom-in-95">
        <div className="md:hidden flex justify-center pt-0 pb-3 -mt-2">
          <span className="w-10 h-1 bg-slate-300 rounded-full" />
        </div>
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-600 mt-1.5">{description}</p>
        <div className="flex gap-2 mt-5">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[44px]"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={busy}
            className={`flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm text-white rounded-lg disabled:opacity-50 min-h-[44px] ${
              danger ? "bg-rose-600 hover:bg-rose-700" : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* --------------------------- Expense form modal --------------------------- */
function ExpenseFormModal({
  onClose, onCreated,
}: { onClose: () => void; onCreated: () => void }) {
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
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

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
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-slate-900/50 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white w-full md:max-w-md rounded-t-2xl md:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col animate-in slide-in-from-bottom md:zoom-in-95">
        <div className="md:hidden flex justify-center pt-2 pb-1">
          <span className="w-10 h-1 bg-slate-300 rounded-full" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 md:pt-5 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Record expense</h3>
            <p className="text-xs text-slate-500 mt-0.5">Add an admin expense to the ledger</p>
          </div>
          <button onClick={onClose} className="p-2 -mr-2 hover:bg-slate-100 rounded-lg" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="flex-1 overflow-y-auto">
          <div className="px-5 py-4 space-y-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Amount <span className="text-rose-600">*</span>
              </span>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">KES</span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.01"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="0.00"
                  className="w-full pl-12 pr-3 py-3 md:py-2 text-lg md:text-base font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 tabular-nums"
                  autoFocus
                />
              </div>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Category <span className="text-rose-600">*</span>
              </span>
              <SelectInput
                value={form.category_id}
                onChange={(v) => setForm({ ...form, category_id: v })}
                required
              >
                {categories.length === 0 && <option value="">Loading…</option>}
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name.replace(/_/g, " ")}</option>
                ))}
              </SelectInput>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Date <span className="text-rose-600">*</span>
                </span>
                <input
                  type="date"
                  required
                  value={form.expense_date}
                  max={new Date().toISOString().split("T")[0]}
                  onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Payment</span>
                <SelectInput
                  value={form.payment_method}
                  onChange={(v) => setForm({ ...form, payment_method: v })}
                >
                  <option value="cash">Cash</option>
                  <option value="mpesa">M-Pesa</option>
                  <option value="bank">Bank</option>
                  <option value="card">Card</option>
                  <option value="other">Other</option>
                </SelectInput>
              </label>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Description <span className="text-rose-600">*</span>
              </span>
              <input
                type="text"
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What was this expense for?"
                className={inputCls}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Vendor</span>
                <input
                  type="text"
                  value={form.vendor_name}
                  onChange={(e) => setForm({ ...form, vendor_name: e.target.value })}
                  placeholder="e.g. Shell"
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-700 mb-1.5">Paid?</span>
                <SelectInput
                  value={form.payment_status}
                  onChange={(v) => setForm({ ...form, payment_status: v as "unpaid" | "paid" })}
                >
                  <option value="unpaid">Unpaid</option>
                  <option value="paid">Paid</option>
                </SelectInput>
              </label>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">Notes</span>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional"
                className={`${inputCls} resize-y min-h-[60px]`}
              />
            </label>

            {err && (
              <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                {err}
              </div>
            )}
          </div>

          <div className="sticky bottom-0 px-5 py-3 border-t border-slate-100 bg-white flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 min-h-[44px]"
            >
              {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</> : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SelectInput({
  value, onChange, children, required,
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className={`${inputCls} appearance-none pr-9 cursor-pointer`}
      >
        {children}
      </select>
      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
    </div>
  );
}

const inputCls =
  "w-full px-3 py-3 md:py-2 text-base md:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-colors";