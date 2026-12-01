// src/app/api/admin/income/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface RevenueRow {
  id: string;
  revenue_date: string;
  amount: number | null;
  source: string | null;
  payment_status: string | null;
  vehicles: { registration_number: string } | { registration_number: string }[] | null;
  drivers: { full_name: string } | { full_name: string }[] | null;
}

export async function GET(request: Request) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ items: [] });
  }

  const { data, error } = await supabaseAdmin
    .from('revenue_records')
    .select(
      'id, revenue_date, amount, source, payment_status, vehicles(registration_number), drivers(full_name)'
    )
    .is('deleted_at', null)
    .order('revenue_date', { ascending: false })
    .limit(5);

  if (error) {
    console.error('[admin/income] error:', error);
    return NextResponse.json({ items: [] });
  }

  const rows = (data ?? []) as unknown as RevenueRow[];

  const items = rows.map((r) => {
    const vehicle = Array.isArray(r.vehicles) ? r.vehicles[0] : r.vehicles;
    const driver = Array.isArray(r.drivers) ? r.drivers[0] : r.drivers;
    return {
      id: r.id,
      vehicle_reg: vehicle?.registration_number ?? '—',
      driver_name: driver?.full_name ?? '—',
      type: r.source ?? 'fare',
      amount: Number(r.amount ?? 0),
      date: r.revenue_date,
    };
  });

  return NextResponse.json({ items });
}