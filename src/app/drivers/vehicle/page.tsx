// src/app/dashboards/drivers/vehicle/page.tsx
"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Car, Gauge, Fuel, Wrench, Shield, FileText, AlertTriangle,
  Calendar, Loader2, ArrowLeft, CheckCircle2, PlusCircle,
  Camera, AlertCircle, Clock, ChevronRight, ChevronDown, X,
  ShieldAlert, Info, MapPin, Download, Phone, User,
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
  id: string; category: string | null; description: string | null;
  service_date: string | null; odometer_at_service: number | null;
  cost: number | null; status: string; provider_name: string | null;
  next_service_date: string | null; next_service_mileage: number | null;
}
interface DocRow {
  id: string; document_type: string; document_number: string | null;
  file_path: string; file_name: string | null; issue_date: string | null;
  expires_at: string | null; uploaded_at: string;
}
interface FuelRow {
  id: string; purchase_date: string; litres: number; price_per_litre: number;
  total_cost: number; odometer: number | null; fuel_station: string | null;
}
interface IssueRow {
  id: string; category: string; description: string; severity: string;
  status: string; reported_at: string; admin_response: string | null; resolved_at: string | null;
}
interface InspectionRow {
  id: string; inspection_date: string; has_critical_issue: boolean;
  notes: string | null; created_at: string;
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

type TabKey = "overview" | "documents" | "maintenance" | "issues";

/* ---------- Utilities ---------- */
const fmtKES = (n: number | null | undefined) =>
  `KES ${Number(n ?? 0).toLocaleString("en-KE")}`;
const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";
const fmtDateShort = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short" }) : "—";

function daysUntil(date: string | null | undefined): number | null {
  if (!date) return null;
  return Math.ceil((new Date(date).getTime() - Date.now()) / 86_400_000);
}

/* ---------- Page ---------- */
export default function DriverVehiclePage() {
  const [data, setData] = useState<VehicleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("overview");

  const [showOdoForm, setShowOdoForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/driver/vehicle", { credentials: "include" });
      if (res.status === 401) { window.location.href = "/auth/login"; return; }
      if (!res.ok) throw new Error(`Failed to load vehicle (${res.status})`);
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vehicle");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* Alerts derived from expiry + safety */
  const alerts = useMemo(() => {
    if (!data?.vehicle) return [];
    const v = data.vehicle;
    const list: { tone: "danger" | "warning"; title: string; message: string }[] = [];

    const safety = (v.safety_status || "safe").toLowerCase();
    if (safety === "unsafe") {
      list.push({
        tone: "danger",
        title: "Vehicle marked unsafe to operate",
        message: "Contact management before using this vehicle.",
      });
    } else if (safety !== "safe") {
      list.push({
        tone: "warning",
        title: "Vehicle requires attention",
        message: "Report to management before your next trip.",
      });
    }

    const insuranceDays = daysUntil(v.insurance_expiry);
    if (insuranceDays !== null && insuranceDays <= 30) {
      list.push({
        tone: insuranceDays < 0 ? "danger" : "warning",
        title: insuranceDays < 0 ? "Insurance expired" : "Insurance expiring",
        message: insuranceDays < 0
          ? `Expired ${Math.abs(insuranceDays)} days ago. Do not drive until renewed.`
          : `Expires in ${insuranceDays} day${insuranceDays === 1 ? "" : "s"}.`,
      });
    }

    const inspectionDays = daysUntil(v.inspection_expiry);
    if (inspectionDays !== null && inspectionDays <= 30) {
      list.push({
        tone: inspectionDays < 0 ? "danger" : "warning",
        title: inspectionDays < 0 ? "Inspection expired" : "Inspection expiring",
        message: inspectionDays < 0
          ? `Expired ${Math.abs(inspectionDays)} days ago.`
          : `Expires in ${inspectionDays} day${inspectionDays === 1 ? "" : "s"}.`,
      });
    }

    return list;
  }, [data]);

  /* ---------- Loading ---------- */
  if (loading) {
    return (
      <DriverShell pageTitle="My Vehicle" pageSubtitle="Loading…">
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="w-7 h-7 text-blue-600 animate-spin" />
          <p className="text-sm text-slate-500">Loading vehicle info…</p>
        </div>
      </DriverShell>
    );
  }

  /* ---------- Error ---------- */
  if (error) {
    return (
      <DriverShell pageTitle="My Vehicle" pageSubtitle="Error">
        <div className="bg-white border border-rose-200 rounded-xl p-6 text-center">
          <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-900">Couldn&apos;t load vehicle</p>
          <p className="text-xs text-slate-500 mt-1">{error}</p>
          <button
            onClick={load}
            className="mt-4 px-4 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 min-h-[44px]"
          >
            Try again
          </button>
        </div>
      </DriverShell>
    );
  }

  /* ---------- No vehicle ---------- */
  if (!data?.vehicle) {
    return (
      <DriverShell pageTitle="My Vehicle" pageSubtitle="No vehicle assigned">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
            <Car className="w-8 h-8 text-slate-300" />
          </div>
          <p className="text-base font-semibold text-slate-900">No vehicle assigned</p>
          <p className="text-sm text-slate-500 mt-1.5 max-w-xs mx-auto">
            {data?.message || "Your administrator will assign a vehicle soon."}
          </p>
          <Link
            href="/dashboards/drivers"
            className="inline-flex items-center gap-2 mt-6 px-4 py-2.5 text-sm text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" /> Back to dashboard
          </Link>
        </div>
      </DriverShell>
    );
  }

  const v = data.vehicle;
  const s = data.service;

  return (
    <DriverShell
      pageTitle="My Vehicle"
      pageSubtitle={`${v.registration_number} · ${v.make} ${v.model}`}
      pageActions={
        <Link
          href="/dashboards/drivers"
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Back</span>
        </Link>
      }
    >
      <div className="space-y-4 pb-24 md:pb-6">
        {/* ---------- Alerts ---------- */}
        {alerts.length > 0 && (
          <div className="space-y-2">
            {alerts.map((a, i) => (
              <AlertBanner key={i} {...a} />
            ))}
          </div>
        )}

        {/* ---------- Hero vehicle card ---------- */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Photo */}
          <div className="relative h-40 md:h-52 bg-slate-100">
            {v.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={v.photo_url}
                alt={`${v.make} ${v.model}`}
                className="absolute inset-0 w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <Car className="w-16 h-16 text-slate-300" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
            {/* Status pill on image */}
            <div className="absolute top-3 right-3">
              <StatusPill status={v.status} light />
            </div>
            {/* Reg number on image */}
            <div className="absolute bottom-3 left-4 right-4">
              <p className="text-2xl md:text-3xl font-bold text-white font-mono tracking-tight drop-shadow-md">
                {v.registration_number}
              </p>
              <p className="text-sm text-white/90 mt-0.5">
                {v.make} {v.model}{v.year ? ` · ${v.year}` : ""}
              </p>
            </div>
          </div>

          {/* Quick stats grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 divide-x divide-y md:divide-y-0 divide-slate-100">
            <QuickStat
              icon={Gauge}
              label="Odometer"
              value={`${v.current_odometer.toLocaleString()} km`}
            />
            <QuickStat
              icon={Fuel}
              label="Fuel"
              value={v.fuel_type}
              capitalize
            />
            <QuickStat
              icon={CheckCircle2}
              label="Condition"
              value={v.condition}
              capitalize
              tone={v.condition === "excellent" || v.condition === "good" ? "emerald" : "amber"}
            />
            <QuickStat
              icon={Calendar}
              label="Assigned"
              value={data.assignment ? fmtDateShort(data.assignment.start_date) : "—"}
            />
          </div>
        </div>

        {/* ---------- Service + Mileage cards ---------- */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <ServiceCard service={s} />
          <MileageCard
            vehicle={v}
            odometerHistory={data.odometerHistory ?? []}
            onRecord={() => setShowOdoForm(true)}
          />
        </div>

        {/* ---------- Tabs (sticky) ---------- */}
        <div className="sticky top-0 z-10 -mx-4 md:-mx-6 px-4 md:px-6 py-2 bg-white/95 backdrop-blur border-b border-slate-100">
          <div className="flex gap-1 overflow-x-auto scrollbar-hide -mx-1 px-1">
            {(
              [
                { key: "overview", label: "Overview", icon: Car },
                { key: "documents", label: "Documents", icon: FileText, count: data.documents?.length },
                { key: "maintenance", label: "Maintenance", icon: Wrench, count: data.maintenance?.length },
                { key: "issues", label: "Issues", icon: AlertCircle, count: data.issues?.length },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors min-h-[44px] ${
                    active
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                  {typeof t.count === "number" && t.count > 0 && (
                    <span
                      className={`ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                        active ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ---------- Tab content ---------- */}
        {tab === "overview" && <OverviewTab data={data} />}
        {tab === "documents" && <DocumentsTab documents={data.documents ?? []} />}
        {tab === "maintenance" && <MaintenanceTab maintenance={data.maintenance ?? []} />}
        {tab === "issues" && <IssuesTab issues={data.issues ?? []} />}
      </div>

      {/* ---------- Sticky mobile action bar ---------- */}
      <div className="fixed bottom-0 left-0 right-0 md:hidden z-30 bg-white/95 backdrop-blur border-t border-slate-200 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <button
          onClick={() => setShowOdoForm(true)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 active:bg-blue-800 min-h-[48px] transition-colors"
        >
          <Gauge className="w-4 h-4" /> Record mileage
        </button>
      </div>

      {/* ---------- Odometer form (bottom sheet) ---------- */}
      {showOdoForm && (
        <OdometerModal
          vehicle={v}
          onClose={() => setShowOdoForm(false)}
          onSuccess={() => { setShowOdoForm(false); load(); }}
        />
      )}
    </DriverShell>
  );
}

/* ------------------ Sub-components ------------------ */

function AlertBanner({
  tone, title, message,
}: { tone: "danger" | "warning"; title: string; message: string }) {
  const isDanger = tone === "danger";
  return (
    <div
      className={`flex items-start gap-3 p-3.5 rounded-xl border ${
        isDanger
          ? "bg-rose-50 border-rose-200 text-rose-900"
          : "bg-amber-50 border-amber-200 text-amber-900"
      }`}
    >
      <AlertTriangle className={`w-5 h-5 flex-shrink-0 mt-0.5 ${isDanger ? "text-rose-600" : "text-amber-600"}`} />
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className={`text-xs mt-0.5 ${isDanger ? "text-rose-700" : "text-amber-700"}`}>{message}</p>
      </div>
    </div>
  );
}

function QuickStat({
  icon: Icon, label, value, capitalize, tone = "slate",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  capitalize?: boolean;
  tone?: "slate" | "emerald" | "amber";
}) {
  const valueTone = tone === "emerald" ? "text-emerald-700" : tone === "amber" ? "text-amber-700" : "text-slate-900";
  return (
    <div className="p-3 md:p-4">
      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mb-1">
        <Icon className="w-3 h-3" />
        <span className="truncate">{label}</span>
      </div>
      <p className={`text-sm md:text-base font-semibold tabular-nums truncate ${valueTone} ${capitalize ? "capitalize" : ""}`}>
        {value}
      </p>
    </div>
  );
}

function ServiceCard({ service: s }: { service?: ServiceInfo }) {
  if (!s) return null;

  const toneMap = {
    overdue: "bg-rose-50 border-rose-200 text-rose-900",
    due_soon: "bg-amber-50 border-amber-200 text-amber-900",
    approaching: "bg-orange-50 border-orange-200 text-orange-900",
    ok: "bg-emerald-50 border-emerald-200 text-emerald-900",
    not_configured: "bg-slate-50 border-slate-200 text-slate-700",
  };

  const labelMap = {
    overdue: "Overdue",
    due_soon: "Due soon",
    approaching: "Approaching",
    ok: "Up to date",
    not_configured: "Not configured",
  };

  return (
    <div className={`rounded-xl border p-4 ${toneMap[s.status]}`}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <Wrench className="w-4 h-4" />
          <h3 className="text-sm font-semibold">Next service</h3>
        </div>
        <span className="text-[10px] font-semibold uppercase tracking-wider">
          {labelMap[s.status]}
        </span>
      </div>

      {s.status === "not_configured" ? (
        <p className="text-sm mt-2 opacity-80">
          Service schedule not configured. Contact management.
        </p>
      ) : (
        <>
          <p className="text-xl font-bold tabular-nums">
            {s.nextServiceMileage != null
              ? `${s.nextServiceMileage.toLocaleString()} km`
              : "—"}
          </p>
          {s.kmRemaining != null && (
            <p className="text-xs mt-0.5 opacity-80">
              {Math.max(0, s.kmRemaining).toLocaleString()} km remaining
              {s.daysRemaining != null && ` · ${s.daysRemaining} days`}
            </p>
          )}
          <p className="text-xs mt-2 opacity-70 border-t border-current/20 pt-2">
            Last service {fmtDateShort(s.lastServiceDate)}
            {s.lastServiceOdo ? ` @ ${s.lastServiceOdo.toLocaleString()} km` : ""}
          </p>
        </>
      )}
    </div>
  );
}

function MileageCard({
  vehicle: v, odometerHistory, onRecord,
}: { vehicle: Vehicle; odometerHistory: OdoRow[]; onRecord: () => void }) {
  const lastUpdate = odometerHistory[0];
  const previous = odometerHistory[1];
  const delta = previous ? v.current_odometer - previous.reading : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <Gauge className="w-4 h-4 text-slate-500" />
          <h3 className="text-sm font-semibold text-slate-900">Mileage</h3>
        </div>
        <button
          onClick={onRecord}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
        >
          <PlusCircle className="w-3 h-3" /> Record
        </button>
      </div>

      <p className="text-2xl font-bold text-slate-900 tabular-nums">
        {v.current_odometer.toLocaleString()} <span className="text-sm font-medium text-slate-500">km</span>
      </p>
      <p className="text-xs text-slate-500 mt-1">
        Last updated {lastUpdate ? fmtDate(lastUpdate.recorded_at) : "—"}
      </p>
      {delta != null && delta > 0 && (
        <p className="text-xs text-emerald-700 mt-1.5 inline-flex items-center gap-1">
          <span className="text-emerald-600">↑</span> +{delta.toLocaleString()} km since last
        </p>
      )}
    </div>
  );
}

/* ---------- Overview tab ---------- */
function OverviewTab({ data }: { data: VehicleResponse }) {
  const v = data.vehicle!;
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <InfoCard title="Specifications" icon={Car}>
        <InfoRow label="Vehicle ID" value={v.vehicle_id} mono />
        <InfoRow label="Registration" value={v.registration_number} mono />
        <InfoRow label="Make & model" value={`${v.make} ${v.model}`} />
        <InfoRow label="Year" value={String(v.year ?? "—")} />
        <InfoRow label="Type" value={v.category} capitalize />
        <InfoRow label="Fuel" value={v.fuel_type} capitalize />
        <InfoRow label="Colour" value={v.colour ?? "—"} capitalize />
        <InfoRow label="Engine" value={v.engine_capacity_cc ? `${v.engine_capacity_cc} cc` : "—"} />
        <InfoRow label="Ownership" value={v.ownership_type} capitalize />
      </InfoCard>

      <InfoCard title="Insurance & compliance" icon={Shield}>
        <ExpiryRow label="Insurance" expiry={v.insurance_expiry} />
        <InfoRow label="Provider" value={v.insurance_provider ?? "—"} />
        <InfoRow label="Policy" value={v.insurance_policy_number ?? "—"} mono />
        <ExpiryRow label="Inspection" expiry={v.inspection_expiry} />
      </InfoCard>

      <ListPreviewCard
        title="Recent odometer readings"
        icon={Gauge}
        empty="No readings yet"
        items={(data.odometerHistory ?? []).slice(0, 5).map((r) => ({
          id: String(r.id),
          primary: `${r.reading.toLocaleString()} km`,
          secondary: fmtDate(r.recorded_at),
          badge: r.source,
        }))}
      />

      <ListPreviewCard
        title="Recent fuel purchases"
        icon={Fuel}
        empty="No fuel records yet"
        items={(data.fuelRecords ?? []).slice(0, 5).map((f) => ({
          id: f.id,
          primary: `${f.litres} L · ${f.fuel_station || "—"}`,
          secondary: fmtDate(f.purchase_date),
          trailing: fmtKES(f.total_cost),
        }))}
      />
    </div>
  );
}

function InfoCard({
  title, icon: Icon, children,
}: { title: string; icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 md:p-5">
      <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
        <Icon className="w-4 h-4 text-slate-500" /> {title}
      </h3>
      <div className="divide-y divide-slate-100">{children}</div>
    </div>
  );
}

function InfoRow({
  label, value, capitalize, mono,
}: { label: string; value: string; capitalize?: boolean; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-slate-500 flex-shrink-0">{label}</span>
      <span className={`text-slate-900 font-medium text-right truncate ${capitalize ? "capitalize" : ""} ${mono ? "font-mono text-xs" : ""}`}>
        {value || "—"}
      </span>
    </div>
  );
}

function ExpiryRow({ label, expiry }: { label: string; expiry: string | null }) {
  const days = daysUntil(expiry);
  const isSoon = days !== null && days <= 30;
  const isExpired = days !== null && days < 0;

  return (
    <div className="flex items-center justify-between gap-3 py-2 text-sm">
      <span className="text-slate-500 flex-shrink-0">{label}</span>
      <div className="text-right">
        <p className={`font-medium tabular-nums ${
          isExpired ? "text-rose-600" : isSoon ? "text-amber-600" : "text-slate-900"
        }`}>
          {fmtDate(expiry)}
        </p>
        {isSoon && (
          <p className={`text-[10px] mt-0.5 font-medium ${
            isExpired ? "text-rose-600" : "text-amber-600"
          }`}>
            {isExpired ? `Expired ${Math.abs(days!)}d ago` : `Expires in ${days}d`}
          </p>
        )}
      </div>
    </div>
  );
}

/* ---------- Documents tab ---------- */
function DocumentsTab({ documents }: { documents: DocRow[] }) {
  if (documents.length === 0) {
    return (
      <EmptyTab
        icon={FileText}
        title="No documents yet"
        description="Contact management if you need insurance, inspection, or registration copies."
      />
    );
  }
  return (
    <div className="space-y-2">
      {documents.map((d) => {
        const days = daysUntil(d.expires_at);
        const expiring = days !== null && days <= 30;
        return (
          <a
            key={d.id}
            href={d.file_path}
            target="_blank"
            rel="noopener noreferrer"
            className="block bg-white border border-slate-200 rounded-xl p-4 hover:border-slate-300 active:bg-slate-50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${
                expiring ? "bg-amber-50 text-amber-600" : "bg-blue-50 text-blue-600"
              }`}>
                <FileText className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 capitalize truncate">
                  {d.document_type.replace(/_/g, " ")}
                </p>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {d.file_name || "Document"}
                  {d.document_number && ` · ${d.document_number}`}
                </p>
                {d.expires_at && (
                  <p className={`text-xs mt-0.5 ${expiring ? "text-amber-700 font-medium" : "text-slate-500"}`}>
                    Expires {fmtDate(d.expires_at)}
                    {expiring && days !== null && days >= 0 && ` (${days}d)`}
                    {expiring && days !== null && days < 0 && ` (expired)`}
                  </p>
                )}
              </div>
              <Download className="w-4 h-4 text-slate-400 flex-shrink-0" />
            </div>
          </a>
        );
      })}
    </div>
  );
}

/* ---------- Maintenance tab ---------- */
function MaintenanceTab({ maintenance }: { maintenance: MaintRow[] }) {
  if (maintenance.length === 0) {
    return (
      <EmptyTab
        icon={Wrench}
        title="No service records"
        description="Service history will appear here once maintenance is logged."
      />
    );
  }
  return (
    <div className="space-y-2">
      {maintenance.map((m) => (
        <div key={m.id} className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <p className="text-sm font-semibold text-slate-900 capitalize">
              {m.category?.replace(/_/g, " ") || "Service"}
            </p>
            <StatusPill status={m.status} />
          </div>
          {m.description && (
            <p className="text-sm text-slate-700 mb-2">{m.description}</p>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3 h-3" /> {fmtDate(m.service_date)}
            </span>
            {m.odometer_at_service != null && (
              <span className="inline-flex items-center gap-1">
                <Gauge className="w-3 h-3" /> {m.odometer_at_service.toLocaleString()} km
              </span>
            )}
            {m.cost != null && (
              <span className="font-medium text-slate-700">{fmtKES(m.cost)}</span>
            )}
          </div>
          {m.provider_name && (
            <p className="text-xs text-slate-500 mt-1.5">Provider: {m.provider_name}</p>
          )}
        </div>
      ))}
    </div>
  );
}

/* ---------- Issues tab ---------- */
function IssuesTab({ issues }: { issues: IssueRow[] }) {
  if (issues.length === 0) {
    return (
      <EmptyTab
        icon={AlertCircle}
        title="No issues reported"
        description="Vehicle problems you report will appear here."
      />
    );
  }
  return (
    <div className="space-y-2">
      {issues.map((i) => (
        <div key={i.id} className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 capitalize">
                {i.category.replace(/_/g, " ")}
              </p>
              <div className="flex items-center gap-2 mt-1">
                <SeverityPill severity={i.severity} />
                <span className="text-xs text-slate-500">·</span>
                <span className="text-xs text-slate-500">{fmtDate(i.reported_at)}</span>
              </div>
            </div>
            <StatusPill status={i.status} />
          </div>
          <p className="text-sm text-slate-700 mt-2">{i.description}</p>
          {i.admin_response && (
            <div className="mt-3 p-3 bg-blue-50 border border-blue-100 rounded-lg">
              <p className="text-[10px] font-semibold text-blue-700 uppercase tracking-wider mb-1">
                Admin response
              </p>
              <p className="text-xs text-blue-900">{i.admin_response}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function SeverityPill({ severity }: { severity: string }) {
  const s = severity.toLowerCase();
  const map: Record<string, string> = {
    low: "bg-slate-100 text-slate-600",
    medium: "bg-amber-50 text-amber-700",
    high: "bg-orange-50 text-orange-700",
    critical: "bg-rose-50 text-rose-700",
  };
  return (
    <span className={`inline-flex px-1.5 py-0.5 text-[10px] font-semibold rounded uppercase tracking-wide ${map[s] || map.low}`}>
      {s}
    </span>
  );
}

/* ---------- Shared bits ---------- */
function ListPreviewCard({
  title, icon: Icon, items, empty,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: Array<{ id: string; primary: string; secondary?: string; trailing?: string; badge?: string }>;
  empty: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 md:p-5">
      <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
        <Icon className="w-4 h-4 text-slate-500" /> {title}
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-slate-500 py-2">{empty}</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map((it) => (
            <div key={it.id} className="py-2 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-900 font-medium truncate">{it.primary}</p>
                {it.secondary && (
                  <p className="text-xs text-slate-500 mt-0.5">{it.secondary}</p>
                )}
              </div>
              <div className="text-right flex-shrink-0">
                {it.trailing && (
                  <p className="text-sm font-semibold text-slate-900 tabular-nums">{it.trailing}</p>
                )}
                {it.badge && (
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">
                    {it.badge.replace(/_/g, " ")}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EmptyTab({
  icon: Icon, title, description,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
      <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
        <Icon className="w-6 h-6 text-slate-400" />
      </div>
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">{description}</p>
    </div>
  );
}

function StatusPill({ status, light }: { status: string; light?: boolean }) {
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
  const base = light
    ? "inline-flex px-2.5 py-1 text-xs font-semibold rounded-full border shadow-sm bg-white text-slate-800 border-white/20 backdrop-blur"
    : `inline-flex px-2 py-0.5 text-xs font-medium rounded-md border ${map[s] || "bg-slate-100 text-slate-600 border-slate-200"}`;
  return (
    <span className={base}>
      {s.replace(/_/g, " ")}
    </span>
  );
}

/* ---------- Odometer modal (bottom sheet) ---------- */
function OdometerModal({
  vehicle: v, onClose, onSuccess,
}: { vehicle: Vehicle; onClose: () => void; onSuccess: () => void }) {
  const [reading, setReading] = useState(String(v.current_odometer));
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      const num = Number(reading);
      if (!Number.isInteger(num) || num < 0) throw new Error("Enter a valid odometer reading");
      if (num < v.current_odometer) {
        throw new Error(`Reading cannot be lower than ${v.current_odometer.toLocaleString()} km`);
      }
      const res = await fetch("/api/driver/odometer", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reading: num, notes: notes || undefined }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to submit reading");
      }
      onSuccess();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to submit");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-4 bg-slate-900/50 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label="Record odometer reading"
    >
      <div className="bg-white w-full md:max-w-sm rounded-t-2xl md:rounded-2xl shadow-2xl max-h-[90vh] flex flex-col animate-in slide-in-from-bottom md:zoom-in-95">
        <div className="md:hidden flex justify-center pt-2 pb-1">
          <span className="w-10 h-1 bg-slate-300 rounded-full" />
        </div>

        <div className="flex items-center justify-between px-5 pt-3 md:pt-5 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Record mileage</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Current: {v.current_odometer.toLocaleString()} km
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 -mr-2 hover:bg-slate-100 rounded-lg"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="flex-1 overflow-y-auto">
          <div className="px-5 py-4 space-y-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                New reading <span className="text-rose-600">*</span>
              </span>
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  min={v.current_odometer}
                  required
                  value={reading}
                  onChange={(e) => setReading(e.target.value)}
                  className="w-full px-3 py-3 text-lg font-bold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 tabular-nums pr-12"
                  autoFocus
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                  km
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1.5">
                Must be at least {v.current_odometer.toLocaleString()} km
              </p>
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Notes <span className="text-slate-400">(optional)</span>
              </span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. After morning shift"
                className="w-full px-3 py-2.5 text-base border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
            </label>

            {err && (
              <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>{err}</span>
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
              disabled={submitting}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 min-h-[44px]"
            >
              {submitting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Submitting…</>
              ) : (
                "Submit"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}