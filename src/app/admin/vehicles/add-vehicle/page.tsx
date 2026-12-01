// src/app/dashboards/admin/vehicles/add-vehicle/page.tsx
"use client";

import { useState, useRef, useMemo, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Truck, Upload, X, Loader2, AlertTriangle, ArrowLeft, Save,
  ImagePlus, CheckCircle2, Info, ChevronDown,
} from "lucide-react";
import AdminShell from "../../../components/admin/AdminShell";

/* ----------------------------- Types ----------------------------- */
interface FormState {
  registration_number: string;
  make: string;
  model: string;
  year: string;
  category: string;
  fuel_type: string;
  colour: string;
  engine_capacity_cc: string;
  current_odometer: string;
  acquisition_date: string;
  ownership_type: string;
  insurance_provider: string;
  insurance_policy_number: string;
  insurance_expiry: string;
  inspection_expiry: string;
  condition: string;
  status: string;
  notes: string;
  photo_url: string;
}

type FieldKey = keyof FormState;
type Errors = Partial<Record<FieldKey, string>>;

const initial: FormState = {
  registration_number: "",
  make: "",
  model: "",
  year: new Date().getFullYear().toString(),
  category: "sedan",
  fuel_type: "petrol",
  colour: "",
  engine_capacity_cc: "",
  current_odometer: "0",
  acquisition_date: "",
  ownership_type: "company",
  insurance_provider: "",
  insurance_policy_number: "",
  insurance_expiry: "",
  inspection_expiry: "",
  condition: "good",
  status: "available",
  notes: "",
  photo_url: "",
};

/* --------------------------- Validation --------------------------- */
function validate(form: FormState): Errors {
  const e: Errors = {};
  if (!form.registration_number.trim()) {
    e.registration_number = "Registration number is required";
  } else if (!/^[A-Z]{2,3}\s?\d{3}[A-Z]?$/i.test(form.registration_number.trim())) {
    // Soft warning for Kenyan plates; keeps it non-blocking (adjust if strict)
  }
  if (!form.make.trim()) e.make = "Make is required";
  if (!form.model.trim()) e.model = "Model is required";

  if (form.year) {
    const y = Number(form.year);
    if (isNaN(y) || y < 1900 || y > new Date().getFullYear() + 1) {
      e.year = "Enter a valid year";
    }
  }

  if (form.current_odometer && Number(form.current_odometer) < 0) {
    e.current_odometer = "Odometer cannot be negative";
  }
  if (form.engine_capacity_cc && Number(form.engine_capacity_cc) <= 0) {
    e.engine_capacity_cc = "Enter a valid engine capacity";
  }

  return e;
}

/* ----------------------------- Page ------------------------------ */
export default function AddVehiclePage() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const set = (key: FieldKey) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    // Live-clear error once user fixes the field
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const blur = (key: FieldKey) => () => {
    setTouched((t) => ({ ...t, [key]: true }));
    const errs = validate({ ...form });
    setErrors((prev) => ({ ...prev, [key]: errs[key] }));
  };

  const uploadPhoto = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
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
      setPhotoUrl(data.url);
      setForm((f) => ({ ...f, photo_url: data.url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Only JPEG, PNG, or WebP images are allowed");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB");
      return;
    }
    uploadPhoto(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const errs = validate(form);
    setErrors(errs);
    setTouched({
      registration_number: true, make: true, model: true,
      year: true, current_odometer: true, engine_capacity_cc: true,
    });

    if (Object.keys(errs).length > 0) {
      // Scroll to first error for visibility
      const firstKey = Object.keys(errs)[0];
      document
        .querySelector(`[data-field="${firstKey}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        registration_number: form.registration_number.trim().toUpperCase(),
        make: form.make.trim(),
        model: form.model.trim(),
        year: form.year ? Number(form.year) : null,
        category: form.category,
        fuel_type: form.fuel_type,
        colour: form.colour.trim() || null,
        engine_capacity_cc: form.engine_capacity_cc ? Number(form.engine_capacity_cc) : null,
        current_odometer: form.current_odometer ? Number(form.current_odometer) : 0,
        initial_odometer: form.current_odometer ? Number(form.current_odometer) : 0,
        acquisition_date: form.acquisition_date || null,
        ownership_type: form.ownership_type,
        insurance_provider: form.insurance_provider.trim() || null,
        insurance_policy_number: form.insurance_policy_number.trim() || null,
        insurance_expiry: form.insurance_expiry || null,
        inspection_expiry: form.inspection_expiry || null,
        condition: form.condition,
        status: form.status,
        notes: form.notes.trim() || null,
        photo_url: form.photo_url || null,
      };

      const res = await fetch("/api/admin/vehicles", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Create failed (${res.status})`);
      }

      const data = await res.json();
      setSuccess(true);
      // Small delay so user sees the success state
      setTimeout(() => {
        router.replace(`/dashboards/admin/vehicles/${data.vehicle.id}`);
      }, 700);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
      setSubmitting(false);
    }
  };

  const errorCount = Object.keys(errors).length;

  return (
    <AdminShell
      pageTitle="Register vehicle"
      pageSubtitle="Add a new vehicle to your fleet"
      pageActions={
        <Link
          href="/dashboards/admin/vehicles"
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="max-w-3xl space-y-5 pb-28 md:pb-8">
        {/* Success banner */}
        {success && (
          <div className="flex items-center gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <p className="text-sm font-medium">Vehicle created — redirecting…</p>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700"
          >
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {/* Section 1 — Identification */}
        <Section
          step={1}
          title="Vehicle identification"
          description="Core identifiers for the vehicle"
        >
          <Field
            label="Registration number"
            required
            error={touched.registration_number ? errors.registration_number : undefined}
            hint="e.g. KDA 123A"
          >
            <input
              type="text"
              value={form.registration_number}
              onChange={set("registration_number")}
              onBlur={blur("registration_number")}
              placeholder="KDA 123A"
              autoComplete="off"
              autoCapitalize="characters"
              className={inputClass(!!(touched.registration_number && errors.registration_number))}
              data-field="registration_number"
            />
          </Field>

          <Field
            label="Make"
            required
            error={touched.make ? errors.make : undefined}
          >
            <input
              type="text"
              value={form.make}
              onChange={set("make")}
              onBlur={blur("make")}
              placeholder="Toyota"
              autoComplete="off"
              className={inputClass(!!(touched.make && errors.make))}
              data-field="make"
            />
          </Field>

          <Field
            label="Model"
            required
            error={touched.model ? errors.model : undefined}
          >
            <input
              type="text"
              value={form.model}
              onChange={set("model")}
              onBlur={blur("model")}
              placeholder="Hilux"
              autoComplete="off"
              className={inputClass(!!(touched.model && errors.model))}
              data-field="model"
            />
          </Field>

          <Field label="Year" error={touched.year ? errors.year : undefined}>
            <input
              type="number"
              inputMode="numeric"
              value={form.year}
              onChange={set("year")}
              onBlur={blur("year")}
              min={1900}
              max={new Date().getFullYear() + 1}
              className={inputClass(!!(touched.year && errors.year))}
              data-field="year"
            />
          </Field>

          <Field label="Vehicle type">
            <SelectInput value={form.category} onChange={set("category")}>
              <option value="sedan">Sedan / Saloon</option>
              <option value="suv">SUV</option>
              <option value="pickup">Pickup</option>
              <option value="van">Van</option>
              <option value="truck">Truck / Lorry</option>
              <option value="bus">Bus</option>
              <option value="matatu">Matatu</option>
              <option value="other">Other</option>
            </SelectInput>
          </Field>

          <Field label="Colour">
            <input
              type="text"
              value={form.colour}
              onChange={set("colour")}
              placeholder="White"
              autoComplete="off"
              className={inputClass(false)}
            />
          </Field>
        </Section>

        {/* Section 2 — Image */}
        <Section
          step={2}
          title="Vehicle image"
          description="Upload a clear photo — you can replace it later"
        >
          <div className="md:col-span-2">
            <div className="flex flex-col sm:flex-row items-start gap-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="relative w-full sm:w-40 h-28 rounded-xl bg-slate-50 border-2 border-dashed border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 flex items-center justify-center overflow-hidden flex-shrink-0 transition-colors group disabled:opacity-60"
                aria-label={photoUrl ? "Replace vehicle photo" : "Upload vehicle photo"}
              >
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl} alt="Vehicle preview" className="w-full h-full object-cover" />
                ) : uploading ? (
                  <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                ) : (
                  <div className="flex flex-col items-center text-slate-400 group-hover:text-blue-500">
                    <ImagePlus className="w-7 h-7 mb-1" />
                    <span className="text-[11px] font-medium">Click to upload</span>
                  </div>
                )}
                {photoUrl && (
                  <span className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/30 transition-colors flex items-center justify-center">
                    <Upload className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </span>
                )}
              </button>

              <div className="flex-1 min-w-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors"
                  >
                    {uploading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    {photoUrl ? "Replace" : "Upload"}
                  </button>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoUrl(null);
                        setForm((f) => ({ ...f, photo_url: "" }));
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-rose-200 text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                    >
                      <X className="w-4 h-4" /> Remove
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-2.5">
                  JPEG, PNG, or WebP · max 5 MB
                </p>
              </div>
            </div>
          </div>
        </Section>

        {/* Section 3 — Technical */}
        <Section step={3} title="Technical specifications">
          <Field label="Fuel type">
            <SelectInput value={form.fuel_type} onChange={set("fuel_type")}>
              <option value="petrol">Petrol</option>
              <option value="diesel">Diesel</option>
              <option value="electric">Electric</option>
              <option value="hybrid">Hybrid</option>
              <option value="other">Other</option>
            </SelectInput>
          </Field>

          <Field
            label="Engine capacity (cc)"
            error={touched.engine_capacity_cc ? errors.engine_capacity_cc : undefined}
          >
            <input
              type="number"
              inputMode="numeric"
              value={form.engine_capacity_cc}
              onChange={set("engine_capacity_cc")}
              onBlur={blur("engine_capacity_cc")}
              placeholder="2500"
              min={0}
              className={inputClass(!!(touched.engine_capacity_cc && errors.engine_capacity_cc))}
              data-field="engine_capacity_cc"
            />
          </Field>

          <Field label="Ownership">
            <SelectInput value={form.ownership_type} onChange={set("ownership_type")}>
              <option value="company">Company owned</option>
              <option value="leased">Leased</option>
              <option value="financed">Financed</option>
              <option value="other">Other</option>
            </SelectInput>
          </Field>

          <Field label="Acquisition date">
            <input
              type="date"
              value={form.acquisition_date}
              onChange={set("acquisition_date")}
              max={new Date().toISOString().split("T")[0]}
              className={inputClass(false)}
            />
          </Field>
        </Section>

        {/* Section 4 — Odometer + condition */}
        <Section step={4} title="Initial mileage and condition">
          <Field
            label="Current odometer (km)"
            error={touched.current_odometer ? errors.current_odometer : undefined}
            hint="Enter the odometer reading at the time of registration"
          >
            <input
              type="number"
              inputMode="numeric"
              value={form.current_odometer}
              onChange={set("current_odometer")}
              onBlur={blur("current_odometer")}
              min={0}
              className={inputClass(!!(touched.current_odometer && errors.current_odometer))}
              data-field="current_odometer"
            />
          </Field>

          <Field label="Condition">
            <SelectInput value={form.condition} onChange={set("condition")}>
              <option value="excellent">Excellent</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="poor">Poor</option>
            </SelectInput>
          </Field>
        </Section>

        {/* Section 5 — Insurance + inspection */}
        <Section step={5} title="Insurance and inspection">
          <Field label="Insurance provider">
            <input
              type="text"
              value={form.insurance_provider}
              onChange={set("insurance_provider")}
              placeholder="e.g. Jubilee Insurance"
              className={inputClass(false)}
            />
          </Field>

          <Field label="Insurance policy number">
            <input
              type="text"
              value={form.insurance_policy_number}
              onChange={set("insurance_policy_number")}
              placeholder="Policy #"
              className={inputClass(false)}
            />
          </Field>

          <Field label="Insurance expiry">
            <input
              type="date"
              value={form.insurance_expiry}
              onChange={set("insurance_expiry")}
              className={inputClass(false)}
            />
          </Field>

          <Field label="Inspection expiry">
            <input
              type="date"
              value={form.inspection_expiry}
              onChange={set("inspection_expiry")}
              className={inputClass(false)}
            />
          </Field>
        </Section>

        {/* Section 6 — Status + notes */}
        <Section step={6} title="Status and notes">
          <Field label="Status">
            <SelectInput value={form.status} onChange={set("status")}>
              <option value="available">Available</option>
              <option value="maintenance">Under maintenance</option>
              <option value="out_of_service">Out of service</option>
            </SelectInput>
          </Field>

          <div className="md:col-span-2">
            <Field label="Notes" hint="Optional — visible to admin staff only">
              <textarea
                value={form.notes}
                onChange={set("notes")}
                rows={3}
                placeholder="Any additional info about this vehicle…"
                className={`${inputClass(false)} resize-y min-h-[80px]`}
              />
            </Field>
          </div>
        </Section>

        {/* Sticky action bar — mobile-friendly */}
        <div className="fixed bottom-0 left-0 right-0 md:static bg-white md:bg-transparent border-t md:border-t-0 border-slate-200 px-4 py-3 md:p-0 md:pt-2 z-30">
          <div className="max-w-3xl md:ml-auto md:flex md:items-center md:justify-end md:gap-3 flex gap-3">
            {errorCount > 0 && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-rose-600 mr-auto">
                <AlertTriangle className="w-3.5 h-3.5" />
                {errorCount} field{errorCount === 1 ? "" : "s"} need attention
              </span>
            )}
            <Link
              href="/dashboards/admin/vehicles"
              className="flex-1 md:flex-none text-center px-4 py-2.5 text-sm border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
            >
              {submitting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</>
              ) : (
                <><Save className="w-4 h-4" /> Save vehicle</>
              )}
            </button>
          </div>
        </div>
      </form>
    </AdminShell>
  );
}

/* ------------------------- Building blocks ------------------------- */

const inputClass = (hasError: boolean) =>
  `w-full px-3 py-2 text-sm border rounded-lg bg-white transition-colors focus:outline-none focus:ring-2 ${
    hasError
      ? "border-rose-300 focus:ring-rose-500/20 focus:border-rose-500"
      : "border-slate-200 focus:ring-blue-500/20 focus:border-blue-500"
  }`;

function Section({
  step, title, description, children,
}: {
  step: number;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
      <div className="mb-4 flex items-start gap-3">
        <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold flex items-center justify-center flex-shrink-0 mt-0.5">
          {step}
        </span>
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
    </section>
  );
}

function Field({
  label, required, error, hint, children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-700 mb-1">
        {label}
        {required && <span className="text-rose-600 ml-0.5" aria-hidden>*</span>}
      </span>
      {children}
      {error ? (
        <span className="flex items-center gap-1 mt-1 text-xs text-rose-600">
          <AlertTriangle className="w-3 h-3" /> {error}
        </span>
      ) : hint ? (
        <span className="block mt-1 text-xs text-slate-400">{hint}</span>
      ) : null}
    </label>
  );
}

/** Select wrapper with custom chevron (native chevron varies across browsers) */
function SelectInput({
  value, onChange, children,
}: {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={onChange}
        className={`${inputClass(false)} appearance-none pr-9 cursor-pointer`}
      >
        {children}
      </select>
      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
    </div>
  );
}