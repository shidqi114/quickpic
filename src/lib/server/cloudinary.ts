import { v2 as cloudinary } from 'cloudinary';
import { cloudName } from './cloudName.ts';
import type { StoredFile } from './uploadPolicy.ts';

cloudinary.config({
  cloud_name: cloudName(),
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export { cloudinary };

/** Whether pictures can go online at all. Without an account they stay on the photobox. */
export const hasCloudinary = () => Boolean(cloudinary.config().cloud_name && cloudinary.config().api_secret);

/** The SDK rejects with plain objects, not Error instances. */
export const cloudinaryProblem = (err: unknown) => {
  const e = err as { message?: string; error?: { message?: string } } | null;
  return e?.message || e?.error?.message || 'unknown';
};

/** The file itself is the problem, so sending it again changes nothing. */
export const isBadFile = (err: unknown) => /invalid (image|video)|unsupported|corrupt|too large|empty file/i.test(cloudinaryProblem(err));

const AT_ONCE = 8;

/**
 * Deletes files for good, one request for each. Only that clears the copies on Cloudinary's network
 * as well: after deleting many with one request, a link can go on working for 30 days.
 */
export async function deleteFiles(files: StoredFile[]): Promise<void> {
  if (!hasCloudinary()) throw new Error('No Cloudinary account is set');
  const waiting = [...files];
  const problems: string[] = [];
  const work = async () => {
    // One bad file doesn't keep the others online. This many mean that Cloudinary is out of reach.
    while (waiting.length && problems.length < AT_ONCE) {
      const file = waiting.pop()!;
      try {
        const { result } = await cloudinary.uploader.destroy(file.publicId, { resource_type: file.video ? 'video' : 'image', invalidate: true });
        if (result !== 'ok' && result !== 'not found') problems.push(String(result));
      } catch (err) {
        problems.push(cloudinaryProblem(err));
      }
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  if (problems.length) throw new Error(`${problems.length} of ${files.length} files not deleted: ${problems[0]}`);
}
