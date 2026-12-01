// src/app/dashboards/admin/vehicles/add-vehicle/page.tsx
"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Truck, Camera, Upload, X, Loader2, CheckCircle, AlertTriangle,
  ArrowLeft, Save,
} from "lucide-react";
import AdminShell from "../../../components/admin/AdminShell";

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

export default function AddVehiclePage() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(initial);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const set = (key: keyof FormState) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => setForm((f) => ({ ...f, [key]: e.target.value }));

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
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB");
      return;
    }
    uploadPhoto(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.registration_number.trim()) {
      setError("Registration number is required");
      return;
    }
    if (!form.make.trim() || !form.model.trim()) {
      setError("Make and model are required");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        registration_number: form.registration_number.trim(),
        make: form.make.trim(),
        model: form.model.trim(),
        year: form.year ? Number(form.year) : null,
        category: form.category,
        fuel_type: form.fuel_type,
        colour: form.colour || null,
        engine_capacity_cc: form.engine_capacity_cc ? Number(form.engine_capacity_cc) : null,
        current_odometer: form.current_odometer ? Number(form.current_odometer) : 0,
        initial_odometer: form.current_odometer ? Number(form.current_odometer) : 0,
        acquisition_date: form.acquisition_date || null,
        ownership_type: form.ownership_type,
        insurance_provider: form.insurance_provider || null,
        insurance_policy_number: form.insurance_policy_number || null,
        insurance_expiry: form.insurance_expiry || null,
        inspection_expiry: form.inspection_expiry || null,
        condition: form.condition,
        status: form.status,
        notes: form.notes || null,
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
      router.replace(`/dashboards/admin/vehicles/${data.vehicle.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
      setSubmitting(false);
    }
  };

  return (
    <AdminShell
      pageTitle="Register vehicle"
      pageSubtitle="Add a new vehicle to your fleet"
      pageActions={
        <Link
          href="/dashboards/admin/vehicles"
          className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 text-slate-700"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5 max-w-5xl">
        {error && (
          <div className="flex items-start gap-3 p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {/* SECTION 1 — Identification */}
        <Section title="1. Vehicle identification" description="Core identifiers for the vehicle">
          <Field label="Registration number" required>
            <input
              type="text"
              value={form.registration_number}
              onChange={set("registration_number")}
              placeholder="e.g. KDA 123A"
              className={inputClass}
            />
          </Field>
          <Field label="Make" required>
            <input
              type="text"
              value={form.make}
              onChange={set("make")}
              placeholder="e.g. Toyota"
              className={inputClass}
            />
          </Field>
          <Field label="Model" required>
            <input
              type="text"
              value={form.model}
              onChange={set("model")}
              placeholder="e.g. Hilux"
              className={inputClass}
            />
          </Field>
          <Field label="Year">
            <input
              type="number"
              value={form.year}
              onChange={set("year")}
              min={1900}
              max={new Date().getFullYear() + 1}
              className={inputClass}
            />
          </Field>
          <Field label="Vehicle type">
            <select value={form.category} onChange={set("category")} className={inputClass}>
              <option value="sedan">Sedan / Saloon</option>
              <option value="suv">SUV</option>
              <option value="pickup">Pickup</option>
              <option value="van">Van</option>
              <option value="truck">Truck / Lorry</option>
              <option value="bus">Bus</option>
              <option value="matatu">Matatu</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Colour">
            <input type="text" value={form.colour} onChange={set("colour")} placeholder="e.g. White" className={inputClass} />
          </Field>
        </Section>

        {/* SECTION 2 — Image */}
        <Section title="2. Vehicle image" description="Upload a clear photo of the vehicle">
          <div className="md:col-span-2">
            <div className="flex items-start gap-4">
              <div className="w-40 h-28 rounded-lg bg-slate-100 flex items-center justify-center overflow-hidden flex-shrink-0">
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl} alt="Vehicle" className="w-full h-full object-cover" />
                ) : (
                  <Truck className="w-10 h-10 text-slate-300" />
                )}
              </div>
              <div className="flex-1">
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
                    className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50"
                  >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                    {photoUrl ? "Replace image" : "Upload image"}
                  </button>
                  {photoUrl && (
                    <button
                      type="button"
                      onClick={() => { setPhotoUrl(null); setForm((f) => ({ ...f, photo_url: "" })); }}
                      className="inline-flex items-center gap-2 px-3 py-2 text-sm border border-rose-200 text-rose-600 rounded-md hover:bg-rose-50"
                    >
                      <X className="w-4 h-4" /> Remove
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-2">
                  JPEG, PNG, or WebP · max 5 MB. Stored on Cloudinary.
                </p>
              </div>
            </div>
          </div>
        </Section>

        {/* SECTION 3 — Technical */}
        <Section title="3. Technical specifications">
          <Field label="Fuel type">
            <select value={form.fuel_type} onChange={set("fuel_type")} className={inputClass}>
              <option value="petrol">Petrol</option>
              <option value="diesel">Diesel</option>
              <option value="electric">Electric</option>
              <option value="hybrid">Hybrid</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Engine capacity (cc)">
            <input
              type="number"
              value={form.engine_capacity_cc}
              onChange={set("engine_capacity_cc")}
              placeholder="e.g. 2500"
              className={inputClass}
            />
          </Field>
          <Field label="Ownership">
            <select value={form.ownership_type} onChange={set("ownership_type")} className={inputClass}>
              <option value="company">Company owned</option>
              <option value="leased">Leased</option>
              <option value="financed">Financed</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Acquisition date">
            <input type="date" value={form.acquisition_date} onChange={set("acquisition_date")} className={inputClass} />
          </Field>
        </Section>

        {/* SECTION 4 — Odometer + condition */}
        <Section title="4. Initial mileage and condition">
          <Field label="Current odometer (km)">
            <input
              type="number"
              value={form.current_odometer}
              onChange={set("current_odometer")}
              min={0}
              className={inputClass}
            />
          </Field>
          <Field label="Condition">
            <select value={form.condition} onChange={set("condition")} className={inputClass}>
              <option value="excellent">Excellent</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="poor">Poor</option>
            </select>
          </Field>
        </Section>

        {/* SECTION 5 — Insurance + inspection */}
        <Section title="5. Insurance and inspection">
          <Field label="Insurance provider">
            <input type="text" value={form.insurance_provider} onChange={set("insurance_provider")} className={inputClass} />
          </Field>
          <Field label="Insurance policy number">
            <input type="text" value={form.insurance_policy_number} onChange={set("insurance_policy_number")} className={inputClass} />
          </Field>
          <Field label="Insurance expiry">
            <input type="date" value={form.insurance_expiry} onChange={set("insurance_expiry")} className={inputClass} />
          </Field>
          <Field label="Inspection expiry">
            <input type="date" value={form.inspection_expiry} onChange={set("inspection_expiry")} className={inputClass} />
          </Field>
        </Section>

        {/* SECTION 6 — Status + notes */}
        <Section title="6. Status and notes">
          <Field label="Status">
            <select value={form.status} onChange={set("status")} className={inputClass}>
              <option value="available">Available</option>
              <option value="maintenance">Under maintenance</option>
              <option value="out_of_service">Out of service</option>
            </select>
          </Field>
          <div className="md:col-span-2">
            <Field label="Notes">
              <textarea
                value={form.notes}
                onChange={set("notes")}
                rows={3}
                placeholder="Any additional info about this vehicle…"
                className={inputClass}
              />
            </Field>
          </div>
        </Section>

        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            href="/dashboards/admin/vehicles"
            className="px-4 py-2 text-sm border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || uploading}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</>
            ) : (
              <><Save className="w-4 h-4" /> Save vehicle</>
            )}
          </button>
        </div>
      </form>
    </AdminShell>
  );
}

/* -------- Local building blocks -------- */

const inputClass =
  "w-full px-3 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white";

function Section({
  title, description, children,
}: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        {description && <p className="text-xs text-slate-500 mt-0.5">{description}</p>}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
    </div>
  );
}

function Field({
  label, required, children,
}: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-700 mb-1">
        {label}
        {required && <span className="text-rose-600 ml-0.5">*</span>}
      </span>
      {children}
    </label>
  );
}