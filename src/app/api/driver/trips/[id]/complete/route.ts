// src/app/api/driver/trips/[id]/complete/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface Body {
  end_odometer: number;
  notes?: string;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { id } = await context.params;
  const body = (await request.json()) as Body;

  if (!Number.isInteger(body.end_odometer) || body.end_odometer < 0) {
    return NextResponse.json({ error: 'Invalid ending odometer' }, { status: 400 });
  }

  // Load trip
  const { data: trip } = await supabaseAdmin
    .from('trips')
    .select('*')
    .eq('id', id)
    .eq('driver_id', result.driver.driverId)
    .is('deleted_at', null)
    .maybeSingle();

  if (!trip) return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
  if (trip.status === 'completed' || trip.status === 'approved') {
    return NextResponse.json({ error: 'Trip already completed' }, { status: 409 });
  }
  if (body.end_odometer < trip.start_odometer) {
    return NextResponse.json({ error: 'Ending odometer below start' }, { status: 400 });
  }

  // Update trip
  const { data: updated, error } = await supabaseAdmin
    .from('trips')
    .update({
      end_odometer: body.end_odometer,
      arrival_time: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      status: 'completed',
review_status: 'not_required',
      notes: body.notes ?? trip.notes,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Update vehicle odometer
  await supabaseAdmin
    .from('vehicles')
    .update({ current_odometer: body.end_odometer })
    .eq('id', trip.vehicle_id)
    .lt('current_odometer', body.end_odometer);

  // Log odometer reading
  await supabaseAdmin.from('odometer_readings').insert({
    vehicle_id: trip.vehicle_id,
    reading: body.end_odometer,
    recorded_by: result.driver.uid,
    source: 'trip',
    reference_id: id,
    notes: 'Trip completed',
  });

  return NextResponse.json({ trip: updated });
}