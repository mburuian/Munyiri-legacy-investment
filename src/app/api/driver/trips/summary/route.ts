// src/app/api/driver/trips/summary/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const driverId = result.driver.driverId;

  const today = new Date().toISOString().split('T')[0];
  const monthStart = new Date();
  monthStart.setDate(1);
  const monthStartStr = monthStart.toISOString().split('T')[0];

  // 1. Trips today
  const { data: tripsToday } = await supabaseAdmin
    .from('trips')
    .select('id, distance_km')
    .eq('driver_id', driverId)
    .eq('trip_date', today)
    .eq('status', 'completed')
    .is('deleted_at', null);

  // 2. Trips this month
  const { data: tripsMonth } = await supabaseAdmin
    .from('trips')
    .select('id, distance_km')
    .eq('driver_id', driverId)
    .gte('trip_date', monthStartStr)
    .eq('status', 'completed')
    .is('deleted_at', null);

  // 3. Earnings this month
  const { data: earningsMonth } = await supabaseAdmin
    .from('driver_earnings')
    .select('net_amount, status, created_at')
    .eq('driver_id', driverId)
    .gte('created_at', monthStartStr + 'T00:00:00');

  // 4. Pending trips (for future lifecycle upgrade)
  const { data: pendingTrips } = await supabaseAdmin
    .from('trips')
    .select('id')
    .eq('driver_id', driverId)
    .eq('status', 'pending')
    .is('deleted_at', null);

  // 5. Active work session
  const { data: activeSession } = await supabaseAdmin
    .from('driver_work_sessions')
    .select('id, start_time, starting_odometer, trip_count')
    .eq('driver_id', driverId)
    .eq('status', 'open')
    .maybeSingle();

  // 6. Earning config
  const { data: driverConfig } = await supabaseAdmin
    .from('drivers')
    .select('earning_method, per_trip_rate, per_km_rate')
    .eq('id', driverId)
    .maybeSingle();

  const tripsTodayCount = tripsToday?.length ?? 0;
  const tripsMonthCount = tripsMonth?.length ?? 0;
  const distanceToday = (tripsToday ?? []).reduce((s, t) => s + Number(t.distance_km ?? 0), 0);
  const distanceMonth = (tripsMonth ?? []).reduce((s, t) => s + Number(t.distance_km ?? 0), 0);

  const earningsMonthTotal = (earningsMonth ?? [])
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((s, e) => s + Number(e.net_amount ?? 0), 0);

  return NextResponse.json({
    today: { tripCount: tripsTodayCount, distanceKm: distanceToday },
    month: { tripCount: tripsMonthCount, distanceKm: distanceMonth, earningsTotal: earningsMonthTotal },
    pendingApprovalCount: pendingTrips?.length ?? 0,
    activeSession,
    earningConfig: driverConfig,
  });
}