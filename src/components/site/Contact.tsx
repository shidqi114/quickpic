import { GITHUB, pathOf, type Lang } from '@/lib/site/pages';
import { Band, Facts, lead, LinkButton, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';

const COPY = {
  en: {
    headline: 'Contact',
    lead: 'For now you reach us on GitHub, where the app is made. Writing there takes a free account.',
    write: 'Write to us on GitHub',
    help: 'Open the help page',
    rows: [
      ['Something doesn’t work', 'Try the help page first. If that doesn’t solve it, tell us what you did, what the screen said, and which version you have.'],
      ['You’re missing something', 'Tell us what you wanted to do, and what you do instead now.'],
      ['Your photos, as a guest', 'Ask the photobooth’s owner first. They know your session. If that doesn’t work, write to us, but leave out your name, your number and the link to your photos.'],
      ['Anything private', 'Everyone can read what you write on GitHub. So say only that you want to talk in private, and we’ll agree on another way. Do the same if you found a security problem.'],
    ] as Array<[string, string]>,
  },
  id: {
    headline: 'Kontak',
    lead: 'Untuk sekarang, hubungi kami di GitHub, tempat aplikasi ini dibuat. Untuk menulis di sana dibutuhkan akun gratis.',
    write: 'Tulis ke kami di GitHub',
    help: 'Buka halaman bantuan',
    rows: [
      ['Ada yang tidak jalan', 'Coba halaman bantuan dulu. Kalau belum selesai, ceritakan apa yang Anda lakukan, apa yang muncul di layar, dan versi yang Anda pakai.'],
      ['Ada yang kurang', 'Ceritakan apa yang ingin Anda lakukan, dan cara Anda mengakalinya sekarang.'],
      ['Foto Anda, sebagai tamu', 'Tanyakan ke pemilik photobooth dulu. Mereka tahu sesi Anda. Kalau tidak berhasil, tulis ke kami, tetapi jangan cantumkan nama, nomor, atau tautan foto Anda.'],
      ['Hal pribadi', 'Semua orang bisa membaca tulisan Anda di GitHub. Jadi tulis saja bahwa Anda ingin bicara secara pribadi, dan kita sepakati cara lain. Lakukan hal yang sama kalau Anda menemukan celah keamanan.'],
    ] as Array<[string, string]>,
  },
};

export function Contact({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <SitePage page="contact" lang={lang} tone="accent">
      <section className={TONE.accent}>
        <div className={`${wide} pt-10 sm:pt-16 pb-20 sm:pb-28 grid gap-7 justify-items-start`}>
          <h1 className={title.h1}>{copy.headline}</h1>
          <p className={`${lead} max-w-[40rem]`}>{copy.lead}</p>
          <div className="mt-2 flex flex-wrap gap-4">
            <LinkButton href={`${GITHUB}/issues/new`} look="white">
              {copy.write}
            </LinkButton>
            <LinkButton href={pathOf('help', lang)} look="blue">
              {copy.help}
            </LinkButton>
          </div>
        </div>
      </section>
      <Band>
        <Facts rows={copy.rows} />
      </Band>
    </SitePage>
  );
}
