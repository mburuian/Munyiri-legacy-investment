// src/app/api/admin/expenses/transactions/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface ExpenseRow {
  id: string;
  expense_reference: string | null;
  expense_date: string;
  amount: number;
  description: string | null;
  status: string;
  payment_status: string;
  source: string;
  created_at: string;
  receipt_file_path: string | null;
  expense_categories: { name: string } | { name: string }[] | null;
  drivers: { id: string; driver_id: string; full_name: string } | { id: string; driver_id: string; full_name: string }[] | null;
  vehicles: { registration_number: string } | { registration_number: string }[] | null;
  trips: { trip_reference: string } | { trip_reference: string }[] | null;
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
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10)));
  const offset = (page - 1) * limit;
  const status = url.searchParams.get('status') || 'all';
  const source = url.searchParams.get('source') || 'all';
  const category = url.searchParams.get('category') || 'all';
  const search = (url.searchParams.get('search') || '').toLowerCase().trim();
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');

  let q = supabaseAdmin
    .from('expenses')
    .select(`
      id, expense_reference, expense_date, amount, description,
      status, payment_status, source, created_at, receipt_file_path,
      expense_categories(name),
      drivers(id, driver_id, full_name),
      vehicles(registration_number),
      trips(trip_reference)
    `, { count: 'exact' })
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status !== 'all') q = q.eq('status', status);
  if (source !== 'all') q = q.eq('source', source);
  if (category !== 'all') q = q.eq('category_id', category);
  if (from) q = q.gte('expense_date', from);
  if (to) q = q.lte('expense_date', to);

  const { data, count, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let items = (data ?? []) as unknown as ExpenseRow[];
  if (search) {
    items = items.filter((e) => {
      const driver = Array.isArray(e.drivers) ? e.drivers[0] : e.drivers;
      const vehicle = Array.isArray(e.vehicles) ? e.vehicles[0] : e.vehicles;
      return (
        e.expense_reference?.toLowerCase().includes(search) ||
        e.description?.toLowerCase().includes(search) ||
        driver?.full_name?.toLowerCase().includes(search) ||
        vehicle?.registration_number?.toLowerCase().includes(search)
      );
    });
  }

  return NextResponse.json({
    expenses: items,
    total: count ?? 0,
    page,
    limit,
  });
}