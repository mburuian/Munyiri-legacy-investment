// src/app/dashboards/drivers/vehicle/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Car, Gauge, Fuel, Wrench, Shield, FileText, AlertTriangle,
  Calendar, MapPin, Loader2, ArrowLeft, CheckCircle, PlusCircle,
  Camera, AlertCircle, Clock,
} from "lucide-react";
import DriverShell from "../../components/driver/DriverShell";

/* ---------- Types ---------- */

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
  engine_capacity_cc: number | null;
  acquisition_date: string | null;
  ownership_type: string;
  service_interval_km: number | null;
  last_service_date: string | null;
  last_service_odometer: number | null;
  safety_status: string;
}

interface OdoRow { id: number; reading: number; recorded_at: string; source: string; notes: string | null; }
interface MaintRow {
  id: string;
  category: string | null;
  description: string | null;
  service_date: string | null;
  odometer_at_service: number | null;
  cost: number | null;
  status: string;
  provider_name: string | null;
  next_service_date: string | null;
  next_service_mileage: number | null;
}
interface DocRow {
  id: string;
  document_type: string;
  document_number: string | null;
  file_path: string;
  file_name: string | null;
  issue_date: string | null;
  expires_at: string | null;
  uploaded_at: string;
}
interface FuelRow {
  id: string;
  purchase_date: string;
  litres: number;
  price_per_litre: number;
  total_cost: number;
  odometer: number | null;
  fuel_station: string | null;
}
interface IssueRow {
  id: string;
  category: string;
  description: string;
  severity: string;
  status: string;
  reported_at: string;
  admin_response: string | null;
  resolved_at: string | null;
}
interface InspectionRow {
  id: string;
  inspection_date: string;
  has_critical_issue: boolean;
  notes: string | null;
  created_at: string;
}
interface ServiceInfo {
  intervalKm: number;
  lastServiceOdo: number | null;
  lastServiceDate: string | null;
  currentOdo: number;
  nextServiceMileage: number | null;
  kmRemaining: number | null;
  nextServiceDate: string | null;
  daysRemaining: number | null;
  status: "ok" | "approaching" | "due_soon" | "overdue" | "not_configured";
}

interface VehicleResponse {
  driver: { fullName: string; driverCode: string };
  assignment: { id: string; start_date: string; status: string } | null;
  vehicle: Vehicle | null;
  message?: string;
  odometerHistory?: OdoRow[];
  maintenance?: MaintRow[];
  documents?: DocRow[];
  fuelRecords?: FuelRow[];
  inspections?: InspectionRow[];
  issues?: IssueRow[];
  service?: ServiceInfo;
}

const fmtKES = (n: number | null | undefined) => `KES ${Number(n ?? 0).toLocaleString("en-KE")}`;
const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";

export default function DriverVehiclePage() {
  const [data, setData] = useState<VehicleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"overview" | "documents" | "maintenance" | "issues">("overview");

  // Mileage form
  const [showOdoForm, setShowOdoForm] = useState(false);
  const [odoReading, setOdoReading] = useState("");
  const [odoNotes, setOdoNotes] = useState("");
  const [submittingOdo, setSubmittingOdo] = useState(false);
  const [odoError, setOdoError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/driver/vehicle", { credentials: "include" });
      if (res.status === 401) { window.location.href = "/auth/login"; return; }
      if (!res.ok) throw new Error(`Failed to load vehicle (${res.status})`);
      const json = await res.json();
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vehicle");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submitOdometer = async (e: React.FormEvent) => {
    e.preventDefault();
    setOdoError(null);
    setSubmittingOdo(true);
    try {
      const reading = Number(odoReading);
      if (!Number.isInteger(reading) || reading < 0) {
        throw new Error("Enter a valid odometer reading");
      }
      const res = await fetch("/api/driver/odometer", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reading, notes: odoNotes || undefined }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to submit reading");
      }
      setShowOdoForm(false);
      setOdoReading("");
      setOdoNotes("");
      await load();
    } catch (err) {
      setOdoError(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSubmittingOdo(false);
    }
  };

  if (loading) {
    return (
      <DriverShell pageTitle="My Vehicle" pageSubtitle="Loading…">
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
        </div>
      </DriverShell>
    );
  }

  if (error) {
    return (
      <DriverShell pageTitle="My Vehicle" pageSubtitle="Error">
        <div className="bg-white border border-rose-200 rounded-xl p-6 text-center">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-3" />
          <p className="text-sm text-rose-700 mb-4">{error}</p>
          <button onClick={load} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700">
            Try again
          </button>
        </div>
      </DriverShell>
    );
  }

  if (!data?.vehicle) {
    return (
      <DriverShell pageTitle="My Vehicle" pageSubtitle="No vehicle assigned">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Car className="w-12 h-12 text-slate-300 mx-auto mb-4" />
          <p className="text-base font-medium text-slate-900">No vehicle assigned</p>
          <p className="text-sm text-slate-500 mt-1">
            {data?.message || "Your administrator will assign a vehicle soon."}
          </p>
          <Link
            href="/dashboards/drivers"
            className="inline-flex items-center gap-2 mt-6 px-4 py-2 text-sm text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" /> Back to dashboard
          </Link>
        </div>
      </DriverShell>
    );
  }

  const v = data.vehicle;
  const s = data.service!;
  const safety = (v.safety_status || "safe").toLowerCase();

  return (
    <DriverShell
      pageTitle="My Vehicle"
      pageSubtitle={`${v.registration_number} · ${v.make} ${v.model}`}
      pageActions={
        <Link
          href="/dashboards/drivers"
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
      }
    >
      {/* Safety warning */}
      {safety !== "safe" && (
        <div className={`mb-4 flex items-start gap-3 p-4 rounded-lg border ${
          safety === "unsafe"
            ? "bg-rose-50 border-rose-200 text-rose-800"
            : "bg-amber-50 border-amber-200 text-amber-800"
        }`}>
          <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium">
              {safety === "unsafe" ? "Vehicle marked unsafe to operate" : "Vehicle requires attention"}
            </p>
            <p className="text-xs mt-0.5">Contact management before using this vehicle.</p>
          </div>
        </div>
      )}

      {/* Header card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 mb-4">
        <div className="flex flex-col md:flex-row gap-5">
          <div className="w-full md:w-56 h-36 bg-slate-100 rounded-lg overflow-hidden flex items-center justify-center">
            {v.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={v.photo_url} alt={v.registration_number} className="w-full h-full object-cover" />
            ) : (
              <Car className="w-12 h-12 text-slate-300" />
            )}
          </div>
          <div className="flex-1">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div>
                <p className="text-2xl font-semibold text-slate-900">{v.registration_number}</p>
                <p className="text-slate-600">{v.make} {v.model} {v.year ? `· ${v.year}` : ""}</p>
                <p className="text-xs text-slate-500 mt-1">Vehicle ID: {v.vehicle_id}</p>
              </div>
              <StatusPill status={v.status} />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
              <Mini label="Odometer" value={`${v.current_odometer.toLocaleString()} km`} icon={Gauge} />
              <Mini label="Fuel" value={v.fuel_type} icon={Fuel} />
              <Mini label="Condition" value={v.condition} icon={CheckCircle} />
              <Mini label="Assigned" value={data.assignment ? fmtDate(data.assignment.start_date) : "—"} icon={Calendar} />
            </div>
          </div>
        </div>
      </div>

      {/* Service card */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
        <div className={`rounded-xl border p-5 ${
          s.status === "overdue" ? "bg-rose-50 border-rose-200" :
          s.status === "due_soon" ? "bg-amber-50 border-amber-200" :
          s.status === "approaching" ? "bg-orange-50 border-orange-200" :
          s.status === "ok" ? "bg-emerald-50 border-emerald-200" :
          "bg-slate-50 border-slate-200"
        }`}>
          <div className="flex items-center gap-2 mb-3">
            <Wrench className="w-4 h-4" />
            <h3 className="text-sm font-semibold">Next service</h3>
          </div>
          {s.status === "not_configured" ? (
            <p className="text-sm text-slate-600">
              Service schedule not configured. Contact management.
            </p>
          ) : (
            <>
              <p className="text-lg font-semibold text-slate-900">
                {s.nextServiceMileage != null ? `${s.nextServiceMileage.toLocaleString()} km` : "—"}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                {s.kmRemaining != null ? `${Math.max(0, s.kmRemaining).toLocaleString()} km remaining` : ""}
                {s.daysRemaining != null ? ` · ${s.daysRemaining} days` : ""}
              </p>
              <p className="text-xs text-slate-500 mt-2">
                Last service: {fmtDate(s.lastServiceDate)}
                {s.lastServiceOdo ? ` at ${s.lastServiceOdo.toLocaleString()} km` : ""}
              </p>
              {s.status !== "ok" && (
                <p className="text-xs font-medium mt-2">
                  {s.status === "overdue" && "⚠ Overdue — contact management immediately"}
                  {s.status === "due_soon" && "⚠ Service due soon"}
                  {s.status === "approaching" && "Service approaching"}
                </p>
              )}
            </>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Gauge className="w-4 h-4" /> Mileage
            </h3>
            <button
              onClick={() => setShowOdoForm(true)}
              className="text-xs text-blue-600 hover:underline"
            >
              Record
            </button>
          </div>
          <p className="text-2xl font-semibold text-slate-900">{v.current_odometer.toLocaleString()} km</p>
          <p className="text-xs text-slate-500 mt-1">
            Last updated {data.odometerHistory?.[0] ? fmtDate(data.odometerHistory[0].recorded_at) : "—"}
          </p>
          {data.odometerHistory && data.odometerHistory.length > 1 && (
            <p className="text-xs text-slate-500 mt-2">
              Previous: {data.odometerHistory[1].reading.toLocaleString()} km · +
              {(v.current_odometer - data.odometerHistory[1].reading).toLocaleString()} km
            </p>
          )}
        </div>
      </div>

      {/* Odometer form */}
      {showOdoForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-xl p-5 w-full max-w-sm">
            <h3 className="text-sm font-semibold mb-3">Record odometer reading</h3>
            <form onSubmit={submitOdometer} className="space-y-3">
              <label className="block">
                <span className="block text-xs text-slate-600 mb-1">Reading (km)</span>
                <input
                  type="number"
                  value={odoReading}
                  onChange={(e) => setOdoReading(e.target.value)}
                  min={v.current_odometer}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  placeholder={String(v.current_odometer)}
                />
                <p className="text-xs text-slate-500 mt-1">
                  Must be at least {v.current_odometer.toLocaleString()} km
                </p>
              </label>
              <label className="block">
                <span className="block text-xs text-slate-600 mb-1">Notes (optional)</span>
                <input
                  type="text"
                  value={odoNotes}
                  onChange={(e) => setOdoNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md"
                  placeholder="e.g. After morning shift"
                />
              </label>
              {odoError && <p className="text-xs text-rose-600">{odoError}</p>}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowOdoForm(false)}
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingOdo}
                  className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {submittingOdo ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Submit"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-slate-200 mb-4 overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {(["overview", "documents", "maintenance", "issues"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
                tab === t
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      {tab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card title="Specifications" icon={Car}>
            <Row label="Vehicle ID" value={v.vehicle_id} />
            <Row label="Registration" value={v.registration_number} />
            <Row label="Make" value={v.make} />
            <Row label="Model" value={v.model} />
            <Row label="Year" value={String(v.year ?? "—")} />
            <Row label="Type" value={v.category} />
            <Row label="Fuel" value={v.fuel_type} />
            <Row label="Colour" value={v.colour ?? "—"} />
            <Row label="Engine" value={v.engine_capacity_cc ? `${v.engine_capacity_cc} cc` : "—"} />
            <Row label="Ownership" value={v.ownership_type} />
          </Card>

          <Card title="Insurance & documents" icon={Shield}>
            <Row label="Provider" value={v.insurance_provider ?? "—"} />
            <Row label="Policy" value={v.insurance_policy_number ?? "—"} />
            <Row label="Insurance expiry" value={fmtDate(v.insurance_expiry)} />
            <Row label="Inspection expiry" value={fmtDate(v.inspection_expiry)} />
            {data.documents && data.documents.length > 0 && (
              <p className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100">
                {data.documents.length} document(s) uploaded — see Documents tab
              </p>
            )}
          </Card>

          <Card title="Recent odometer readings" icon={Gauge}>
            {(data.odometerHistory ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No readings yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {(data.odometerHistory ?? []).slice(0, 5).map((r) => (
                  <div key={r.id} className="py-2 flex justify-between text-sm">
                    <span className="text-slate-500">{fmtDate(r.recorded_at)}</span>
                    <span className="font-medium">{r.reading.toLocaleString()} km</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Recent fuel purchases" icon={Fuel}>
            {(data.fuelRecords ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">No fuel records yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {(data.fuelRecords ?? []).slice(0, 5).map((f) => (
                  <div key={f.id} className="py-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-900">{f.litres} L · {f.fuel_station || "—"}</span>
                      <span className="font-medium">{fmtKES(f.total_cost)}</span>
                    </div>
                    <p className="text-xs text-slate-500">{fmtDate(f.purchase_date)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "documents" && (
        <Card title="Vehicle documents" icon={FileText}>
          {(data.documents ?? []).length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">
              No documents uploaded yet. Contact management if you need insurance, inspection, or registration copies.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {(data.documents ?? []).map((d) => (
                <div key={d.id} className="py-3 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-900 capitalize">
                      {d.document_type.replace(/_/g, " ")}
                    </p>
                    <p className="text-xs text-slate-500">
                      {d.file_name || "Document"} · Expires {fmtDate(d.expires_at)}
                    </p>
                  </div>
                  <a
                    href={d.file_path}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:underline"
                  >
                    View
                  </a>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "maintenance" && (
        <Card title="Service history" icon={Wrench}>
          {(data.maintenance ?? []).length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">
              No service records yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {(data.maintenance ?? []).map((m) => (
                <div key={m.id} className="py-3">
                  <div className="flex justify-between">
                    <p className="text-sm font-medium text-slate-900 capitalize">
                      {m.category?.replace(/_/g, " ") || "Service"}
                    </p>
                    <StatusPill status={m.status} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{m.description || "—"}</p>
                  <div className="flex gap-3 text-xs text-slate-500 mt-1">
                    <span>{fmtDate(m.service_date)}</span>
                    <span>{m.odometer_at_service?.toLocaleString() ?? "—"} km</span>
                    {m.cost != null && <span>{fmtKES(m.cost)}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "issues" && (
        <Card title="My vehicle reports" icon={AlertCircle}>
          {(data.issues ?? []).length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">
              No issue reports submitted. Report problems from this page once enabled.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {(data.issues ?? []).map((i) => (
                <div key={i.id} className="py-3">
                  <div className="flex justify-between">
                    <p className="text-sm font-medium text-slate-900 capitalize">{i.category}</p>
                    <StatusPill status={i.status} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{i.description}</p>
                  <div className="flex gap-3 text-xs text-slate-500 mt-1">
                    <span>{fmtDate(i.reported_at)}</span>
                    <span className="capitalize">{i.severity}</span>
                  </div>
                  {i.admin_response && (
                    <p className="text-xs text-slate-700 mt-2 pl-3 border-l-2 border-blue-300">
                      <span className="font-medium">Admin response:</span> {i.admin_response}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </DriverShell>
  );
}

/* ---------- Sub-components ---------- */

function StatusPill({ status }: { status: string }) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    available: "bg-emerald-50 text-emerald-700 border-emerald-200",
    assigned: "bg-blue-50 text-blue-700 border-blue-200",
    on_trip: "bg-cyan-50 text-cyan-700 border-cyan-200",
    maintenance: "bg-amber-50 text-amber-700 border-amber-200",
    out_of_service: "bg-rose-50 text-rose-700 border-rose-200",
    retired: "bg-slate-100 text-slate-600 border-slate-200",
    completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
    submitted: "bg-blue-50 text-blue-700 border-blue-200",
    under_review: "bg-amber-50 text-amber-700 border-amber-200",
    in_progress: "bg-cyan-50 text-cyan-700 border-cyan-200",
    resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${map[s] || "bg-slate-100 text-slate-600 border-slate-200"}`}>
      {s.replace(/_/g, " ")}
    </span>
  );
}

function Mini({ label, value, icon: Icon }: { label: string; value: string; icon: React.ElementType }) {
  return (
    <div>
      <p className="text-xs text-slate-500 flex items-center gap-1">
        <Icon className="w-3 h-3" /> {label}
      </p>
      <p className="text-sm font-medium text-slate-900 capitalize mt-0.5">{value}</p>
    </div>
  );
}

function Card({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
        <Icon className="w-4 h-4 text-slate-500" /> {title}
      </h3>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm py-1">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900 font-medium capitalize truncate ml-2">{value || "—"}</span>
    </div>
  );
}