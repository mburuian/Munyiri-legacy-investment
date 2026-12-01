// src/app/api/driver/expenses/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../..//lib/supabase/server';

export const runtime = 'nodejs';

/* -------- GET: list own expenses -------- */
export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10)));
  const offset = (page - 1) * limit;
  const status = url.searchParams.get('status') || 'all';
  const category = url.searchParams.get('category') || 'all';
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');

  let q = supabaseAdmin
    .from('expenses')
    .select(`
      id, expense_reference, expense_date, amount, description,
      status, payment_status, receipt_file_path, vendor_name,
      receipt_number, transaction_reference, payment_method,
      category_id, vehicle_id, trip_id, created_at,
      expense_categories(name),
      vehicles(registration_number),
      trips(trip_reference)
    `, { count: 'exact' })
    .eq('driver_id', result.driver.driverId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status !== 'all') q = q.eq('status', status);
  if (category !== 'all') q = q.eq('category_id', category);
  if (from) q = q.gte('expense_date', from);
  if (to) q = q.lte('expense_date', to);

  const { data, count, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Summary for the same driver
  const { data: summary } = await supabaseAdmin
    .from('expenses')
    .select('amount, status, payment_status')
    .eq('driver_id', result.driver.driverId)
    .is('deleted_at', null);

  const stats = {
    totalSubmitted: 0,
    pendingApproval: 0,
    approvedUnpaid: 0,
    paidTotal: 0,
    rejectedCount: 0,
  };
  (summary ?? []).forEach((e) => {
    const amt = Number(e.amount ?? 0);
    stats.totalSubmitted += amt;
    if (e.status === 'pending') stats.pendingApproval += amt;
    if (e.status === 'approved' && e.payment_status !== 'paid') stats.approvedUnpaid += amt;
    if (e.payment_status === 'paid') stats.paidTotal += amt;
    if (e.status === 'rejected') stats.rejectedCount += 1;
  });

  return NextResponse.json({ expenses: data ?? [], total: count ?? 0, page, limit, stats });
}

/* -------- POST: create new expense -------- */
interface CreateBody {
  category_id: string;
  amount: number;
  expense_date: string;
  description: string;
  payment_method?: string;
  vendor_name?: string;
  receipt_number?: string;
  transaction_reference?: string;
  vehicle_id?: string;
  trip_id?: string;
  receipt_file_path?: string;
  notes?: string;
}

export async function POST(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const body = (await request.json()) as CreateBody;
  const driverId = result.driver.driverId;

  // ---- Validate ----
  if (!body.category_id) return NextResponse.json({ error: 'Category is required' }, { status: 400 });
  if (!Number.isFinite(body.amount) || body.amount <= 0) {
    return NextResponse.json({ error: 'Amount must be greater than 0' }, { status: 400 });
  }
  if (!body.expense_date) return NextResponse.json({ error: 'Expense date is required' }, { status: 400 });
  if (!body.description?.trim()) return NextResponse.json({ error: 'Description is required' }, { status: 400 });

  // Load category rules
  const { data: category } = await supabaseAdmin
    .from('expense_categories')
    .select('requires_receipt, spending_limit, is_active')
    .eq('id', body.category_id)
    .maybeSingle();

  if (!category) return NextResponse.json({ error: 'Category not found' }, { status: 404 });
  if (!category.is_active) return NextResponse.json({ error: 'Category is inactive' }, { status: 400 });

  // Receipt required?
  if (category.requires_receipt && !body.receipt_file_path) {
    return NextResponse.json({ error: 'Receipt is required for this category' }, { status: 400 });
  }

  // Spending limit
  let requiresFlag = false;
  if (category.spending_limit && body.amount > Number(category.spending_limit)) {
    requiresFlag = true;
  }

  // Duplicate check — same driver, same amount, same date within 2 hours
  const { data: dup } = await supabaseAdmin
    .from('expenses')
    .select('id')
    .eq('driver_id', driverId)
    .eq('amount', body.amount)
    .eq('expense_date', body.expense_date)
    .is('deleted_at', null)
    .gte('created_at', new Date(Date.now() - 2 * 3600 * 1000).toISOString())
    .maybeSingle();

  if (dup) {
    return NextResponse.json({ error: 'A similar expense was recorded recently. Check your history.' }, { status: 409 });
  }

  // Verify vehicle belongs to driver (if provided)
  if (body.vehicle_id) {
    const { data: assignment } = await supabaseAdmin
      .from('vehicle_assignments')
      .select('vehicle_id')
      .eq('driver_id', driverId)
      .eq('vehicle_id', body.vehicle_id)
      .maybeSingle();
    if (!assignment) {
      return NextResponse.json({ error: 'Vehicle is not assigned to you' }, { status: 403 });
    }
  }

  // Insert
  const { data: expense, error: insertErr } = await supabaseAdmin
    .from('expenses')
    .insert({
      driver_id: driverId,
      category_id: body.category_id,
      amount: body.amount,
      expense_date: body.expense_date,
      description: body.description.trim(),
      payment_method: body.payment_method ?? 'cash',
      vendor_name: body.vendor_name ?? null,
      receipt_number: body.receipt_number ?? null,
      transaction_reference: body.transaction_reference ?? null,
      vehicle_id: body.vehicle_id ?? null,
      trip_id: body.trip_id ?? null,
      receipt_file_path: body.receipt_file_path ?? null,
      status: 'pending',
      payment_status: 'unpaid',
      submitted_by: result.driver.uid,
      flagged_for_review: requiresFlag,
      review_reason: requiresFlag ? 'Amount exceeds category limit' : null,
    })
    .select()
    .single();

  if (insertErr) {
    console.error('[driver/expenses] insert error:', insertErr);
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  // Log approval history
  await supabaseAdmin.from('expense_approval_history').insert({
    expense_id: expense.id,
    action: 'submit',
    performed_by: result.driver.uid,
    new_status: 'pending',
    notes: requiresFlag ? 'Auto-flagged: above category limit' : 'Submitted by driver',
  });

  return NextResponse.json({ expense }, { status: 201 });
}