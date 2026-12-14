// Deletes Cloudinary photos whose expiry day has passed.
// Run: node --experimental-strip-types scripts/cleanup-expired.mts
// Needs CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
import { v2 as cloudinary } from 'cloudinary';
import { pastExpiryTags } from '../src/lib/booth/sessionAssets.ts';

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
  console.error('Missing CLOUDINARY_* environment variables.');
  process.exit(1);
}
cloudinary.config({
  cloud_name: CLOUDINARY_CLOUD_NAME,
  api_key: CLOUDINARY_API_KEY,
  api_secret: CLOUDINARY_API_SECRET,
});

const lookback = Number(process.env.LOOKBACK_DAYS || 120);
let total = 0;
for (const tag of pastExpiryTags(Date.now(), lookback)) {
  for (const resource_type of ['image', 'video'] as const) {
    // Each call deletes up to 1000; repeat until the tag is empty.
    for (;;) {
      const res = await cloudinary.api.delete_resources_by_tag(tag, { resource_type });
      const n = Object.keys(res.deleted || {}).length;
      total += n;
      if (n) console.log(`${tag} ${resource_type}: ${n}`);
      if (!res.partial) break;
    }
  }
}
console.log(`Deleted ${total} expired files.`);
