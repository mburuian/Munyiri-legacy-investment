// src/app/api/admin/revenue/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface Body {
  amount: number;
  revenue_date: string;
  source: 'fare' | 'charter' | 'contract' | 'other';
  description?: string;
  payment_method?: string;
  payment_status?: 'pending' | 'confirmed';
  reference_number?: string;
  driver_id?: string;
  vehicle_id?: string;
}

export async function POST(request: Request) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  const role = String(auth.user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'manager') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const body = (await request.json()) as Body;

  if (!Number.isFinite(body.amount) || body.amount <= 0) {
    return NextResponse.json({ error: 'Amount must be > 0' }, { status: 400 });
  }
  if (!body.revenue_date) return NextResponse.json({ error: 'Date required' }, { status: 400 });
  if (!['fare', 'charter', 'contract', 'other'].includes(body.source)) {
    return NextResponse.json({ error: 'Invalid source' }, { status: 400 });
  }

  const { data: revenue, error } = await supabaseAdmin
    .from('revenue_records')
    .insert({
      amount: body.amount,
      revenue_date: body.revenue_date,
      source: body.source,
      description: body.description ?? null,
      payment_method: body.payment_method ?? 'cash',
      payment_status: body.payment_status ?? 'pending',
      reference_number: body.reference_number ?? null,
      driver_id: body.driver_id ?? null,
      vehicle_id: body.vehicle_id ?? null,
      recorded_by: auth.user.uid,
      approved_by: body.payment_status === 'confirmed' ? auth.user.uid : null,
      approved_at: body.payment_status === 'confirmed' ? new Date().toISOString() : null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabaseAdmin.from('audit_logs').insert({
    user_id: auth.user.uid,
    action: 'create',
    table_name: 'revenue_records',
    record_id: revenue.id,
    new_values: { amount: revenue.amount, source: revenue.source },
  });

  return NextResponse.json({ revenue }, { status: 201 });
}