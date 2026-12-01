// src/lib/firebase/session.ts
// SERVER-ONLY. Firebase session cookie helpers + Supabase session metadata.
import '../../lib/firebase/admin'; // side-effect: initializes Firebase Admin SDK
import { getAuth } from 'firebase-admin/auth';
import crypto from 'crypto';
import { supabaseAdmin } from '../../lib/supabase/server';

export const SESSION_COOKIE_NAME = 'session';
export const SESSION_MAX_AGE_MS = 60 * 60 * 24 * 5 * 1000; // 5 days

export function hashSessionCookie(cookie: string): string {
  return crypto.createHash('sha256').update(cookie).digest('hex');
}

/**
 * Exchange a Firebase ID token for a session cookie, and log the session in Supabase.
 * Throws on any Firebase error (the caller maps it to a 401).
 */
export async function createSession(params: {
  idToken: string;
  ipAddress: string | null;
  userAgent: string | null;
}): Promise<{ sessionCookie: string; uid: string; expiresInMs: number }> {
  const auth = getAuth();

  // 1. Firebase: create the session cookie
  const sessionCookie = await auth.createSessionCookie(params.idToken, {
    expiresIn: SESSION_MAX_AGE_MS,
  });

  // 2. Firebase: verify the token to get the UID (also validates it)
  const decoded = await auth.verifyIdToken(params.idToken);

  // 3. Supabase: log the session row (best effort — never block login on logging)
  if (supabaseAdmin) {
    const sessionHash = hashSessionCookie(sessionCookie);
    const { error } = await supabaseAdmin.from('sessions').insert({
      user_id: decoded.uid,
      session_hash: sessionHash,
      ip_address: params.ipAddress,
      user_agent: params.userAgent,
    });
    if (error) {
      console.error('[session] Failed to log session row:', error);
    }
  } else {
    console.warn('[session] supabaseAdmin not configured — skipping session log');
  }

  return {
    sessionCookie,
    uid: decoded.uid,
    expiresInMs: SESSION_MAX_AGE_MS,
  };
}

/** Verify a session cookie. Returns decoded claims or null. */
export async function verifySession(sessionCookie: string) {
  try {
    const auth = getAuth();
    return await auth.verifySessionCookie(sessionCookie, true); // true = check revoked
  } catch (err) {
    console.error('[session] verifySession failed:', err);
    return null;
  }
}

/** Touch last_active_at for a session (call from authenticated routes). */
export async function touchSession(sessionCookie: string) {
  if (!supabaseAdmin) return;
  const sessionHash = hashSessionCookie(sessionCookie);
  const { error } = await supabaseAdmin
    .from('sessions')
    .update({ last_active_at: new Date().toISOString() })
    .eq('session_hash', sessionHash)
    .eq('revoked', false);
  if (error) console.error('[session] touchSession failed:', error);
}

/** Mark a single session as revoked (logout). */
export async function revokeSessionByCookie(sessionCookie: string) {
  if (!supabaseAdmin) return;
  const sessionHash = hashSessionCookie(sessionCookie);
  const { error } = await supabaseAdmin
    .from('sessions')
    .update({ revoked: true })
    .eq('session_hash', sessionHash);
  if (error) console.error('[session] revokeSessionByCookie failed:', error);
}

/** Revoke ALL sessions for a user (admin "force logout"). */
export async function revokeAllUserSessions(uid: string) {
  try {
    await getAuth().revokeRefreshTokens(uid);
  } catch (err) {
    console.error('[session] revokeRefreshTokens failed:', err);
  }
  if (!supabaseAdmin) return;
  const { error } = await supabaseAdmin
    .from('sessions')
    .update({ revoked: true })
    .eq('user_id', uid)
    .eq('revoked', false);
  if (error) console.error('[session] revokeAllUserSessions failed:', error);
}

/** Read the session cookie from a Request. */
export function getSessionCookie(request: Request): string | null {
  const cookieHeader = request.headers.get('cookie');
  return (
    cookieHeader
      ?.split('; ')
      .find((row) => row.startsWith(`${SESSION_COOKIE_NAME}=`))
      ?.split('=')[1] ?? null
  );
}