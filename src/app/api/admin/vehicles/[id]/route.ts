// src/app/api/admin/vehicles/[id]/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { id } = await context.params;

  const { data, error } = await supabaseAdmin
    .from('vehicles')
    .select('*')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'Vehicle not found' }, { status: 404 });

  return NextResponse.json({ vehicle: data });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  const role = String(auth.user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'manager') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { id } = await context.params;
  const body = await request.json();

  // Only allow known update fields
  const allowed = [
    'make', 'model', 'year', 'category', 'fuel_type', 'colour',
    'engine_capacity_cc', 'acquisition_date', 'ownership_type',
    'insurance_provider', 'insurance_policy_number', 'insurance_expiry',
    'inspection_expiry', 'condition', 'status', 'photo_url', 'notes',
    'chassis_number', 'engine_number', 'transmission', 'seats',
    'load_capacity_kg', 'gross_vehicle_weight_kg', 'axles',
    'fuel_tank_capacity_l', 'purchase_price', 'supplier', 'estimated_value',
  ];
  const updates: Record<string, unknown> = {};
  for (const k of allowed) {
    if (k in body) updates[k] = body[k];
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from('vehicles')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ vehicle: data });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  const role = String(auth.user.role || '').toLowerCase();
  if (role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden — admin only' }, { status: 403 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { id } = await context.params;

  // Soft-delete: set deleted_at + status retired
  const { error } = await supabaseAdmin
    .from('vehicles')
    .update({ deleted_at: new Date().toISOString(), status: 'retired' })
    .eq('id', id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ status: 'deleted' });
}