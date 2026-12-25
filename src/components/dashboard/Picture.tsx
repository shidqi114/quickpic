'use client';

import { useState } from 'react';
import { smallPicture } from '@/lib/dashboard/gallery';

/** A strip or pose at list size. When the small copy can't be made, the full picture loads. Before its upload it has no address and its place stays empty. */
export function Picture({ url, alt = '', className }: { url?: string; alt?: string; className: string }) {
  const [full, setFull] = useState(false);
  if (!url) return <span className={`block ${className}`} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={full ? url : smallPicture(url, 400)} onError={() => setFull(true)} alt={alt} loading="lazy" className={className} />;
}
