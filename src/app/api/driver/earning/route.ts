// src/app/api/driver/earnings/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const driverId = result.driver.driverId;
  const url = new URL(request.url);
  const from = url.searchParams.get('from') || defaultFrom();
  const to = url.searchParams.get('to') || todayISO();

  // Earnings in range
  const { data: earnings } = await supabaseAdmin
    .from('driver_earnings')
    .select(`
      id, gross_amount, adjustments, deductions, net_amount,
      earning_method, status, approved_at, created_at, trip_id,
      trips(trip_reference, trip_date, departure_location, destination, distance_km, status)
    `)
    .eq('driver_id', driverId)
    .gte('created_at', from + 'T00:00:00')
    .lte('created_at', to + 'T23:59:59')
    .order('created_at', { ascending: false });

  // Payments in range
  const { data: payments } = await supabaseAdmin
    .from('driver_payments')
    .select('id, amount, payment_date, payment_method, reference, status, notes')
    .eq('driver_id', driverId)
    .gte('payment_date', from)
    .lte('payment_date', to)
    .order('payment_date', { ascending: false });

  // Lifetime totals for outstanding
  const { data: allEarnings } = await supabaseAdmin
    .from('driver_earnings')
    .select('net_amount, status')
    .eq('driver_id', driverId);

  const { data: allPayments } = await supabaseAdmin
    .from('driver_payments')
    .select('amount, status')
    .eq('driver_id', driverId);

  // Trips in range
  const { data: trips } = await supabaseAdmin
    .from('trips')
    .select('id, trip_date, distance_km, status, trip_reference, departure_location, destination')
    .eq('driver_id', driverId)
    .gte('trip_date', from)
    .lte('trip_date', to)
    .is('deleted_at', null)
    .order('trip_date', { ascending: false });

  const earningsArr = earnings ?? [];
  const paymentsArr = payments ?? [];
  const tripsArr = trips ?? [];

  const rangeEarningsTotal = earningsArr.reduce((s, e) => s + Number(e.net_amount ?? 0), 0);
  const rangeApproved = earningsArr
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((s, e) => s + Number(e.net_amount ?? 0), 0);
  const rangePaid = paymentsArr
    .filter((p) => p.status === 'confirmed')
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);

  const rangeTrips = tripsArr.filter((t) => t.status === 'completed');
  const rangeDistance = rangeTrips.reduce((s, t) => s + Number(t.distance_km ?? 0), 0);

  const lifetimeApproved = (allEarnings ?? [])
    .filter((e) => e.status === 'approved')
    .reduce((s, e) => s + Number(e.net_amount ?? 0), 0);
  const lifetimePaid = (allPayments ?? [])
    .filter((p) => p.status === 'confirmed')
    .reduce((s, p) => s + Number(p.amount ?? 0), 0);
  const outstanding = Math.max(0, lifetimeApproved - lifetimePaid);

  return NextResponse.json({
    driver: result.driver,
    range: { from, to },
    totals: {
      rangeEarnings: rangeEarningsTotal,
      rangeApproved,
      rangePaid,
      rangePending: rangeEarningsTotal - rangeApproved,
      rangeDistanceKm: rangeDistance,
      rangeTripsCompleted: rangeTrips.length,
      rangeEarningsPerKm: rangeDistance > 0 ? rangeEarningsTotal / rangeDistance : null,
      outstandingLifetime: outstanding,
    },
    earnings: earningsArr,
    payments: paymentsArr,
    trips: tripsArr,
  });
}

function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

function defaultFrom(): string {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().split('T')[0];
}