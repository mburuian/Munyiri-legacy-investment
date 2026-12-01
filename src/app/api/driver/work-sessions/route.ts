// src/app/api/driver/work-sessions/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { data: session } = await supabaseAdmin
    .from('driver_work_sessions')
    .select('id, session_date, start_time, end_time, vehicle_id, starting_odometer, ending_odometer, total_km, trip_count, status')
    .eq('driver_id', result.driver.driverId)
    .eq('status', 'open')
    .maybeSingle();

  return NextResponse.json({ session: session ?? null });
}

export async function POST(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const driverId = result.driver.driverId;

  // Cannot open a second session
  const { data: existing } = await supabaseAdmin
    .from('driver_work_sessions')
    .select('id')
    .eq('driver_id', driverId)
    .eq('status', 'open')
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ error: 'You already have an open session' }, { status: 409 });
  }

  // Must have an active vehicle assignment
  const { data: assignment } = await supabaseAdmin
    .from('vehicle_assignments')
    .select('vehicle_id')
    .eq('driver_id', driverId)
    .eq('status', 'active')
    .maybeSingle();
  if (!assignment) {
    return NextResponse.json({ error: 'No active vehicle assignment' }, { status: 403 });
  }

  const { data: vehicle } = await supabaseAdmin
    .from('vehicles')
    .select('current_odometer')
    .eq('id', assignment.vehicle_id)
    .maybeSingle();
  if (!vehicle) {
    return NextResponse.json({ error: 'Assigned vehicle not found' }, { status: 404 });
  }

  const { data: session, error } = await supabaseAdmin
    .from('driver_work_sessions')
    .insert({
      driver_id: driverId,
      vehicle_id: assignment.vehicle_id,
      session_date: new Date().toISOString().split('T')[0],
      start_time: new Date().toISOString(),
      starting_odometer: vehicle.current_odometer,
      status: 'open',
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ session }, { status: 201 });
}