// src/app/api/driver/profile/route.ts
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

  const driverId = result.driver.driverId;

  // Full driver row
  const { data: driver } = await supabaseAdmin
    .from('drivers')
    .select(`
      id, driver_id, user_id, full_name, preferred_name, email, phone,
      alternative_phone, date_of_birth, address, national_id, photo_url,
      license_number, license_category, license_issue_date, license_expiry_date,
      license_issuing_authority, experience_years,
      emergency_contact_name, emergency_contact_phone, emergency_contact_relationship,
      employment_date, employment_type, employment_status,
      admission_status, account_status, activated_at,
      created_at, last_profile_update_at
    `)
    .eq('id', driverId)
    .maybeSingle();

  if (!driver) return NextResponse.json({ error: 'Driver record not found' }, { status: 404 });

  // Assigned vehicle
  const { data: assignment } = await supabaseAdmin
    .from('vehicle_assignments')
    .select('vehicle_id, start_date, status')
    .eq('driver_id', driverId)
    .eq('status', 'active')
    .maybeSingle();

  let vehicle = null;
  if (assignment) {
    const { data: v } = await supabaseAdmin
      .from('vehicles')
      .select('id, vehicle_id, registration_number, make, model, year, current_odometer, photo_url')
      .eq('id', assignment.vehicle_id)
      .maybeSingle();
    vehicle = v ? { ...v, assigned_at: assignment.start_date } : null;
  }

  // Documents
  const { data: documents } = await supabaseAdmin
    .from('driver_documents')
    .select('id, document_type, file_path, file_name, mime_type, expires_at, uploaded_at, verification_status')
    .eq('driver_id', driverId)
    .order('uploaded_at', { ascending: false });

  // Notification preferences
  const { data: prefs } = await supabaseAdmin
    .from('notification_preferences')
    .select('*')
    .eq('profile_id', driver.user_id)
    .maybeSingle();

  // Pending correction requests
  const { data: corrections } = await supabaseAdmin
    .from('profile_correction_requests')
    .select('*')
    .eq('driver_id', driverId)
    .order('created_at', { ascending: false })
    .limit(10);

  // Recent audit activity for this driver
  const { data: activity } = await supabaseAdmin
    .from('audit_logs')
    .select('id, action, table_name, created_at')
    .or(`user_id.eq.${result.driver.uid},record_id.eq.${driverId}`)
    .order('created_at', { ascending: false })
    .limit(10);

  return NextResponse.json({
    driver,
    vehicle,
    documents: documents ?? [],
    notificationPreferences: prefs ?? null,
    correctionRequests: corrections ?? [],
    activity: activity ?? [],
  });
}// src/app/api/driver/profile/route.ts (append PATCH)
// Add this to the same file above

interface ProfilePatch {
  preferred_name?: string;
  phone?: string;
  alternative_phone?: string;
  address?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relationship?: string;
  photo_url?: string;
}

export async function PATCH(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  if (!supabaseAdmin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });

  const body = (await request.json()) as ProfilePatch;
  const driverId = result.driver.driverId;

  // Whitelist only editable fields
  const allowed: (keyof ProfilePatch)[] = [
    'preferred_name',
    'phone',
    'alternative_phone',
    'address',
    'emergency_contact_name',
    'emergency_contact_phone',
    'emergency_contact_relationship',
    'photo_url',
  ];

  const updates: Record<string, unknown> = {};
  for (const k of allowed) {
    if (k in body) updates[k] = body[k];
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
  }

  updates.last_profile_update_at = new Date().toISOString();

  const { data: before } = await supabaseAdmin
    .from('drivers')
    .select('*')
    .eq('id', driverId)
    .maybeSingle();

  const { data: updated, error } = await supabaseAdmin
    .from('drivers')
    .update(updates)
    .eq('id', driverId)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Audit log — only changed fields
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of Object.keys(updates)) {
    if (k === 'last_profile_update_at') continue;
    if (before?.[k] !== (updates as Record<string, unknown>)[k]) {
      changes[k] = { from: before?.[k], to: (updates as Record<string, unknown>)[k] };
    }
  }

  if (Object.keys(changes).length > 0) {
    await supabaseAdmin.from('audit_logs').insert({
      user_id: result.driver.uid,
      action: 'update',
      table_name: 'drivers',
      record_id: driverId,
      old_values: Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.from])),
      new_values: Object.fromEntries(Object.entries(changes).map(([k, v]) => [k, v.to])),
    });
  }

  return NextResponse.json({ driver: updated });
}