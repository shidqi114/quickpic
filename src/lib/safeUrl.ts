/** Image addresses a guest page may show: our own CDN and storage, and small inline images. */
const HOSTS = [/^res\.cloudinary\.com$/, /^firebasestorage\.googleapis\.com$/, /\.firebasestorage\.app$/];
const INLINE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export function trustedImageUrl(raw: string | null | undefined, allowInline = false): string {
  if (!raw) return '';
  if (allowInline && raw.length < 2_000_000 && INLINE.test(raw)) return raw;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.username && !u.password && HOSTS.some((h) => h.test(u.hostname)) ? u.toString() : '';
  } catch {
    return '';
  }
}
