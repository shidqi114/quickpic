import { NextRequest, NextResponse } from 'next/server';
import { v2 as cloudinary } from 'cloudinary';
import { callerOf } from '@/lib/server/caller';
import { checkGif } from '@/lib/server/uploadPolicy';

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

const demoOpen = () => !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.NODE_ENV !== 'production';

/**
 * Builds the session GIF from the shots tagged `shotsTag` (ordered by public id),
 * then stores it as an ordinary image so it carries the session's expiry tags.
 * Booths only.
 */
export async function POST(req: NextRequest) {
  const caller = demoOpen() ? { kind: 'device' as const, ownerId: 'demo' } : await callerOf(req);
  if (!caller || caller.kind !== 'device') return NextResponse.json({ error: 'Sign in first', url: null }, { status: 401 });
  try {
    const ok = checkGif((await req.json()) ?? {}, `quickpic/${caller.ownerId}`);
    if (typeof ok === 'string') return NextResponse.json({ error: `Refused: ${ok}`, url: null }, { status: 400 });
    if (!process.env.CLOUDINARY_API_SECRET) {
      return NextResponse.json({ error: 'Cloudinary credentials not configured on server', url: null });
    }

    const multi = await cloudinary.uploader.multi(ok.shotsTag, {
      format: 'gif',
      // dl_450: 450 ms per frame.
      transformation: [{ width: 1080, height: 1080, crop: 'limit', delay: 450 }],
    });
    const result = await cloudinary.uploader.upload(multi.secure_url, {
      folder: ok.folder,
      public_id: ok.publicId,
      overwrite: false,
      resource_type: 'image',
      tags: ok.tags,
    });
    await cloudinary.uploader.destroy(ok.shotsTag, { type: 'multi' }).catch(() => undefined);

    return NextResponse.json({ url: result.secure_url, publicId: result.public_id });
  } catch (error: unknown) {
    const e = error as { message?: string; error?: { message?: string } } | null;
    console.warn('[Cloudinary GIF Route] error:', e?.message || e?.error?.message || 'GIF failed');
    return NextResponse.json({ error: 'GIF failed', url: null });
  }
}
