'use client';

import { useOperatorLang } from '@/lib/operatorLang';

/** Strings for the owner dashboard pages added with the new sidebar. */
const EN = {
  'photobox.title': 'Photobox',
  'photobox.pair': 'Pair a booth',
  'photobox.name': 'Booth name',
  'photobox.create': 'Create code',
  'photobox.none': 'No booths yet.',
  'photobox.waiting': 'Waiting for code',
  'photobox.paired': 'Paired',
  'photobox.unpaired': 'Unpaired',
  'photobox.showCode': 'Show code',
  'photobox.unpair': 'Unpair',
  'photobox.delete': 'Delete',
  'photobox.confirmUnpair': 'Unpair {name}? The booth returns to its pairing screen.',
  'photobox.confirmDelete': 'Delete {name}?',
  'photobox.local': 'This device only',
  'photobox.lastSeen': 'Seen {t}',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.saved': 'Saved',
  'common.edit': 'Edit',
  'common.offline': 'Not saved. Check the connection.',
  'photobox.settings': 'Settings',
  'booth.pin': 'Admin PIN',
  'booth.shotMax': 'Max shots',
  'booth.countdown': 'Countdown (s)',
  'booth.sessionTimer': 'Session timer (s)',
  'booth.retention': 'Keep photos online (days)',
  'booth.price': 'Price (Rp)',
  'booth.print': 'Print',
  'booth.mode': 'Mode',
  'booth.modeEvent': 'Event (free)',
  'booth.modeRegular': 'Regular (paid)',
  'booth.extraPrint': 'Extra print (Rp)',
  'booth.bundlePrints': 'Bundle prints',
  'booth.bundlePrice': 'Bundle price (Rp)',
} as const;

export type DashKey = keyof typeof EN;

const ID: Record<DashKey, string> = {
  'photobox.title': 'Photobox',
  'photobox.pair': 'Pasangkan booth',
  'photobox.name': 'Nama booth',
  'photobox.create': 'Buat kode',
  'photobox.none': 'Belum ada booth.',
  'photobox.waiting': 'Menunggu kode',
  'photobox.paired': 'Terpasang',
  'photobox.unpaired': 'Dilepas',
  'photobox.showCode': 'Lihat kode',
  'photobox.unpair': 'Lepas',
  'photobox.delete': 'Hapus',
  'photobox.confirmUnpair': 'Lepas {name}? Booth kembali ke layar pemasangan.',
  'photobox.confirmDelete': 'Hapus {name}?',
  'photobox.local': 'Hanya perangkat ini',
  'photobox.lastSeen': 'Aktif {t}',
  'common.cancel': 'Batal',
  'common.save': 'Simpan',
  'common.saved': 'Tersimpan',
  'common.edit': 'Ubah',
  'common.offline': 'Belum tersimpan. Periksa koneksi.',
  'photobox.settings': 'Pengaturan',
  'booth.pin': 'PIN admin',
  'booth.shotMax': 'Maks. foto',
  'booth.countdown': 'Hitung mundur (dtk)',
  'booth.sessionTimer': 'Waktu sesi (dtk)',
  'booth.retention': 'Simpan foto online (hari)',
  'booth.price': 'Harga (Rp)',
  'booth.print': 'Cetak',
  'booth.mode': 'Mode',
  'booth.modeEvent': 'Event (gratis)',
  'booth.modeRegular': 'Reguler (berbayar)',
  'booth.extraPrint': 'Cetak tambahan (Rp)',
  'booth.bundlePrints': 'Cetakan paket',
  'booth.bundlePrice': 'Harga paket (Rp)',
};

const DICT = { en: EN as Record<DashKey, string>, id: ID };

export function useDashT() {
  const lang = useOperatorLang();
  return {
    lang,
    t: (key: DashKey | string, vars?: Record<string, string | number>) => {
      let s = DICT[lang][key as DashKey] ?? key;
      for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{${k}}`, String(v));
      return s;
    },
  };
}
