// src/app/api/driver/expenses/[id]/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { id } = await context.params;

  const { data: expense } = await supabaseAdmin
    .from('expenses')
    .select(`
      *,
      expense_categories(name, description_long),
      vehicles(registration_number, make, model),
      trips(trip_reference, departure_location, destination, trip_date)
    `)
    .eq('id', id)
    .eq('driver_id', result.driver.driverId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!expense) return NextResponse.json({ error: 'Expense not found' }, { status: 404 });

  const { data: payments } = await supabaseAdmin
    .from('expense_payments')
    .select('id, amount, payment_method, transaction_reference, payment_date, notes, created_at')
    .eq('expense_id', id)
    .order('payment_date', { ascending: false });

  const { data: history } = await supabaseAdmin
    .from('expense_approval_history')
    .select('id, action, performed_by, reason, notes, previous_status, new_status, created_at')
    .eq('expense_id', id)
    .order('created_at', { ascending: true });

  return NextResponse.json({
    expense,
    payments: payments ?? [],
    history: history ?? [],
  });
}

interface PatchBody {
  description?: string;
  vendor_name?: string;
  receipt_number?: string;
  transaction_reference?: string;
  receipt_file_path?: string;
  notes?: string;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { id } = await context.params;
  const body = (await request.json()) as PatchBody;

  const { data: existing } = await supabaseAdmin
    .from('expenses')
    .select('status')
    .eq('id', id)
    .eq('driver_id', result.driver.driverId)
    .maybeSingle();

  if (!existing) return NextResponse.json({ error: 'Expense not found' }, { status: 404 });

  // Driver can only edit when pending / correction_requested
  if (!['pending', 'correction_requested'].includes(existing.status)) {
    return NextResponse.json({ error: 'Expense cannot be edited in its current state' }, { status: 403 });
  }

  const updates: Record<string, unknown> = {};
  for (const k of ['description', 'vendor_name', 'receipt_number', 'transaction_reference', 'receipt_file_path', 'notes'] as const) {
    if (k in body) updates[k] = body[k];
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
  }

  // If it was correction_requested, reset to pending
  if (existing.status === 'correction_requested') {
    updates.status = 'pending';
    updates.rejection_reason = null;
    updates.correction_reason = null;
  }

  const { data: updated, error } = await supabaseAdmin
    .from('expenses')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabaseAdmin.from('expense_approval_history').insert({
    expense_id: id,
    action: existing.status === 'correction_requested' ? 'resubmit_after_correction' : 'edit',
    performed_by: result.driver.uid,
    previous_status: existing.status,
    new_status: updated.status,
  });

  return NextResponse.json({ expense: updated });
}