import { Suspense } from 'react';
import { headers } from 'next/headers';
import { cloudName } from '@/lib/server/cloudName';
import { guestSession } from '@/lib/server/guestSession';
import type { WelcomeLanguage } from '@/types/photobooth';
import { GuestGallery, Searching } from './GuestGallery';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string | string[] }>;
}

export default async function GuestGalleryPage({ params, searchParams }: PageProps) {
  const id = decodeURIComponent((await params).id);
  const asked = (await searchParams).lang ?? (await headers()).get('accept-language');
  const language = String(asked).toLowerCase().startsWith('id') ? 'id' : 'en';
  return (
    <Suspense fallback={<Searching language={language} />}>
      <Found id={id} language={language} />
    </Suspense>
  );
}

/** The server looks the photos up, so a phone on a slow connection shows the strip before it has loaded the app. */
async function Found({ id, language }: { id: string; language: WelcomeLanguage }) {
  return <GuestGallery id={id} cloud={cloudName()} language={language} found={await guestSession(id)} />;
}
