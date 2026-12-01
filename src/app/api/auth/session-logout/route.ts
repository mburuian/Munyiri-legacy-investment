// src/app/api/auth/session-logout/route.ts
import { NextResponse } from 'next/server';
import {
  revokeSessionByCookie,
  getSessionCookie,
  SESSION_COOKIE_NAME,
} from '../../../../lib/firebase/session';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const sessionCookie = getSessionCookie(request);
  if (sessionCookie) {
    await revokeSessionByCookie(sessionCookie);
  }

  const response = NextResponse.json({ status: 'ok' });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    maxAge: 0,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
  return response;
}