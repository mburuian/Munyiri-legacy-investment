// src/app/api/driver/vehicle/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface MaintenanceRow {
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
  created_at: string;
}

export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const driverId = result.driver.driverId;

  // 1. Active assignment
  const { data: assignment } = await supabaseAdmin
    .from('vehicle_assignments')
    .select('id, vehicle_id, start_date, assigned_by, notes, status')
    .eq('driver_id', driverId)
    .eq('status', 'active')
    .maybeSingle();

  if (!assignment) {
    return NextResponse.json({
      driver: result.driver,
      assignment: null,
      vehicle: null,
      message: 'No vehicle currently assigned',
    });
  }

  // 2. Vehicle
  const { data: vehicle } = await supabaseAdmin
    .from('vehicles')
    .select('*')
    .eq('id', assignment.vehicle_id)
    .is('deleted_at', null)
    .maybeSingle();

  if (!vehicle) {
    return NextResponse.json({
      driver: result.driver,
      assignment: null,
      vehicle: null,
      message: 'Assigned vehicle not found',
    });
  }

  // 3. Last 10 odometer readings
  const { data: odometerHistory } = await supabaseAdmin
    .from('odometer_readings')
    .select('id, reading, recorded_at, source, notes')
    .eq('vehicle_id', vehicle.id)
    .order('recorded_at', { ascending: false })
    .limit(10);

  // 4. Service history (last 10 completed + any in-progress)
  const { data: maintenance } = await supabaseAdmin
    .from('maintenance_records')
    .select('id, category, description, service_date, odometer_at_service, cost, status, provider_name, next_service_date, next_service_mileage, created_at')
    .eq('vehicle_id', vehicle.id)
    .is('deleted_at', null)
    .order('service_date', { ascending: false })
    .limit(10);

  const maintenanceRows = (maintenance ?? []) as MaintenanceRow[];

  // 5. Latest completed maintenance for next-service calculation
  const lastCompleted = maintenanceRows.find((m) => m.status === 'completed') ?? null;

  // 6. Vehicle documents
  const { data: documents } = await supabaseAdmin
    .from('vehicle_documents')
    .select('id, document_type, document_number, file_path, file_name, issue_date, expires_at, uploaded_at')
    .eq('vehicle_id', vehicle.id)
    .order('uploaded_at', { ascending: false });

  // 7. Fuel records for this vehicle (last 5)
  const { data: fuelRecords } = await supabaseAdmin
    .from('fuel_records')
    .select('id, purchase_date, litres, price_per_litre, total_cost, odometer, fuel_station')
    .eq('vehicle_id', vehicle.id)
    .order('purchase_date', { ascending: false })
    .limit(5);

  // 8. Recent inspections (last 5)
  const { data: inspections } = await supabaseAdmin
    .from('vehicle_inspections')
    .select('id, inspection_date, has_critical_issue, notes, created_at')
    .eq('vehicle_id', vehicle.id)
    .order('inspection_date', { ascending: false })
    .limit(5);

  // 9. Recent issue reports (last 10)
  const { data: issues } = await supabaseAdmin
    .from('vehicle_issue_reports')
    .select('id, category, description, severity, status, reported_at, admin_response, resolved_at')
    .eq('vehicle_id', vehicle.id)
    .eq('driver_id', driverId)
    .order('reported_at', { ascending: false })
    .limit(10);

  // 10. Compute next-service info
  const intervalKm = vehicle.service_interval_km ?? 5000;
  const currentOdo = Number(vehicle.current_odometer ?? 0);
  const lastServiceOdo = vehicle.last_service_odometer ?? lastCompleted?.odometer_at_service ?? null;
  const lastServiceDate = vehicle.last_service_date ?? lastCompleted?.service_date ?? null;

  const nextServiceMileage =
    lastServiceOdo != null ? Number(lastServiceOdo) + intervalKm : null;
  const kmRemaining =
    nextServiceMileage != null ? nextServiceMileage - currentOdo : null;
  const nextServiceDate = lastCompleted?.next_service_date ?? null;
  const daysRemaining = nextServiceDate
    ? Math.ceil((new Date(nextServiceDate).getTime() - Date.now()) / 86400000)
    : null;

  let serviceStatus: 'ok' | 'approaching' | 'due_soon' | 'overdue' | 'not_configured' = 'not_configured';
  if (nextServiceMileage != null || nextServiceDate != null) {
    if ((kmRemaining != null && kmRemaining <= 0) || (daysRemaining != null && daysRemaining <= 0)) {
      serviceStatus = 'overdue';
    } else if (
      (kmRemaining != null && kmRemaining < 200) ||
      (daysRemaining != null && daysRemaining < 7)
    ) {
      serviceStatus = 'due_soon';
    } else if (
      (kmRemaining != null && kmRemaining < 500) ||
      (daysRemaining != null && daysRemaining < 14)
    ) {
      serviceStatus = 'approaching';
    } else {
      serviceStatus = 'ok';
    }
  }

  return NextResponse.json({
    driver: result.driver,
    assignment,
    vehicle,
    odometerHistory: odometerHistory ?? [],
    maintenance: maintenanceRows,
    documents: documents ?? [],
    fuelRecords: fuelRecords ?? [],
    inspections: inspections ?? [],
    issues: issues ?? [],
    service: {
      intervalKm,
      lastServiceOdo,
      lastServiceDate,
      currentOdo,
      nextServiceMileage,
      kmRemaining,
      nextServiceDate,
      daysRemaining,
      status: serviceStatus,
    },
  });
}