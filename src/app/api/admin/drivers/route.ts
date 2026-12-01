// src/app/api/admin/drivers/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface DriverSummaryRow {
  driver_id: string;
  full_name: string;
  license_number: string;
  employment_status: string;
  total_trips: number | null;
  total_distance_km: number | null;
  total_revenue: number | null;
  approved_earnings: number | null;
  paid_earnings: number | null;
  total_paid_out: number | null;
  total_fuel_cost: number | null;
  total_other_expenses: number | null;
}

interface DriverDetail {
  id: string;
  user_id: string;
  phone: string | null;
  email: string | null;
  national_id: string | null;
  photo_url: string | null;
  license_expiry_date: string | null;
  employment_date: string | null;
  assigned_vehicle_id: string | null;
}

interface VehicleLookup {
  id: string;
  registration_number: string;
  make: string;
  model: string;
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
  const sortBy = url.searchParams.get('sort') || 'name';
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '12', 10)));

  // 1. Driver summary view
  const { data: summaryRows, error: summaryErr } = await supabaseAdmin
    .from('v_driver_summary')
    .select('*');

  if (summaryErr) {
    console.error('[admin/drivers] summary error:', summaryErr);
    return NextResponse.json({ error: summaryErr.message }, { status: 500 });
  }

  // 2. Full driver rows for detail columns
  const { data: driverRows, error: driverErr } = await supabaseAdmin
    .from('drivers')
    .select('id, user_id, phone, email, national_id, photo_url, license_expiry_date, employment_date, assigned_vehicle_id')
    .is('deleted_at', null);

  if (driverErr) {
    console.error('[admin/drivers] drivers error:', driverErr);
    return NextResponse.json({ error: driverErr.message }, { status: 500 });
  }

  const driversById = new Map<string, DriverDetail>();
  (driverRows ?? []).forEach((d) => driversById.set(d.id, d as DriverDetail));

  // 3. Active vehicle assignments
  const { data: assignments } = await supabaseAdmin
    .from('vehicle_assignments')
    .select('driver_id, vehicle_id')
    .eq('status', 'active');

  const assignmentMap = new Map<string, string>();
  (assignments ?? []).forEach((a) => assignmentMap.set(a.driver_id, a.vehicle_id));

  // 4. Lookup vehicles
  const vehicleIds = Array.from(new Set(assignmentMap.values()));
  const vehiclesById = new Map<string, VehicleLookup>();
  if (vehicleIds.length > 0) {
    const { data: vehicles } = await supabaseAdmin
      .from('vehicles')
      .select('id, registration_number, make, model')
      .in('id', vehicleIds);
    (vehicles ?? []).forEach((v) => vehiclesById.set(v.id, v as VehicleLookup));
  }

  // 5. Merge and filter
  const merged = ((summaryRows ?? []) as DriverSummaryRow[]).map((row) => {
    const detail = driversById.get(row.driver_id);
    const vehicleId = assignmentMap.get(row.driver_id);
    const vehicle = vehicleId ? vehiclesById.get(vehicleId) : null;
    return {
      id: row.driver_id,
      userId: detail?.user_id || '',
      name: row.full_name,
      email: detail?.email || '',
      phone: detail?.phone || '',
      avatar: detail?.photo_url || null,
      nationalId: detail?.national_id || '',
      licenseNumber: row.license_number,
      licenseExpiry: detail?.license_expiry_date || null,
      employmentDate: detail?.employment_date || null,
      status: row.employment_status,
      tripsCompleted: Number(row.total_trips ?? 0),
      totalKm: Number(row.total_distance_km ?? 0),
      totalRevenue: Number(row.total_revenue ?? 0),
      approvedEarnings: Number(row.approved_earnings ?? 0),
      paidOut: Number(row.total_paid_out ?? 0),
      outstanding: Number(row.approved_earnings ?? 0) - Number(row.total_paid_out ?? 0),
      assignedVehicle: vehicle
        ? {
            id: vehicle.id,
            plateNumber: vehicle.registration_number,
            model: `${vehicle.make} ${vehicle.model}`,
          }
        : null,
    };
  });

  const filtered = merged.filter((d) => {
    const matchesSearch =
      !search ||
      d.name.toLowerCase().includes(search) ||
      d.email.toLowerCase().includes(search) ||
      d.phone.includes(search) ||
      d.licenseNumber.toLowerCase().includes(search);
    const matchesStatus = statusFilter === 'all' || d.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === 'trips') return b.tripsCompleted - a.tripsCompleted;
    if (sortBy === 'revenue') return b.totalRevenue - a.totalRevenue;
    if (sortBy === 'mileage') return b.totalKm - a.totalKm;
    if (sortBy === 'status') return a.status.localeCompare(b.status);
    return a.name.localeCompare(b.name);
  });

  const total = sorted.length;
  const paginated = sorted.slice((page - 1) * limit, page * limit);

  // Summary counts
  const summary = {
    totalDrivers: merged.length,
    activeDrivers: merged.filter((d) => d.status === 'active').length,
    inactiveDrivers: merged.filter((d) => d.status === 'inactive').length,
    suspendedDrivers: merged.filter((d) => d.status === 'suspended').length,
    onLeaveDrivers: merged.filter((d) => d.status === 'on_leave').length,
    terminatedDrivers: merged.filter((d) => d.status === 'terminated').length,
    assignedDrivers: merged.filter((d) => d.assignedVehicle !== null).length,
    unassignedDrivers: merged.filter((d) => d.assignedVehicle === null).length,
    driversWithExpiringLicense: merged.filter((d) => {
      if (!d.licenseExpiry) return false;
      const days = Math.ceil((new Date(d.licenseExpiry).getTime() - Date.now()) / 86400000);
      return days >= 0 && days <= 30;
    }).length,
    driversWithOutstanding: merged.filter((d) => d.outstanding > 0).length,
  };

  return NextResponse.json({
    drivers: paginated,
    summary,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
}