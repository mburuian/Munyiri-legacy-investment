// src/lib/driver/auth.ts
// SERVER-ONLY. Resolves the logged-in Firebase user to their driver row.
import { verifySession, getSessionCookie } from '../../lib/firebase/session';
import { supabaseAdmin } from '../../lib/supabase/server';

export interface ResolvedDriver {
  uid: string;
  email: string;
  driverId: string;      // drivers.id (uuid)
  driverCode: string;    // DRV-0001
  fullName: string;
  phone: string | null;
  photoUrl: string | null;
  licenseNumber: string;
  licenseExpiry: string | null;
  employmentStatus: string;
  admissionStatus: string;
  accountStatus: string;
}

export interface DriverAuthResult {
  authenticated: boolean;
  driver?: ResolvedDriver;
  error?: string;
  status?: number;
}

export async function resolveDriver(request: Request): Promise<DriverAuthResult> {
  const cookie = getSessionCookie(request);
  if (!cookie) return { authenticated: false, error: 'No session', status: 401 };

  const decoded = await verifySession(cookie);
  if (!decoded) return { authenticated: false, error: 'Invalid session', status: 401 };

  if (!supabaseAdmin) {
    return { authenticated: false, error: 'Supabase not configured', status: 500 };
  }

  const { data: driver, error } = await supabaseAdmin
    .from('drivers')
    .select(
      'id, driver_id, user_id, full_name, phone, email, photo_url, license_number, license_expiry_date, employment_status, admission_status, account_status'
    )
    .eq('user_id', decoded.uid)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) return { authenticated: false, error: error.message, status: 500 };
  if (!driver) {
    return { authenticated: false, error: 'Driver record not found for this account', status: 404 };
  }

  return {
    authenticated: true,
    driver: {
      uid: decoded.uid,
      email: driver.email || decoded.email || '',
      driverId: driver.id,
      driverCode: driver.driver_id,
      fullName: driver.full_name,
      phone: driver.phone,
      photoUrl: driver.photo_url,
      licenseNumber: driver.license_number,
      licenseExpiry: driver.license_expiry_date,
      employmentStatus: driver.employment_status,
      admissionStatus: driver.admission_status,
      accountStatus: driver.account_status,
    },
  };
}