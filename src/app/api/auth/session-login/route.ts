// src/app/api/auth/session-login/route.ts
import { NextResponse } from 'next/server';
import {
  createSession,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_MS,
} from '../../../../lib/firebase/session';

export const runtime = 'nodejs'; // firebase-admin needs Node runtime

export async function POST(request: Request) {
  console.log('[session-login] hit');
  try {
    const body = (await request.json()) as {
      idToken?: string;
      userAgent?: string;
    };

    if (!body.idToken) {
      console.warn('[session-login] missing idToken');
      return NextResponse.json({ error: 'Missing idToken' }, { status: 400 });
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      request.headers.get('x-real-ip') ??
      null;

    const userAgent =
      body.userAgent ?? request.headers.get('user-agent') ?? null;

    console.log('[session-login] calling createSession…');
    const { sessionCookie, uid } = await createSession({
      idToken: body.idToken,
      ipAddress: ip,
      userAgent,
    });
    console.log('[session-login] session created for uid:', uid);

    const response = NextResponse.json({ status: 'ok' });
    response.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
      maxAge: SESSION_MAX_AGE_MS / 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
    });
    return response;
  } catch (err) {
    // Log the FULL error so the terminal shows the real reason
    console.error('[session-login] error:', err);
    const message =
      err instanceof Error ? err.message : 'Failed to establish session';
    return NextResponse.json(
      { error: message },
      { status: 401 }
    );
  }
}