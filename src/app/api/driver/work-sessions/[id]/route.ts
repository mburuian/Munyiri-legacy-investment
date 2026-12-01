// src/app/api/driver/work-sessions/[id]/end/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface Body {
  ending_odometer: number;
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
  const body = (await request.json()) as Body;

  if (!Number.isInteger(body.ending_odometer) || body.ending_odometer < 0) {
    return NextResponse.json({ error: 'Invalid ending odometer' }, { status: 400 });
  }

  const { data: session } = await supabaseAdmin
    .from('driver_work_sessions')
    .select('*')
    .eq('id', id)
    .eq('driver_id', result.driver.driverId)
    .maybeSingle();

  if (!session) return NextResponse.json({ error: 'Session not found' }, { status: 404 });
  if (session.status !== 'open') return NextResponse.json({ error: 'Session already closed' }, { status: 409 });
  if (body.ending_odometer < session.starting_odometer) {
    return NextResponse.json(
      { error: `Ending odometer must be ≥ ${session.starting_odometer}` },
      { status: 400 }
    );
  }

  const { data: updated, error } = await supabaseAdmin
    .from('driver_work_sessions')
    .update({
      ending_odometer: body.ending_odometer,
      end_time: new Date().toISOString(),
      status: 'closed',
      notes: body.notes ?? null,
    })
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabaseAdmin
    .from('vehicles')
    .update({ current_odometer: body.ending_odometer })
    .eq('id', session.vehicle_id)
    .lt('current_odometer', body.ending_odometer);

  await supabaseAdmin.from('odometer_readings').insert({
    vehicle_id: session.vehicle_id,
    reading: body.ending_odometer,
    recorded_by: result.driver.uid,
    source: 'work_session',
    reference_id: id,
    notes: 'Session end',
  });

  return NextResponse.json({ session: updated });
}