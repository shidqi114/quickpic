import Link from 'next/link';
import { GITHUB, pathOf, type Lang } from '@/lib/site/pages';
import { Ending } from './Ending';
import { Facts, lead, Photo, title, TONE, wide } from './parts';
import { SitePage } from './SitePage';
import styles from './site.module.css';

const COPY = {
  en: {
    headline: 'About QuickPic',
    lead: 'QuickPic runs a photobooth from a laptop. Guests use it on their own, and its owner follows the photos and the sales on a phone.',
    rows: [
      ['Who it’s for', 'Vendors who take a photobooth from event to event, cafés and malls with one in the corner, and anyone who wants one at their own party.'],
      ['What it costs', 'Nothing. There is no paid plan.'],
      ['How old it is', 'Young. Work on it began in September 2026, so it still changes a lot.'],
      ['What it can’t do yet', <>Take a QRIS payment, for one. The <Link href={`${pathOf('features', 'en')}#missing`}>whole list</Link> is on the features page.</>],
      ['Who can check it', <>Anyone. The <a href={GITHUB}>source code</a> is public, so you can see for yourself what the app does with photos.</>],
    ] as Array<[string, React.ReactNode]>,
  },
  id: {
    headline: 'Tentang QuickPic',
    lead: 'QuickPic menjalankan photobooth dari sebuah laptop. Tamu memakainya sendiri, dan pemiliknya memantau foto dan penjualan dari HP.',
    rows: [
      ['Untuk siapa', 'Vendor yang membawa photobooth dari acara ke acara, kafe dan mal yang punya photobox di sudutnya, dan siapa pun yang ingin punya satu di pestanya sendiri.'],
      ['Biayanya', 'Nol rupiah. Tidak ada paket berbayar.'],
      ['Umurnya', 'Masih muda. Pengerjaannya dimulai September 2026, jadi masih banyak berubah.'],
      ['Yang belum bisa', <>Salah satunya menerima pembayaran QRIS. <Link href={`${pathOf('features', 'id')}#missing`}>Daftar lengkapnya</Link> ada di halaman fitur.</>],
      ['Siapa yang bisa memeriksanya', <>Siapa saja. <a href={GITHUB}>Kode sumbernya</a> terbuka, jadi Anda bisa melihat sendiri apa yang dilakukan aplikasi dengan foto.</>],
    ] as Array<[string, React.ReactNode]>,
  },
};

const PHOTOS = ['couple-4', 'friends-7', 'family-2', 'office-1'];

export function About({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  return (
    <SitePage page="about" lang={lang}>
      <section className={TONE.paper}>
        <div className={`${wide} pt-8 sm:pt-14`}>
          <h1 className={title.h1}>{copy.headline}</h1>
          <p className={`${lead} max-w-[46rem] mt-6`}>{copy.lead}</p>
        </div>
        {/* A strip on its side, across the whole page. */}
        <div aria-hidden className="mt-12 sm:mt-18 bg-ink p-[1.4vw] grid grid-cols-2 sm:grid-cols-4 gap-[1.1vw]">
          {PHOTOS.map((name) => (
            <Photo key={name} name={name} eager />
          ))}
        </div>
        <div className={`${wide} py-18 sm:py-28 ${styles.links}`}>
          <Facts rows={copy.rows} />
        </div>
      </section>
      <Ending lang={lang} />
    </SitePage>
  );
}
