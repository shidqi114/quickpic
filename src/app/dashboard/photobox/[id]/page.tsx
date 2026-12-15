'use client';

import React, { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { BoothEditor } from '@/components/dashboard/BoothEditor';
import { EventList } from '@/components/dashboard/EventEditor';
import { DEFAULT_DEMO_EVENTS, deleteOutletEvent, getOutletEvents, getUserOutlets, isFirebaseConfigured, saveOutletEvent } from '@/lib/firebase';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { mergeFrames } from '@/lib/booth/customFrames';
import { listFrames } from '@/lib/booth/frameRepo';
import { listFilters } from '@/lib/booth/filterRepo';
import { allFilters, type FilterDef } from '@/lib/booth/filters';
import { eventLookFields } from '@/lib/booth/eventLook';
import { toConfig } from '@/lib/booth/settings';
import { MAIN_OUTLET, boothLocations, mergeTemplates, templateOutletIds } from '@/lib/booth/templates';
import { listBooths, pushBoothFields, type BoothDoc } from '@/lib/booth/repo';
import { currentOwnerId } from '@/lib/owner';
import { useDashT } from '@/lib/dashStrings';
import { dashboardHref } from '@/lib/routes';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';

type Row = BoothDoc & { id: string; kind: 'firestore' | 'local' };

/** Demo events only fill an offline demo, never a real account. */
const DEMO_IDS = new Set(isFirebaseConfigured ? DEFAULT_DEMO_EVENTS.map((e) => e.id) : []);

export default function BoothEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useDashT();
  const [state, setState] = useState<'loading' | 'missing' | 'ready'>('loading');
  const [ownerId, setOwnerId] = useState('');
  const [booth, setBooth] = useState<Row | null>(null);
  const [booths, setBooths] = useState<Row[]>([]);
  const [events, setEvents] = useState<OutletEvent[]>([]);
  const [frames, setFrames] = useState<FrameTemplate[]>(FRAME_TEMPLATES);
  const [filters, setFilters] = useState<FilterDef[]>(allFilters());
  // Bumped after a template save so the editor picks up the template's new look.
  const [rev, setRev] = useState(0);

  const load = useCallback(async () => {
    const uid = currentOwnerId();
    setOwnerId(uid);
    const [all, outlets] = await Promise.all([listBooths(uid), getUserOutlets(uid)]);
    const b = all.find((x) => x.id === id);
    if (!b) return setState('missing');
    const ids = templateOutletIds(outlets.map((o) => o.id), all);
    const lists = await Promise.all(ids.map((o) => getOutletEvents(uid, o).then((l) => l.filter((e) => e.outletId === o))));
    setBooth(b);
    setBooths(all);
    setEvents(mergeTemplates(lists, DEMO_IDS));
    setFrames(mergeFrames(FRAME_TEMPLATES, await listFrames(uid).catch(() => [])));
    setFilters(allFilters(await listFilters(uid).catch(() => [])));
    setState('ready');
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const boothsOn = (eventId: string) => booths.filter((b) => toConfig(b.fields).activeEventId === eventId);

  /** Saves the template and sends its new look to every booth using it. */
  const saveTemplate = async (ev: OutletEvent) => {
    const saved = await saveOutletEvent(ev);
    const at = Date.now();
    await Promise.all(boothsOn(saved.id).map((b) => pushBoothFields(b.id, b.kind, eventLookFields(saved, at))));
    await load();
    setRev((r) => r + 1);
  };

  const removeTemplate = async (ev: OutletEvent) => {
    await deleteOutletEvent(ownerId, ev.outletId, ev.id);
    const at = Date.now();
    await Promise.all(
      boothsOn(ev.id).map((b) => {
        const look = eventLookFields({ id: '', name: '' }, at);
        delete look.mode;
        return pushBoothFields(b.id, b.kind, look);
      })
    );
    await load();
    setRev((r) => r + 1);
  };

  const blank = (): OutletEvent => ({
    id: `ev-${Date.now()}`,
    outletId: MAIN_OUTLET,
    userId: ownerId,
    name: '',
    date: '',
    hashtag: '',
    operatingMode: 'event',
    frameIds: [],
    createdAt: Date.now(),
  });

  return (
    <>
      <Link href={dashboardHref('/photobox')} className="inline-flex items-center gap-2 text-[15px] text-muted hover:text-ink mb-4">
        <ArrowLeft className="w-4 h-4" /> {t('photobox.back')}
      </Link>
      <PageHeader title={booth?.name ?? t('photobox.title')} />
      {state === 'missing' && <p className="mt-6 text-[16px] text-muted">{t('photobox.notFound')}</p>}
      {state === 'ready' && booth && (
        <BoothEditor
          key={`${booth.id}-${rev}`}
          booth={booth}
          locations={boothLocations(booths)}
          events={events}
          frames={frames}
          filters={filters}
          onSaved={() => void load()}
          templates={
            <EventList
              events={events}
              frames={frames}
              filters={filters}
              blank={blank}
              usage={(eid) => boothsOn(eid).length}
              onSave={saveTemplate}
              onDelete={removeTemplate}
            />
          }
        />
      )}
    </>
  );
}
