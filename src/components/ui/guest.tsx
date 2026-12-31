'use client';

import { useSyncExternalStore } from 'react';
import { shownLinks, type BioPage } from '@/lib/bio';
import { trustedImageUrl } from '@/lib/safeUrl';
import { DEFAULT_LOOK, lookVars, type SharingLook } from '@/lib/sharing';
import type { WelcomeLanguage } from '@/types/photobooth';

const never = () => () => {};

function pageLanguage(): WelcomeLanguage {
  const asked = new URLSearchParams(window.location.search).get('lang');
  if (asked === 'id' || asked === 'en') return asked;
  return navigator.language?.toLowerCase().startsWith('id') ? 'id' : 'en';
}

/** The language the photobox sent along, or else the phone's own. `first` is the server's guess, for until the page runs. */
export const useGuestLanguage = (first: WelcomeLanguage = 'en') => useSyncExternalStore<WelcomeLanguage>(never, pageLanguage, () => first);

/** False in the page as the server sends it. A server doesn't know what day it is where the phone is. */
export const useOnPhone = () => useSyncExternalStore(never, () => true, () => false);

export type Look = Omit<SharingLook, 'ownerId'>;

/** A page guests open on their phone, in the Owner's look. The dashboard's preview sets --phone, the height of its phone. */
export function GuestPage({ look, className = '', children }: { look?: Look | null; className?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-(--phone,100dvh) bg-paper text-ink font-display transition-colors duration-500" style={lookVars(look ?? DEFAULT_LOOK)}>
      <div className={`@container mx-auto min-h-(--phone,100dvh) ${className}`}>{children}</div>
    </main>
  );
}

/** The Owner's logo, or QuickPic. */
export function GuestLogo({ look, className }: { look?: Look | null; className: string }) {
  const logo = trustedImageUrl(look?.logoUrl, true);
  // eslint-disable-next-line @next/next/no-img-element
  return logo ? <img src={logo} alt="" className={`w-auto object-contain ${className}`} /> : <span className="poster text-[30px]">QuickPic</span>;
}

const LOCALE: Record<WelcomeLanguage, string> = { en: 'en-GB', id: 'id-ID' };

/** A day in words, empty for a record without a time. */
export const guestDate = (at: number, language: WelcomeLanguage) => (at > 0 ? new Date(at).toLocaleDateString(LOCALE[language], { day: 'numeric', month: 'long', year: 'numeric' }) : '');

/** The Owner's logo, and where and when the photos were taken. */
export function GuestHeader({ look, boothName, when }: { look?: Look | null; boothName?: string; when: string }) {
  return (
    <header className="px-5 flex items-center justify-between gap-5">
      <GuestLogo look={look} className="h-10 max-w-[45%] object-left" />
      <p className="text-[14px] leading-snug text-right text-muted">
        {boothName && <span className="block font-medium text-ink">{boothName}</span>}
        {when}
      </p>
    </header>
  );
}

const button = 'push text-center font-semibold flex items-center justify-center gap-2';

export const guestButton = {
  main: `${button} h-14 px-5 text-[18px] bg-accent text-accent-ink [--edge:var(--color-accent-press)]`,
  plain: `${button} h-12 px-3 text-[16px] bg-paper-line text-ink [--edge:color-mix(in_srgb,var(--color-paper-line),black_18%)]`,
};

/** An Owner's Link-in-Bio page. */
export function BioView({ look, page }: { look?: Look | null; page: Pick<BioPage, 'title' | 'links'> }) {
  return (
    <GuestPage look={look} className="max-w-md px-5 py-14 grid content-center justify-items-center gap-10 text-center">
      {look?.logoUrl && <GuestLogo look={look} className="h-24 max-w-[70%]" />}
      {page.title && <h1 className="poster text-[clamp(44px,14cqi,56px)] [overflow-wrap:anywhere]">{page.title}</h1>}
      <ul className="w-full grid gap-4">
        {shownLinks(page.links, look ?? null).map((l, i) => (
          <li key={i}>
            <a href={l.url} target="_blank" rel="noreferrer" className={`${guestButton.main} min-h-16 h-auto py-3`}>
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </GuestPage>
  );
}
