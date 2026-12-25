import { NextRequest, NextResponse } from 'next/server';
import { callerOf, demoOpen } from '@/lib/server/caller';
import { cloudinary, hasCloudinary } from '@/lib/server/cloudinary';
import { notStored, uploadFailed } from '@/lib/server/uploadAnswer';
import { checkBoothUpload, checkBrandUpload } from '@/lib/server/uploadPolicy';

const MAX_BODY = 64 * 1024 * 1024;

/** Stores a file of a session for a booth, or an Owner's own picture for the dashboard. */
export async function POST(req: NextRequest) {
  try {
    const caller = demoOpen() ? { kind: 'device' as const, ownerId: 'demo', opens: async () => false } : await callerOf(req);
    if (!caller) return notStored(401, 'Sign in first');
    if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return notStored(413, 'Too large');

    const body = (await req.json().catch(() => null)) ?? {};
    const file = caller.kind === 'device' ? checkBoothUpload(body, caller.ownerId) : checkBrandUpload(body, caller.ownerId);
    if (typeof file === 'string') return notStored(400, `Refused: ${file}`);
    if (file.pages && !(await caller.opens(...file.pages))) return notStored(403, 'Not allowed');
    if (!hasCloudinary()) return notStored(503, 'Cloudinary is not set up');

    const upload = cloudinary.uploader.upload(file.image, {
      folder: file.folder,
      public_id: file.name,
      // Never replace an existing file; a retry returns the one already stored.
      overwrite: false,
      resource_type: file.video ? 'video' : 'image',
      tags: file.tags,
      // Store at most ~2000 px on the long side.
      transformation: file.video ? undefined : [{ width: 2000, height: 2000, crop: 'limit' }],
    });
    const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Cloudinary took too long')), file.video ? 90_000 : 30_000));
    const stored = await Promise.race([upload, late]);
    return NextResponse.json({ url: stored.secure_url, publicId: stored.public_id });
  } catch (err) {
    return uploadFailed(err);
  }
}
