// src/app/api/driver/dashboard/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface EarningRow {
  net_amount: number | null;
  status: string | null;
  created_at: string | null;
}

export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const driverId = result.driver.driverId;
  const today = new Date().toISOString().split('T')[0];

  // 1. Active work session
  const { data: activeSession } = await supabaseAdmin
    .from('driver_work_sessions')
    .select('id, session_date, start_time, vehicle_id, starting_odometer, status')
    .eq('driver_id', driverId)
    .eq('status', 'open')
    .maybeSingle();

  // 2. Assigned vehicle (via active assignment)
  const { data: assignment } = await supabaseAdmin
    .from('vehicle_assignments')
    .select('vehicle_id')
    .eq('driver_id', driverId)
    .eq('status', 'active')
    .maybeSingle();

  let vehicle = null;
  if (assignment) {
    const { data: v } = await supabaseAdmin
      .from('vehicles')
      .select('id, registration_number, make, model, year, current_odometer, status, insurance_expiry, inspection_expiry, photo_url')
      .eq('id', assignment.vehicle_id)
      .maybeSingle();
    vehicle = v;
  }

  // 3. Today's trips
  const { data: todayTrips } = await supabaseAdmin
    .from('trips')
    .select('id, trip_date, departure_location, destination, distance_km, start_odometer, end_odometer, status, created_at')
    .eq('driver_id', driverId)
    .eq('trip_date', today)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });

  // 4. Recent 10 trips
  const { data: recentTrips } = await supabaseAdmin
    .from('trips')
    .select('id, trip_date, departure_location, destination, distance_km, status, created_at')
    .eq('driver_id', driverId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(10);

  // 5. Recent 10 expenses
  const { data: recentExpenses } = await supabaseAdmin
    .from('expenses')
    .select('id, amount, description, expense_date, status, expense_categories(name)')
    .eq('driver_id', driverId)
    .is('deleted_at', null)
    .order('expense_date', { ascending: false })
    .limit(10);

  // 6. Earnings aggregates
  const { data: earnings } = await supabaseAdmin
    .from('driver_earnings')
    .select('net_amount, status, created_at')
    .eq('driver_id', driverId);

  const sum = (rows: EarningRow[] | null | undefined, status?: string) =>
    (rows ?? [])
      .filter((r) => !status || r.status === status)
      .reduce((s, r) => s + Number(r.net_amount ?? 0), 0);

  const earningsRows = (earnings ?? []) as EarningRow[];
  const totalEarnings = sum(earningsRows);
  const approvedEarnings = sum(earningsRows, 'approved');
  const paidEarnings = sum(earningsRows, 'paid');

  // 7. Today's revenue
  const todayTripIds = (todayTrips ?? []).map((t) => t.id);
  let todayRevenue = 0;
  if (todayTripIds.length > 0) {
    const { data: revenue } = await supabaseAdmin
      .from('revenue_records')
      .select('amount')
      .in('trip_id', todayTripIds)
      .eq('payment_status', 'confirmed')
      .is('deleted_at', null);
    todayRevenue = (revenue ?? []).reduce((s, r) => s + Number(r.amount ?? 0), 0);
  }

  // 8. Today's distance and expenses
  const todayKm = (todayTrips ?? []).reduce((s, t) => s + Number(t.distance_km ?? 0), 0);
  const todayExpenses = (recentExpenses ?? [])
    .filter((e) => e.expense_date === today)
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);

  return NextResponse.json({
    driver: result.driver,
    activeSession,
    vehicle,
    today: {
      trips: todayTrips ?? [],
      tripCount: todayTrips?.length ?? 0,
      distanceKm: todayKm,
      revenue: todayRevenue,
      expenses: todayExpenses,
    },
    earnings: {
      total: totalEarnings,
      approved: approvedEarnings,
      paid: paidEarnings,
      outstanding: approvedEarnings - paidEarnings,
    },
    recentTrips: recentTrips ?? [],
    recentExpenses: recentExpenses ?? [],
  });
}