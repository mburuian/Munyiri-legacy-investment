import { NextResponse } from 'next/server';
import { v2 as cloudinary } from 'cloudinary';
import { verifyAuthFromCookie } from '../../../../lib/firebase/admin';

// Configure Cloudinary with server-side secrets
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function POST(request: Request) {
  // 1. Security Check: Only authenticated admins can request signatures
  const auth = await verifyAuthFromCookie(request);
  const role = String(auth.user?.role || '').toLowerCase();
  if (!auth.authenticated || (role !== 'admin' && role !== 'manager')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { paramsToSign } = body;

    // 2. Sign the parameters sent from the client
    const signature = cloudinary.utils.api_sign_request(
      paramsToSign,
      process.env.CLOUDINARY_API_SECRET as string
    );

    return NextResponse.json({ signature });
  } catch (error) {
    console.error('[cloudinary-sign]', error);
    return NextResponse.json({ error: 'Failed to sign request' }, { status: 500 });
  }
}