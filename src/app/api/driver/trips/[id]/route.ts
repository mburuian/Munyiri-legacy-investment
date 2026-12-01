// src/app/api/driver/trips/[id]/route.ts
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

  const { data: trip } = await supabaseAdmin
    .from('trips')
    .select(`
      *,
      vehicles(registration_number, make, model, current_odometer, photo_url)
    `)
    .eq('id', id)
    .eq('driver_id', result.driver.driverId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!trip) return NextResponse.json({ error: 'Trip not found' }, { status: 404 });

  // Also fetch expenses for this trip
  const { data: expenses } = await supabaseAdmin
    .from('expenses')
    .select('id, category_id, amount, description, expense_date, status, expense_categories(name)')
    .eq('trip_id', id)
    .is('deleted_at', null)
    .order('expense_date', { ascending: false });

  const { data: revenue } = await supabaseAdmin
    .from('revenue_records')
    .select('id, amount, payment_status, payment_method')
    .eq('trip_id', id)
    .is('deleted_at', null);

  return NextResponse.json({
    trip,
    expenses: expenses ?? [],
    revenue: revenue ?? [],
  });
}