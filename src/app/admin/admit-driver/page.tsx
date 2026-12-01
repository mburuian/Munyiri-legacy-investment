// src/app/dashboards/admin/admit-driver/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  User, Mail, Phone, IdCard, Calendar, Shield, Loader2, CheckCircle,
  AlertCircle, ArrowLeft, ArrowRight, Upload, X, Truck, MapPin,
  Briefcase, FileText, Camera, Check, Save, Users, Eye,
} from "lucide-react";
import AdminShell from "../../components/admin/AdminShell";

/* ==================== Types ==================== */

interface FormState {
  // Personal
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  address: string;
  national_id: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  // License
  license_number: string;
  license_category: string;
  license_issue_date: string;
  license_expiry_date: string;
  license_issuing_authority: string;
  experience_years: string;
  // Employment
  employment_date: string;
  employment_type: string;
  employment_status: string;
  notes: string;
  // Vehicle
  vehicle_id: string;
  // Documents
  photo_url: string;
  license_front_url: string;
  license_back_url: string;
  national_id_url: string;
}

const EMPTY_FORM: FormState = {
  full_name: "",
  email: "",
  phone: "",
  date_of_birth: "",
  address: "",
  national_id: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  license_number: "",
  license_category: "",
  license_issue_date: "",
  license_expiry_date: "",
  license_issuing_authority: "",
  experience_years: "",
  employment_date: new Date().toISOString().split("T")[0],
  employment_type: "permanent",
  employment_status: "active",
  notes: "",
  vehicle_id: "",
  photo_url: "",
  license_front_url: "",
  license_back_url: "",
  national_id_url: "",
};

type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7;

const STEPS = [
  { n: 1, label: "Personal" },
  { n: 2, label: "Credentials" },
  { n: 3, label: "Documents" },
  { n: 4, label: "Employment" },
  { n: 5, label: "Vehicle" },
  { n: 6, label: "Review" },
  { n: 7, label: "Done" },
] as const;

/* ==================== Upload hook ==================== */

async function uploadFile(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch("/api/upload/vehicle-image", {
    method: "POST",
    credentials: "include",
    body: fd,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Upload failed");
  }
  const data = await res.json();
  return data.url as string;
}

/* ==================== Main component ==================== */

export default function AdmitDriverPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<{
    id: string;
    driver_id: string;
    full_name: string;
    email: string;
    email_sent: boolean;
  } | null>(null);
  const [vehicles, setVehicles] = useState<Array<{
    id: string;
    registrationNumber: string;
    make: string;
    model: string;
    year: number | null;
    status: string;
    currentOdometer: number;
  }>>([]);

  // Load draft
  useEffect(() => {
    const draft = localStorage.getItem("driver-admission-draft");
    if (draft) {
      try {
        setForm({ ...EMPTY_FORM, ...JSON.parse(draft) });
      } catch {}
    }
  }, []);

  // Save draft on change
  useEffect(() => {
    localStorage.setItem("driver-admission-draft", JSON.stringify(form));
  }, [form]);

  // Load available vehicles on step 5
  useEffect(() => {
    if (step !== 5) return;
    (async () => {
      try {
        const res = await fetch("/api/admin/vehicles?status=available&limit=100", {
          credentials: "include",
        });
        if (res.ok) {
          const data = await res.json();
          setVehicles(
            (data.vehicles ?? []).filter((v: { status: string }) => v.status === "available")
          );
        }
      } catch (err) {
        console.error("Failed to load vehicles:", err);
      }
    })();
  }, [step]);

  const set = (key: keyof FormState) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setForm((f) => ({ ...f, [key]: e.target.value }));

  /* ---- Step validation ---- */

  const validateStep = (s: Step): string | null => {
    if (s === 1) {
      if (!form.full_name.trim()) return "Full name is required";
      if (!form.email.includes("@")) return "Valid email is required";
      if (!form.phone.trim()) return "Phone number is required";
    }
    if (s === 2) {
      if (!form.license_number.trim()) return "License number is required";
      if (!form.license_expiry_date) return "License expiry date is required";
      const expiry = new Date(form.license_expiry_date);
      if (expiry < new Date()) return "License has already expired — cannot admit";
    }
    return null;
  };

  const next = () => {
    const err = validateStep(step);
    if (err) { setError(err); return; }
    setError(null);
    setStep((s) => Math.min(7, s + 1) as Step);
  };

  const back = () => {
    setError(null);
    setStep((s) => Math.max(1, s - 1) as Step);
  };

  /* ---- Submit ---- */

  const submit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const payload = {
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        date_of_birth: form.date_of_birth || undefined,
        address: form.address || undefined,
        national_id: form.national_id || undefined,
        emergency_contact_name: form.emergency_contact_name || undefined,
        emergency_contact_phone: form.emergency_contact_phone || undefined,
        license_number: form.license_number.trim(),
        license_category: form.license_category || undefined,
        license_issue_date: form.license_issue_date || undefined,
        license_expiry_date: form.license_expiry_date,
        license_issuing_authority: form.license_issuing_authority || undefined,
        experience_years: form.experience_years ? Number(form.experience_years) : undefined,
        employment_date: form.employment_date || undefined,
        employment_type: form.employment_type,
        employment_status: form.employment_status,
        notes: form.notes || undefined,
        vehicle_id: form.vehicle_id || undefined,
        photo_url: form.photo_url || undefined,
        license_front_url: form.license_front_url || undefined,
        license_back_url: form.license_back_url || undefined,
        national_id_url: form.national_id_url || undefined,
      };

      const res = await fetch("/api/admin/admit-driver", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Admission failed (${res.status})`);
      }

      const data = await res.json();
      setSuccess({
        id: data.driver.id,
        driver_id: data.driver.driver_id,
        full_name: data.driver.full_name,
        email: data.driver.email,
        email_sent: data.email_sent,
      });
      localStorage.removeItem("driver-admission-draft");
      setStep(7);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admission failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminShell
      pageTitle="Admit driver"
      pageSubtitle="Register a new driver and create their account"
      pageActions={
        <Link
          href="/dashboards/admin/driver"
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
      }
    >
      {/* Stepper */}
      <div className="mb-6 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          {STEPS.map((s, i) => {
            const done = step > s.n;
            const current = step === s.n;
            return (
              <div key={s.n} className="flex items-center gap-2">
                <div
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border ${
                    done
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : current
                      ? "bg-blue-50 border-blue-200 text-blue-700"
                      : "bg-slate-50 border-slate-200 text-slate-500"
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      done
                        ? "bg-emerald-600 text-white"
                        : current
                        ? "bg-blue-600 text-white"
                        : "bg-slate-300 text-slate-600"
                    }`}
                  >
                    {done ? <Check className="w-3 h-3" /> : s.n}
                  </span>
                  {s.label}
                </div>
                {i < STEPS.length - 1 && <div className="w-4 h-px bg-slate-200" />}
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700">
          <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
          <p className="text-sm flex-1">{error}</p>
          <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Step content */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">1. Personal information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Full name" required>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input type="text" value={form.full_name} onChange={set("full_name")} className={inputCls} placeholder="e.g. John Doe" />
                </div>
              </Field>
              <Field label="Email" required>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input type="email" value={form.email} onChange={set("email")} className={inputCls} placeholder="driver@example.com" />
                </div>
              </Field>
              <Field label="Phone" required>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input type="tel" value={form.phone} onChange={set("phone")} className={inputCls} placeholder="+254…" />
                </div>
              </Field>
              <Field label="Date of birth">
                <input type="date" value={form.date_of_birth} onChange={set("date_of_birth")} className={inputCls} />
              </Field>
              <Field label="National ID / Passport">
                <input type="text" value={form.national_id} onChange={set("national_id")} className={inputCls} />
              </Field>
              <Field label="Address / Area">
                <input type="text" value={form.address} onChange={set("address")} className={inputCls} placeholder="Nairobi, Kasarani" />
              </Field>
              <Field label="Emergency contact name">
                <input type="text" value={form.emergency_contact_name} onChange={set("emergency_contact_name")} className={inputCls} />
              </Field>
              <Field label="Emergency contact phone">
                <input type="tel" value={form.emergency_contact_phone} onChange={set("emergency_contact_phone")} className={inputCls} />
              </Field>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">2. Driving credentials</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="License number" required>
                <input type="text" value={form.license_number} onChange={set("license_number")} className={inputCls} />
              </Field>
              <Field label="Category / class">
                <input type="text" value={form.license_category} onChange={set("license_category")} className={inputCls} placeholder="e.g. B, C, CE" />
              </Field>
              <Field label="Issue date">
                <input type="date" value={form.license_issue_date} onChange={set("license_issue_date")} className={inputCls} />
              </Field>
              <Field label="Expiry date" required>
                <input type="date" value={form.license_expiry_date} onChange={set("license_expiry_date")} className={inputCls} />
              </Field>
              <Field label="Issuing authority">
                <input type="text" value={form.license_issuing_authority} onChange={set("license_issuing_authority")} className={inputCls} placeholder="NTSA" />
              </Field>
              <Field label="Years of experience">
                <input type="number" value={form.experience_years} onChange={set("experience_years")} min={0} className={inputCls} />
              </Field>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">3. Documents</h2>
            <p className="text-xs text-slate-500">All uploads go to Cloudinary. Files are stored privately.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <UploadBox label="Profile photo" value={form.photo_url} onChange={(url) => setForm((f) => ({ ...f, photo_url: url }))} icon={Camera} accept="image/*" />
              <UploadBox label="National ID" value={form.national_id_url} onChange={(url) => setForm((f) => ({ ...f, national_id_url: url }))} icon={IdCard} accept="image/*,application/pdf" />
              <UploadBox label="License (front)" value={form.license_front_url} onChange={(url) => setForm((f) => ({ ...f, license_front_url: url }))} icon={FileText} accept="image/*,application/pdf" />
              <UploadBox label="License (back)" value={form.license_back_url} onChange={(url) => setForm((f) => ({ ...f, license_back_url: url }))} icon={FileText} accept="image/*,application/pdf" />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">4. Employment</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Employment date">
                <input type="date" value={form.employment_date} onChange={set("employment_date")} className={inputCls} />
              </Field>
              <Field label="Employment type">
                <select value={form.employment_type} onChange={set("employment_type")} className={inputCls}>
                  <option value="permanent">Permanent</option>
                  <option value="contract">Contract</option>
                  <option value="casual">Casual</option>
                  <option value="probation">Probation</option>
                </select>
              </Field>
              <Field label="Employment status">
                <select value={form.employment_status} onChange={set("employment_status")} className={inputCls}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="on_leave">On leave</option>
                </select>
              </Field>
              <div className="md:col-span-2">
                <Field label="Notes">
                  <textarea rows={3} value={form.notes} onChange={set("notes")} className={inputCls} />
                </Field>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">5. Assign a vehicle (optional)</h2>
            <p className="text-xs text-slate-500">Skip this step if no vehicle is available right now — you can assign later from the driver profile.</p>
            {vehicles.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                <Truck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                No available vehicles. You can skip and assign later.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, vehicle_id: "" }))}
                  className={`p-3 rounded-lg border-2 text-left transition ${
                    form.vehicle_id === ""
                      ? "border-blue-500 bg-blue-50"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <p className="text-sm font-medium text-slate-900">Skip for now</p>
                  <p className="text-xs text-slate-500">Assign later from profile</p>
                </button>
                {vehicles.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, vehicle_id: v.id }))}
                    className={`p-3 rounded-lg border-2 text-left transition ${
                      form.vehicle_id === v.id
                        ? "border-blue-500 bg-blue-50"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <p className="text-sm font-medium text-slate-900">{v.registrationNumber}</p>
                    <p className="text-xs text-slate-500">
                      {v.make} {v.model} {v.year ? `· ${v.year}` : ""}
                    </p>
                    <p className="text-xs text-slate-500">{v.currentOdometer.toLocaleString()} km</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">6. Review</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <ReviewSection title="Personal">
                <ReviewRow label="Name" value={form.full_name} />
                <ReviewRow label="Email" value={form.email} />
                <ReviewRow label="Phone" value={form.phone} />
                <ReviewRow label="DOB" value={form.date_of_birth || "—"} />
                <ReviewRow label="National ID" value={form.national_id || "—"} />
              </ReviewSection>
              <ReviewSection title="License">
                <ReviewRow label="Number" value={form.license_number} />
                <ReviewRow label="Category" value={form.license_category || "—"} />
                <ReviewRow label="Expiry" value={form.license_expiry_date} />
                <ReviewRow label="Authority" value={form.license_issuing_authority || "—"} />
                <ReviewRow label="Experience" value={form.experience_years ? `${form.experience_years} years` : "—"} />
              </ReviewSection>
              <ReviewSection title="Employment">
                <ReviewRow label="Date" value={form.employment_date || "—"} />
                <ReviewRow label="Type" value={form.employment_type} />
                <ReviewRow label="Status" value={form.employment_status} />
              </ReviewSection>
              <ReviewSection title="Documents & vehicle">
                <ReviewRow label="Photo" value={form.photo_url ? "Uploaded" : "—"} />
                <ReviewRow label="License front" value={form.license_front_url ? "Uploaded" : "—"} />
                <ReviewRow label="License back" value={form.license_back_url ? "Uploaded" : "—"} />
                <ReviewRow label="National ID" value={form.national_id_url ? "Uploaded" : "—"} />
                <ReviewRow label="Vehicle" value={
                  form.vehicle_id
                    ? vehicles.find((v) => v.id === form.vehicle_id)?.registrationNumber ?? "Selected"
                    : "Assign later"
                } />
              </ReviewSection>
            </div>
            <div className="pt-4 border-t border-slate-100 text-xs text-slate-500">
              <Shield className="w-3.5 h-3.5 inline mr-1" />
              Upon submitting, an account will be created and an onboarding email sent.
            </div>
          </div>
        )}

        {step === 7 && success && (
          <div className="text-center py-6">
            <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-4">
              <CheckCircle className="w-8 h-8 text-emerald-600" />
            </div>
            <h2 className="text-lg font-semibold text-slate-900 mb-1">Driver admitted successfully</h2>
            <p className="text-sm text-slate-500 mb-5">
              {success.full_name} has been registered.
            </p>
            <div className="inline-block text-left bg-slate-50 border border-slate-200 rounded-lg p-4 mb-5">
              <p className="text-xs text-slate-500">Driver ID</p>
              <p className="text-sm font-mono font-semibold text-slate-900">{success.driver_id}</p>
              <p className="text-xs text-slate-500 mt-2">Email</p>
              <p className="text-sm text-slate-900">{success.email}</p>
              <p className="text-xs mt-2">
                {success.email_sent ? (
                  <span className="text-emerald-600">✓ Onboarding email sent</span>
                ) : (
                  <span className="text-amber-600">⚠ Email not delivered — resend from profile</span>
                )}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 justify-center">
              <Link
                href={`/dashboards/admin/driver/${success.id}`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
              >
                <Eye className="w-4 h-4" /> View driver profile
              </Link>
              <button
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setSuccess(null);
                  setStep(1);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 border border-slate-200 rounded-md hover:bg-slate-50 text-sm text-slate-700"
              >
                Admit another
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer nav */}
      {step < 7 && (
        <div className="flex items-center justify-between mt-4">
          <button
            onClick={back}
            disabled={step === 1}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                localStorage.setItem("driver-admission-draft", JSON.stringify(form));
                router.push("/dashboards/admin/driver");
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
            >
              <Save className="w-4 h-4" /> Save draft
            </button>

            {step < 6 ? (
              <button
                onClick={next}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-emerald-600 text-white rounded-md hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Admitting…</>
                ) : (
                  <><Check className="w-4 h-4" /> Admit driver</>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}

/* ==================== Sub-components ==================== */

const inputCls =
  "w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white";

function Field({
  label, required, children,
}: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-700 mb-1">
        {label}{required && <span className="text-rose-600 ml-0.5">*</span>}
      </span>
      {children}
    </label>
  );
}

function UploadBox({
  label, value, onChange, icon: Icon, accept,
}: {
  label: string; value: string; onChange: (url: string) => void;
  icon: React.ElementType; accept: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErr(null);
    try {
      const url = await uploadFile(file);
      onChange(url);
    } catch (err) {
      setErr(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="border border-slate-200 rounded-lg p-3">
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-4 h-4 text-slate-500" />
        <span className="text-xs font-medium text-slate-700">{label}</span>
      </div>
      {value ? (
        <div className="flex items-center gap-2">
          <span className="text-xs text-emerald-600 flex-1 truncate">✓ Uploaded</span>
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-xs text-rose-600 hover:text-rose-700"
          >
            Remove
          </button>
        </div>
      ) : (
        <>
          <label className="block cursor-pointer">
            <input
              type="file"
              accept={accept}
              onChange={handleFile}
              className="hidden"
              disabled={uploading}
            />
            <div className="border border-dashed border-slate-300 rounded text-center py-3 text-xs text-slate-500 hover:border-blue-400 hover:text-blue-600">
              {uploading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : <><Upload className="w-4 h-4 inline mr-1" /> Click to upload</>}
            </div>
          </label>
          {err && <p className="text-xs text-rose-600 mt-1">{err}</p>}
        </>
      )}
    </div>
  );
}

function ReviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">{title}</h3>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm gap-2">
      <span className="text-slate-500">{label}</span>
      <span className="text-slate-900 font-medium truncate">{value || "—"}</span>
    </div>
  );
}