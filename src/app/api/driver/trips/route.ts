// src/app/api/driver/trips/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

/* -------- GET: list own trips (paginated, filtered) -------- */
export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const url = new URL(request.url);
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt(url.searchParams.get('limit') || '20', 10)));
  const offset = (page - 1) * limit;
  const status = url.searchParams.get('status') || 'all';
  const from = url.searchParams.get('from'); // ISO date
  const to = url.searchParams.get('to');     // ISO date

  let q = supabaseAdmin
    .from('trips')
    .select(`
      id, trip_reference, trip_date, departure_location, destination,
      departure_time, arrival_time, start_odometer, end_odometer,
      distance_km, status, review_status, trip_purpose,
      origin_address, destination_address, planned_distance_km,
      created_at, started_at, completed_at,
      vehicles(registration_number, make, model)
    `, { count: 'exact' })
    .eq('driver_id', result.driver.driverId)
    .is('deleted_at', null)
    .order('trip_date', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status !== 'all') q = q.eq('status', status);
  if (from) q = q.gte('trip_date', from);
  if (to) q = q.lte('trip_date', to);

  const { data, count, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    trips: data ?? [],
    total: count ?? 0,
    page,
    limit,
  });
}

/* -------- POST: create trip -------- */
interface TripBody {
  departure_location: string;
  destination: string;
  origin_latitude?: number;
  origin_longitude?: number;
  destination_latitude?: number;
  destination_longitude?: number;
  planned_distance_km?: number;
  planned_duration_minutes?: number;
  start_odometer: number;
  end_odometer: number;
  purpose?: string;
  trip_purpose?: string;
  revenue_amount?: number;
  notes?: string;
}

export async function POST(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const body = (await request.json()) as TripBody;
  const driverId = result.driver.driverId;

  // ---- Validation ----
  if (!body.departure_location?.trim()) return NextResponse.json({ error: 'Departure required' }, { status: 400 });
  if (!body.destination?.trim()) return NextResponse.json({ error: 'Destination required' }, { status: 400 });
  if (!Number.isInteger(body.start_odometer)) return NextResponse.json({ error: 'Invalid start odometer' }, { status: 400 });
  if (!Number.isInteger(body.end_odometer)) return NextResponse.json({ error: 'Invalid end odometer' }, { status: 400 });
  if (body.end_odometer < body.start_odometer) {
    return NextResponse.json({ error: 'End odometer must be ≥ start odometer' }, { status: 400 });
  }

  // ---- Active session required ----
  const { data: session } = await supabaseAdmin
    .from('driver_work_sessions')
    .select('id, vehicle_id, starting_odometer')
    .eq('driver_id', driverId)
    .eq('status', 'open')
    .maybeSingle();

  if (!session) {
    return NextResponse.json({ error: 'Start a work session before recording trips' }, { status: 403 });
  }

  // ---- Odometer integrity check ----
  const { data: lastSession } = await supabaseAdmin
    .from('driver_work_sessions')
    .select('ending_odometer')
    .eq('driver_id', driverId)
    .eq('status', 'closed')
    .order('end_time', { ascending: false })
    .limit(1)
    .maybeSingle();

  const minOdo = lastSession?.ending_odometer ?? session.starting_odometer ?? 0;
  if (body.start_odometer < minOdo) {
    return NextResponse.json(
      { error: `Start odometer cannot be below last recorded (${minOdo} km)` },
      { status: 400 }
    );
  }

  // ---- Create trip ----
  const now = new Date().toISOString();
  const { data: trip, error: tripErr } = await supabaseAdmin
    .from('trips')
    .insert({
      driver_id: driverId,
      vehicle_id: session.vehicle_id,
      work_session_id: session.id,
      trip_date: now.split('T')[0],
      departure_location: body.departure_location.trim(),
      destination: body.destination.trim(),
      origin_address: body.departure_location.trim(),
      destination_address: body.destination.trim(),
      origin_latitude: body.origin_latitude ?? null,
      origin_longitude: body.origin_longitude ?? null,
      destination_latitude: body.destination_latitude ?? null,
      destination_longitude: body.destination_longitude ?? null,
      planned_distance_km: body.planned_distance_km ?? null,
      planned_duration_minutes: body.planned_duration_minutes ?? null,
      departure_time: now,
      arrival_time: now,
      start_odometer: body.start_odometer,
      end_odometer: body.end_odometer,
      purpose: body.purpose ?? null,
      trip_purpose: body.trip_purpose ?? 'business',
      notes: body.notes ?? null,
      status: 'completed',
review_status: 'not_required',
      started_at: now,
      completed_at: now,
    })
    .select()
    .single();

  if (tripErr) {
    console.error('[driver/trips] insert error:', tripErr);
    return NextResponse.json({ error: tripErr.message }, { status: 500 });
  }

  // ---- Create revenue ----
  if (body.revenue_amount && body.revenue_amount > 0) {
    await supabaseAdmin.from('revenue_records').insert({
      trip_id: trip.id,
      driver_id: driverId,
      vehicle_id: session.vehicle_id,
      revenue_date: now.split('T')[0],
      amount: body.revenue_amount,
      source: 'fare',
      payment_method: 'cash',
      payment_status: 'pending',
      recorded_by: result.driver.uid,
      description: `${body.departure_location} → ${body.destination}`,
    });
  }

  // ---- Log odometer ----
  await supabaseAdmin.from('odometer_readings').insert({
    vehicle_id: session.vehicle_id,
    reading: body.end_odometer,
    recorded_by: result.driver.uid,
    source: 'trip',
    reference_id: trip.id,
  });

  return NextResponse.json({ trip }, { status: 201 });
}