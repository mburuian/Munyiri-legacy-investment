// src/app/api/driver/me/route.ts
import { NextResponse } from 'next/server';
import { resolveDriver } from '../../../../lib/driver/auth';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const result = await resolveDriver(request);
  if (!result.authenticated || !result.driver) {
    return NextResponse.json({ error: result.error }, { status: result.status ?? 401 });
  }
  return NextResponse.json({ driver: result.driver });
}