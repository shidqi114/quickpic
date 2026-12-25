import Link from 'next/link';
import { Download } from 'lucide-react';
import { pathOf, type Lang } from '@/lib/site/pages';
import { lead, LinkButton, Strip, title, wide } from './parts';
import styles from './site.module.css';

const COPY = {
  en: {
    title: 'All you need to try it is a laptop',
    lead: 'Its webcam is enough for a first session. Add a better camera and a photo printer later.',
    help: 'See how to set it up',
    download: 'Download free',
  },
  id: {
    title: 'Untuk mencobanya cukup laptop',
    lead: 'Webcam laptop sudah cukup untuk sesi pertama. Kamera yang lebih bagus dan printer foto bisa menyusul.',
    help: 'Lihat cara menyiapkannya',
    download: 'Unduh gratis',
  },
};

/** The last word on a page: a strip coming out of the printer, and the download. */
export function Ending({ lang, photos = ['office-1', 'office-2', 'office-3', 'office-4'] }: { lang: Lang; photos?: string[] }) {
  const copy = COPY[lang];
  return (
    <section className="bg-accent text-white overflow-clip">
      <div className={`${wide} grid gap-x-16 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]`}>
        <div className="py-20 sm:py-32 grid gap-7 content-center justify-items-start">
          <h2 className={title.h2}>{copy.title}</h2>
          <p className={`${lead} max-w-[34rem]`}>{copy.lead}</p>
          <LinkButton href={pathOf('download', lang)} look="white">
            <Download className="w-6 h-6" aria-hidden /> {copy.download}
          </LinkButton>
          <Link href={pathOf('help', lang)} className="text-[1.15rem] font-medium underline underline-offset-[0.3em] decoration-2">
            {copy.help}
          </Link>
        </div>
        <div aria-hidden className="relative hidden md:block">
          <div className="absolute z-10 inset-x-[8%] top-20 h-6 rounded-full bg-black/80 shadow-[0_0.4rem_1rem_rgb(0_0_0/0.35)]" />
          <div className="absolute inset-x-[20%] top-23 bottom-0 overflow-hidden">
            <Strip photos={photos} line="QuickPic" look="paper" className={styles.printed} />
          </div>
        </div>
      </div>
    </section>
  );
}
