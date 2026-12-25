import { NextResponse } from 'next/server';
import { sharedPhotos } from '@/lib/server/sharedPhotos';

/**
 * The photos on an event's public page. Vercel keeps an answer for five minutes and gives it to every
 * visitor, so a busy event costs a few hundred reads now and then instead of that many for each guest.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ ownerId: string; eventId: string }> }) {
  const { ownerId, eventId } = await params;
  try {
    return NextResponse.json(await sharedPhotos(ownerId, eventId), { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=300' } });
  } catch (err) {
    console.warn('[Event route] Not read:', err);
    return NextResponse.json({ error: 'Not read' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  }
}
