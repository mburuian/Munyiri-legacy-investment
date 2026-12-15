// src/app/api/maps/route.ts
import { NextResponse } from 'next/server';
import { verifyAuthFromCookie } from '../../../lib/firebase/admin';

export const runtime = 'nodejs';

const KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY;

/* ---------- Geocode ---------- */
async function geocode(text: string) {
  if (!KEY) return null;
  try {
    const res = await fetch(
      `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(text)}&filter=countrycode:ke&limit=1&apiKey=${KEY}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const feat = data.features?.[0];
    if (!feat) return null;
    return {
      address: feat.properties.formatted as string,
      lat: feat.properties.lat as number,
      lng: feat.properties.lon as number,
    };
  } catch {
    return null;
  }
}

/* ---------- Route ---------- */
async function route(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
) {
  if (!KEY) return null;
  try {
    const url = `https://api.geoapify.com/v1/routing?waypoints=${from.lat},${from.lng}|${to.lat},${to.lng}&mode=drive&apiKey=${KEY}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const feat = data.features?.[0];
    if (!feat) return null;
    return {
      distanceKm: feat.properties.distance / 1000,
      durationMinutes: feat.properties.time / 60,
      geometry: (feat.geometry.coordinates[0] as Array<[number, number]>).map(
        ([lng, lat]) => [lat, lng] as [number, number]
      ),
    };
  } catch {
    return null;
  }
}

/* ---------- API handler ---------- */
export async function POST(request: Request) {
  const auth = await verifyAuthFromCookie(request);
  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status ?? 401 });
  }
  if (!KEY) {
    return NextResponse.json({ error: 'Maps API not configured' }, { status: 500 });
  }

  try {
    const body = (await request.json()) as {
      origin?: string;
      destination?: string;
    };

    const origin = body.origin?.trim();
    const destination = body.destination?.trim();

    if (!origin || !destination) {
      return NextResponse.json({ error: 'Origin and destination required' }, { status: 400 });
    }

    const [fromPoint, toPoint] = await Promise.all([
      geocode(origin),
      geocode(destination),
    ]);

    if (!fromPoint || !toPoint) {
      return NextResponse.json(
        { error: 'Could not find one or both locations. Try a more specific address.' },
        { status: 404 }
      );
    }

    const routeInfo = await route(fromPoint, toPoint);

    return NextResponse.json({
      origin: fromPoint,
      destination: toPoint,
      route: routeInfo,
    });
  } catch (err) {
    console.error('[maps] error:', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Maps request failed' },
      { status: 500 }
    );
  }
}