import { cloudName } from '@/lib/server/cloudName';
import { GuestGallery } from './GuestGallery';

export default async function GuestGalleryPage({ params }: { params: Promise<{ id: string }> }) {
  return <GuestGallery id={decodeURIComponent((await params).id)} cloud={cloudName()} />;
}
