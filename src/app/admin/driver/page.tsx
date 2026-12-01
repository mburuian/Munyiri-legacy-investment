// src/app/dashboards/admin/driver/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users, UserCheck, UserX, UserMinus, ShieldAlert, Clock,
  Truck, AlertTriangle, DollarSign, PlusCircle, Search, Download,
  Eye, Edit, Trash2, Loader2, ChevronLeft, ChevronRight, Camera, IdCard,
} from "lucide-react";
import AdminShell from "../../components/admin/AdminShell";
import {
  KpiCard, Card, StatusBadge, EmptyState, LoadingState, ErrorState,
} from "../../components/admin/ui";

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

const fmtKES = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

export default function DriversPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("name");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);

  // Debounce search input → searchQuery
  useEffect(() => {
    const id = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [searchInput]);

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
      const res = await fetch(`/api/admin/drivers?${params}`, { credentials: "include" });
      if (res.status === 401) { router.replace("/auth/login"); return; }
      if (!res.ok) throw new Error(`Failed to load drivers (${res.status})`);
      const data = await res.json();
      setDrivers(data.drivers ?? []);
      setSummary(data.summary ?? null);
      setPagination(data.pagination ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load drivers");
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, sortBy, page, limit, router]);

  useEffect(() => { load(); }, [load]);

  const hasFilters = useMemo(
    () => searchQuery !== "" || statusFilter !== "all",
    [searchQuery, statusFilter]
  );

  return (
    <AdminShell
      pageTitle="Drivers"
      pageSubtitle={summary ? `${summary.totalDrivers} total · ${summary.activeDrivers} active · ${summary.assignedDrivers} assigned` : undefined}
      pageActions={
        <Link
          href="/admin/admit-driver"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
        >
          <PlusCircle className="w-4 h-4" /> Add driver
        </Link>
      }
    >
      {/* KPI cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
          <KpiCard label="Total drivers"       value={String(summary.totalDrivers)}            icon={Users}       tone="accent" />
          <KpiCard label="Active"              value={String(summary.activeDrivers)}           icon={UserCheck}   tone="success" />
          <KpiCard label="Assigned vehicle"    value={String(summary.assignedDrivers)}         icon={Truck}       tone="accent" />
          <KpiCard label="Suspended"           value={String(summary.suspendedDrivers)}        icon={ShieldAlert} tone="danger" />
          <KpiCard label="Expiring licence"    value={String(summary.driversWithExpiringLicense)} icon={AlertTriangle} tone="warning" />
        </div>
      )}

      {/* Filters */}
      <Card className="mb-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name, email, phone, or licence…"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="on_leave">On leave</option>
            <option value="suspended">Suspended</option>
            <option value="terminated">Terminated</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
          >
            <option value="name">Sort: Name (A–Z)</option>
            <option value="trips">Sort: Trips (most)</option>
            <option value="mileage">Sort: Mileage (highest)</option>
            <option value="revenue">Sort: Revenue (highest)</option>
            <option value="status">Sort: Status</option>
          </select>

          {hasFilters && (
            <button
              onClick={() => { setSearchInput(""); setSearchQuery(""); setStatusFilter("all"); setPage(1); }}
              className="px-3 py-2 text-sm text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md"
            >
              Clear
            </button>
          )}
        </div>
      </Card>

      {/* Table */}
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
              !hasFilters && (
                <Link
                  href="/admin/admit-driver"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
                >
                  <PlusCircle className="w-4 h-4" /> Add driver
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px]">
                <thead>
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

            {/* Pagination footer */}
            {pagination && pagination.total > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 mt-4 border-t border-slate-100">
                <div className="flex items-center gap-3 text-sm text-slate-500">
                  <span>
                    Showing {(pagination.page - 1) * pagination.limit + 1}–
                    {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
                  </span>
                  <select
                    value={limit}
                    onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
                    className="border border-slate-200 rounded px-2 py-1 text-sm bg-white"
                  >
                    {[12, 24, 48, 96].map((n) => (
                      <option key={n} value={n}>{n} / page</option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={pagination.page <= 1}
                    className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm text-slate-600">
                    Page {pagination.page} of {pagination.pages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                    disabled={pagination.page >= pagination.pages}
                    className="p-1.5 border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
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

/* ---------------- Row subcomponent ---------------- */

function DriverTableRow({ driver }: { driver: Driver }) {
  const [imageError, setImageError] = useState(false);
  const initials = driver.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2);

  return (
    <tr className="hover:bg-slate-50 transition-colors">
      <td className="py-3 pr-4">
        <div className="flex items-center gap-3 min-w-0">
          {driver.avatar && !imageError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={driver.avatar}
              alt={driver.name}
              className="w-9 h-9 rounded-full object-cover flex-shrink-0"
              onError={() => setImageError(true)}
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-blue-600 text-white text-xs font-semibold flex items-center justify-center flex-shrink-0">
              {initials || "??"}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">{driver.name}</p>
            <p className="text-xs text-slate-500 truncate">{driver.email || "—"}</p>
          </div>
        </div>
      </td>
      <td className="py-3 pr-4 text-sm text-slate-700">{driver.phone || "—"}</td>
      <td className="py-3 pr-4 text-sm text-slate-700">
        <div className="flex items-center gap-1">
          <IdCard className="w-3.5 h-3.5 text-slate-400" />
          {driver.licenseNumber}
        </div>
      </td>
      <td className="py-3 pr-4 text-sm text-slate-700">
        {driver.assignedVehicle ? (
          <div>
            <p className="font-medium">{driver.assignedVehicle.plateNumber}</p>
            <p className="text-xs text-slate-500">{driver.assignedVehicle.model}</p>
          </div>
        ) : (
          <span className="text-slate-400">Unassigned</span>
        )}
      </td>
      <td className="py-3 pr-4 text-sm text-right text-slate-700">{driver.tripsCompleted}</td>
      <td className="py-3 pr-4 text-sm text-right text-slate-900 font-medium">
        {fmtKES(driver.totalRevenue)}
      </td>
      <td className="py-3 pr-4">
        <StatusBadge status={driver.status} />
      </td>
      <td className="py-3 pr-4">
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/admin/driver/${driver.id}`}
            className="p-1.5 hover:bg-slate-100 rounded"
            aria-label="View driver"
          >
            <Eye className="w-4 h-4 text-slate-500" />
          </Link>
          <Link
            href={`/admin/driver/${driver.id}/edit`}
            className="p-1.5 hover:bg-slate-100 rounded"
            aria-label="Edit driver"
          >
            <Edit className="w-4 h-4 text-slate-500" />
          </Link>
        </div>
      </td>
    </tr>
  );
}