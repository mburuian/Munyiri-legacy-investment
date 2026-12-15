// A generic function to upload a file to Cloudinary via signed upload
export async function uploadToCloudinary(
  file: File,
  resourceType: 'image' | 'auto' = 'image'
): Promise<{ secure_url: string; public_id: string }> {
  // 1. Get the signature from your API route
  const timestamp = Math.round(new Date().getTime() / 1000);
  
  const signRes = await fetch('/api/cloudinary/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      paramsToSign: {
        timestamp: timestamp,
        upload_preset: process.env.NEXT_PUBLIC_CLOUDINARY_PRESET || 'fleet_uploads',
      },
    }),
  });

  if (!signRes.ok) throw new Error('Failed to get upload signature');
  const { signature } = await signRes.json();

  // 2. Build FormData for the upload
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY!);
  formData.append('timestamp', String(timestamp));
  formData.append('signature', signature);
  formData.append('upload_preset', process.env.NEXT_PUBLIC_CLOUDINARY_PRESET || 'fleet_uploads');

  // 3. Upload directly to Cloudinary
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const uploadUrl = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`;

  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    body: formData,
  });

  if (!uploadRes.ok) {
    const error = await uploadRes.json();
    throw new Error(error.error?.message || 'Upload failed');
  }

  return uploadRes.json();
}