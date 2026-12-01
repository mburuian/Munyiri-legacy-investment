// src/app/api/admin/revenue/[id]/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../../lib/firebase/admin';
import { supabaseAdmin } from '../..//../../../lib/supabase/server';

export const runtime = 'nodejs';

interface Body {
  action: 'confirm' | 'reverse';
  reason?: string;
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
  const body = (await request.json()) as Body;

  const updates: Record<string, unknown> = {};
  if (body.action === 'confirm') {
    updates.payment_status = 'confirmed';
    updates.approved_by = auth.user.uid;
    updates.approved_at = new Date().toISOString();
  } else if (body.action === 'reverse') {
    updates.payment_status = 'reversed';
    if (body.reason) updates.description = body.reason;
  }

  const { data: updated, error } = await supabaseAdmin
    .from('revenue_records')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ revenue: updated });
}