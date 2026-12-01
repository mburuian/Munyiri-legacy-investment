// src/app/dashboards/admin/vehicles/[id]/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Truck, Edit, UserPlus, Gauge, Wrench, FileText, Route,
  Loader2, ArrowLeft, Calendar, Fuel as FuelIcon, DollarSign,
  Camera, CircleAlert, CircleCheck, Image as ImageIcon,
} from "lucide-react";
import AdminShell from "../../../components/admin/AdminShell";
import { StatusBadge, Card, EmptyState, LoadingState, ErrorState } from "../../../components/admin/ui";

interface Vehicle {
  id: string;
  vehicle_id: string;
  registration_number: string;
  make: string;
  model: string;
  year: number | null;
  category: string;
  fuel_type: string;
  colour: string | null;
  current_odometer: number;
  status: string;
  condition: string;
  photo_url: string | null;
  insurance_provider: string | null;
  insurance_policy_number: string | null;
  insurance_expiry: string | null;
  inspection_expiry: string | null;
  acquisition_date: string | null;
  ownership_type: string;
  engine_capacity_cc: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface ProfileData {
  vehicle: Vehicle;
  currentDriver: { id: string; name: string } | null;
  activeAssignment: { id: string; start_date: string; notes: string | null } | null;
  assignments: Array<{ id: string; driverName: string; start_date: string; end_date: string | null; status: string; notes: string | null }>;
  trips: Array<{
    id: string; trip_date: string; departure_location: string | null; destination: string | null;
    start_odometer: number; end_odometer: number; distance_km: number; status: string; driver_id: string;
  }>;
  totals: { totalTrips: number; totalKm: number; totalRevenue: number; totalFuelCost: number; totalMaintenanceCost: number };
  odometerHistory: Array<{ id: number; reading: number; recorded_at: string; source: string; notes: string | null }>;
  documents: Array<{ id: string; document_type: string; file_name: string | null; expires_at: string | null; uploaded_at: string }>;
  expenses: Array<{ id: string; amount: number; description: string | null; expense_date: string; status: string; expense_categories: { name: string } | { name: string }[] | null }>;
}

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "info", label: "Information" },
  { key: "assignments", label: "Assignments" },
  { key: "trips", label: "Trips" },
  { key: "mileage", label: "Mileage" },
  { key: "maintenance", label: "Maintenance" },
  { key: "fuel", label: "Fuel" },
  { key: "expenses", label: "Expenses" },
  { key: "documents", label: "Documents" },
  { key: "activity", label: "Activity" },
] as const;

type TabKey = typeof TABS[number]["key"];

const fmtKES = (n: number) => `KES ${n.toLocaleString("en-KE")}`;
const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";

export default function VehicleProfilePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("overview");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/vehicles/${params.id}/profile`, { credentials: "include" });
      if (res.status === 401) { router.replace("/auth/login"); return; }
      if (res.status === 404) { setError("Vehicle not found"); return; }
      if (!res.ok) throw new Error(`Failed to load vehicle (${res.status})`);
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vehicle");
    } finally {
      setLoading(false);
    }
  }, [params.id, router]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <AdminShell pageTitle="Vehicle" pageSubtitle="Loading…">
        <LoadingState label="Loading vehicle profile…" />
      </AdminShell>
    );
  }

  if (error || !data) {
    return (
      <AdminShell pageTitle="Vehicle" pageSubtitle="Not found">
        <ErrorState message={error || "Vehicle not found"} onRetry={load} />
      </AdminShell>
    );
  }

  const v = data.vehicle;

  return (
    <AdminShell
      pageTitle={`${v.make} ${v.model}`}
      pageSubtitle={`${v.registration_number} · ${v.vehicle_id}`}
      pageActions={
        <div className="flex items-center gap-2">
          <Link
            href="/dashboards/admin/vehicles"
            className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Link>
          <Link
            href={`/dashboards/admin/vehicles/${v.id}/edit`}
            className="inline-flex items-center gap-2 px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            <Edit className="w-4 h-4" /> Edit
          </Link>
        </div>
      }
    >
      {/* Header card */}
      <Card className="mb-5">
        <div className="flex flex-col md:flex-row gap-5">
          <div className="w-full md:w-56 h-36 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center flex-shrink-0">
            {v.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={v.photo_url} alt={v.registration_number} className="w-full h-full object-cover" />
            ) : (
              <Truck className="w-12 h-12 text-slate-300" />
            )}
          </div>

          <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-4">
            <Info label="Status"><StatusBadge status={v.status} /></Info>
            <Info label="Condition"><StatusBadge status={v.condition} /></Info>
            <Info label="Odometer">{v.current_odometer.toLocaleString()} km</Info>
            <Info label="Year">{v.year ?? "—"}</Info>
            <Info label="Current driver">
              {data.currentDriver ? data.currentDriver.name : <span className="text-slate-400">Unassigned</span>}
            </Info>
            <Info label="Insurance expiry">{fmtDate(v.insurance_expiry)}</Info>
            <Info label="Inspection expiry">{fmtDate(v.inspection_expiry)}</Info>
            <Info label="Added">{fmtDate(v.created_at)}</Info>
          </div>
        </div>
      </Card>

      {/* Tabs */}
      <div className="border-b border-slate-200 mb-4 overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === t.key
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      {tab === "overview" && <OverviewTab data={data} />}
      {tab === "info" && <InfoTab vehicle={v} />}
      {tab === "assignments" && <AssignmentsTab data={data} />}
      {tab === "trips" && <TripsTab data={data} />}
      {tab === "mileage" && <MileageTab data={data} />}
      {tab === "maintenance" && <MaintenanceTab vehicleId={v.id} totalCost={data.totals.totalMaintenanceCost} />}
      {tab === "fuel" && <FuelTab totalCost={data.totals.totalFuelCost} />}
      {tab === "expenses" && <ExpensesTab expenses={data.expenses} />}
      {tab === "documents" && <DocumentsTab documents={data.documents} />}
      {tab === "activity" && <ActivityTab vehicle={v} />}
    </AdminShell>
  );
}

/* ---------- Sub-components ---------- */

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-slate-500 mb-1">{label}</p>
      <div className="text-sm font-medium text-slate-900">{children}</div>
    </div>
  );
}

function OverviewTab({ data }: { data: ProfileData }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat label="Total trips" value={String(data.totals.totalTrips)} icon={Route} tone="accent" />
        <Stat label="Distance" value={`${data.totals.totalKm.toLocaleString()} km`} icon={Gauge} tone="neutral" />
        <Stat label="Revenue" value={fmtKES(data.totals.totalRevenue)} icon={DollarSign} tone="success" />
        <Stat label="Maintenance cost" value={fmtKES(data.totals.totalMaintenanceCost)} icon={Wrench} tone="warning" />
      </div>

      <Card>
        <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent trips</h3>
        {data.trips.length === 0 ? (
          <EmptyState icon={Route} title="No trips recorded yet" description="Trips will appear here once they are logged." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="text-left py-2">Date</th>
                  <th className="text-left py-2">From → To</th>
                  <th className="text-right py-2">Distance</th>
                  <th className="text-right py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.trips.slice(0, 5).map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 text-slate-700">{fmtDate(t.trip_date)}</td>
                    <td className="py-2 text-slate-700">{t.departure_location || "—"} → {t.destination || "—"}</td>
                    <td className="py-2 text-right text-slate-900">{t.distance_km.toLocaleString()} km</td>
                    <td className="py-2 text-right"><StatusBadge status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function InfoTab({ vehicle }: { vehicle: Vehicle }) {
  return (
    <Card>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <FieldGroup title="Identification">
          <Row label="Vehicle ID" value={vehicle.vehicle_id} />
          <Row label="Registration" value={vehicle.registration_number} />
          <Row label="Make" value={vehicle.make} />
          <Row label="Model" value={vehicle.model} />
          <Row label="Year" value={String(vehicle.year ?? "—")} />
        </FieldGroup>
        <FieldGroup title="Specifications">
          <Row label="Type" value={vehicle.category} />
          <Row label="Fuel" value={vehicle.fuel_type} />
          <Row label="Engine" value={vehicle.engine_capacity_cc ? `${vehicle.engine_capacity_cc} cc` : "—"} />
          <Row label="Colour" value={vehicle.colour ?? "—"} />
          <Row label="Condition" value={vehicle.condition} />
        </FieldGroup>
        <FieldGroup title="Ownership">
          <Row label="Ownership" value={vehicle.ownership_type} />
          <Row label="Acquired" value={fmtDate(vehicle.acquisition_date)} />
          <Row label="Initial odometer" value={`${vehicle.current_odometer.toLocaleString()} km`} />
        </FieldGroup>
        <FieldGroup title="Insurance & inspection">
          <Row label="Provider" value={vehicle.insurance_provider ?? "—"} />
          <Row label="Policy #" value={vehicle.insurance_policy_number ?? "—"} />
          <Row label="Expiry" value={fmtDate(vehicle.insurance_expiry)} />
          <Row label="Inspection expiry" value={fmtDate(vehicle.inspection_expiry)} />
        </FieldGroup>
      </div>
      {vehicle.notes && (
        <div className="mt-6 pt-6 border-t border-slate-100">
          <p className="text-xs text-slate-500 mb-1">Notes</p>
          <p className="text-sm text-slate-700 whitespace-pre-wrap">{vehicle.notes}</p>
        </div>
      )}
    </Card>
  );
}

function FieldGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-900 mb-3">{title}</h3>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900 font-medium capitalize">{value}</span>
    </div>
  );
}

function AssignmentsTab({ data }: { data: ProfileData }) {
  return (
    <Card>
      {data.assignments.length === 0 ? (
        <EmptyState icon={UserPlus} title="No assignments yet" description="Assign a driver to start tracking." />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <th className="text-left py-2">Driver</th>
              <th className="text-left py-2">Start</th>
              <th className="text-left py-2">End</th>
              <th className="text-left py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.assignments.map((a) => (
              <tr key={a.id}>
                <td className="py-2 text-slate-900">{a.driverName}</td>
                <td className="py-2 text-slate-700">{fmtDate(a.start_date)}</td>
                <td className="py-2 text-slate-700">{fmtDate(a.end_date)}</td>
                <td className="py-2"><StatusBadge status={a.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function TripsTab({ data }: { data: ProfileData }) {
  return (
    <Card>
      {data.trips.length === 0 ? (
        <EmptyState icon={Route} title="No trips yet" description="Trip records will appear here." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <th className="text-left py-2">Date</th>
                <th className="text-left py-2">Route</th>
                <th className="text-right py-2">Start odo</th>
                <th className="text-right py-2">End odo</th>
                <th className="text-right py-2">Distance</th>
                <th className="text-right py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.trips.map((t) => (
                <tr key={t.id}>
                  <td className="py-2 text-slate-700">{fmtDate(t.trip_date)}</td>
                  <td className="py-2 text-slate-700">{t.departure_location || "—"} → {t.destination || "—"}</td>
                  <td className="py-2 text-right">{t.start_odometer.toLocaleString()}</td>
                  <td className="py-2 text-right">{t.end_odometer.toLocaleString()}</td>
                  <td className="py-2 text-right font-medium">{t.distance_km.toLocaleString()} km</td>
                  <td className="py-2 text-right"><StatusBadge status={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function MileageTab({ data }: { data: ProfileData }) {
  return (
    <Card>
      <h3 className="text-sm font-semibold text-slate-900 mb-3">Odometer readings</h3>
      {data.odometerHistory.length === 0 ? (
        <EmptyState icon={Gauge} title="No readings yet" description="Odometer readings appear when trips or sessions are approved." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <th className="text-left py-2">Date</th>
                <th className="text-right py-2">Reading</th>
                <th className="text-left py-2">Source</th>
                <th className="text-left py-2">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.odometerHistory.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 text-slate-700">{fmtDate(r.recorded_at)}</td>
                  <td className="py-2 text-right font-medium">{r.reading.toLocaleString()} km</td>
                  <td className="py-2 text-slate-700 capitalize">{r.source}</td>
                  <td className="py-2 text-slate-500">{r.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function MaintenanceTab({ vehicleId, totalCost }: { vehicleId: string; totalCost: number }) {
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-900">Maintenance history</h3>
        <p className="text-sm text-slate-600">Total cost: <span className="font-medium text-slate-900">{fmtKES(totalCost)}</span></p>
      </div>
      <EmptyState
        icon={Wrench}
        title="No maintenance records yet"
        description="Maintenance entries will appear here once recorded."
        action={
          <button className="px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700">
            Add maintenance record
          </button>
        }
      />
    </Card>
  );
}

function FuelTab({ totalCost }: { totalCost: number }) {
  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-900">Fuel records</h3>
        <p className="text-sm text-slate-600">Total cost: <span className="font-medium text-slate-900">{fmtKES(totalCost)}</span></p>
      </div>
      <EmptyState icon={FuelIcon} title="No fuel records yet" description="Fuel purchases will appear here once recorded." />
    </Card>
  );
}

function ExpensesTab({ expenses }: { expenses: ProfileData["expenses"] }) {
  return (
    <Card>
      {expenses.length === 0 ? (
        <EmptyState icon={DollarSign} title="No expenses yet" description="Vehicle expenses will appear here." />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <th className="text-left py-2">Date</th>
              <th className="text-left py-2">Category</th>
              <th className="text-left py-2">Description</th>
              <th className="text-right py-2">Amount</th>
              <th className="text-right py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {expenses.map((e) => {
              const cat = Array.isArray(e.expense_categories) ? e.expense_categories[0] : e.expense_categories;
              return (
                <tr key={e.id}>
                  <td className="py-2 text-slate-700">{fmtDate(e.expense_date)}</td>
                  <td className="py-2 text-slate-700 capitalize">{cat?.name || "—"}</td>
                  <td className="py-2 text-slate-700">{e.description || "—"}</td>
                  <td className="py-2 text-right font-medium">{fmtKES(Number(e.amount))}</td>
                  <td className="py-2 text-right"><StatusBadge status={e.status} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function DocumentsTab({ documents }: { documents: ProfileData["documents"] }) {
  return (
    <Card>
      {documents.length === 0 ? (
        <EmptyState icon={FileText} title="No documents yet" description="Upload registration, insurance, and inspection documents." />
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <th className="text-left py-2">Type</th>
              <th className="text-left py-2">File name</th>
              <th className="text-left py-2">Expires</th>
              <th className="text-left py-2">Uploaded</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {documents.map((d) => (
              <tr key={d.id}>
                <td className="py-2 text-slate-700 capitalize">{d.document_type.replace(/_/g, " ")}</td>
                <td className="py-2 text-slate-700">{d.file_name || "—"}</td>
                <td className="py-2 text-slate-700">{fmtDate(d.expires_at)}</td>
                <td className="py-2 text-slate-700">{fmtDate(d.uploaded_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

function ActivityTab({ vehicle }: { vehicle: Vehicle }) {
  return (
    <Card>
      <EmptyState
        icon={FileText}
        title="Activity log coming soon"
        description="Audit-log entries for this vehicle will appear here once the audit module is enabled."
      />
    </Card>
  );
}

function Stat({
  label, value, icon: Icon, tone,
}: {
  label: string; value: string; icon: React.ElementType;
  tone: "neutral" | "success" | "warning" | "accent";
}) {
  const map = {
    neutral: "bg-slate-100 text-slate-600",
    success: "bg-emerald-50 text-emerald-600",
    warning: "bg-amber-50 text-amber-600",
    accent: "bg-blue-50 text-blue-600",
  }[tone];
  return (
    <Card>
      <div className="flex items-start justify-between mb-2">
        <span className="text-xs text-slate-500">{label}</span>
        <div className={`p-1.5 rounded ${map}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
      <p className="text-lg font-semibold text-slate-900">{value}</p>
    </Card>
  );
}