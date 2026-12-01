// src/app/api/auth/profile/route.ts
import { NextResponse } from 'next/server';
import { verifySession, getSessionCookie } from '../../../../lib/firebase/session';
import { supabaseAdmin } from '../../../../lib/supabase/server';

export const runtime = 'nodejs';

const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim())
  .filter(Boolean);

interface DecodedToken {
  uid: string;
  email?: string;
  name?: string;
  picture?: string;
}

export async function GET(request: Request) {
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    return NextResponse.json({ error: 'No session' }, { status: 401 });
  }

  const decoded = (await verifySession(sessionCookie)) as DecodedToken | null;
  if (!decoded) {
    return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
  }

  if (!supabaseAdmin) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 500 });
  }

  const email = decoded.email || '';
  const isAdminEmail = ADMIN_EMAILS.includes(email);

  console.log('[auth/profile] uid:', decoded.uid, '| email:', email, '| isAdminEmail:', isAdminEmail);

  // ---- Load existing profile ----
  const { data: existing, error: loadErr } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', decoded.uid)
    .maybeSingle();

  if (loadErr) {
    console.error('[auth/profile] load error:', loadErr);
    return NextResponse.json({ error: loadErr.message }, { status: 500 });
  }

  let profile = existing;

  // ---- Auto-create if missing ----
  if (!profile) {
    console.log('[auth/profile] No profile found — creating one');
    const desiredRole = isAdminEmail ? 'admin' : 'driver';
    const displayName = decoded.name || email.split('@')[0] || 'User';

    const { data: created, error: createErr } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: decoded.uid,
        email,
        full_name: displayName,
        role: desiredRole,
        status: 'active',
        photo_url: decoded.picture ?? null,
      })
      .select()
      .single();

    if (createErr) {
      console.error('[auth/profile] INSERT FAILED:', createErr);
      return NextResponse.json({ error: createErr.message }, { status: 500 });
    }

    console.log('[auth/profile] Created profile. role =', created.role);
    profile = created;
  }

  // ---- If email is admin but role is wrong, fix it ----
  if (isAdminEmail && profile.role !== 'admin') {
    console.log('[auth/profile] Email is admin but role is', profile.role, '— upgrading to admin');
    const { data: upgraded, error: upgradeErr } = await supabaseAdmin
      .from('profiles')
      .update({ role: 'admin' })
      .eq('id', decoded.uid)
      .select()
      .single();

    if (upgradeErr) {
      console.error('[auth/profile] upgrade error:', upgradeErr);
    } else if (upgraded) {
      profile = upgraded;
    }
  }

  // ---- Load driver row if applicable ----
  let driver = null;
  if (profile.role === 'driver') {
    const { data: driverRow } = await supabaseAdmin
      .from('drivers')
      .select('*')
      .eq('user_id', decoded.uid)
      .maybeSingle();
    driver = driverRow ?? null;
  }

  return NextResponse.json({
    uid: decoded.uid,
    email: profile.email,
    full_name: profile.full_name,
    role: profile.role,
    status: profile.status,
    phone: profile.phone,
    photo_url: profile.photo_url,
    profileExists: true,
    driver,
  });
}