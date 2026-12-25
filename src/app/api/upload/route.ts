import { NextRequest, NextResponse } from 'next/server';
import { callerOf, demoOpen } from '@/lib/server/caller';
import { cloudinary, cloudinaryProblem, hasCloudinary } from '@/lib/server/cloudinary';
import { checkUpload } from '@/lib/server/uploadPolicy';

const MAX_BODY = 64 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const caller = demoOpen() ? { kind: 'device' as const, ownerId: 'demo' } : await callerOf(req);
  if (!caller) return NextResponse.json({ error: 'Sign in first', url: null }, { status: 401 });
  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) {
    return NextResponse.json({ error: 'Too large', url: null }, { status: 413 });
  }

  try {
    const body = await req.json();
    // A booth writes under its Owner's session folders; a person under the Owner's brand folder.
    const root = caller.kind === 'device' ? `quickpic/${caller.ownerId}` : `quickpic_brand/${caller.ownerId}`;
    const ok = checkUpload(body ?? {}, root);
    if (typeof ok === 'string') return NextResponse.json({ error: `Refused: ${ok}`, url: null }, { status: 400 });

    if (!hasCloudinary()) {
      return NextResponse.json({ error: 'Cloudinary credentials not configured on server', url: null }, { status: 200 });
    }

    const uploadPromise = cloudinary.uploader.upload(ok.image, {
      folder: ok.folder,
      public_id: ok.publicId,
      // Never replace an existing file; a retry returns the one already stored.
      overwrite: false,
      resource_type: ok.video ? 'video' : 'image',
      tags: ok.tags,
      // Store at most ~2000 px on the long side.
      transformation: ok.video ? undefined : [{ width: 2000, height: 2000, crop: 'limit' }],
    });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Cloudinary upload timed out')), ok.video ? 90000 : 30000)
    );
    const result = (await Promise.race([uploadPromise, timeoutPromise])) as {
      secure_url?: string; url?: string; public_id?: string; format?: string; width?: number; height?: number;
    };

    return NextResponse.json({
      url: result.secure_url || result.url,
      publicId: result.public_id,
      format: result.format,
      width: result.width,
      height: result.height,
    });
  } catch (error: unknown) {
    console.warn('[Cloudinary API Route] Upload error:', cloudinaryProblem(error));
    return NextResponse.json({ error: 'Upload failed', url: null }, { status: 200 });
  }
}
