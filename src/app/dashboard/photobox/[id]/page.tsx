'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { BoothEditor } from '@/components/dashboard/BoothEditor';
import { getOutletEvents, getUserOutlets, type Outlet } from '@/lib/firebase';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { mergeFrames } from '@/lib/booth/customFrames';
import { listFrames } from '@/lib/booth/frameRepo';
import { listFilters } from '@/lib/booth/filterRepo';
import { allFilters, type FilterDef } from '@/lib/booth/filters';
import { listBooths, type BoothDoc } from '@/lib/booth/repo';
import { currentOwnerId } from '@/lib/owner';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';

type Row = BoothDoc & { id: string; kind: 'firestore' | 'local' };

export default function BoothEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useDashT();
  const [state, setState] = useState<'loading' | 'missing' | 'ready'>('loading');
  const [booth, setBooth] = useState<Row | null>(null);
  const [outlet, setOutlet] = useState<Outlet | null>(null);
  const [events, setEvents] = useState<OutletEvent[]>([]);
  const [frames, setFrames] = useState<FrameTemplate[]>(FRAME_TEMPLATES);
  const [filters, setFilters] = useState<FilterDef[]>(allFilters());

  const load = useCallback(async () => {
    const uid = currentOwnerId();
    const [booths, outlets] = await Promise.all([listBooths(uid), getUserOutlets(uid)]);
    const b = booths.find((x) => x.id === id);
    if (!b) return setState('missing');
    const o = outlets.find((x) => x.id === b.outletId) ?? null;
    setBooth(b);
    setOutlet(o);
    setEvents(o ? (await getOutletEvents(uid, o.id)).filter((e) => e.outletId === o.id) : []);
    setFrames(mergeFrames(FRAME_TEMPLATES, await listFrames(uid).catch(() => [])));
    setFilters(allFilters(await listFilters(uid).catch(() => [])));
    setState('ready');
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <Link href={dashboardHref('/photobox')} className="inline-flex items-center gap-2 text-[15px] text-muted hover:text-ink mb-4">
        <ArrowLeft className="w-4 h-4" /> {t('photobox.back')}
      </Link>
      <PageHeader title={booth?.name ?? t('photobox.title')} />
      {state === 'missing' && <p className="mt-6 text-[16px] text-muted">{t('photobox.notFound')}</p>}
      {state === 'ready' && booth && (
        <BoothEditor key={booth.id} booth={booth} location={outlet?.name ?? ''} events={events} frames={frames} filters={filters} onSaved={() => void load()} />
      )}
    </>
  );
}
