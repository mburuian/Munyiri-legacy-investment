// src/app/api/admin/vehicles/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface VehicleSummaryRow {
  vehicle_id: string;
  registration_number: string;
  make: string;
  model: string;
  current_odometer: number | null;
  status: string;
  condition: string;
  total_trips: number | null;
  total_distance_km: number | null;
  total_revenue: number | null;
  total_fuel_cost: number | null;
  total_maintenance_cost: number | null;
}

interface VehicleDetail {
  id: string;
  vehicle_id: string;
  category: string | null;
  fuel_type: string | null;
  year: number | null;
  colour: string | null;
  photo_url: string | null;
  insurance_expiry: string | null;
  inspection_expiry: string | null;
  initial_odometer: number | null;
  acquisition_date: string | null;
}

export async function GET(request: Request) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  const role = String(auth.user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'manager') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  const url = new URL(request.url);
  const search = (url.searchParams.get('search') || '').trim().toLowerCase();
  const statusFilter = url.searchParams.get('status') || 'all';
  const sortBy = url.searchParams.get('sort') || 'registration';
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '12', 10)));

  // 1. Summary view (per vehicle aggregates)
  const { data: summaryRows, error: sumErr } = await supabaseAdmin
    .from('v_vehicle_summary')
    .select('*');
  if (sumErr) return NextResponse.json({ error: sumErr.message }, { status: 500 });

  // 2. Full vehicle rows for detail columns
  const { data: detailRows, error: detErr } = await supabaseAdmin
    .from('vehicles')
    .select(`
      id, vehicle_id, registration_number, make, model, year,
      category, fuel_type, colour, current_odometer, initial_odometer,
      photo_url, status, condition, insurance_expiry, inspection_expiry, acquisition_date
    `)
    .is('deleted_at', null);
  if (detErr) return NextResponse.json({ error: detErr.message }, { status: 500 });

  const detailById = new Map<string, VehicleDetail & { registration_number: string; make: string; model: string; current_odometer: number; status: string; condition: string }>();
  (detailRows ?? []).forEach((v) => {
    detailById.set(v.id, {
      ...(v as VehicleDetail),
      registration_number: v.registration_number,
      make: v.make,
      model: v.model,
      current_odometer: Number(v.current_odometer ?? 0),
      status: v.status,
      condition: v.condition,
    });
  });

  // 3. Active assignments (to know current driver)
  const { data: assignments } = await supabaseAdmin
    .from('vehicle_assignments')
    .select('vehicle_id, driver_id')
    .eq('status', 'active');
  const driverByVehicle = new Map<string, string>();
  (assignments ?? []).forEach((a) => driverByVehicle.set(a.vehicle_id, a.driver_id));

  // 4. Lookup driver names
  const driverIds = Array.from(new Set(driverByVehicle.values()));
  const driverNames = new Map<string, string>();
  if (driverIds.length > 0) {
    const { data: drivers } = await supabaseAdmin
      .from('drivers')
      .select('id, full_name')
      .in('id', driverIds);
    (drivers ?? []).forEach((d) => driverNames.set(d.id, d.full_name));
  }

  // 5. Merge summary + detail
  const merged = ((summaryRows ?? []) as VehicleSummaryRow[])
    .map((row) => {
      const detail = Array.from(detailById.values()).find(
        (d) => d.registration_number === row.registration_number
      );
      if (!detail) return null;
      const driverId = driverByVehicle.get(detail.id);
      return {
        id: detail.id,
        vehicleId: detail.vehicle_id,
        registrationNumber: detail.registration_number,
        make: detail.make,
        model: detail.model,
        year: detail.year,
        category: detail.category || 'sedan',
        fuelType: detail.fuel_type || 'petrol',
        colour: detail.colour,
        photoUrl: detail.photo_url,
        currentOdometer: detail.current_odometer,
        status: detail.status,
        condition: detail.condition,
        insuranceExpiry: detail.insurance_expiry,
        inspectionExpiry: detail.inspection_expiry,
        acquisitionDate: detail.acquisition_date,
        assignedDriver: driverId ? (driverNames.get(driverId) || null) : null,
        totalTrips: Number(row.total_trips ?? 0),
        totalDistanceKm: Number(row.total_distance_km ?? 0),
        totalRevenue: Number(row.total_revenue ?? 0),
        totalFuelCost: Number(row.total_fuel_cost ?? 0),
        totalMaintenanceCost: Number(row.total_maintenance_cost ?? 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  // 6. Filter + sort
  const filtered = merged.filter((v) => {
    const matchesSearch =
      !search ||
      v.registrationNumber.toLowerCase().includes(search) ||
      v.vehicleId.toLowerCase().includes(search) ||
      v.make.toLowerCase().includes(search) ||
      v.model.toLowerCase().includes(search) ||
      (v.assignedDriver || '').toLowerCase().includes(search);
    const matchesStatus = statusFilter === 'all' || v.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === 'mileage') return b.currentOdometer - a.currentOdometer;
    if (sortBy === 'year') return (b.year || 0) - (a.year || 0);
    if (sortBy === 'status') return a.status.localeCompare(b.status);
    return a.registrationNumber.localeCompare(b.registrationNumber);
  });

  const total = sorted.length;
  const paginated = sorted.slice((page - 1) * limit, page * limit);

  // 7. Summary KPIs
  const summary = {
    totalVehicles: merged.length,
    availableVehicles: merged.filter((v) => v.status === 'available').length,
    assignedVehicles: merged.filter((v) => v.status === 'assigned').length,
    onTripVehicles: merged.filter((v) => v.status === 'on_trip').length,
    maintenanceVehicles: merged.filter((v) => v.status === 'maintenance').length,
    inactiveVehicles: merged.filter((v) => v.status === 'out_of_service' || v.status === 'retired').length,
    expiringDocs: merged.filter((v) => {
      if (!v.insuranceExpiry) return false;
      const days = Math.ceil((new Date(v.insuranceExpiry).getTime() - Date.now()) / 86400000);
      return days >= 0 && days <= 30;
    }).length,
  };

  return NextResponse.json({
    vehicles: paginated,
    summary,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}

export async function POST(request: Request) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  const role = String(auth.user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'manager') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  const body = await request.json();
  const required = ['registration_number', 'make', 'model'];
  for (const f of required) {
    if (!body[f] || String(body[f]).trim() === '') {
      return NextResponse.json({ error: `${f} is required` }, { status: 400 });
    }
  }

  // Normalize registration number (uppercase, trim)
  const reg = String(body.registration_number).trim().toUpperCase().replace(/\s+/g, ' ');

  // Check duplicate
  const { data: existing } = await supabaseAdmin
    .from('vehicles')
    .select('id')
    .eq('registration_number', reg)
    .is('deleted_at', null)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: 'Registration number already exists' }, { status: 409 });
  }

  // Insert
  const { data: created, error: insertErr } = await supabaseAdmin
    .from('vehicles')
    .insert({
      registration_number: reg,
      make: body.make,
      model: body.model,
      year: body.year ?? null,
      category: body.category || 'sedan',
      fuel_type: body.fuel_type || 'petrol',
      colour: body.colour ?? null,
      engine_capacity_cc: body.engine_capacity_cc ?? null,
      current_odometer: body.current_odometer ?? 0,
      initial_odometer: body.initial_odometer ?? body.current_odometer ?? 0,
      acquisition_date: body.acquisition_date ?? null,
      ownership_type: body.ownership_type || 'company',
      insurance_provider: body.insurance_provider ?? null,
      insurance_policy_number: body.insurance_policy_number ?? null,
      insurance_expiry: body.insurance_expiry ?? null,
      inspection_expiry: body.inspection_expiry ?? null,
      condition: body.condition || 'good',
      status: body.status || 'available',
      photo_url: body.photo_url ?? null,
      notes: body.notes ?? null,
      created_by: auth.user.uid,
    })
    .select()
    .single();

  if (insertErr) {
    console.error('[admin/vehicles POST] error:', insertErr);
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  // Log initial odometer reading
  if (created && (created.current_odometer ?? 0) > 0) {
    await supabaseAdmin.from('odometer_readings').insert({
      vehicle_id: created.id,
      reading: created.current_odometer,
      recorded_by: auth.user.uid,
      source: 'manual',
      notes: 'Initial reading on registration',
    });
  }

  return NextResponse.json({ vehicle: created }, { status: 201 });
}