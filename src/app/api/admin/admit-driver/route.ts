// src/app/api/admin/drivers/admit/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../..//../../lib/firebase/admin';
import { supabaseAdmin } from '../../../../lib/supabase/server';
import { getAuth } from 'firebase-admin/auth';
import '../..//../../lib/firebase/admin';
import { sendEmail } from '../../../../lib/email/send';

export const runtime = 'nodejs';

interface AdmitPayload {
  // Personal
  full_name: string;
  email: string;
  phone: string;
  date_of_birth?: string;
  address?: string;
  national_id?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;

  // License
  license_number: string;
  license_category?: string;
  license_issue_date?: string;
  license_expiry_date: string;
  license_issuing_authority?: string;
  experience_years?: number;

  // Employment
  employment_date?: string;
  employment_type?: string;
  employment_status?: string;
  notes?: string;

  // Optional vehicle assignment
  vehicle_id?: string;

  // Document URLs (from upload step)
  photo_url?: string;
  license_front_url?: string;
  license_back_url?: string;
  national_id_url?: string;
}

export async function POST(request: Request) {
  // 1. Auth check
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  const role = String(auth.user.role || '').toLowerCase();
  if (role !== 'admin' && role !== 'manager') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  const body = (await request.json()) as AdmitPayload;

  // 2. Validate
  if (!body.full_name?.trim()) return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
  if (!body.email?.includes('@')) return NextResponse.json({ error: 'Valid email is required' }, { status: 400 });
  if (!body.license_number?.trim()) return NextResponse.json({ error: 'License number is required' }, { status: 400 });
  if (!body.license_expiry_date) return NextResponse.json({ error: 'License expiry date is required' }, { status: 400 });

  const email = body.email.trim().toLowerCase();

  // 3. Duplicate checks
  const { data: existingProfile } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('email', email)
    .maybeSingle();
  if (existingProfile) {
    return NextResponse.json({ error: 'A user with this email already exists' }, { status: 409 });
  }

  const { data: existingLicense } = await supabaseAdmin
    .from('drivers')
    .select('id, full_name')
    .eq('license_number', body.license_number.trim())
    .is('deleted_at', null)
    .maybeSingle();
  if (existingLicense) {
    return NextResponse.json({ error: `License already registered to ${existingLicense.full_name}` }, { status: 409 });
  }

  // 4. Create Firebase user via Admin SDK
  let firebaseUid: string | null = null;
  try {
    const firebaseUser = await getAuth().createUser({
      email,
      displayName: body.full_name.trim(),
      emailVerified: false,
    });
    firebaseUid = firebaseUser.uid;
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'auth/email-already-exists') {
      return NextResponse.json({ error: 'Firebase account with this email already exists' }, { status: 409 });
    }
    console.error('[admit] Firebase create error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create auth account' },
      { status: 500 }
    );
  }

  // 5. Create profiles row
  const { data: profile, error: profileErr } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: firebaseUid,
      email,
      full_name: body.full_name.trim(),
      phone: body.phone ?? null,
      role: 'driver',
      status: 'pending',
      created_by: auth.user.uid,
    })
    .select()
    .single();

  if (profileErr || !profile) {
    // Rollback: delete Firebase user
    try { await getAuth().deleteUser(firebaseUid); } catch {}
    console.error('[admit] profile insert error:', profileErr);
    return NextResponse.json({ error: profileErr?.message ?? 'Failed to create profile' }, { status: 500 });
  }

  // 6. Create drivers row
  const { data: driver, error: driverErr } = await supabaseAdmin
    .from('drivers')
    .insert({
      user_id: firebaseUid,
      full_name: body.full_name.trim(),
      national_id: body.national_id ?? null,
      phone: body.phone ?? null,
      email,
      address: body.address ?? null,
      photo_url: body.photo_url ?? null,
      license_number: body.license_number.trim(),
      license_category: body.license_category ?? null,
      license_issue_date: body.license_issue_date ?? null,
      license_expiry_date: body.license_expiry_date,
      license_issuing_authority: body.license_issuing_authority ?? null,
      license_front_url: body.license_front_url ?? null,
      license_back_url: body.license_back_url ?? null,
      date_of_birth: body.date_of_birth ?? null,
      experience_years: body.experience_years ?? null,
      emergency_contact_name: body.emergency_contact_name ?? null,
      emergency_contact_phone: body.emergency_contact_phone ?? null,
      employment_date: body.employment_date ?? null,
      employment_type: body.employment_type ?? 'permanent',
      employment_status: body.employment_status ?? 'active',
      admission_status: 'pending_activation',
      account_status: 'pending_activation',
      admitted_by: auth.user.uid,
      admitted_at: new Date().toISOString(),
      notes: body.notes ?? null,
    })
    .select()
    .single();

  if (driverErr || !driver) {
    // Rollback: delete profile + Firebase user
    await supabaseAdmin.from('profiles').delete().eq('id', firebaseUid);
    try { await getAuth().deleteUser(firebaseUid); } catch {}
    console.error('[admit] driver insert error:', driverErr);
    return NextResponse.json({ error: driverErr?.message ?? 'Failed to create driver' }, { status: 500 });
  }

  // 7. Create document rows for uploaded files
  const docInserts: Array<{ driver_id: string; document_type: string; file_path: string; uploaded_by: string }> = [];
  if (body.photo_url) docInserts.push({ driver_id: driver.id, document_type: 'profile_photo', file_path: body.photo_url, uploaded_by: auth.user.uid });
  if (body.license_front_url) docInserts.push({ driver_id: driver.id, document_type: 'license_front', file_path: body.license_front_url, uploaded_by: auth.user.uid });
  if (body.license_back_url) docInserts.push({ driver_id: driver.id, document_type: 'license_back', file_path: body.license_back_url, uploaded_by: auth.user.uid });
  if (body.national_id_url) docInserts.push({ driver_id: driver.id, document_type: 'national_id', file_path: body.national_id_url, uploaded_by: auth.user.uid });
  if (docInserts.length > 0) {
    await supabaseAdmin.from('driver_documents').insert(docInserts);
  }

  // 8. Optional vehicle assignment
  let assignedVehicle: { id: string; registration_number: string } | null = null;
  if (body.vehicle_id) {
    const { data: vehicle } = await supabaseAdmin
      .from('vehicles')
      .select('id, registration_number, status')
      .eq('id', body.vehicle_id)
      .is('deleted_at', null)
      .maybeSingle();

    if (vehicle && vehicle.status === 'available') {
      const { error: assignErr } = await supabaseAdmin
        .from('vehicle_assignments')
        .insert({
          vehicle_id: body.vehicle_id,
          driver_id: driver.id,
          start_date: new Date().toISOString().split('T')[0],
          status: 'active',
          assigned_by: auth.user.uid,
          notes: 'Assigned during admission',
        });

      if (!assignErr) {
        await supabaseAdmin
          .from('vehicles')
          .update({ status: 'assigned' })
          .eq('id', body.vehicle_id);
        assignedVehicle = { id: vehicle.id, registration_number: vehicle.registration_number };
      } else {
        console.error('[admit] vehicle assignment error:', assignErr);
      }
    }
  }

  // 9. Generate Firebase email verification link
  let activationLink = '';
  try {
    activationLink = await getAuth().generateEmailVerificationLink(email, {
      url: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/auth/login`,
      handleCodeInApp: false,
    });
  } catch (err) {
    console.error('[admit] activation link error:', err);
    // Not fatal — admin can resend later
  }

  // 10. Send onboarding email
  const emailResult = await sendEmail({
    to: email,
    subject: `Welcome to Munyiri Legacy – Activate Your Driver Account`,
    templateType: 'driver_onboarding',
    metadata: { driver_id: driver.id, driver_code: driver.driver_id, uid: firebaseUid },
    text: [
      `Dear ${driver.full_name},`,
      ``,
      `Welcome to Munyiri Legacy Investments.`,
      ``,
      `Your driver account has been created successfully.`,
      `Your Driver ID is: ${driver.driver_id}`,
      ``,
      activationLink
        ? `To activate your account and set your password, visit:\n${activationLink}`
        : `Please contact your administrator to activate your account.`,
      ``,
      `After activation, you can access the Driver Portal.`,
      ``,
      `Munyiri Legacy Investments`,
    ].join('\n'),
    html: `
      <h2>Welcome, ${driver.full_name}</h2>
      <p>Your driver account has been created successfully.</p>
      <p><strong>Driver ID:</strong> ${driver.driver_id}</p>
      ${activationLink ? `<p><a href="${activationLink}" style="background:#2563eb;color:white;padding:10px 20px;border-radius:6px;text-decoration:none;display:inline-block;">Activate account</a></p>` : '<p>Contact your administrator to activate.</p>'}
      <p>Munyiri Legacy Investments</p>
    `,
  });

  if (!emailResult.ok) {
    console.error('[admit] email failed (non-fatal):', emailResult.error);
  }

  // 11. Audit log
  await supabaseAdmin.from('audit_logs').insert({
    user_id: auth.user.uid,
    action: 'create',
    table_name: 'drivers',
    record_id: driver.id,
    new_values: {
      driver_id: driver.driver_id,
      full_name: driver.full_name,
      email,
      assigned_vehicle: assignedVehicle?.registration_number ?? null,
      email_sent: emailResult.ok,
    },
  }).then(({ error }) => { if (error) console.error('[admit] audit log error:', error); });

  // 12. Success
  return NextResponse.json({
    driver: {
      id: driver.id,
      driver_id: driver.driver_id,
      full_name: driver.full_name,
      email: driver.email,
      phone: driver.phone,
      admission_status: driver.admission_status,
      account_status: driver.account_status,
    },
    assigned_vehicle: assignedVehicle,
    email_sent: emailResult.ok,
    activation_link_sent: !!activationLink,
    uid: firebaseUid,
  }, { status: 201 });
}