'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Unlink, KeyRound, Settings2 } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { BoothSettingsForm } from '@/components/dashboard/BoothSettingsForm';
import { KioskPairingModal } from '@/components/ui/KioskPairingModal';
import { deleteOutletEvent, getOutletEvents, getUserOutlets, saveOutletEvent, type Outlet } from '@/lib/firebase';
import { EventList } from '@/components/dashboard/EventEditor';
import { eventLookFields } from '@/lib/booth/eventLook';
import { toConfig } from '@/lib/booth/settings';
import type { FrameTemplate, OutletEvent } from '@/types/photobooth';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { mergeFrames } from '@/lib/booth/customFrames';
import { listFrames } from '@/lib/booth/frameRepo';
import { listFilters } from '@/lib/booth/filterRepo';
import { allFilters, type FilterDef } from '@/lib/booth/filters';
import { currentOwnerId } from '@/lib/owner';
import { useDashT } from '@/lib/dashStrings';
import { boothStatus, type BoothDoc } from '@/lib/booth/pairing';
import { createBooth, deleteBooth, listBooths, pushBoothFields, regenerateCode, unpairBooth } from '@/lib/booth/repo';

type BoothRow = BoothDoc & { id: string; kind: 'firestore' | 'local' };

interface CodeView {
  booth: { id: string; name: string; ownerId: string; outletId: string };
  location: string;
  code: string;
}

export default function PhotoboxPage() {
  const { t } = useDashT();
  const [ownerId, setOwnerId] = useState('');
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [booths, setBooths] = useState<BoothRow[]>([]);
  const [draftFor, setDraftFor] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [codeView, setCodeView] = useState<CodeView | null>(null);
  const [busy, setBusy] = useState(false);
  const [openSettings, setOpenSettings] = useState<string | null>(null);
  const [events, setEvents] = useState<Record<string, OutletEvent[]>>({});
  const [frames, setFrames] = useState<FrameTemplate[]>(FRAME_TEMPLATES);
  const [filters, setFilters] = useState<FilterDef[]>(allFilters());

  const load = useCallback(async (uid: string) => {
    const [o, b] = await Promise.all([getUserOutlets(uid), listBooths(uid)]);
    setOutlets(o);
    const lists = await Promise.all(o.map((x) => getOutletEvents(uid, x.id)));
    setEvents(Object.fromEntries(o.map((x, i) => [x.id, lists[i].filter((e) => e.outletId === x.id)])));
    setBooths(b);
    setFrames(mergeFrames(FRAME_TEMPLATES, await listFrames(uid).catch(() => [])));
    setFilters(allFilters(await listFilters(uid).catch(() => [])));
  }, []);

  useEffect(() => {
    const uid = currentOwnerId();
    setOwnerId(uid);
    void load(uid);
  }, [load]);

  const create = async (outlet: Outlet) => {
    const name = draftName.trim() || `${outlet.code || outlet.name} ${booths.filter((b) => b.outletId === outlet.id).length + 1}`;
    setBusy(true);
    try {
      const res = await createBooth(ownerId, outlet.id, name);
      setCodeView({ booth: { id: res.boothId, name, ownerId, outletId: outlet.id }, location: outlet.name, code: res.code });
      setDraftFor(null);
      setDraftName('');
      await load(ownerId);
    } catch (err) {
      console.error('Create booth failed', err);
      alert(t('photobox.codeFailed'));
    } finally {
      setBusy(false);
    }
  };

  const showCode = async (b: BoothRow, outlet: Outlet | undefined) => {
    try {
      const { code } = await regenerateCode(b);
      setCodeView({ booth: { id: b.id, name: b.name, ownerId: b.ownerId, outletId: b.outletId }, location: outlet?.name ?? '', code });
    } catch (err) {
      console.error('Regenerate code failed', err);
      alert(t('photobox.codeFailed'));
    }
  };

  const unpair = async (b: BoothRow) => {
    if (!confirm(t('photobox.confirmUnpair', { name: b.name }))) return;
    await unpairBooth(b.id, b.kind);
    await load(ownerId);
  };

  const remove = async (b: BoothRow) => {
    if (!confirm(t('photobox.confirmDelete', { name: b.name }))) return;
    await deleteBooth(b.id, b.kind);
    await load(ownerId);
  };

  const boothsOn = (eventId: string) => booths.filter((b) => toConfig(b.fields).activeEventId === eventId);

  /** Saves the event and sends its new look to every booth running it. */
  const saveEvent = async (ev: OutletEvent) => {
    const saved = await saveOutletEvent(ev);
    const at = Date.now();
    await Promise.all(boothsOn(saved.id).map((b) => pushBoothFields(b.id, b.kind, eventLookFields(saved, at))));
    await load(ownerId);
  };

  const removeEvent = async (ev: OutletEvent) => {
    await deleteOutletEvent(ownerId, ev.outletId, ev.id);
    const at = Date.now();
    await Promise.all(
      boothsOn(ev.id).map((b) => {
        const look = eventLookFields({ id: '', name: '' }, at);
        delete look.mode;
        return pushBoothFields(b.id, b.kind, look);
      })
    );
    await load(ownerId);
  };

  const blankEvent = (outlet: Outlet) => (): OutletEvent => ({
    id: `ev-${Date.now()}`,
    outletId: outlet.id,
    userId: ownerId,
    name: '',
    date: '',
    hashtag: '',
    operatingMode: 'event',
    frameIds: [],
    createdAt: Date.now(),
  });

  const statusLabel = (b: BoothRow) => {
    const s = boothStatus(b);
    return s === 'paired' ? t('photobox.paired') : s === 'waiting' ? t('photobox.waiting') : t('photobox.unpaired');
  };

  return (
    <>
      <PageHeader title={t('photobox.title')} />

      <div className="mt-6 grid gap-8">
        {outlets.map((outlet) => {
          const rows = booths.filter((b) => b.outletId === outlet.id);
          return (
            <section key={outlet.id} className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-[20px] font-semibold">
                  {outlet.name} <span className="text-muted font-normal text-[15px]">{outlet.code}</span>
                </h2>
                {draftFor === outlet.id ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void create(outlet);
                    }}
                  >
                    <input
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder={t('photobox.name')}
                      className="h-11 px-3 rounded border border-paper-control text-[16px] w-56"
                    />
                    <button type="submit" disabled={busy} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer disabled:opacity-50">
                      {t('photobox.create')}
                    </button>
                    <button type="button" onClick={() => setDraftFor(null)} className="h-11 px-4 rounded border border-paper-control text-[16px] cursor-pointer hover:bg-paper-surface">
                      {t('common.cancel')}
                    </button>
                  </form>
                ) : (
                  <button type="button" onClick={() => setDraftFor(outlet.id)} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer">
                    <span className="inline-flex items-center gap-2"><Plus className="w-4 h-4" /> {t('photobox.pair')}</span>
                  </button>
                )}
              </div>

              {rows.length === 0 ? (
                <p className="text-[15px] text-muted">{t('photobox.none')}</p>
              ) : (
                <ul className="border border-paper-line rounded divide-y divide-paper-line">
                  {rows.map((b) => {
                    const s = boothStatus(b);
                    return (
                      <li key={b.id}>
                      <div className="flex flex-wrap items-center gap-4 px-4 py-3">
                        <div className="flex-1 min-w-[200px]">
                          <p className="text-[16px] font-medium">{b.name}</p>
                          <p className="text-[14px] text-muted tabular-nums">
                            {b.id}
                            {b.kind === 'local' && ` · ${t('photobox.local')}`}
                          </p>
                        </div>
                        <span className={`text-[14px] ${s === 'paired' ? 'text-accent' : 'text-muted'}`}>{statusLabel(b)}</span>
                        <div className="flex gap-2">
                          {s !== 'paired' && (
                            <button type="button" onClick={() => void showCode(b, outlet)} className="h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2">
                              <KeyRound className="w-4 h-4" /> {t('photobox.showCode')}
                            </button>
                          )}
                          {s === 'paired' && (
                            <button type="button" onClick={() => void unpair(b)} className="h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2">
                              <Unlink className="w-4 h-4" /> {t('photobox.unpair')}
                            </button>
                          )}
                          <button type="button" onClick={() => setOpenSettings(openSettings === b.id ? null : b.id)} aria-expanded={openSettings === b.id} className="h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2">
                            <Settings2 className="w-4 h-4" /> {t('photobox.settings')}
                          </button>
                          <button type="button" onClick={() => void remove(b)} aria-label={t('photobox.delete')} title={t('photobox.delete')} className="w-10 h-10 rounded border border-paper-control flex items-center justify-center text-negative cursor-pointer hover:bg-paper-surface">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {openSettings === b.id && <BoothSettingsForm key={b.id} booth={b} events={events[outlet.id] ?? []} onSaved={() => void load(ownerId)} />}
                      </li>
                    );
                  })}
                </ul>
              )}

              <EventList
                events={events[outlet.id] ?? []}
                frames={frames}
                filters={filters}
                blank={blankEvent(outlet)}
                usage={(id) => boothsOn(id).length}
                onSave={saveEvent}
                onDelete={removeEvent}
              />
            </section>
          );
        })}
      </div>

      <KioskPairingModal
        isOpen={!!codeView}
        onClose={() => {
          setCodeView(null);
          void load(ownerId);
        }}
        boothId={codeView?.booth.id}
        boothName={codeView?.booth.name}
        location={codeView?.location}
        initialCode={codeView?.code}
        onRegeneratePin={async () => (codeView ? (await regenerateCode({ ...codeView.booth })).code : undefined)}
      />
    </>
  );
}
