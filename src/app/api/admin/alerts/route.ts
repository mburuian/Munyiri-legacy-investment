// src/app/api/admin/alerts/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  const { data } = await supabaseAdmin
    .from('v_service_alerts')
    .select('*')
    .in('service_state', ['due_soon', 'overdue']);

  const items = (data ?? []).map((a, i) => ({
    id: String(i),
    vehicle_reg: a.registration_number,
    type: 'maintenance',
    severity: a.service_state === 'overdue' ? 'high' : 'medium',
    description: `Service due at ${a.next_service_mileage ?? '?'} km`,
    due_date: a.next_service_date ?? new Date().toISOString(),
  }));

  return NextResponse.json({ items });
}