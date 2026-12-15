// src/app/admin/admit-driver/page.tsx
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  User, Mail, Phone, IdCard, Calendar, Shield, Loader2, CheckCircle2,
  AlertCircle, ArrowLeft, ArrowRight, Upload, X, Truck,
  Briefcase, FileText, Camera, Check, Save, Eye, Users, Lock,
  Sparkles, CircleDot, Copy,
} from "lucide-react";
import AdminShell from "../../components/admin/AdminShell";

/* ==================== Types ==================== */

interface FormState {
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  address: string;
  national_id: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  license_number: string;
  license_category: string;
  license_issue_date: string;
  license_expiry_date: string;
  license_issuing_authority: string;
  experience_years: string;
  employment_date: string;
  employment_type: string;
  employment_status: string;
  notes: string;
  vehicle_id: string;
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
  { n: 1, label: "Personal",    icon: User,        hint: "Name, contact, address" },
  { n: 2, label: "Credentials", icon: IdCard,      hint: "License details" },
  { n: 3, label: "Documents",   icon: FileText,    hint: "Photo & IDs" },
  { n: 4, label: "Employment",  icon: Briefcase,   hint: "Type & status" },
  { n: 5, label: "Vehicle",     icon: Truck,       hint: "Optional assignment" },
  { n: 6, label: "Review",      icon: CheckCircle2,hint: "Confirm & submit" },
  { n: 7, label: "Send",        icon: Sparkles,    hint: "Share activation link" },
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
  const [copied, setCopied] = useState(false);

  const [success, setSuccess] = useState<{
    id: string;
    driver_id: string;
    full_name: string;
    email: string;
    phone: string;              // ← added
    activation_link: string;    // ← added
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
  const [loadingVehicles, setLoadingVehicles] = useState(false);

  useEffect(() => {
    const draft = localStorage.getItem("driver-admission-draft");
    if (draft) {
      try { setForm({ ...EMPTY_FORM, ...JSON.parse(draft) }); } catch {}
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("driver-admission-draft", JSON.stringify(form));
  }, [form]);

  useEffect(() => {
    if (step !== 5) return;
    setLoadingVehicles(true);
    (async () => {
      try {
        const res = await fetch("/api/admin/vehicles?status=available&limit=100", { credentials: "include" });
        if (res.ok) {
          const data = await res.json();
          setVehicles((data.vehicles ?? []).filter((v: { status: string }) => v.status === "available"));
        }
      } catch (err) {
        console.error("Failed to load vehicles:", err);
      } finally {
        setLoadingVehicles(false);
      }
    })();
  }, [step]);

  const set = (key: keyof FormState) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const validateStep = (s: Step): string | null => {
    if (s === 1) {
      if (!form.full_name.trim()) return "Full name is required";
      if (!form.email.includes("@")) return "Valid email is required";
      if (!form.phone.trim()) return "Phone number is required";
    }
    if (s === 2) {
      if (!form.license_number.trim()) return "License number is required";
      if (!form.license_expiry_date) return "License expiry date is required";
      if (new Date(form.license_expiry_date) < new Date()) return "License has already expired — cannot admit";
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
        phone: data.driver.phone || form.phone || "",
        activation_link: data.activation_link || "",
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

  const copyMessage = async () => {
    if (!success) return;
    try {
      await navigator.clipboard.writeText(buildOnboardingMessage(success));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const progress = step === 7 ? 100 : Math.round(((step - 1) / 5) * 100);

  return (
    <AdminShell
      pageTitle="Admit driver"
      pageSubtitle="Register a new driver and share their activation link"
      pageActions={
        <Link
          href="/admin/driver"
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 text-slate-900 font-medium"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
      }
    >
      {/* Progress header */}
      <div className="mb-6 bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
              Step {step === 7 ? STEPS.length : step} of {STEPS.length}
            </p>
            <p className="text-sm text-slate-600 mt-0.5">
              {STEPS.find((s) => s.n === step)?.hint}
            </p>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold text-slate-900">{progress}%</p>
            <p className="text-xs text-slate-500">complete</p>
          </div>
        </div>
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-blue-600 rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Step pills */}
      <div className="mb-6 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          {STEPS.map((s, i) => {
            const done = step > s.n;
            const current = step === s.n;
            const Icon = s.icon;
            return (
              <div key={s.n} className="flex items-center gap-2">
                <div
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition-all ${
                    done
                      ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                      : current
                      ? "bg-blue-50 border-blue-300 text-blue-800 ring-2 ring-blue-100"
                      : "bg-slate-50 border-slate-200 text-slate-600"
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center ${
                      done
                        ? "bg-emerald-600 text-white"
                        : current
                        ? "bg-blue-600 text-white"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {done ? <Check className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
                  </span>
                  {s.label}
                </div>
                {i < STEPS.length - 1 && <div className="w-4 h-px bg-slate-300" />}
              </div>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <p className="text-sm flex-1 font-medium">{error}</p>
          <button onClick={() => setError(null)} className="text-rose-600 hover:text-rose-800" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Step content */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
        {step === 1 && (
          <StepShell icon={User} title="Personal information" description="Who is this driver and how can we reach them?">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                  <input type="tel" value={form.phone} onChange={set("phone")} className={inputCls} placeholder="+254 712 345 678" />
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
            </div>

            <div className="mt-6 pt-6 border-t border-slate-100">
              <h3 className="text-xs font-semibold text-slate-900 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Shield className="w-3.5 h-3.5 text-rose-500" />
                Emergency contact
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <Field label="Contact name">
                  <input type="text" value={form.emergency_contact_name} onChange={set("emergency_contact_name")} className={inputCls} />
                </Field>
                <Field label="Contact phone">
                  <input type="tel" value={form.emergency_contact_phone} onChange={set("emergency_contact_phone")} className={inputCls} />
                </Field>
              </div>
            </div>
          </StepShell>
        )}

        {step === 2 && (
          <StepShell icon={IdCard} title="Driving credentials" description="License details and experience">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
          </StepShell>
        )}

        {step === 3 && (
          <StepShell icon={FileText} title="Documents" description="Upload the required files. All uploads are stored securely on Cloudinary.">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <UploadBox label="Profile photo"   value={form.photo_url}         onChange={(url) => setForm((f) => ({ ...f, photo_url: url }))}         icon={Camera}   accept="image/*" />
              <UploadBox label="National ID"     value={form.national_id_url}   onChange={(url) => setForm((f) => ({ ...f, national_id_url: url }))}   icon={IdCard}   accept="image/*,application/pdf" />
              <UploadBox label="License (front)" value={form.license_front_url} onChange={(url) => setForm((f) => ({ ...f, license_front_url: url }))} icon={FileText} accept="image/*,application/pdf" />
              <UploadBox label="License (back)"  value={form.license_back_url}  onChange={(url) => setForm((f) => ({ ...f, license_back_url: url }))}  icon={FileText} accept="image/*,application/pdf" />
            </div>
          </StepShell>
        )}

        {step === 4 && (
          <StepShell icon={Briefcase} title="Employment" description="Employment terms and current status">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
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
                  <textarea rows={3} value={form.notes} onChange={set("notes")} className={inputCls} placeholder="Any additional notes…" />
                </Field>
              </div>
            </div>
          </StepShell>
        )}

        {step === 5 && (
          <StepShell icon={Truck} title="Assign a vehicle" description="Optional — you can also assign later from the driver profile">
            {loadingVehicles ? (
              <div className="flex justify-center py-12">
                <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
              </div>
            ) : vehicles.length === 0 ? (
              <div className="text-center py-10">
                <Truck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-900">No available vehicles</p>
                <p className="text-xs text-slate-500 mt-1">You can skip and assign later from the driver profile.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, vehicle_id: "" }))}
                  className={`p-4 rounded-lg border-2 text-left transition ${
                    form.vehicle_id === ""
                      ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <CircleDot className="w-4 h-4 text-slate-400" />
                    <p className="text-sm font-semibold text-slate-900">Skip for now</p>
                  </div>
                  <p className="text-xs text-slate-600">Assign later from profile</p>
                </button>
                {vehicles.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, vehicle_id: v.id }))}
                    className={`p-4 rounded-lg border-2 text-left transition ${
                      form.vehicle_id === v.id
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                        : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Truck className="w-4 h-4 text-slate-500" />
                      <p className="text-sm font-semibold text-slate-900">{v.registrationNumber}</p>
                    </div>
                    <p className="text-xs text-slate-600">{v.make} {v.model} {v.year ? `· ${v.year}` : ""}</p>
                    <p className="text-xs text-slate-500 mt-1">{v.currentOdometer.toLocaleString()} km</p>
                  </button>
                ))}
              </div>
            )}
          </StepShell>
        )}

        {step === 6 && (
          <StepShell icon={CheckCircle2} title="Review & confirm" description="Check everything before creating the account">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <ReviewSection title="Personal">
                <ReviewRow label="Name"          value={form.full_name} />
                <ReviewRow label="Email"         value={form.email} />
                <ReviewRow label="Phone"         value={form.phone} />
                <ReviewRow label="Date of birth" value={form.date_of_birth || "—"} />
                <ReviewRow label="National ID"   value={form.national_id || "—"} />
              </ReviewSection>
              <ReviewSection title="License">
                <ReviewRow label="Number"     value={form.license_number} />
                <ReviewRow label="Category"   value={form.license_category || "—"} />
                <ReviewRow label="Expiry"     value={form.license_expiry_date} />
                <ReviewRow label="Authority"  value={form.license_issuing_authority || "—"} />
                <ReviewRow label="Experience" value={form.experience_years ? `${form.experience_years} years` : "—"} />
              </ReviewSection>
              <ReviewSection title="Employment">
                <ReviewRow label="Date"   value={form.employment_date || "—"} />
                <ReviewRow label="Type"   value={form.employment_type} />
                <ReviewRow label="Status" value={form.employment_status} />
              </ReviewSection>
              <ReviewSection title="Documents & vehicle">
                <ReviewRow label="Photo"         value={form.photo_url ? "Uploaded ✓" : "—"} />
                <ReviewRow label="License front" value={form.license_front_url ? "Uploaded ✓" : "—"} />
                <ReviewRow label="License back"  value={form.license_back_url ? "Uploaded ✓" : "—"} />
                <ReviewRow label="National ID"   value={form.national_id_url ? "Uploaded ✓" : "—"} />
                <ReviewRow
                  label="Vehicle"
                  value={form.vehicle_id ? vehicles.find((v) => v.id === form.vehicle_id)?.registrationNumber ?? "Selected" : "Assign later"}
                />
              </ReviewSection>
            </div>
            <div className="mt-6 flex items-start gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <Lock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <p className="text-xs text-blue-900">
                Upon submitting, a Firebase account will be created and you&apos;ll be able to share the activation link via WhatsApp or SMS.
              </p>
            </div>
          </StepShell>
        )}

        {step === 7 && success && (
          <div className="py-4">
            {/* Success header */}
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Driver admitted successfully</h2>
              <p className="text-sm text-slate-600 mt-1">
                Now share the activation link with <strong className="text-slate-900">{success.full_name}</strong>
              </p>
            </div>

            {/* Driver summary */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-5 max-w-2xl mx-auto">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Driver ID</p>
                  <p className="text-base font-mono font-bold text-slate-900">{success.driver_id}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Phone</p>
                  <p className="text-sm font-medium text-slate-900">{success.phone || "—"}</p>
                </div>
              </div>
            </div>

            {/* Message preview */}
            <div className="bg-white border-2 border-blue-200 rounded-xl p-5 mb-5 max-w-2xl mx-auto">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  Message preview
                </h3>
                <button
                  type="button"
                  onClick={copyMessage}
                  className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline font-medium"
                >
                  {copied ? (
                    <><CheckCircle2 className="w-3.5 h-3.5" /> Copied</>
                  ) : (
                    <><Copy className="w-3.5 h-3.5" /> Copy text</>
                  )}
                </button>
              </div>
              <pre className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
{buildOnboardingMessage(success)}
              </pre>
            </div>

            {/* Send buttons */}
            <div className="max-w-2xl mx-auto">
              <p className="text-xs font-bold text-slate-700 uppercase tracking-wider text-center mb-3">
                Send via
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href={buildWhatsAppLink(success)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#25D366] text-white rounded-lg hover:bg-[#20BD5A] text-sm font-semibold shadow-sm transition-colors"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                  </svg>
                  Open WhatsApp
                </a>

                <a
                  href={buildSmsLink(success)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-semibold shadow-sm transition-colors"
                >
                  <Phone className="w-5 h-5" />
                  Open Messages
                </a>
              </div>

              <p className="text-xs text-slate-500 text-center mt-3">
                Opens your phone&apos;s app with the message pre-filled. Tap <strong>Send</strong> to deliver.
              </p>
            </div>

            {/* Footer actions */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8 pt-6 border-t border-slate-100 max-w-2xl mx-auto">
              <Link
                href={`/admin/driver/${success.id}`}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-900"
              >
                <Eye className="w-4 h-4" /> View driver profile
              </Link>
              <button
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setSuccess(null);
                  setStep(1);
                }}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-slate-200 rounded-lg hover:bg-slate-50 text-sm font-medium text-slate-900"
              >
                Admit another
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer nav */}
      {step < 7 && (
        <div className="flex items-center justify-between mt-5 bg-white border border-slate-200 rounded-xl p-4">
          <button
            onClick={back}
            disabled={step === 1}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-medium"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                localStorage.setItem("driver-admission-draft", JSON.stringify(form));
                router.push("/admin/driver");
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 text-slate-900 font-medium"
            >
              <Save className="w-4 h-4" /> Save draft
            </button>

            {step < 6 ? (
              <button
                onClick={next}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 font-semibold shadow-sm"
              >
                Next <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={submit}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm bg-emerald-600 text-white rounded-md hover:bg-emerald-700 disabled:opacity-50 font-semibold shadow-sm"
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
  "w-full px-3 py-2.5 text-sm text-slate-900 placeholder-slate-400 border border-slate-300 rounded-lg bg-white transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 hover:border-slate-400";

function StepShell({
  icon: Icon, title, description, children,
}: {
  icon: React.ElementType; title: string; description: string; children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-start gap-3 mb-6 pb-5 border-b border-slate-100">
        <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5 text-blue-600" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <p className="text-sm text-slate-600 mt-0.5">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function Field({
  label, required, children,
}: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-slate-900 mb-1.5 uppercase tracking-wider">
        {label}
        {required && <span className="text-rose-600 ml-1">*</span>}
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
    <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
      <div className="flex items-center gap-2 mb-3">
        <div className="p-1.5 rounded-md bg-white border border-slate-200">
          <Icon className="w-4 h-4 text-slate-600" />
        </div>
        <span className="text-sm font-semibold text-slate-900">{label}</span>
      </div>
      {value ? (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="text-xs font-medium text-emerald-800 flex-1">Uploaded successfully</span>
          <button type="button" onClick={() => onChange("")} className="text-xs text-rose-600 hover:text-rose-700 font-medium">
            Remove
          </button>
        </div>
      ) : (
        <>
          <label className="block cursor-pointer">
            <input type="file" accept={accept} onChange={handleFile} className="hidden" disabled={uploading} />
            <div className="border-2 border-dashed border-slate-300 rounded-lg text-center py-6 hover:border-blue-400 hover:bg-blue-50/30 transition-colors">
              {uploading ? (
                <Loader2 className="w-5 h-5 animate-spin text-blue-600 mx-auto" />
              ) : (
                <>
                  <Upload className="w-5 h-5 text-slate-400 mx-auto mb-1" />
                  <p className="text-xs font-medium text-slate-700">Click to upload</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">JPG, PNG, or PDF · max 5 MB</p>
                </>
              )}
            </div>
          </label>
          {err && <p className="text-xs text-rose-600 mt-2">{err}</p>}
        </>
      )}
    </div>
  );
}

function ReviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-slate-50/50 border border-slate-200 rounded-xl p-4">
      <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-3 pb-2 border-b border-slate-200">
        {title}
      </h3>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm gap-3">
      <span className="text-slate-600">{label}</span>
      <span className="text-slate-900 font-semibold truncate text-right">{value || "—"}</span>
    </div>
  );
}

/* ==================== Deep-link builders ==================== */

function buildOnboardingMessage(success: {
  full_name: string;
  driver_id: string;
  activation_link: string;
}): string {
  return [
    `Hello ${success.full_name},`,
    ``,
    `Welcome to Munyiri Legacy Investments!`,
    ``,
    `Your driver account has been created.`,
    `Driver ID: ${success.driver_id}`,
    ``,
    `Activate your account and set your password here:`,
    success.activation_link || "(activation link unavailable — contact admin)",
    ``,
    `After activation, you can access the Driver Portal to record trips, expenses, and view earnings.`,
    ``,
    `If you have any trouble, contact your fleet manager.`,
    ``,
    `— Munyiri Legacy Investments`,
  ].join("\n");
}

function normalizePhone(phone: string): string {
  const cleaned = (phone || "").replace(/[\s\-()]/g, "");
  if (!cleaned) return "";
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.startsWith("0")) return "+254" + cleaned.slice(1);
  if (cleaned.startsWith("254")) return "+" + cleaned;
  return "+" + cleaned;
}

function buildWhatsAppLink(success: {
  phone: string;
  full_name: string;
  driver_id: string;
  activation_link: string;
}): string {
  const digits = normalizePhone(success.phone).replace(/^\+/, "");
  const msg = buildOnboardingMessage(success);
  return `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`;
}

function buildSmsLink(success: {
  phone: string;
  full_name: string;
  driver_id: string;
  activation_link: string;
}): string {
  const phone = normalizePhone(success.phone);
  const msg = buildOnboardingMessage(success);
  return `sms:${phone}?body=${encodeURIComponent(msg)}`;
}