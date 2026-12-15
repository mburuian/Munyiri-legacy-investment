// src/app/api/admin/reports/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

type RangeKey = 'today' | 'week' | 'month' | 'last_month' | 'quarter' | 'year' | 'custom';

function getRange(key: RangeKey, from?: string | null, to?: string | null): { from: string; to: string } {
  const today = new Date();
  const toISO = (d: Date) => d.toISOString().split('T')[0];

  if (key === 'custom' && from && to) {
    return { from, to };
  }

  const start = new Date(today);
  if (key === 'today') return { from: toISO(today), to: toISO(today) };
  if (key === 'week') { start.setDate(today.getDate() - 7); return { from: toISO(start), to: toISO(today) }; }
  if (key === 'month') { start.setDate(1); return { from: toISO(start), to: toISO(today) }; }
  if (key === 'last_month') {
    const lm = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const lme = new Date(today.getFullYear(), today.getMonth(), 0);
    return { from: toISO(lm), to: toISO(lme) };
  }
  if (key === 'quarter') {
    const qStart = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1);
    return { from: toISO(qStart), to: toISO(today) };
  }
  start.setMonth(0); start.setDate(1);
  return { from: toISO(start), to: toISO(today) };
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
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const url = new URL(request.url);
  const rangeKey = (url.searchParams.get('range') || 'month') as RangeKey;
  const customFrom = url.searchParams.get('from');
  const customTo = url.searchParams.get('to');
  const { from, to } = getRange(rangeKey, customFrom, customTo);

  const [
    revenueRes,
    expensesRes,
    earningsRes,
    paymentsRes,
    tripsRes,
    vehiclesRes,
    monthlyRes,
    vehicleProfitRes,
  ] = await Promise.all([
    supabaseAdmin
      .from('revenue_records')
      .select('id, amount, revenue_date, source, payment_status, vehicle_id, driver_id, description')
      .gte('revenue_date', from)
      .lte('revenue_date', to)
      .is('deleted_at', null),
    supabaseAdmin
      .from('expenses')
      .select('id, amount, expense_date, status, source, category_id, vehicle_id, driver_id, description, expense_categories(name)')
      .gte('expense_date', from)
      .lte('expense_date', to)
      .is('deleted_at', null),
    supabaseAdmin
      .from('driver_earnings')
      .select('id, net_amount, status, created_at, driver_id')
      .gte('created_at', from + 'T00:00:00')
      .lte('created_at', to + 'T23:59:59'),
    supabaseAdmin
      .from('driver_payments')
      .select('id, amount, payment_date, status, payment_method')
      .gte('payment_date', from)
      .lte('payment_date', to)
      .eq('status', 'confirmed'),
    supabaseAdmin
      .from('trips')
      .select('id, trip_date, distance_km, status, vehicle_id, driver_id')
      .gte('trip_date', from)
      .lte('trip_date', to)
      .is('deleted_at', null),
    supabaseAdmin
      .from('vehicles')
      .select('id, vehicle_id, registration_number, make, model, status')
      .is('deleted_at', null),
    supabaseAdmin.from('v_monthly_financials').select('*').order('month', { ascending: true }),
    supabaseAdmin.from('v_vehicle_profitability').select('*'),
  ]);

  const revenue = revenueRes.data ?? [];
  const expenses = expensesRes.data ?? [];
  const earnings = earningsRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const trips = tripsRes.data ?? [];
  const vehicles = vehiclesRes.data ?? [];
  const monthly = monthlyRes.data ?? [];
  const vehicleProfitability = vehicleProfitRes.data ?? [];

  const confirmedRevenue = revenue
    .filter((r) => r.payment_status === 'confirmed')
    .reduce((s, r) => s + Number(r.amount ?? 0), 0);

  const pendingRevenue = revenue
    .filter((r) => r.payment_status === 'pending')
    .reduce((s, r) => s + Number(r.amount ?? 0), 0);

  const approvedExpenses = expenses
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);

  const pendingExpenses = expenses
    .filter((e) => e.status === 'pending' || e.status === 'recorded')
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);

  const approvedEarnings = earnings
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((s, e) => s + Number(e.net_amount ?? 0), 0);

  const paidToDrivers = payments
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);

  const grossProfit = confirmedRevenue - approvedExpenses;
  const operatingProfit = grossProfit - approvedEarnings;
  const netProfit = operatingProfit;

  const grossMargin = confirmedRevenue > 0 ? (grossProfit / confirmedRevenue) * 100 : 0;
  const operatingMargin = confirmedRevenue > 0 ? (operatingProfit / confirmedRevenue) * 100 : 0;
  const netMargin = confirmedRevenue > 0 ? (netProfit / confirmedRevenue) * 100 : 0;

  const revenueBySource: Record<string, number> = {};
  revenue.filter((r) => r.payment_status === 'confirmed').forEach((r) => {
    const src = r.source || 'other';
    revenueBySource[src] = (revenueBySource[src] ?? 0) + Number(r.amount ?? 0);
  });

  const expensesByCategory: Record<string, number> = {};
  expenses
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .forEach((e) => {
      const cat = Array.isArray(e.expense_categories) ? e.expense_categories[0] : e.expense_categories;
      const name = cat?.name || 'other';
      expensesByCategory[name] = (expensesByCategory[name] ?? 0) + Number(e.amount ?? 0);
    });

  const expensesBySource: Record<string, number> = {};
  expenses
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .forEach((e) => {
      const src = e.source || 'driver';
      expensesBySource[src] = (expensesBySource[src] ?? 0) + Number(e.amount ?? 0);
    });

  const completedTrips = trips.filter((t) => t.status === 'completed');
  const totalDistance = completedTrips.reduce((s, t) => s + Number(t.distance_km ?? 0), 0);
  const tripsCount = completedTrips.length;
  const avgDistancePerTrip = tripsCount > 0 ? totalDistance / tripsCount : 0;

  const revenuePerKm = totalDistance > 0 ? confirmedRevenue / totalDistance : 0;
  const expensePerKm = totalDistance > 0 ? approvedExpenses / totalDistance : 0;

  const topVehicles = [...vehicleProfitability]
    .sort((a, b) => Number(b.net_profit) - Number(a.net_profit))
    .slice(0, 10);

  const driverRevenue: Record<string, number> = {};
  revenue.filter((r) => r.payment_status === 'confirmed').forEach((r) => {
    if (r.driver_id) driverRevenue[r.driver_id] = (driverRevenue[r.driver_id] ?? 0) + Number(r.amount ?? 0);
  });

  const driverEarnings: Record<string, number> = {};
  earnings.filter((e) => e.status === 'approved' || e.status === 'paid').forEach((e) => {
    if (e.driver_id) driverEarnings[e.driver_id] = (driverEarnings[e.driver_id] ?? 0) + Number(e.net_amount ?? 0);
  });

  const topDriverIds = Object.keys(driverRevenue)
    .map((id) => ({
      driver_id: id,
      revenue: driverRevenue[id] ?? 0,
      earnings: driverEarnings[id] ?? 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  // ✅ FIX: const instead of let (never reassigned)
  const driverNames = new Map<string, { name: string; code: string }>();
  if (topDriverIds.length > 0) {
    const { data: driversData } = await supabaseAdmin
      .from('drivers')
      .select('id, driver_id, full_name')
      .in('id', topDriverIds.map((d) => d.driver_id));
    (driversData ?? []).forEach((d) => {
      driverNames.set(d.id, { name: d.full_name, code: d.driver_id });
    });
  }

  const topDrivers = topDriverIds.map((d) => ({
    driver_id: d.driver_id,
    name: driverNames.get(d.driver_id)?.name ?? '—',
    code: driverNames.get(d.driver_id)?.code ?? '—',
    revenue: d.revenue,
    earnings: d.earnings,
    net: d.revenue - d.earnings,
  }));

  return NextResponse.json({
    range: { from, to, key: rangeKey },

    pl: {
      revenue: confirmedRevenue,
      pendingRevenue,
      expenses: approvedExpenses,
      pendingExpenses,
      driverEarnings: approvedEarnings,
      driverPayments: paidToDrivers,
      grossProfit,
      operatingProfit,
      netProfit,
      grossMargin,
      operatingMargin,
      netMargin,
    },

    revenueBySource,
    expensesByCategory,
    expensesBySource,

    metrics: {
      tripsCount,
      totalDistance,
      avgDistancePerTrip,
      revenuePerKm,
      expensePerKm,
    },

    monthly,
    topVehicles,
    topDrivers,
    vehicleCount: vehicles.length,
  });
}