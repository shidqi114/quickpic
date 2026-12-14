import { NextRequest, NextResponse } from 'next/server';
import { v2 as cloudinary } from 'cloudinary';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

/**
 * Builds the session GIF from the shots tagged `shotsTag` (ordered by public id),
 * then stores it as an ordinary image so it carries the session's expiry tags.
 */
export async function POST(req: NextRequest) {
  try {
    const { shotsTag, folder, publicId, tags } = await req.json();
    if (!shotsTag || !publicId) {
      return NextResponse.json({ error: 'shotsTag and publicId are required', url: null }, { status: 400 });
    }
    if (!process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Cloudinary credentials not configured on server', url: null });
    }

    const multi = await cloudinary.uploader.multi(shotsTag, {
      format: 'gif',
      // dl_450: 450 ms per frame.
      transformation: [{ width: 1080, height: 1080, crop: 'limit', delay: 450 }],
    });
    const result = await cloudinary.uploader.upload(multi.secure_url, {
      folder,
      public_id: publicId,
      overwrite: true,
      resource_type: 'image',
      tags: Array.isArray(tags) ? tags : undefined,
    });
    await cloudinary.uploader.destroy(shotsTag, { type: 'multi' }).catch(() => undefined);

    return NextResponse.json({ url: result.secure_url, publicId: result.public_id });
  } catch (error: unknown) {
    const e = error as { message?: string; error?: { message?: string } } | null;
    const message = e?.message || e?.error?.message || 'GIF failed';
    console.warn('[Cloudinary GIF Route] error:', message);
    return NextResponse.json({ error: message, url: null });
  }
}
