// src/lib/firebase/admin.ts
import admin from 'firebase-admin';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

// Flag to track if Firebase Admin is initialized
let isFirebaseAdminInitialized = false;

// Admin emails from environment variables
const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || 'admin@munyirilegacy.com')
  .split(',')
  .map((e) => e.trim())
  .filter(Boolean);

// ============================================================
// Firebase Admin initialization
// Uses a single JSON env var: FIREBASE_SERVICE_ACCOUNT_KEY
// ============================================================
try {
  if (!admin.apps.length) {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

    console.log('Firebase Admin init check:', {
      hasServiceAccountJson: !!serviceAccountJson,
      jsonLength: serviceAccountJson?.length ?? 0,
      nodeEnv: process.env.NODE_ENV,
    });

    if (serviceAccountJson) {
      // Parse the JSON — this automatically converts the \n inside
      // the private_key field into real newlines.
      const serviceAccount = JSON.parse(serviceAccountJson);

      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });

      console.log('✅ Firebase Admin initialized with service account');
    } else {
      // IMPORTANT: always call initializeApp(), even without credentials.
      // Otherwise getFirestore() throws at import time and crashes the build
      // for any route that imports `db`.
      // Without credentials, auth/DB calls will fail at runtime in production,
      // but the build succeeds and dev fallbacks still work.
      admin.initializeApp();
      console.warn(
        '⚠️ FIREBASE_SERVICE_ACCOUNT_KEY missing — initialized without credentials'
      );
    }

    isFirebaseAdminInitialized = true;
  } else {
    isFirebaseAdminInitialized = true;
    console.log('✅ Firebase Admin already initialized');
  }
} catch (error) {
  console.error('❌ Firebase Admin initialization error:', error);
}

// ============================================================
// Lazy Firestore instance
// Safe to import even if initialization failed — the error surfaces
// only when a route actually calls db.collection(...) etc.
// ============================================================
let _db: Firestore | null = null;
export const db = new Proxy({} as Firestore, {
  get(_target, prop, receiver) {
    if (!_db) _db = getFirestore();
    const value = Reflect.get(_db, prop, receiver);
    return typeof value === 'function' ? value.bind(_db) : value;
  },
});

// ============================================================
// verifyAuth — Bearer token verification (kept for existing routes)
// ============================================================
export async function verifyAuth(request: Request) {
  try {
    console.log('🔑 Verifying authentication token...');

    // DEVELOPMENT BYPASS — always returns authenticated for testing
    if (process.env.NODE_ENV === 'development') {
      console.log('🔓 DEVELOPMENT MODE: Bypassing authentication');

      const authHeader = request.headers.get('authorization');
      let email = 'admin@munyirilegacy.com';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          const token = authHeader.split('Bearer ')[1];
          const base64Url = token.split('.')[1];
          const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
          const payload = JSON.parse(Buffer.from(base64, 'base64').toString());
          email = payload.email || email;
        } catch {
          // Ignore decode errors
        }
      }

      const isAdmin = ADMIN_EMAILS.includes(email);

      return {
        authenticated: true,
        user: {
          uid: 'dev-uid-123',
          email,
          name: email.split('@')[0],
          role: isAdmin ? 'ADMIN' : 'DRIVER',
          phone: null,
          avatar: null,
        },
        status: 200,
      };
    }

    // PRODUCTION — real token verification
    const authHeader = request.headers.get('authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('❌ No token provided');
      return { authenticated: false, error: 'No token provided', status: 401 };
    }

    const token = authHeader.split('Bearer ')[1];

    if (!token) {
      console.log('❌ Invalid token format');
      return { authenticated: false, error: 'Invalid token', status: 401 };
    }

    if (!isFirebaseAdminInitialized) {
      console.error('❌ Firebase Admin not initialized');
      return {
        authenticated: false,
        error: 'Authentication service unavailable',
        status: 503,
      };
    }

    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(token);
      console.log('✅ Token verified for email:', decodedToken.email);
    } catch (verifyError) {
      console.error('❌ Token verification failed:', verifyError);
      return { authenticated: false, error: 'Invalid or expired token', status: 401 };
    }

    const email = decodedToken.email || '';
    const isAdmin = ADMIN_EMAILS.includes(email);

    return {
      authenticated: true,
      user: {
        uid: decodedToken.uid,
        email,
        name: decodedToken.name || email.split('@')[0],
        role: isAdmin ? 'ADMIN' : 'DRIVER',
        phone: decodedToken.phone_number || null,
        avatar: decodedToken.picture || null,
      },
      status: 200,
    };
  } catch (error) {
    console.error('❌ Auth verification error:', error);
    return { authenticated: false, error: 'Authentication failed', status: 401 };
  }
}

// ============================================================
// verifyDriverAuth — Bearer token verification for drivers
// ============================================================
export async function verifyDriverAuth(request: Request) {
  try {
    console.log('🔑 Verifying driver authentication...');

    if (process.env.NODE_ENV === 'development') {
      console.log('🔓 DEVELOPMENT MODE: Bypassing driver authentication');

      const authHeader = request.headers.get('authorization');
      let email = 'driver@example.com';

      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          const token = authHeader.split('Bearer ')[1];
          const base64Url = token.split('.')[1];
          const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
          const payload = JSON.parse(Buffer.from(base64, 'base64').toString());
          email = payload.email || email;
        } catch {
          // Ignore decode errors
        }
      }

      const isAdmin = ADMIN_EMAILS.includes(email);

      return {
        authenticated: true,
        user: {
          uid: 'dev-driver-uid',
          email,
          name: email.split('@')[0],
          role: isAdmin ? 'ADMIN' : 'DRIVER',
          phone: '+254711111111',
          avatar: null,
          driver: {
            id: 'dev-driver-profile-id',
            licenseNumber: 'DEV123456',
            status: 'ACTIVE',
            createdAt: new Date(),
            assignedVehicle: null,
            rating: 4.5,
            tripsCompleted: 0,
            totalRevenue: 0,
          },
        },
        status: 200,
      };
    }

    const authHeader = request.headers.get('authorization');

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('❌ No token provided');
      return { authenticated: false, error: 'No token provided', status: 401 };
    }

    const token = authHeader.split('Bearer ')[1];

    if (!token) {
      console.log('❌ Invalid token format');
      return { authenticated: false, error: 'Invalid token', status: 401 };
    }

    if (!isFirebaseAdminInitialized) {
      console.error('❌ Firebase Admin not initialized');
      return {
        authenticated: false,
        error: 'Authentication service unavailable',
        status: 503,
      };
    }

    let decodedToken;
    try {
      decodedToken = await admin.auth().verifyIdToken(token);
      console.log('✅ Token verified for email:', decodedToken.email);
    } catch (verifyError) {
      console.error('❌ Token verification failed:', verifyError);
      return { authenticated: false, error: 'Invalid or expired token', status: 401 };
    }

    const email = decodedToken.email || '';
    const isAdmin = ADMIN_EMAILS.includes(email);

    return {
      authenticated: true,
      user: {
        uid: decodedToken.uid,
        email,
        name: decodedToken.name || email.split('@')[0],
        role: isAdmin ? 'ADMIN' : 'DRIVER',
        phone: decodedToken.phone_number || null,
        avatar: decodedToken.picture || null,
        driver: {
          id: `driver-${decodedToken.uid}`,
          licenseNumber:
            'TEMP-' + Math.random().toString(36).substring(7).toUpperCase(),
          status: 'ACTIVE',
          createdAt: new Date(),
          assignedVehicle: null,
          rating: null,
          tripsCompleted: 0,
          totalRevenue: 0,
        },
      },
      status: 200,
    };
  } catch (error) {
    console.error('❌ Driver auth verification error:', error);
    return { authenticated: false, error: 'Authentication failed', status: 401 };
  }
}

// ============================================================
// verifyAuthFromCookie — HttpOnly session cookie verification
// ============================================================
export async function verifyAuthFromCookie(request: Request) {
  const cookieHeader = request.headers.get('cookie');
  const sessionCookie = cookieHeader
    ?.split('; ')
    .find((row) => row.startsWith('session='))
    ?.split('=')[1];

  if (!sessionCookie) {
    return { authenticated: false, error: 'No session', status: 401 } as const;
  }

  if (!isFirebaseAdminInitialized) {
    return {
      authenticated: false,
      error: 'Authentication service unavailable',
      status: 503,
    } as const;
  }

  try {
    const decoded = await admin.auth().verifySessionCookie(sessionCookie, true);
    const email = decoded.email || '';
    const isAdmin = ADMIN_EMAILS.includes(email);
    const claimRole = (decoded as { role?: string }).role;
    const role =
      claimRole === 'admin' || claimRole === 'manager' || claimRole === 'driver'
        ? claimRole
        : isAdmin
        ? 'ADMIN'
        : 'DRIVER';

    return {
      authenticated: true,
      user: {
        uid: decoded.uid,
        email,
        name: decoded.name || email.split('@')[0],
        role,
        phone: (decoded as { phone_number?: string }).phone_number || null,
        avatar: (decoded as { picture?: string }).picture || null,
      },
      status: 200,
    } as const;
  } catch (err) {
    console.error('[verifyAuthFromCookie] failed:', err);
    return {
      authenticated: false,
      error: 'Invalid or expired session',
      status: 401,
    } as const;
  }
}

// ============================================================
// hasRole
// ============================================================
export function hasRole(
  user: { role?: string } | null | undefined,
  allowedRoles: string[]
): boolean {
  return !!user && !!user.role && allowedRoles.includes(user.role);
}

// ============================================================
// createSessionToken (optional utility)
// ============================================================
export async function createSessionToken(uid: string) {
  try {
    if (!isFirebaseAdminInitialized) {
      throw new Error('Firebase Admin not initialized');
    }

    const customToken = await admin.auth().createCustomToken(uid);
    return { success: true, token: customToken };
  } catch (error) {
    console.error('Error creating session token:', error);
    return { success: false, error: 'Failed to create session token' };
  }
}