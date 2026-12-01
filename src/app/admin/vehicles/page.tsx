// src/app/dashboards/admin/vehicles/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Truck, Car, Wrench, Route, CircleCheck, CircleAlert, CircleX,
  PlusCircle, Search, Eye, Edit, Loader2, ChevronLeft, ChevronRight,
  Image as ImageIcon, Fuel, Gauge, SlidersHorizontal, X, MapPin,
  MoreHorizontal, FileWarning,
} from "lucide-react";
import AdminShell from "../../components/admin/AdminShell";
import {
  KpiCard, Card, StatusBadge, EmptyState, LoadingState, ErrorState,
} from "../../components/admin/ui";

/* ----------------------------- Types ----------------------------- */
interface VehicleRow {
  id: string;
  vehicleId: string;
  registrationNumber: string;
  make: string;
  model: string;
  year: number | null;
  category: string;
  fuelType: string;
  colour: string | null;
  photoUrl: string | null;
  currentOdometer: number;
  status: string;
  condition: string;
  insuranceExpiry: string | null;
  assignedDriver: string | null;
  totalTrips: number;
  totalRevenue: number;
}

interface Summary {
  totalVehicles: number;
  availableVehicles: number;
  assignedVehicles: number;
  onTripVehicles: number;
  maintenanceVehicles: number;
  inactiveVehicles: number;
  expiringDocs: number;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

/* --------------------------- Utilities --------------------------- */
const fmtKES = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "available", label: "Available" },
  { value: "assigned", label: "Assigned" },
  { value: "on_trip", label: "On trip" },
  { value: "maintenance", label: "Maintenance" },
  { value: "out_of_service", label: "Out of service" },
  { value: "retired", label: "Retired" },
] as const;

const SORT_OPTIONS = [
  { value: "registration", label: "Registration (A–Z)" },
  { value: "mileage", label: "Mileage (highest)" },
  { value: "year", label: "Year (newest)" },
  { value: "status", label: "Status" },
] as const;

/** Returns tailwind tone class for an insurance expiry date */
function expiryTone(dateStr: string | null): "danger" | "warning" | "neutral" {
  if (!dateStr) return "neutral";
  const days = Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return "danger";
  if (days <= 30) return "warning";
  return "neutral";
}

/* ----------------------------- Page ------------------------------ */
export default function VehiclesPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pagination, setPagination] = useState<Pagination | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortBy, setSortBy] = useState("registration");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(12);
  const [filtersOpen, setFiltersOpen] = useState(false); // mobile filter sheet

  const searchRef = useRef<HTMLInputElement>(null);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Keyboard shortcut: "/" to focus search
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
      const res = await fetch(`/api/admin/vehicles?${params}`, {
        credentials: "include",
      });
      if (res.status === 401) {
        router.replace("/auth/login");
        return;
      }
      if (!res.ok) throw new Error(`Failed to load vehicles (${res.status})`);
      const data = await res.json();
      setVehicles(data.vehicles ?? []);
      setSummary(data.summary ?? null);
      setPagination(data.pagination ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vehicles");
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter, sortBy, page, limit, router]);

  useEffect(() => {
    load();
  }, [load]);

  const hasFilters = useMemo(
    () => searchQuery !== "" || statusFilter !== "all",
    [searchQuery, statusFilter]
  );

  const clearFilters = () => {
    setSearchInput("");
    setSearchQuery("");
    setStatusFilter("all");
    setPage(1);
  };

  /* --------------------------- Render ---------------------------- */
  return (
    <AdminShell
      pageTitle="Vehicles"
      pageSubtitle={
        summary
          ? `${summary.totalVehicles} total · ${summary.availableVehicles} available · ${summary.assignedVehicles} assigned`
          : undefined
      }
      pageActions={
        <Link
          href="/admin/vehicles/add-vehicle"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 text-sm font-medium shadow-sm transition-colors"
        >
          <PlusCircle className="w-4 h-4" />
          <span className="hidden sm:inline">Add vehicle</span>
          <span className="sm:hidden">Add</span>
        </Link>
      }
    >
      {/* ---------- KPI strip ---------- */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <KpiCard label="Total"           value={String(summary.totalVehicles)}        icon={Truck}       tone="accent"  />
          <KpiCard label="Available"       value={String(summary.availableVehicles)}    icon={CircleCheck} tone="success" />
          <KpiCard label="Assigned"        value={String(summary.assignedVehicles)}     icon={Car}         tone="accent"  />
          <KpiCard label="On trip"         value={String(summary.onTripVehicles)}       icon={Route}       tone="neutral" />
          <KpiCard label="Maintenance"     value={String(summary.maintenanceVehicles)}  icon={Wrench}      tone="warning" />
          <KpiCard label="Expiring docs"   value={String(summary.expiringDocs)}         icon={CircleAlert} tone="danger"  />
        </div>
      )}

      {/* ---------- Toolbar ---------- */}
      <Card className="mb-4">
        <div className="flex flex-col lg:flex-row gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <input
              ref={searchRef}
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by reg number, vehicle ID, make, model, or driver…"
              className="w-full pl-9 pr-9 py-2 text-sm border border-slate-200 rounded-lg bg-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition-shadow"
              aria-label="Search vehicles"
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
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              aria-label="Filter by status"
            >
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
              className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              aria-label="Sort vehicles"
            >
              {SORT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>Sort: {o.label}</option>
              ))}
            </select>

            {hasFilters && (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-3 py-2 text-sm text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
              >
                <X className="w-3.5 h-3.5" /> Clear
              </button>
            )}
          </div>

          {/* Mobile filter toggle */}
          <button
            onClick={() => setFiltersOpen(true)}
            className="lg:hidden inline-flex items-center justify-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white hover:bg-slate-50"
          >
            <SlidersHorizontal className="w-4 h-4" />
            Filters
            {hasFilters && (
              <span className="ml-1 w-2 h-2 rounded-full bg-blue-500" />
            )}
          </button>
        </div>

        {/* Active filter chips */}
        {hasFilters && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
            {searchQuery && (
              <Chip label={`Search: "${searchQuery}"`} onRemove={() => setSearchInput("")} />
            )}
            {statusFilter !== "all" && (
              <Chip
                label={`Status: ${STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label ?? statusFilter}`}
                onRemove={() => { setStatusFilter("all"); setPage(1); }}
              />
            )}
          </div>
        )}
      </Card>

      {/* ---------- Mobile filter sheet ---------- */}
      {filtersOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filters"
        >
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setFiltersOpen(false)}
          />
          <div className="absolute bottom-0 left-0 right-0 bg-white rounded-t-2xl p-5 shadow-xl animate-in slide-in-from-bottom">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">Filters</h2>
              <button
                onClick={() => setFiltersOpen(false)}
                className="p-1.5 rounded hover:bg-slate-100"
                aria-label="Close filters"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-700 mb-1.5 block">Sort by</label>
                <select
                  value={sortBy}
                  onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
                  className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {SORT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex gap-2 mt-6">
              <button
                onClick={clearFilters}
                className="flex-1 px-4 py-2.5 text-sm border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Clear all
              </button>
              <button
                onClick={() => setFiltersOpen(false)}
                className="flex-1 px-4 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------- Table / states ---------- */}
      <Card>
        {loading ? (
          <LoadingState label="Loading vehicles…" />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : vehicles.length === 0 ? (
          <EmptyState
            icon={Truck}
            title={hasFilters ? "No vehicles match your filters" : "No vehicles yet"}
            description={
              hasFilters
                ? "Try adjusting the search or status filter."
                : "Register your first vehicle to start tracking the fleet."
            }
            action={
              !hasFilters ? (
                <Link
                  href="/admin/vehicles/add-vehicle"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
                >
                  <PlusCircle className="w-4 h-4" /> Add vehicle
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
            <div className="overflow-x-auto -mx-4 sm:mx-0">
              <table className="w-full min-w-[1000px]">
                <thead className="sticky top-0 bg-white z-10">
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4 sm:pr-4 sm:pl-0">Vehicle</th>
                    <th className="py-3 pr-4">Reg. number</th>
                    <th className="py-3 pr-4">Type / Fuel</th>
                    <th className="py-3 pr-4">Driver</th>
                    <th className="py-3 pr-4 text-right">Odometer</th>
                    <th className="py-3 pr-4 text-right">Trips</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vehicles.map((v) => (
                    <VehicleRowItem key={v.id} vehicle={v} />
                  ))}
                </tbody>
              </table>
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
                    onChange={(e) => { setLimit(Number(e.target.value)); setPage(1); }}
                    className="border border-slate-200 rounded-lg px-2 py-1 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    aria-label="Rows per page"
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
                    className="p-2 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm text-slate-600 tabular-nums">
                    Page {pagination.page} of {pagination.pages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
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

function VehicleRowItem({ vehicle }: { vehicle: VehicleRow }) {
  const [imgError, setImgError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const tone = expiryTone(vehicle.insuranceExpiry);

  return (
    <tr className="hover:bg-slate-50/70 transition-colors group">
      {/* Vehicle */}
      <td className="py-3 px-4 sm:pr-4 sm:pl-0">
        <div className="flex items-center gap-3 min-w-0">
          {vehicle.photoUrl && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={vehicle.photoUrl}
              alt={`${vehicle.make} ${vehicle.model} — ${vehicle.registrationNumber}`}
              className="w-12 h-9 rounded-md object-cover flex-shrink-0 ring-1 ring-slate-200"
              onError={() => setImgError(true)}
              loading="lazy"
            />
          ) : (
            <div className="w-12 h-9 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0 ring-1 ring-slate-200">
              <ImageIcon className="w-4 h-4 text-slate-400" />
            </div>
          )}
          <div className="min-w-0">
            <Link
              href={`/dashboards/admin/vehicles/${vehicle.id}`}
              className="text-sm font-medium text-slate-900 truncate hover:text-blue-600 transition-colors block"
            >
              {vehicle.make} {vehicle.model}
              {vehicle.year ? ` · ${vehicle.year}` : ""}
            </Link>
            <p className="text-xs text-slate-500 font-mono">{vehicle.vehicleId}</p>
          </div>
        </div>
      </td>

      {/* Registration */}
      <td className="py-3 pr-4 text-sm font-semibold text-slate-900 font-mono tracking-tight">
        {vehicle.registrationNumber}
      </td>

      {/* Type / Fuel */}
      <td className="py-3 pr-4 text-sm text-slate-700">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="capitalize">{vehicle.category}</span>
          <span aria-hidden>·</span>
          <Fuel className="w-3 h-3" />
          <span className="capitalize">{vehicle.fuelType}</span>
        </div>
      </td>

      {/* Driver */}
      <td className="py-3 pr-4 text-sm text-slate-700">
        {vehicle.assignedDriver ? (
          vehicle.assignedDriver
        ) : (
          <span className="text-slate-400 italic">Unassigned</span>
        )}
      </td>

      {/* Odometer */}
      <td className="py-3 pr-4 text-sm text-right text-slate-900 tabular-nums">
        <div className="flex items-center justify-end gap-1">
          <Gauge className="w-3.5 h-3.5 text-slate-400" />
          {vehicle.currentOdometer.toLocaleString()}
        </div>
      </td>

      {/* Trips */}
      <td className="py-3 pr-4 text-sm text-right text-slate-700 tabular-nums">
        {vehicle.totalTrips.toLocaleString()}
      </td>

      {/* Status */}
      <td className="py-3 pr-4">
        <StatusBadge status={vehicle.status} />
      </td>

      {/* Actions */}
      <td className="py-3 pr-4">
        <div className="flex items-center justify-end gap-1">
          {tone !== "neutral" && (
            <span
              title={
                tone === "danger"
                  ? "Insurance expired"
                  : "Insurance expiring within 30 days"
              }
              className={`p-1 rounded ${
                tone === "danger" ? "text-red-600" : "text-amber-600"
              }`}
            >
              <FileWarning className="w-4 h-4" />
            </span>
          )}
          <Link
            href={`/dashboards/admin/vehicles/${vehicle.id}`}
            className="p-1.5 hover:bg-slate-100 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label={`View ${vehicle.registrationNumber}`}
          >
            <Eye className="w-4 h-4 text-slate-500" />
          </Link>
          <Link
            href={`/dashboards/admin/vehicles/${vehicle.id}/edit`}
            className="p-1.5 hover:bg-slate-100 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label={`Edit ${vehicle.registrationNumber}`}
          >
            <Edit className="w-4 h-4 text-slate-500" />
          </Link>
        </div>
      </td>
    </tr>
  );
}