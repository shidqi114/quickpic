// Deletes Cloudinary photos whose expiry day has passed.
// Run: node --experimental-strip-types scripts/cleanup-expired.mts
// Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
import { pastExpiryTags } from '../src/lib/booth/sessionAssets.ts';
import { cloudinary, cloudinaryProblem, deleteFiles, hasCloudinary } from '../src/lib/server/cloudinary.ts';

if (!hasCloudinary()) {
  console.error('Missing CLOUDINARY_* environment variables.');
  process.exit(1);
}

const TYPES = ['image', 'video'] as const;
/** This many days in a row mean that Cloudinary is out of reach. */
const ENOUGH = 5;

async function filesWith(tag: string, type: (typeof TYPES)[number]) {
  const found: Array<{ publicId: string; video: boolean }> = [];
  let next: string | undefined;
  do {
    const page = await cloudinary.api.resources_by_tag(tag, { resource_type: type, max_results: 500, next_cursor: next });
    for (const file of page.resources) found.push({ publicId: file.public_id, video: type === 'video' });
    next = page.next_cursor;
  } while (next);
  return found;
}

let deleted = 0;
let inARow = 0;
for (const tag of pastExpiryTags(Date.now(), Number(process.env.LOOKBACK_DAYS || 120))) {
  try {
    for (const type of TYPES) {
      const files = await filesWith(tag, type);
      if (!files.length) continue;
      await deleteFiles(files);
      deleted += files.length;
      console.log(`${tag} ${type}: ${files.length}`);
    }
    inARow = 0;
  } catch (err) {
    // The other days still get their turn, and GitHub reports the run as failed.
    console.error(`${tag}: ${cloudinaryProblem(err)}`);
    process.exitCode = 1;
    if (++inARow >= ENOUGH) break;
  }
}
console.log(`Deleted ${deleted} expired files.`);
