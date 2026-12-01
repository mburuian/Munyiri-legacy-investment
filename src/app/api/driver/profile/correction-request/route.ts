// src/app/api/driver/profile/correction-request/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

interface Body {
  field_name: string;
  current_value?: string;
  requested_value: string;
  reason: string;
  supporting_file_path?: string;
}

const RESTRICTED_FIELDS = [
  'full_name',
  'national_id',
  'driver_id',
  'email',
  'license_number',
  'license_expiry_date',
  'employment_status',
  'date_of_birth',
];

export async function POST(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const body = (await request.json()) as Body;

  if (!body.field_name?.trim()) return NextResponse.json({ error: 'Field name required' }, { status: 400 });
  if (!RESTRICTED_FIELDS.includes(body.field_name)) {
    return NextResponse.json({ error: 'This field can be edited directly' }, { status: 400 });
  }
  if (!body.requested_value?.trim()) return NextResponse.json({ error: 'New value required' }, { status: 400 });
  if (!body.reason?.trim()) return NextResponse.json({ error: 'Reason required' }, { status: 400 });

  const { data: existing } = await supabaseAdmin
    .from('profile_correction_requests')
    .select('id')
    .eq('driver_id', result.driver.driverId)
    .eq('field_name', body.field_name)
    .eq('status', 'pending')
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: 'You already have a pending request for this field' }, { status: 409 });
  }

  const { data: req, error } = await supabaseAdmin
    .from('profile_correction_requests')
    .insert({
      driver_id: result.driver.driverId,
      field_name: body.field_name,
      current_value: body.current_value ?? null,
      requested_value: body.requested_value.trim(),
      reason: body.reason.trim(),
      supporting_file_path: body.supporting_file_path ?? null,
      status: 'pending',
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabaseAdmin.from('audit_logs').insert({
    user_id: result.driver.uid,
    action: 'create',
    table_name: 'profile_correction_requests',
    record_id: req.id,
    new_values: { field_name: body.field_name, reason: body.reason },
  });

  return NextResponse.json({ request: req }, { status: 201 });
}