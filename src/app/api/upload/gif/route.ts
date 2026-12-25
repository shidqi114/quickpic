import { NextRequest, NextResponse } from 'next/server';
import { callerOf, demoOpen } from '@/lib/server/caller';
import { cloudinary, cloudinaryProblem, hasCloudinary } from '@/lib/server/cloudinary';
import { checkGif } from '@/lib/server/uploadPolicy';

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
    if (!hasCloudinary()) {
      return NextResponse.json({ error: 'Cloudinary credentials not configured on server', url: null });
    }

    const multi = await cloudinary.uploader.multi(ok.shotsTag, {
      format: 'gif',
      // dl_450: 450 ms per frame.
      transformation: [{ width: 1080, height: 1080, crop: 'limit', delay: 450 }],
    });
    try {
      const result = await cloudinary.uploader.upload(multi.secure_url, {
        folder: ok.folder,
        public_id: ok.publicId,
        overwrite: false,
        resource_type: 'image',
        tags: ok.tags,
      });
      return NextResponse.json({ url: result.secure_url, publicId: result.public_id });
    } finally {
      // This first GIF has no expiry day, so it goes even when storing the other one failed.
      await cloudinary.uploader.destroy(ok.shotsTag, { type: 'multi' }).catch(() => undefined);
    }
  } catch (error: unknown) {
    console.warn('[Cloudinary GIF Route] error:', cloudinaryProblem(error));
    return NextResponse.json({ error: 'GIF failed', url: null });
  }
}
