// src/app/api/driver/profile/preferences/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../../lib/driver/auth';
import { supabaseAdmin } from '../../../../../lib/supabase/server';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const { data } = await supabaseAdmin
    .from('notification_preferences')
    .select('*')
    .eq('profile_id', result.driver.uid)
    .maybeSingle();

  return NextResponse.json({ preferences: data ?? null });
}

interface PrefsBody {
  email_trips?: boolean;
  email_expenses?: boolean;
  email_payments?: boolean;
  email_maintenance?: boolean;
  email_expiry?: boolean;
  email_announcements?: boolean;
  inapp_trips?: boolean;
  inapp_expenses?: boolean;
  inapp_payments?: boolean;
  inapp_maintenance?: boolean;
  inapp_expiry?: boolean;
  inapp_announcements?: boolean;
}

export async function PATCH(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const body = (await request.json()) as PrefsBody;

  // Check if prefs exist
  const { data: existing } = await supabaseAdmin
    .from('notification_preferences')
    .select('profile_id')
    .eq('profile_id', result.driver.uid)
    .maybeSingle();

  if (existing) {
    const { data, error } = await supabaseAdmin
      .from('notification_preferences')
      .update({ ...body, updated_at: new Date().toISOString() })
      .eq('profile_id', result.driver.uid)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ preferences: data });
  }

  const { data, error } = await supabaseAdmin
    .from('notification_preferences')
    .insert({
      profile_id: result.driver.uid,
      ...body,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ preferences: data });
}