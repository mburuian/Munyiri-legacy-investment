// src/app/dashboards/drivers/profile/page.tsx
"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  User, Mail, Phone, MapPin, IdCard, Calendar, Shield, Car, FileText,
  Lock, Bell, Activity, LogOut, Camera, Upload, X, Loader2, CheckCircle,
  AlertTriangle, ChevronRight, Clock, Key, Eye, EyeOff, Send, Edit,
} from "lucide-react";
import DriverShell from "../../components/driver/DriverShell";
import { changePassword } from "../../../lib/firebase/password";

/* ---------- Types ---------- */
interface Driver {
  id: string;
  driver_id: string;
  user_id: string;
  full_name: string;
  preferred_name: string | null;
  email: string;
  phone: string | null;
  alternative_phone: string | null;
  date_of_birth: string | null;
  address: string | null;
  national_id: string | null;
  photo_url: string | null;
  license_number: string;
  license_category: string | null;
  license_issue_date: string | null;
  license_expiry_date: string | null;
  license_issuing_authority: string | null;
  experience_years: number | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  emergency_contact_relationship: string | null;
  employment_date: string | null;
  employment_type: string | null;
  employment_status: string;
  admission_status: string;
  account_status: string;
  activated_at: string | null;
  created_at: string;
  last_profile_update_at: string | null;
}

interface Vehicle {
  id: string;
  vehicle_id: string;
  registration_number: string;
  make: string;
  model: string;
  year: number | null;
  current_odometer: number;
  photo_url: string | null;
  assigned_at: string;
}

interface DocumentRow {
  id: string;
  document_type: string;
  file_path: string;
  file_name: string | null;
  mime_type: string | null;
  expires_at: string | null;
  uploaded_at: string;
  verification_status: string | null;
}

interface Prefs {
  email_trips: boolean;
  email_expenses: boolean;
  email_payments: boolean;
  email_maintenance: boolean;
  email_expiry: boolean;
  email_announcements: boolean;
  inapp_trips: boolean;
  inapp_expenses: boolean;
  inapp_payments: boolean;
  inapp_maintenance: boolean;
  inapp_expiry: boolean;
  inapp_announcements: boolean;
}

interface CorrectionRequest {
  id: string;
  field_name: string;
  current_value: string | null;
  requested_value: string;
  reason: string;
  status: string;
  created_at: string;
}

interface ActivityRow {
  id: number;
  action: string;
  table_name: string;
  created_at: string;
}

interface ProfileData {
  driver: Driver;
  vehicle: Vehicle | null;
  documents: DocumentRow[];
  notificationPreferences: Prefs | null;
  correctionRequests: CorrectionRequest[];
  activity: ActivityRow[];
}

const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—";

const RESTRICTED_FIELDS = [
  { key: "full_name", label: "Full legal name" },
  { key: "email", label: "Email address" },
  { key: "national_id", label: "National ID" },
  { key: "license_number", label: "License number" },
  { key: "license_expiry_date", label: "License expiry" },
  { key: "date_of_birth", label: "Date of birth" },
  { key: "employment_status", label: "Employment status" },
];

export default function DriverProfilePage() {
  const router = useRouter();
  const [data, setData] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<"overview" | "personal" | "documents" | "security" | "preferences" | "activity">("overview");

  // Personal edit state
  const [editingPersonal, setEditingPersonal] = useState(false);
  const [personalForm, setPersonalForm] = useState({
    preferred_name: "",
    phone: "",
    alternative_phone: "",
    address: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    emergency_contact_relationship: "",
  });
  const [savingPersonal, setSavingPersonal] = useState(false);

  // Photo upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Correction request
  const [showCorrection, setShowCorrection] = useState(false);
  const [correctionForm, setCorrectionForm] = useState({ field_name: "", requested_value: "", reason: "" });
  const [submittingCorrection, setSubmittingCorrection] = useState(false);

  // Password
  const [showPwdForm, setShowPwdForm] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current: "", next: "", confirm: "" });
  const [showPwd, setShowPwd] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState(false);

  // Prefs
  const [savingPrefs, setSavingPrefs] = useState(false);

  /* ---------- Load ---------- */
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/driver/profile", { credentials: "include" });
      if (res.status === 401) { router.replace("/auth/login"); return; }
      if (!res.ok) throw new Error(`Failed to load profile (${res.status})`);
      const json: ProfileData = await res.json();
      setData(json);
      // Seed personal form
      setPersonalForm({
        preferred_name: json.driver.preferred_name ?? "",
        phone: json.driver.phone ?? "",
        alternative_phone: json.driver.alternative_phone ?? "",
        address: json.driver.address ?? "",
        emergency_contact_name: json.driver.emergency_contact_name ?? "",
        emergency_contact_phone: json.driver.emergency_contact_phone ?? "",
        emergency_contact_relationship: json.driver.emergency_contact_relationship ?? "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  /* ---------- Save personal ---------- */
  const savePersonal = async () => {
    setSavingPersonal(true);
    try {
      const res = await fetch("/api/driver/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(personalForm),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to save");
      }
      await load();
      setEditingPersonal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSavingPersonal(false);
    }
  };

  /* ---------- Photo upload ---------- */
  const uploadPhoto = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) { setError("Photo must be under 5 MB"); return; }
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/driver/profile/photo", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Upload failed");
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploadingPhoto(false);
    }
  };

  /* ---------- Correction request ---------- */
  const submitCorrection = async () => {
    if (!correctionForm.field_name || !correctionForm.requested_value || !correctionForm.reason) {
      setError("All fields are required");
      return;
    }
    setSubmittingCorrection(true);
    try {
      const currentValue = correctionForm.field_name === "full_name" ? data?.driver.full_name
        : correctionForm.field_name === "email" ? data?.driver.email
        : correctionForm.field_name === "national_id" ? data?.driver.national_id
        : correctionForm.field_name === "license_number" ? data?.driver.license_number
        : correctionForm.field_name === "license_expiry_date" ? data?.driver.license_expiry_date
        : correctionForm.field_name === "date_of_birth" ? data?.driver.date_of_birth
        : data?.driver.employment_status;

      const res = await fetch("/api/driver/profile/correction-request", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          field_name: correctionForm.field_name,
          current_value: currentValue ?? undefined,
          requested_value: correctionForm.requested_value,
          reason: correctionForm.reason,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to submit request");
      }
      await load();
      setShowCorrection(false);
      setCorrectionForm({ field_name: "", requested_value: "", reason: "" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit");
    } finally {
      setSubmittingCorrection(false);
    }
  };

  /* ---------- Password change ---------- */
  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(false);

    if (pwdForm.next.length < 6) { setPwdError("Password must be at least 6 characters"); return; }
    if (pwdForm.next !== pwdForm.confirm) { setPwdError("Passwords do not match"); return; }

    setChangingPwd(true);
    try {
      await changePassword(pwdForm.current, pwdForm.next);
      setPwdSuccess(true);
      setPwdForm({ current: "", next: "", confirm: "" });
      setTimeout(() => { setShowPwdForm(false); setPwdSuccess(false); }, 2000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to change password";
      setPwdError(msg.includes("wrong-password") || msg.includes("invalid-credential")
        ? "Current password is incorrect"
        : msg);
    } finally {
      setChangingPwd(false);
    }
  };

  /* ---------- Save notification prefs ---------- */
  const togglePref = async (key: keyof Prefs) => {
    if (!data) return;
    const current = data.notificationPreferences ?? {
      email_trips: true, email_expenses: true, email_payments: true,
      email_maintenance: true, email_expiry: true, email_announcements: true,
      inapp_trips: true, inapp_expenses: true, inapp_payments: true,
      inapp_maintenance: true, inapp_expiry: true, inapp_announcements: true,
    };
    const updated = { ...current, [key]: !current[key] };
    setData({ ...data, notificationPreferences: updated });
    setSavingPrefs(true);
    try {
      await fetch("/api/driver/profile/preferences", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updated),
      });
    } catch (err) {
      console.error("Failed to save preferences:", err);
      // Revert on failure
      setData({ ...data, notificationPreferences: current });
    } finally {
      setSavingPrefs(false);
    }
  };

  /* ---------- Logout ---------- */
  const logout = async () => {
    try {
      await fetch("/api/auth/session-logout", { method: "POST", credentials: "include" });
    } catch (err) {
      console.error("Logout error:", err);
    }
    router.replace("/auth/login");
  };

  /* ---------- Render ---------- */
  if (loading) {
    return (
      <DriverShell pageTitle="My Profile" pageSubtitle="Loading…">
        <div className="flex justify-center py-12">
          <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
        </div>
      </DriverShell>
    );
  }

  if (error || !data) {
    return (
      <DriverShell pageTitle="My Profile" pageSubtitle="Error">
        <div className="bg-white border border-rose-200 rounded-xl p-6 text-center">
          <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto mb-3" />
          <p className="text-sm text-rose-700 mb-4">{error || "Failed to load"}</p>
          <button onClick={load} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md">
            Try again
          </button>
        </div>
      </DriverShell>
    );
  }

  const d = data.driver;
  const prefs = data.notificationPreferences;

  const sections = [
    { key: "overview" as const, label: "Overview", icon: User },
    { key: "personal" as const, label: "Personal", icon: IdCard },
    { key: "documents" as const, label: "Documents", icon: FileText },
    { key: "security" as const, label: "Security", icon: Shield },
    { key: "preferences" as const, label: "Notifications", icon: Bell },
    { key: "activity" as const, label: "Activity", icon: Activity },
  ];

  return (
    <DriverShell
      pageTitle="My Profile"
      pageSubtitle={`${d.driver_id} · ${d.full_name}`}
      pageActions={
        <button
          onClick={logout}
          className="inline-flex items-center gap-2 px-3 py-2 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-md hover:bg-rose-100"
        >
          <LogOut className="w-4 h-4" /> Logout
        </button>
      }
    >
      {/* Section nav */}
      <div className="mb-5 overflow-x-auto">
        <div className="flex gap-1 min-w-max border-b border-slate-200">
          {sections.map((s) => (
            <button
              key={s.key}
              onClick={() => setActiveSection(s.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition ${
                activeSection === s.key
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              <s.icon className="w-4 h-4" />
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* ============ OVERVIEW ============ */}
      {activeSection === "overview" && (
        <div className="space-y-4">
          {/* Header */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row gap-5">
              {/* Photo */}
              <div className="flex flex-col items-center">
                <div className="relative w-24 h-24 rounded-full bg-slate-100 overflow-hidden border-2 border-slate-200">
                  {d.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.photo_url} alt={d.full_name} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400 text-2xl font-bold">
                      {d.full_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                    </div>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) uploadPhoto(f);
                  }}
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingPhoto}
                  className="mt-2 inline-flex items-center gap-1.5 text-xs text-blue-600 hover:underline disabled:opacity-50"
                >
                  {uploadingPhoto ? <Loader2 className="w-3 h-3 animate-spin" /> : <Camera className="w-3 h-3" />}
                  {uploadingPhoto ? "Uploading…" : "Change photo"}
                </button>
              </div>

              {/* Basic info */}
              <div className="flex-1">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div>
                    <p className="text-2xl font-semibold text-slate-900">
                      {d.preferred_name || d.full_name}
                    </p>
                    <p className="text-xs font-mono text-slate-500">{d.driver_id}</p>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <StatusPill status={d.account_status} label="Account" />
                    <StatusPill status={d.employment_status} label="Employment" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                  <InfoRow icon={Mail} label="Email" value={d.email} />
                  <InfoRow icon={Phone} label="Phone" value={d.phone || "—"} />
                  <InfoRow icon={Calendar} label="Joined" value={fmtDate(d.employment_date)} />
                  <InfoRow icon={Car} label="Vehicle" value={data.vehicle?.registration_number || "Not assigned"} />
                </div>
              </div>
            </div>
          </div>

          {/* Assigned vehicle summary */}
          {data.vehicle ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Car className="w-4 h-4" /> Assigned vehicle
                </h3>
                <Link href="/dashboards/drivers/vehicle" className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1">
                  View details <ChevronRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-slate-100 rounded-lg overflow-hidden flex-shrink-0">
                  {data.vehicle.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={data.vehicle.photo_url} alt="Vehicle" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Car className="w-6 h-6 text-slate-300" />
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-900">{data.vehicle.registration_number}</p>
                  <p className="text-sm text-slate-600">
                    {data.vehicle.make} {data.vehicle.model} {data.vehicle.year ? `· ${data.vehicle.year}` : ""}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {data.vehicle.current_odometer.toLocaleString()} km · Assigned {fmtDate(data.vehicle.assigned_at)}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5">
              <p className="text-sm font-medium text-amber-900">No vehicle assigned</p>
              <p className="text-xs text-amber-700 mt-1">Contact fleet management for vehicle assignment.</p>
            </div>
          )}

          {/* Licence */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <IdCard className="w-4 h-4" /> Driving licence
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoRow icon={IdCard} label="Number" value={d.license_number} />
              <InfoRow icon={Shield} label="Category" value={d.license_category || "—"} />
              <InfoRow icon={Calendar} label="Issued" value={fmtDate(d.license_issue_date)} />
              <InfoRow icon={Calendar} label="Expires" value={fmtDate(d.license_expiry_date)} />
            </div>
            {d.license_expiry_date && getExpiryWarning(d.license_expiry_date) && (
              <div className={`mt-3 flex items-start gap-2 p-3 rounded-md border ${
                getExpiryWarning(d.license_expiry_date)!.severity === "expired"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-amber-50 border-amber-200 text-amber-800"
              }`}>
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <p className="text-xs">{getExpiryWarning(d.license_expiry_date)!.message}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============ PERSONAL ============ */}
      {activeSection === "personal" && (
        <div className="space-y-4">
          {/* Editable fields */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900">Contact information</h3>
              {!editingPersonal ? (
                <button
                  onClick={() => setEditingPersonal(true)}
                  className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline"
                >
                  <Edit className="w-3.5 h-3.5" /> Edit
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    onClick={() => { setEditingPersonal(false); load(); }}
                    className="px-3 py-1.5 text-xs border border-slate-200 rounded-md"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={savePersonal}
                    disabled={savingPersonal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-blue-600 text-white rounded-md disabled:opacity-50"
                  >
                    {savingPersonal ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />}
                    Save
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Preferred name" editing={editingPersonal}>
                {editingPersonal ? (
                  <input
                    type="text"
                    value={personalForm.preferred_name}
                    onChange={(e) => setPersonalForm({ ...personalForm, preferred_name: e.target.value })}
                    className={inputCls}
                    placeholder="What should we call you?"
                  />
                ) : (
                  <p className="text-sm text-slate-900">{d.preferred_name || "—"}</p>
                )}
              </Field>

              <Field label="Phone" editing={editingPersonal}>
                {editingPersonal ? (
                  <input
                    type="tel"
                    value={personalForm.phone}
                    onChange={(e) => setPersonalForm({ ...personalForm, phone: e.target.value })}
                    className={inputCls}
                  />
                ) : (
                  <p className="text-sm text-slate-900">{d.phone || "—"}</p>
                )}
              </Field>

              <Field label="Alternative phone" editing={editingPersonal}>
                {editingPersonal ? (
                  <input
                    type="tel"
                    value={personalForm.alternative_phone}
                    onChange={(e) => setPersonalForm({ ...personalForm, alternative_phone: e.target.value })}
                    className={inputCls}
                  />
                ) : (
                  <p className="text-sm text-slate-900">{d.alternative_phone || "—"}</p>
                )}
              </Field>

              <div className="sm:col-span-2">
                <Field label="Residential address" editing={editingPersonal}>
                  {editingPersonal ? (
                    <input
                      type="text"
                      value={personalForm.address}
                      onChange={(e) => setPersonalForm({ ...personalForm, address: e.target.value })}
                      className={inputCls}
                    />
                  ) : (
                    <p className="text-sm text-slate-900">{d.address || "—"}</p>
                  )}
                </Field>
              </div>
            </div>
          </div>

          {/* Emergency contact */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Emergency contact</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Name" editing={editingPersonal}>
                {editingPersonal ? (
                  <input
                    type="text"
                    value={personalForm.emergency_contact_name}
                    onChange={(e) => setPersonalForm({ ...personalForm, emergency_contact_name: e.target.value })}
                    className={inputCls}
                  />
                ) : (
                  <p className="text-sm text-slate-900">{d.emergency_contact_name || "—"}</p>
                )}
              </Field>

              <Field label="Phone" editing={editingPersonal}>
                {editingPersonal ? (
                  <input
                    type="tel"
                    value={personalForm.emergency_contact_phone}
                    onChange={(e) => setPersonalForm({ ...personalForm, emergency_contact_phone: e.target.value })}
                    className={inputCls}
                  />
                ) : (
                  <p className="text-sm text-slate-900">{d.emergency_contact_phone || "—"}</p>
                )}
              </Field>

              <Field label="Relationship" editing={editingPersonal}>
                {editingPersonal ? (
                  <input
                    type="text"
                    value={personalForm.emergency_contact_relationship}
                    onChange={(e) => setPersonalForm({ ...personalForm, emergency_contact_relationship: e.target.value })}
                    className={inputCls}
                    placeholder="e.g. Spouse, Parent"
                  />
                ) : (
                  <p className="text-sm text-slate-900">{d.emergency_contact_relationship || "—"}</p>
                )}
              </Field>
            </div>
          </div>

          {/* Restricted fields */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900">Official information</h3>
              <button
                onClick={() => setShowCorrection(true)}
                className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline"
              >
                <Send className="w-3.5 h-3.5" /> Request correction
              </button>
            </div>
            <p className="text-xs text-slate-500 mb-4">Contact management to change these.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoRow icon={User} label="Full legal name" value={d.full_name} />
              <InfoRow icon={Mail} label="Email" value={d.email} />
              <InfoRow icon={IdCard} label="National ID" value={d.national_id || "—"} />
              <InfoRow icon={Calendar} label="Date of birth" value={fmtDate(d.date_of_birth)} />
            </div>
          </div>

          {/* Employment */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Employment</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoRow icon={Calendar} label="Employment date" value={fmtDate(d.employment_date)} />
              <InfoRow icon={Shield} label="Type" value={d.employment_type || "—"} />
              <InfoRow icon={Shield} label="Status" value={d.employment_status} />
              <InfoRow icon={Calendar} label="Experience" value={d.experience_years ? `${d.experience_years} years` : "—"} />
            </div>
          </div>

          {/* Correction request modal */}
          {showCorrection && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
              <div className="bg-white rounded-xl p-5 w-full max-w-md">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-semibold">Request correction</h3>
                  <button onClick={() => setShowCorrection(false)} className="p-1 hover:bg-slate-100 rounded">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-3">
                  <Field label="Field to correct" editing>
                    <select
                      value={correctionForm.field_name}
                      onChange={(e) => setCorrectionForm({ ...correctionForm, field_name: e.target.value })}
                      className={inputCls}
                    >
                      <option value="">Select a field…</option>
                      {RESTRICTED_FIELDS.map((f) => (
                        <option key={f.key} value={f.key}>{f.label}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Correct value" editing>
                    <input
                      type="text"
                      value={correctionForm.requested_value}
                      onChange={(e) => setCorrectionForm({ ...correctionForm, requested_value: e.target.value })}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Reason" editing>
                    <textarea
                      rows={3}
                      value={correctionForm.reason}
                      onChange={(e) => setCorrectionForm({ ...correctionForm, reason: e.target.value })}
                      className={inputCls}
                      placeholder="Explain why this needs to change"
                    />
                  </Field>
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => setShowCorrection(false)}
                      className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-md"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={submitCorrection}
                      disabled={submittingCorrection}
                      className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-md disabled:opacity-50"
                    >
                      {submittingCorrection ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Submit"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Correction requests list */}
          {data.correctionRequests.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Correction requests</h3>
              <div className="divide-y divide-slate-100">
                {data.correctionRequests.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900 capitalize">{r.field_name.replace(/_/g, " ")}</p>
                      <p className="text-xs text-slate-500">→ "{r.requested_value}"</p>
                    </div>
                    <StatusPill status={r.status} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============ DOCUMENTS ============ */}
      {activeSection === "documents" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <FileText className="w-4 h-4" /> My documents
          </h3>
          {data.documents.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No documents uploaded yet</p>
              <p className="text-xs text-slate-400 mt-1">Contact management to upload documents</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.documents.map((doc) => {
                const expiry = doc.expires_at ? getExpiryWarning(doc.expires_at) : null;
                return (
                  <div key={doc.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-md bg-slate-100 flex items-center justify-center flex-shrink-0">
                        <FileText className="w-4 h-4 text-slate-500" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 capitalize">
                          {doc.document_type.replace(/_/g, " ")}
                        </p>
                        <p className="text-xs text-slate-500">
                          {doc.file_name || "Document"}
                          {doc.expires_at && ` · Expires ${fmtDate(doc.expires_at)}`}
                        </p>
                        {expiry && (
                          <p className={`text-xs mt-1 ${
                            expiry.severity === "expired" ? "text-rose-600" : "text-amber-600"
                          }`}>
                            ⚠ {expiry.message}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusPill status={doc.verification_status ?? "pending"} />
                      <a
                        href={doc.file_path}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-600 hover:underline"
                      >
                        View
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============ SECURITY ============ */}
      {activeSection === "security" && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <Lock className="w-4 h-4" /> Password
            </h3>

            {!showPwdForm ? (
              <div>
                <p className="text-sm text-slate-600 mb-3">
                  Keep your account secure with a strong password.
                </p>
                <button
                  onClick={() => setShowPwdForm(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  <Key className="w-4 h-4" /> Change password
                </button>
              </div>
            ) : (
              <form onSubmit={submitPassword} className="space-y-3 max-w-md">
                <Field label="Current password" editing>
                  <div className="relative">
                    <input
                      type={showPwd ? "text" : "password"}
                      value={pwdForm.current}
                      onChange={(e) => setPwdForm({ ...pwdForm, current: e.target.value })}
                      className={`${inputCls} pr-10`}
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd(!showPwd)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </Field>
                <Field label="New password" editing>
                  <input
                    type="password"
                    value={pwdForm.next}
                    onChange={(e) => setPwdForm({ ...pwdForm, next: e.target.value })}
                    className={inputCls}
                    minLength={6}
                    required
                  />
                </Field>
                <Field label="Confirm new password" editing>
                  <input
                    type="password"
                    value={pwdForm.confirm}
                    onChange={(e) => setPwdForm({ ...pwdForm, confirm: e.target.value })}
                    className={inputCls}
                    minLength={6}
                    required
                  />
                </Field>

                {pwdError && (
                  <div className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded-md">
                    <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-rose-700">{pwdError}</p>
                  </div>
                )}

                {pwdSuccess && (
                  <div className="flex items-start gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-md">
                    <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                    <p className="text-xs text-emerald-700">Password changed successfully</p>
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => { setShowPwdForm(false); setPwdForm({ current: "", next: "", confirm: "" }); setPwdError(null); }}
                    className="px-4 py-2 text-sm border border-slate-200 rounded-md"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={changingPwd}
                    className="px-4 py-2 text-sm bg-blue-600 text-white rounded-md disabled:opacity-50 inline-flex items-center gap-2"
                  >
                    {changingPwd ? <Loader2 className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
                    Update password
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Session</h3>
            <p className="text-sm text-slate-600 mb-3">
              Forgot your password? A reset link can be sent to your email.
            </p>
            <button
              onClick={async () => {
                const { sendPasswordReset } = await import("../../../lib/firebase/password");
                try {
                  await sendPasswordReset(d.email);
                  alert("Password reset email sent to " + d.email);
                } catch {
                  alert("Failed to send reset email");
                }
              }}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
            >
              <Mail className="w-4 h-4" /> Send password reset email
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-2">Logout</h3>
            <p className="text-sm text-slate-600 mb-3">
              Sign out from this device. Youll need to log in again to access the portal.
            </p>
            <button
              onClick={logout}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-rose-600 text-white rounded-md hover:bg-rose-700"
            >
              <LogOut className="w-4 h-4" /> Log out
            </button>
          </div>
        </div>
      )}

      {/* ============ PREFERENCES ============ */}
      {activeSection === "preferences" && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900">Email notifications</h3>
              {savingPrefs && <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />}
            </div>
            <div className="space-y-3">
              {([
                ["email_trips", "Trip updates"],
                ["email_expenses", "Expense notifications"],
                ["email_payments", "Payment notifications"],
                ["email_maintenance", "Maintenance reminders"],
                ["email_expiry", "License/document expiry alerts"],
                ["email_announcements", "Company announcements"],
              ] as const).map(([key, label]) => (
                <ToggleRow
                  key={key}
                  label={label}
                  checked={prefs?.[key] ?? true}
                  onChange={() => togglePref(key)}
                />
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">In-app notifications</h3>
            <div className="space-y-3">
              {([
                ["inapp_trips", "Trip updates"],
                ["inapp_expenses", "Expense notifications"],
                ["inapp_payments", "Payment notifications"],
                ["inapp_maintenance", "Maintenance reminders"],
                ["inapp_expiry", "License/document expiry alerts"],
                ["inapp_announcements", "Company announcements"],
              ] as const).map(([key, label]) => (
                <ToggleRow
                  key={key}
                  label={label}
                  checked={prefs?.[key] ?? true}
                  onChange={() => togglePref(key)}
                />
              ))}
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-600">
              <Shield className="w-3 h-3 inline mr-1" />
              Security alerts and legally required communications cannot be disabled.
            </p>
          </div>
        </div>
      )}

      {/* ============ ACTIVITY ============ */}
      {activeSection === "activity" && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
            <Activity className="w-4 h-4" /> Recent activity
          </h3>
          {data.activity.length === 0 ? (
            <div className="text-center py-8">
              <Activity className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-500">No activity yet</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.activity.map((a) => (
                <div key={a.id} className="py-2.5 flex items-start gap-3">
                  <div className="w-2 h-2 rounded-full bg-blue-400 mt-2 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-900 capitalize">
                      {a.action} on <span className="font-medium">{a.table_name.replace(/_/g, " ")}</span>
                    </p>
                    <p className="text-xs text-slate-500">{fmtDate(a.created_at)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </DriverShell>
  );
}

/* ---------- Helpers ---------- */
const inputCls = "w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500";

function getExpiryWarning(dateStr: string): { severity: "expired" | "soon"; message: string } | null {
  const days = Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86400000);
  if (days < 0) return { severity: "expired", message: `Expired ${Math.abs(days)} days ago` };
  if (days <= 7) return { severity: "soon", message: `Expires in ${days} days — renew immediately` };
  if (days <= 14) return { severity: "soon", message: `Expires in ${days} days` };
  if (days <= 30) return { severity: "soon", message: `Expires in ${days} days — plan renewal` };
  return null;
}

function Field({ label, editing, children }: { label: string; editing: boolean; children: React.ReactNode }) {
  return (
    <div>
      <p className={`text-xs mb-1 ${editing ? "text-slate-600" : "text-slate-500"}`}>{label}</p>
      {children}
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2">
      <Icon className="w-3.5 h-3.5 text-slate-400 mt-1 flex-shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-sm text-slate-900 capitalize truncate">{value}</p>
      </div>
    </div>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex items-center justify-between py-1.5 cursor-pointer">
      <span className="text-sm text-slate-700">{label}</span>
      <button
        type="button"
        onClick={onChange}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${
          checked ? "bg-blue-600" : "bg-slate-200"
        }`}
        role="switch"
        aria-checked={checked}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white transition transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </label>
  );
}

function StatusPill({ status, label }: { status: string; label?: string }) {
  const s = (status || "").toLowerCase();
  const map: Record<string, string> = {
    active: "bg-emerald-50 text-emerald-700 border-emerald-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    pending_activation: "bg-amber-50 text-amber-700 border-amber-200",
    suspended: "bg-rose-50 text-rose-700 border-rose-200",
    inactive: "bg-slate-100 text-slate-600 border-slate-200",
    approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    rejected: "bg-rose-50 text-rose-700 border-rose-200",
    verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
    on_leave: "bg-blue-50 text-blue-700 border-blue-200",
    terminated: "bg-rose-50 text-rose-700 border-rose-200",
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border ${map[s] || "bg-slate-100 text-slate-600"}`}>
      {label && <span className="opacity-60">{label}:</span>}
      {s.replace(/_/g, " ")}
    </span>
  );
}