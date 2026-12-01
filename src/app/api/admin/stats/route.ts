// src/app/api/admin/stats/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  if (auth.user.role !== 'ADMIN' && auth.user.role !== 'admin' && auth.user.role !== 'manager') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  // KPI snapshot (single row view)
  const { data: kpi, error: kpiErr } = await supabaseAdmin
    .from('v_business_kpis')
    .select('*')
    .single();

  if (kpiErr) {
    console.error('[admin/stats] kpi error:', kpiErr);
  }

  // 30-day finance series
  const { data: finance } = await supabaseAdmin
    .from('v_daily_finance')
    .select('*')
    .order('day', { ascending: true });

  const stats = {
    incomeToday:   Number(kpi?.revenue_today   ?? 0),
    incomeWeek:    0,
    incomeMonth:   0,
    expensesToday: Number(kpi?.expenses_today  ?? 0),
    expensesWeek:  0,
    expensesMonth: 0,
    netProfit:     0,
    activeVehicles:       Number(kpi?.available_vehicles      ?? 0),
    maintenanceVehicles:  Number(kpi?.vehicles_in_maintenance ?? 0),
    totalVehicles:        Number(kpi?.total_vehicles          ?? 0),
    activeDrivers:        Number(kpi?.active_drivers          ?? 0),
    totalDrivers:         Number(kpi?.active_drivers          ?? 0),
    pendingAlerts: 0,
    tripsToday:    Number(kpi?.trips_today ?? 0),
    kmToday:       Number(kpi?.km_today    ?? 0),
  };

  return NextResponse.json({ stats, finance: finance ?? [] });
}