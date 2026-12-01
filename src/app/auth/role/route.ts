// src/app/api/auth/role/route.ts
import { NextResponse } from 'next/server';
import { verifySession, getSessionCookie } from '../../../lib/firebase/session';

export const runtime = 'nodejs';

const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim())
  .filter(Boolean);

export async function GET(request: Request) {
  const sessionCookie = getSessionCookie(request);
  if (!sessionCookie) {
    return NextResponse.json({ error: 'No session' }, { status: 401 });
  }

  const decoded = await verifySession(sessionCookie);
  if (!decoded) {
    return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
  }

  // Role: prefer custom claim, fall back to admin-email list
  let role: 'admin' | 'manager' | 'driver' = 'driver';
  const claimRole = (decoded as { role?: string }).role;
  if (claimRole === 'admin' || claimRole === 'manager' || claimRole === 'driver') {
    role = claimRole;
  } else if (decoded.email && ADMIN_EMAILS.includes(decoded.email)) {
    role = 'admin';
  }

  const mustChangePassword =
    (decoded as { mustChangePassword?: boolean }).mustChangePassword === true;

  return NextResponse.json({ role, mustChangePassword });
}