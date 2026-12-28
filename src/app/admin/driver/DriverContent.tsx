// src/app/admin/drivers/drivers-content.tsx
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  Users,
  UserCheck,
  ShieldAlert,
  Truck,
  AlertTriangle,
  PlusCircle,
  Search,
  Eye,
  Edit,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  IdCard,
  Mail,
  Phone,
  X,
  SlidersHorizontal,
  Wallet,
  Route,
} from "lucide-react";
import AdminShell from "../../components/admin/AdminShell";
import {
  KpiCard,
  Card,
  StatusBadge,
  EmptyState,
  LoadingState,
  ErrorState,
} from "../../components/admin/ui";

/* ----------------------------- Types ----------------------------- */
interface Driver {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  avatar: string | null;
  licenseNumber: string;
  licenseExpiry: string | null;
  employmentDate: string | null;
  status: string;
  tripsCompleted: number;
  totalKm: number;
  totalRevenue: number;
  approvedEarnings: number;
  paidOut: number;
  outstanding: number;
  assignedVehicle: { id: string; plateNumber: string; model: string } | null;
}

interface Summary {
  totalDrivers: number;
  activeDrivers: number;
  inactiveDrivers: number;
  suspendedDrivers: number;
  onLeaveDrivers: number;
  terminatedDrivers: number;
  assignedDrivers: number;
  unassignedDrivers: number;
  driversWithExpiringLicense: number;
  driversWithOutstanding: number;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

interface DriversApiResponse {
  drivers?: Driver[];
  summary?: Summary;
  pagination?: Pagination;
}

/* --------------------------- Utilities --------------------------- */
const fmtKES = (n: number) => `KES ${n.toLocaleString("en-KE")}`;
const fmtKESShort = (n: number) => {
  if (Math.abs(n) >= 1_000_000) return `KES ${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `KES ${(n / 1_000).toFixed(1)}K`;
  return fmtKES(n);
};

function initialsOf(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

/** Days until licence expiry. Negative = expired. */
function daysUntil(date: string | null): number | null {
  if (!date) return null;
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000);
}

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "on_leave", label: "On leave" },
  { value: "suspended", label: "Suspended" },
  { value: "terminated", label: "Terminated" },
];

const SORT_OPTIONS = [
  { value: "name", label: "Name (A–Z)" },
  { value: "trips", label: "Trips (most)" },
  { value: "mileage", label: "Mileage (highest)" },
  { value: "revenue", label: "Revenue (highest)" },
  { value: "status", label: "Status" },
];

/* ------------------ URL param defaults (delete when equal) ------------------ */
const PARAM_DEFAULTS: Record<string, string> = {
  status: "all",
  sort: "name",
  page: "1",
  limit: "12",
};

/* ----------------------------- Page ------------------------------ */
export default function DriversContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  /* URL-synced state */
  const searchQuery = searchParams.get("search") || "";
  const statusFilter = searchParams.get("status") || "all";
  const sortBy = searchParams.get("sort") || "name";
  const page = Number(searchParams.get("page") || 1);
  const limit = Number(searchParams.get("limit") || 12);

  const updateParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      Object.entries(patch).forEach(([k, v]) => {
        if (v === null || v === "" || v === PARAM_DEFAULTS[k]) next.delete(k);
        else next.set(k, v);
      });
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [searchParams, pathname, router]
  );

  /* Local search input (debounced to URL) */
  const [searchInput, setSearchInput] = useState(searchQuery);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== searchQuery) {
        updateParams({ search: searchInput || null, page: null });
      }
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, searchQuery, updateParams]);

  // Keyboard "/" to focus search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* Data */
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search: searchQuery,
        status: statusFilter,
        sort: sortBy,
        page: String(page),
        limit: String(limit),
      });
      const res = await fetch(`/api/admin/drivers?${params}`, {
        credentials: "include",
      });
      if (res.status === 401) {
        router.replace("/auth/login");
        return;
      }
      if (!res.ok) throw new Error(`Failed to load drivers (${res.status})`);
      const data: DriversApiResponse = await res.json();
      setDrivers(data.drivers ?? []);
      setSummary(data.summary ?? null);
      setPagination(data.pagination ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load drivers");
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, sortBy, page, limit, router]);

  useEffect(() => {
    load();
  }, [load]);

  const hasFilters = searchQuery !== "" || statusFilter !== "all";

  const clearFilters = () => {
    setSearchInput("");
    updateParams({ search: null, status: null, page: null });
  };

  /* --------------------------- Render ---------------------------- */
  return (
    <AdminShell
      pageTitle="Drivers"
      pageSubtitle={
        summary
          ? `${summary.totalDrivers} total · ${summary.activeDrivers} active · ${summary.assignedDrivers} assigned`
          : undefined
      }
      pageActions={
        <Link
          href="/admin/admit-driver"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 text-sm font-medium shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        >
          <PlusCircle className="w-4 h-4" />
          <span className="hidden sm:inline">Add driver</span>
          <span className="sm:hidden">Add</span>
        </Link>
      }
    >
      {/* ---------- KPI strip ---------- */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-5">
          <KpiCard label="Total" value={String(summary.totalDrivers)} icon={Users} tone="accent" />
          <KpiCard label="Active" value={String(summary.activeDrivers)} icon={UserCheck} tone="success" />
          <KpiCard label="Assigned" value={String(summary.assignedDrivers)} icon={Truck} tone="accent" />
          <KpiCard
            label="Suspended"
            value={String(summary.suspendedDrivers)}
            icon={ShieldAlert}
            tone={summary.suspendedDrivers > 0 ? "danger" : "neutral"}
          />
          <KpiCard
            label="Expiring licence"
            value={String(summary.driversWithExpiringLicense)}
            icon={AlertTriangle}
            tone={summary.driversWithExpiringLicense > 0 ? "warning" : "neutral"}
          />
        </div>
      )}

      {/* ---------- Toolbar ---------- */}
      <Card className="mb-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              ref={searchRef}
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, email, phone, or licence…"
              className="w-full pl-9 pr-9 py-2.5 lg:py-2 text-base lg:text-sm border border-slate-200 rounded-lg bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-shadow"
              aria-label="Search drivers"
            />
            {searchInput && (
              <button
                onClick={() => setSearchInput("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-slate-100 text-slate-400"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <kbd className="hidden lg:inline-flex absolute right-10 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 border border-slate-200 rounded bg-slate-50">
              /
            </kbd>
          </div>

          {/* Desktop filters */}
          <div className="hidden lg:flex items-center gap-2">
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => updateParams({ status: e.target.value, page: null })}
                className="appearance-none pl-3 pr-8 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                aria-label="Filter by status"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => updateParams({ sort: e.target.value, page: null })}
                className="appearance-none pl-3 pr-8 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                aria-label="Sort drivers"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    Sort: {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            </div>

            {hasFilters && (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-3 py-2 text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
              >
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>

          {/* Mobile filters button */}
          <button
            onClick={() => setFiltersOpen(true)}
            className="lg:hidden inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white hover:bg-slate-50 min-h-[44px]"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filters
            {hasFilters && <span className="w-2 h-2 rounded-full bg-blue-500" />}
          </button>
        </div>

        {hasFilters && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
            {searchQuery && (
              <Chip
                label={`Search: "${searchQuery}"`}
                onRemove={() => {
                  setSearchInput("");
                  updateParams({ search: null, page: null });
                }}
              />
            )}
            {statusFilter !== "all" && (
              <Chip
                label={`Status: ${STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label ?? statusFilter}`}
                onRemove={() => updateParams({ status: null, page: null })}
              />
            )}
          </div>
        )}
      </Card>

      {/* ---------- Mobile filter sheet ---------- */}
      {filtersOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl p-5 shadow-xl animate-in slide-in-from-bottom">
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">Filters</h2>
              <button
                onClick={() => setFiltersOpen(false)}
                className="p-1.5 rounded hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => updateParams({ status: e.target.value, page: null })}
                  className="w-full px-3 py-3 text-base border border-slate-200 rounded-lg bg-white"
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Sort by</label>
                <select
                  value={sortBy}
                  onChange={(e) => updateParams({ sort: e.target.value, page: null })}
                  className="w-full px-3 py-3 text-base border border-slate-200 rounded-lg bg-white"
                >
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex gap-2 mt-6">
              <button
                onClick={clearFilters}
                className="flex-1 px-4 py-3 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[44px]"
              >
                Clear all
              </button>
              <button
                onClick={() => setFiltersOpen(false)}
                className="flex-1 px-4 py-3 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 min-h-[44px]"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- List ---------- */}
      <Card>
        {loading ? (
          <LoadingState label="Loading drivers…" />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : drivers.length === 0 ? (
          <EmptyState
            icon={Users}
            title={hasFilters ? "No drivers match your filters" : "No drivers yet"}
            description={
              hasFilters
                ? "Try adjusting the search or status filter."
                : "Register your first driver to start tracking operations."
            }
            action={
              !hasFilters ? (
                <Link
                  href="/admin/admit-driver"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
                >
                  <PlusCircle className="w-4 h-4" /> Add driver
                </Link>
              ) : (
                <button
                  onClick={clearFilters}
                  className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium"
                >
                  <X className="w-4 h-4" /> Clear filters
                </button>
              )
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead className="sticky top-0 bg-white z-10">
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Driver</th>
                    <th className="py-3 pr-4">Contact</th>
                    <th className="py-3 pr-4">Licence</th>
                    <th className="py-3 pr-4">Vehicle</th>
                    <th className="py-3 pr-4 text-right">Trips</th>
                    <th className="py-3 pr-4 text-right">Revenue</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {drivers.map((d) => (
                    <DriverTableRow key={d.id} driver={d} />
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile card list */}
            <div className="md:hidden -mx-4 sm:mx-0 divide-y divide-slate-100">
              {drivers.map((d) => (
                <DriverMobileCard key={d.id} driver={d} />
              ))}
            </div>

            {/* Pagination */}
            {pagination && pagination.total > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t border-slate-100">
                <div className="flex items-center gap-3 text-sm text-slate-500">
                  <span>
                    Showing{" "}
                    <span className="font-medium text-slate-700">
                      {(pagination.page - 1) * pagination.limit + 1}–
                      {Math.min(pagination.page * pagination.limit, pagination.total)}
                    </span>{" "}
                    of <span className="font-medium text-slate-700">{pagination.total}</span>
                  </span>
                  <select
                    value={limit}
                    onChange={(e) => updateParams({ limit: e.target.value, page: null })}
                    className="border border-slate-200 rounded-lg px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    aria-label="Rows per page"
                  >
                    {[12, 24, 48, 96].map((n) => (
                      <option key={n} value={n}>
                        {n} / page
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateParams({ page: String(Math.max(1, pagination.page - 1)) })}
                    disabled={pagination.page <= 1}
                    className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm text-slate-600 tabular-nums">
                    Page {pagination.page} of {pagination.pages}
                  </span>
                  <button
                    onClick={() => updateParams({ page: String(Math.min(pagination.pages, pagination.page + 1)) })}
                    disabled={pagination.page >= pagination.pages}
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
    </AdminShell>
  );
}

/* --------------------------- Sub-components --------------------------- */

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded-full">
      {label}
      <button
        onClick={onRemove}
        className="hover:bg-blue-100 rounded-full p-0.5 transition-colors"
        aria-label={`Remove ${label}`}
      >
        <X className="w-3 h-3" />
      </button>
    </span>
  );
}

function Avatar({ driver, size = "md" }: { driver: Driver; size?: "sm" | "md" | "lg" }) {
  const [errored, setErrored] = useState(false);
  const cls =
    size === "lg"
      ? "w-12 h-12 text-sm"
      : size === "sm"
      ? "w-8 h-8 text-[10px]"
      : "w-10 h-10 text-xs";

  if (driver.avatar && !errored) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={driver.avatar}
        alt={driver.name}
        className={`${cls} rounded-full object-cover flex-shrink-0 ring-2 ring-white`}
        onError={() => setErrored(true)}
        loading="lazy"
      />
    );
  }
  return (
    <div
      className={`${cls} rounded-full bg-linear-to-br from-blue-500 to-blue-600 text-white font-semibold flex items-center justify-center flex-shrink-0 ring-2 ring-white`}
    >
      {initialsOf(driver.name) || "??"}
    </div>
  );
}

function LicenceCell({ driver }: { driver: Driver }) {
  const days = daysUntil(driver.licenseExpiry);
  const tone: "danger" | "warning" | "neutral" =
    days === null ? "neutral" : days < 0 ? "danger" : days <= 30 ? "warning" : "neutral";

  const colorMap = {
    danger: "text-rose-600",
    warning: "text-amber-600",
    neutral: "text-slate-500",
  };

  const showWarning = days !== null && days <= 30;
  const toneColor = colorMap[tone];

  return (
    <div>
      <div
        className={`flex items-center gap-1 text-sm ${showWarning ? toneColor : "text-slate-700"}`}
      >
        <IdCard className={`w-3.5 h-3.5 ${showWarning ? toneColor : "text-slate-400"}`} />
        <span className="font-mono text-xs">{driver.licenseNumber}</span>
      </div>
      {showWarning && (
        <p className={`text-[10px] mt-0.5 ${toneColor}`}>
          {days! < 0 ? `Expired ${Math.abs(days!)}d ago` : `Expires in ${days}d`}
        </p>
      )}
    </div>
  );
}

function DriverTableRow({ driver: d }: { driver: Driver }) {
  return (
    <tr className="hover:bg-slate-50/70 transition-colors">
      <td className="py-3 pr-4">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar driver={d} />
          <div className="min-w-0">
            <Link
              href={`/admin/driver/${d.id}`}
              className="text-sm font-medium text-slate-900 truncate hover:text-blue-600 transition-colors block"
            >
              {d.name}
            </Link>
            <p className="text-xs text-slate-500 truncate">{d.email || "—"}</p>
          </div>
        </div>
      </td>
      <td className="py-3 pr-4 text-sm text-slate-700 whitespace-nowrap">{d.phone || "—"}</td>
      <td className="py-3 pr-4">
        <LicenceCell driver={d} />
      </td>
      <td className="py-3 pr-4 text-sm text-slate-700">
        {d.assignedVehicle ? (
          <div>
            <p className="font-medium text-xs font-mono">{d.assignedVehicle.plateNumber}</p>
            <p className="text-[10px] text-slate-500">{d.assignedVehicle.model}</p>
          </div>
        ) : (
          <span className="text-slate-400 italic text-xs">Unassigned</span>
        )}
      </td>
      <td className="py-3 pr-4 text-sm text-right text-slate-700 tabular-nums">
        {d.tripsCompleted.toLocaleString()}
      </td>
      <td className="py-3 pr-4 text-sm text-right text-slate-900 font-semibold tabular-nums whitespace-nowrap">
        {fmtKESShort(d.totalRevenue)}
      </td>
      <td className="py-3 pr-4">
        <StatusBadge status={d.status} />
      </td>
      <td className="py-3 pr-4">
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/admin/driver/${d.id}`}
            className="p-1.5 hover:bg-slate-100 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label={`View ${d.name}`}
          >
            <Eye className="w-4 h-4 text-slate-500" />
          </Link>
          <Link
            href={`/admin/driver/${d.id}/edit`}
            className="p-1.5 hover:bg-slate-100 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label={`Edit ${d.name}`}
          >
            <Edit className="w-4 h-4 text-slate-500" />
          </Link>
        </div>
      </td>
    </tr>
  );
}

function DriverMobileCard({ driver: d }: { driver: Driver }) {
  const days = daysUntil(d.licenseExpiry);
  const licenceWarning = days !== null && days <= 30;

  return (
    <div className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3 mb-2.5">
        <Avatar driver={d} size="lg" />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/admin/driver/${d.id}`}
              className="text-sm font-semibold text-slate-900 truncate hover:text-blue-600 transition-colors block"
            >
              {d.name}
            </Link>
            <StatusBadge status={d.status} />
          </div>
          <div className="flex flex-col gap-0.5 mt-0.5">
            {d.email && (
              <span className="text-xs text-slate-500 truncate flex items-center gap-1">
                <Mail className="w-3 h-3 flex-shrink-0" /> {d.email}
              </span>
            )}
            {d.phone && (
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Phone className="w-3 h-3 flex-shrink-0" /> {d.phone}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs mb-2.5">
        <LicenceCell driver={d} />
        {licenceWarning && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded text-[10px] font-medium">
            <AlertTriangle className="w-2.5 h-2.5" />
            Action needed
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-2.5">
        <StatBox
          icon={Truck}
          label="Vehicle"
          value={d.assignedVehicle ? d.assignedVehicle.plateNumber : "—"}
          mono={!!d.assignedVehicle}
          muted={!d.assignedVehicle}
        />
        <StatBox icon={Route} label="Trips" value={d.tripsCompleted.toLocaleString()} />
        <StatBox icon={Wallet} label="Revenue" value={fmtKESShort(d.totalRevenue)} />
      </div>

      <div className="flex gap-2">
        <Link
          href={`/admin/driver/${d.id}`}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[40px] transition-colors"
        >
          <Eye className="w-3.5 h-3.5" /> View
        </Link>
        <Link
          href={`/admin/driver/${d.id}/edit`}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[40px] transition-colors"
        >
          <Edit className="w-3.5 h-3.5" /> Edit
        </Link>
      </div>
    </div>
  );
}

function StatBox({
  icon: Icon,
  label,
  value,
  mono,
  muted,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  mono?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="bg-slate-50 rounded-lg p-2 min-w-0">
      <div className="flex items-center gap-1 text-[10px] text-slate-500 mb-0.5">
        <Icon className="w-2.5 h-2.5" />
        <span className="truncate">{label}</span>
      </div>
      <p
        className={`text-xs font-semibold truncate ${
          muted ? "text-slate-400" : "text-slate-900"
        } ${mono ? "font-mono" : "tabular-nums"}`}
      >
        {value}
      </p>
    </div>
  );
}