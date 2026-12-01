// src/app/api/driver/odometer/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface Body {
  reading: number;
  notes?: string;
}

export async function POST(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const body = (await request.json()) as Body;

  if (!Number.isInteger(body.reading) || body.reading < 0) {
    return NextResponse.json({ error: 'Reading must be a non-negative integer' }, { status: 400 });
  }

  const driverId = result.driver.driverId;

  // 1. Find active assignment
  const { data: assignment } = await supabaseAdmin
    .from('vehicle_assignments')
    .select('vehicle_id')
    .eq('driver_id', driverId)
    .eq('status', 'active')
    .maybeSingle();

  if (!assignment) {
    return NextResponse.json({ error: 'No active vehicle assignment' }, { status: 403 });
  }

  // 2. Get current vehicle odometer
  const { data: vehicle } = await supabaseAdmin
    .from('vehicles')
    .select('current_odometer')
    .eq('id', assignment.vehicle_id)
    .maybeSingle();

  if (!vehicle) {
    return NextResponse.json({ error: 'Vehicle not found' }, { status: 404 });
  }

  // 3. Validate reading
  if (body.reading < Number(vehicle.current_odometer ?? 0)) {
    return NextResponse.json(
      { error: `Reading cannot be lower than current odometer (${vehicle.current_odometer} km)` },
      { status: 400 }
    );
  }

  // 4. Insert reading
  const { data: readingRow, error: readingErr } = await supabaseAdmin
    .from('odometer_readings')
    .insert({
      vehicle_id: assignment.vehicle_id,
      reading: body.reading,
      recorded_by: result.driver.uid,
      source: 'manual',
      notes: body.notes ?? null,
    })
    .select()
    .single();

  if (readingErr) {
    return NextResponse.json({ error: readingErr.message }, { status: 500 });
  }

  // 5. Update vehicle's current_odometer (only if higher)
  if (body.reading > Number(vehicle.current_odometer ?? 0)) {
    await supabaseAdmin
      .from('vehicles')
      .update({ current_odometer: body.reading })
      .eq('id', assignment.vehicle_id);
  }

  return NextResponse.json({ reading: readingRow }, { status: 201 });
}