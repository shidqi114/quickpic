import { NextRequest, NextResponse } from 'next/server';
import { callerOf, demoOpen } from '@/lib/server/caller';
import { cloudinary, hasCloudinary } from '@/lib/server/cloudinary';
import { notStored, uploadFailed } from '@/lib/server/uploadAnswer';
import { checkGif } from '@/lib/server/uploadPolicy';

/**
 * Builds the session's GIF from its stored shots (ordered by public id), then stores it
 * as an ordinary image so it carries the session's expiry tag. Booths only.
 */
export async function POST(req: NextRequest) {
  try {
    const caller = demoOpen() ? { kind: 'device' as const, ownerId: 'demo' } : await callerOf(req);
    if (caller?.kind !== 'device') return notStored(401, 'Pair this booth first');
    const gif = checkGif((await req.json().catch(() => null)) ?? {}, caller.ownerId);
    if (typeof gif === 'string') return notStored(400, `Refused: ${gif}`);
    if (!hasCloudinary()) return notStored(503, 'Cloudinary is not set up');

    const multi = await cloudinary.uploader.multi(gif.shotsTag, {
      format: 'gif',
      // 450 ms per frame.
      transformation: [{ width: 1080, height: 1080, crop: 'limit', delay: 450 }],
    });
    try {
      const stored = await cloudinary.uploader.upload(multi.secure_url, {
        folder: gif.folder,
        public_id: gif.name,
        overwrite: false,
        resource_type: 'image',
        tags: gif.tags,
      });
      return NextResponse.json({ url: stored.secure_url, publicId: stored.public_id });
    } finally {
      // This first GIF has no expiry day, so it goes even when storing the other one failed.
      await cloudinary.uploader.destroy(gif.shotsTag, { type: 'multi' }).catch(() => undefined);
    }
  } catch (err) {
    return uploadFailed(err);
  }
}
