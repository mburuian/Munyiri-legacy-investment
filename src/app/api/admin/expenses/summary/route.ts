// src/app/api/admin/expenses/summary/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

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
  const from = url.searchParams.get('from') || defaultFrom();
  const to = url.searchParams.get('to') || todayISO();

  // All expenses in range
  const { data: expenses } = await supabaseAdmin
    .from('expenses')
    .select('id, amount, expense_date, status, payment_status, source, category_id, vehicle_id, driver_id, expense_categories(name)')
    .gte('expense_date', from)
    .lte('expense_date', to)
    .is('deleted_at', null);

  const arr = expenses ?? [];

  // Approved = status approved OR paid
  const approved = arr
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);

  const paid = arr
    .filter((e) => e.payment_status === 'paid' || e.status === 'paid')
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);

  const unpaid = Math.max(0, approved - paid);

  const pending = arr
    .filter((e) => e.status === 'pending' || e.status === 'recorded')
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);

  const rejected = arr
    .filter((e) => e.status === 'rejected')
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);

  // By category
  const byCategory: Record<string, number> = {};
  arr.filter((e) => e.status === 'approved' || e.status === 'paid').forEach((e) => {
    const cat = Array.isArray(e.expense_categories) ? e.expense_categories[0] : e.expense_categories;
    const name = cat?.name || 'other';
    byCategory[name] = (byCategory[name] ?? 0) + Number(e.amount ?? 0);
  });

  // By source
  const bySource = {
    driver: arr
      .filter((e) => e.source === 'driver' && (e.status === 'approved' || e.status === 'paid'))
      .reduce((s, e) => s + Number(e.amount ?? 0), 0),
    admin: arr
      .filter((e) => e.source === 'admin' && (e.status === 'approved' || e.status === 'paid'))
      .reduce((s, e) => s + Number(e.amount ?? 0), 0),
  };

  // Vehicle operating expenses
  const vehicleExpenses = arr
    .filter((e) => e.vehicle_id && (e.status === 'approved' || e.status === 'paid'))
    .reduce((s, e) => s + Number(e.amount ?? 0), 0);

  // Pending count for badge
  const pendingCount = arr.filter((e) => e.status === 'pending' || e.status === 'recorded').length;

  return NextResponse.json({
    range: { from, to },
    summary: {
      totalApproved: approved,
      paid,
      unpaid,
      pending,
      rejected,
      pendingCount,
      vehicleExpenses,
    },
    byCategory,
    bySource,
  });
}

function todayISO() { return new Date().toISOString().split('T')[0]; }
function defaultFrom() {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().split('T')[0];
}