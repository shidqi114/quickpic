// What changed in the dashboard and on the booth, newest first.
// Pure module: unit tests import it directly.

export interface UpdateEntry {
  date: string; // YYYY-MM-DD
  title: { en: string; id: string };
  body: { en: string; id: string };
}

export const UPDATES: UpdateEntry[] = [
  {
    date: '2026-12-15',
    title: { en: 'More control over the guest flow', id: 'Kendali lebih atas alur tamu' },
    body: {
      en: 'Five start screen styles, three flows (frame first, photo first, unlimited photos), session bundles or prices per frame category, an optional customer form, colours and a background for every screen. Every finished session is now recorded for reports.',
      id: 'Lima gaya layar awal, tiga alur (frame dulu, foto dulu, foto sepuasnya), bundle sesi atau harga per kategori frame, form customer opsional, warna, dan latar untuk tiap layar. Setiap sesi selesai kini tercatat untuk laporan.',
    },
  },
  {
    date: '2026-12-15',
    title: { en: 'Photobox has its own page', id: 'Photobox punya halaman sendiri' },
    body: {
      en: 'Each booth now opens on its own page with sales, look and device settings. The list shows price, frames and status.',
      id: 'Tiap booth kini punya halaman sendiri berisi penjualan, tampilan, dan perangkat. Daftar menampilkan harga, frame, dan status.',
    },
  },
];

export const NEW_DAYS = 14;

export function isNewUpdate(date: string, now = Date.now()): boolean {
  const t = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(t)) return false;
  return now - t >= 0 && now - t < NEW_DAYS * 86_400_000;
}
