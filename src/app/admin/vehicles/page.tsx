// src/app/dashboards/admin/vehicles/page.tsx
"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Truck, Car, Wrench, Route, CircleCheck, CircleAlert, CircleX,
  PlusCircle, Search, Eye, Edit, Loader2, ChevronLeft, ChevronRight,
  Image as ImageIcon, Fuel, Gauge,
} from "lucide-react";
import AdminShell from "../../components/admin/AdminShell";
import {
  KpiCard, Card, StatusBadge, EmptyState, LoadingState, ErrorState,
} from "../../components/admin/ui";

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

const fmtKES = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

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

  useEffect(() => {
    const t = setTimeout(() => { setSearchQuery(searchInput); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        search: searchQuery, status: statusFilter, sort: sortBy,
        page: String(page), limit: String(limit),
      });
      const res = await fetch(`/api/admin/vehicles?${params}`, { credentials: "include" });
      if (res.status === 401) { router.replace("/auth/login"); return; }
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

  useEffect(() => { load(); }, [load]);

  const hasFilters = useMemo(
    () => searchQuery !== "" || statusFilter !== "all",
    [searchQuery, statusFilter]
  );

  return (
    <AdminShell
      pageTitle="Vehicles"
      pageSubtitle={summary ? `${summary.totalVehicles} total · ${summary.availableVehicles} available · ${summary.assignedVehicles} assigned` : undefined}
      pageActions={
        <Link
          href="/admin/vehicles/add-vehicle"
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
        >
          <PlusCircle className="w-4 h-4" /> Add vehicle
        </Link>
      }
    >
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
          <KpiCard label="Total"       value={String(summary.totalVehicles)}        icon={Truck}       tone="accent" />
          <KpiCard label="Available"   value={String(summary.availableVehicles)}    icon={CircleCheck} tone="success" />
          <KpiCard label="Assigned"    value={String(summary.assignedVehicles)}     icon={Car}         tone="accent" />
          <KpiCard label="On trip"     value={String(summary.onTripVehicles)}       icon={Route}       tone="neutral" />
          <KpiCard label="Maintenance" value={String(summary.maintenanceVehicles)}  icon={Wrench}      tone="warning" />
          <KpiCard label="Expiring docs" value={String(summary.expiringDocs)}       icon={CircleAlert} tone="danger" />
        </div>
      )}

      <Card className="mb-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by reg number, vehicle ID, make, model, or driver…"
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
          >
            <option value="all">All statuses</option>
            <option value="available">Available</option>
            <option value="assigned">Assigned</option>
            <option value="on_trip">On trip</option>
            <option value="maintenance">Maintenance</option>
            <option value="out_of_service">Out of service</option>
            <option value="retired">Retired</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setPage(1); }}
            className="px-3 py-2 text-sm border border-slate-200 rounded-md bg-white"
          >
            <option value="registration">Sort: Registration (A–Z)</option>
            <option value="mileage">Sort: Mileage (highest)</option>
            <option value="year">Sort: Year (newest)</option>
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
              !hasFilters && (
                <Link
                  href="/admin/vehicles/add-vehicle"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
                >
                  <PlusCircle className="w-4 h-4" /> Add vehicle
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px]">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
                    <th className="py-3 pr-4">Vehicle</th>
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
                  <span className="text-sm text-slate-600">Page {pagination.page} of {pagination.pages}</span>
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

function VehicleRowItem({ vehicle }: { vehicle: VehicleRow }) {
  const [imgError, setImgError] = useState(false);

  return (
    <tr className="hover:bg-slate-50">
      <td className="py-3 pr-4">
        <div className="flex items-center gap-3 min-w-0">
          {vehicle.photoUrl && !imgError ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={vehicle.photoUrl}
              alt={vehicle.registrationNumber}
              className="w-12 h-9 rounded object-cover flex-shrink-0"
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="w-12 h-9 rounded bg-slate-100 flex items-center justify-center flex-shrink-0">
              <ImageIcon className="w-4 h-4 text-slate-400" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900 truncate">
              {vehicle.make} {vehicle.model} {vehicle.year ? `· ${vehicle.year}` : ""}
            </p>
            <p className="text-xs text-slate-500">{vehicle.vehicleId}</p>
          </div>
        </div>
      </td>
      <td className="py-3 pr-4 text-sm font-medium text-slate-900">{vehicle.registrationNumber}</td>
      <td className="py-3 pr-4 text-sm text-slate-700">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="capitalize">{vehicle.category}</span>
          <span>·</span>
          <Fuel className="w-3 h-3" />
          <span className="capitalize">{vehicle.fuelType}</span>
        </div>
      </td>
      <td className="py-3 pr-4 text-sm text-slate-700">{vehicle.assignedDriver || <span className="text-slate-400">Unassigned</span>}</td>
      <td className="py-3 pr-4 text-sm text-right text-slate-900">
        <div className="flex items-center justify-end gap-1">
          <Gauge className="w-3.5 h-3.5 text-slate-400" />
          {vehicle.currentOdometer.toLocaleString()}
        </div>
      </td>
      <td className="py-3 pr-4 text-sm text-right text-slate-700">{vehicle.totalTrips}</td>
      <td className="py-3 pr-4"><StatusBadge status={vehicle.status} /></td>
      <td className="py-3 pr-4">
        <div className="flex items-center justify-end gap-1">
          <Link
            href={`/dashboards/admin/vehicles/${vehicle.id}`}
            className="p-1.5 hover:bg-slate-100 rounded"
            aria-label="View vehicle"
          >
            <Eye className="w-4 h-4 text-slate-500" />
          </Link>
          <Link
            href={`/dashboards/admin/vehicles/${vehicle.id}/edit`}
            className="p-1.5 hover:bg-slate-100 rounded"
            aria-label="Edit vehicle"
          >
            <Edit className="w-4 h-4 text-slate-500" />
          </Link>
        </div>
      </td>
    </tr>
  );
}