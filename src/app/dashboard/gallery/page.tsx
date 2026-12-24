'use client';

import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Download, Link2, Loader2, MonitorPlay, RefreshCw } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Dialog, Ready, ui, useMore } from '@/components/dashboard/ui';
import { useCopy } from '@/components/dashboard/useCopy';
import { toConfig } from '@/lib/booth/settings';
import { listBooths, listTemplates } from '@/lib/dashboard/boothRepo';
import { dayCounts, eventShareHref, filterSessions, groupByDay, monthGrid, sessionAssets, smallPicture, type Asset } from '@/lib/dashboard/gallery';
import { listSessions } from '@/lib/dashboard/records';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { addDays, dayKey } from '@/lib/day';
import { downloadUrl, saveBlob } from '@/lib/download';
import { dashboardHref, guestGalleryUrl } from '@/lib/routes';
import type { SavedSession } from '@/lib/sessions';
import { zipStore } from '@/lib/zip';

/** A strip or pose at list size. When the small copy can't be made, the full picture loads. */
function Picture({ url, alt }: { url: string; alt: string }) {
  const [full, setFull] = useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={full ? url : smallPicture(url, 400)} onError={() => setFull(true)} alt={alt} loading="lazy" className="w-full aspect-[3/4] object-contain bg-paper-surface" />
  );
}

export default function GalleryPage() {
  const { t, locale } = useDashT();
  const { ownerId } = useDash();
  const wanted = useSearchParams().get('session');
  const [day, setDay] = useState('');
  const [boothId, setBoothId] = useState('');
  const [consentOnly, setConsentOnly] = useState(false);
  const [openId, setOpenId] = useState(wanted);

  const booths = useLoad(useCallback(() => listBooths(ownerId), [ownerId]));
  const sessions = useLoad(useCallback(() => listSessions(ownerId), [ownerId]));

  const names = useMemo(() => new Map(booths.data?.map((b) => [b.id, b.name])), [booths.data]);
  const boothName = (s: SavedSession) => names.get(s.boothId ?? '') ?? s.boothName ?? t('gallery.unknownBooth');
  const all = useMemo(() => filterSessions(sessions.data ?? [], { boothId, consentOnly }), [sessions.data, boothId, consentOnly]);
  const counts = useMemo(() => dayCounts(all), [all]);
  const listed = useMemo(() => filterSessions(all, { day }), [all, day]);
  const { shown, more } = useMore(listed, 60);
  const open = sessions.data?.findIndex((s) => s.id === openId) ?? -1;
  const keepDays = booths.data?.length ? Math.max(...booths.data.map((b) => toConfig(b.fields).retentionDays)) : null;

  const clock = (at: number) => new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const longDay = (at: number | string) =>
    new Date(typeof at === 'string' ? `${at}T12:00:00` : at).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <PageHeader title={t('nav.gallery')}>
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className={ui.tool} aria-label={t('gallery.date')} />
          <select value={boothId} onChange={(e) => setBoothId(e.target.value)} className={ui.tool} aria-label={t('gallery.booth')}>
            <option value="">{t('gallery.allBooths')}</option>
            {booths.data?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-[15px] h-10 cursor-pointer">
            <input type="checkbox" checked={consentOnly} onChange={(e) => setConsentOnly(e.target.checked)} className="w-4 h-4 accent-accent" />
            {t('gallery.consentOnly')}
          </label>
          <button type="button" onClick={sessions.reload} disabled={sessions.busy} aria-label={t('common.refresh')} title={t('common.refresh')} className={ui.icon}>
            <RefreshCw className={`w-4 h-4 ${sessions.busy ? 'animate-spin' : ''}`} />
          </button>
          <DashLink href={dashboardHref('/gallery/live')} className={ui.ghost}>
            <MonitorPlay className="w-4 h-4" /> {t('gallery.live')}
          </DashLink>
        </div>
      </PageHeader>

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr] items-start">
        <div className="grid gap-4">
          {/* A new month is shown whenever a date is picked, here or in the field above. */}
          <Calendar key={day.slice(0, 7)} day={day} counts={counts} onPick={(d) => setDay(d === day ? '' : d)} />
          {keepDays !== null && <p className="text-[14px] text-muted">{t('gallery.keep', { n: keepDays })}</p>}
          <ShareEvent />
        </div>
        <div className="min-w-0">
          <Ready of={sessions}>
            {() =>
              shown.length === 0 ? (
                <p className={ui.note}>{t('gallery.none')}</p>
              ) : (
                <div className="grid gap-8">
                  {groupByDay(shown).map((g) => (
                    <section key={g.day} className="grid gap-3">
                      <h2 className="text-[16px] font-semibold">
                        {longDay(g.day)} <span className="font-normal text-muted">· {counts.get(g.day)}</span>
                      </h2>
                      <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
                        {g.sessions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setOpenId(s.id)}
                            className="text-left grid gap-2 rounded border border-paper-line p-2 cursor-pointer hover:bg-paper-surface"
                          >
                            <Picture url={s.compositeUrl} alt="" />
                            <span className="text-[14px]">
                              {clock(s.createdAt)} <span className="text-muted">· {boothName(s)}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                  <div>{more}</div>
                </div>
              )
            }
          </Ready>
        </div>
      </div>

      {sessions.data && open >= 0 && (
        <SessionPanel
          key={sessions.data[open].id}
          session={sessions.data[open]}
          title={boothName(sessions.data[open])}
          when={`${longDay(sessions.data[open].createdAt)} · ${clock(sessions.data[open].createdAt)}`}
          newer={sessions.data[open - 1]?.id}
          older={sessions.data[open + 1]?.id}
          onOpen={setOpenId}
          onClose={() => setOpenId(null)}
        />
      )}
    </>
  );
}

function Calendar({ day, counts, onPick }: { day: string; counts: Map<string, number>; onPick: (day: string) => void }) {
  const { t, locale } = useDashT();
  const [month, setMonth] = useState((day || dayKey()).slice(0, 7));
  const step = 'w-10 h-10 rounded grid place-items-center cursor-pointer hover:bg-paper-surface';
  // 1 January 2024 was a Monday.
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' }));
  return (
    <div className="rounded border border-paper-line p-3 grid gap-2">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => setMonth(addDays(`${month}-01`, -1).slice(0, 7))} aria-label={t('gallery.prevMonth')} className={step}>
          <ChevronLeft className="w-4 h-4" />
        </button>
        <p className="text-[15px] font-medium capitalize">{new Date(`${month}-01T12:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</p>
        <button type="button" onClick={() => setMonth(addDays(`${month}-28`, 4).slice(0, 7))} aria-label={t('gallery.nextMonth')} className={step}>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[12px] text-muted">
        {weekdays.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      {monthGrid(month).map((week, w) => (
        <div key={w} className="grid grid-cols-7 gap-1">
          {week.map((d, i) =>
            d ? (
              <button
                key={d}
                type="button"
                onClick={() => onPick(d)}
                aria-pressed={day === d}
                className={`h-11 rounded text-[14px] grid content-center cursor-pointer ${day === d ? 'bg-ink text-paper' : 'hover:bg-paper-surface'}`}
              >
                <span>{Number(d.slice(8))}</span>
                <span className={`text-[12px] leading-none tabular-nums ${!counts.has(d) ? 'invisible' : day === d ? 'text-paper' : 'text-accent'}`}>{counts.get(d) ?? 0}</span>
              </button>
            ) : (
              <span key={i} />
            )
          )}
        </div>
      ))}
    </div>
  );
}

/** Copies the address of the public page with a template's shared photos. */
function ShareEvent() {
  const { t } = useDashT();
  const { ownerId } = useDash();
  const copy = useCopy();
  const [id, setId] = useState('');
  const templates = useLoad(useCallback(async () => listTemplates(ownerId, await listBooths(ownerId)), [ownerId]));
  if (!templates.data?.length) return null;
  return (
    <div className="grid gap-2">
      <select value={id} onChange={(e) => setId(e.target.value)} className={ui.tool} aria-label={t('gallery.shareEvent')}>
        <option value="">{t('gallery.shareEvent')}</option>
        {templates.data.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
      {id && (
        <button type="button" onClick={() => void copy(eventShareHref(window.location.origin, ownerId, id))} className={ui.ghost}>
          <Link2 className="w-4 h-4" /> {t('gallery.copyLink')}
        </button>
      )}
    </div>
  );
}

const isVideo = (a: Asset) => /\.(mp4|webm)$/.test(a.name);

async function fetchBytes(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** One session with every file it made. */
function SessionPanel({ session, title, when, newer, older, onOpen, onClose }: {
  session: SavedSession;
  title: string;
  when: string;
  newer?: string;
  older?: string;
  onOpen: (id: string) => void;
  onClose: () => void;
}) {
  const { t } = useDashT();
  const { tell } = useFeedback();
  const copy = useCopy();
  const [zipping, setZipping] = useState(false);
  const assets = sessionAssets(session);

  const downloadAll = async () => {
    setZipping(true);
    const results = await Promise.allSettled(assets.map(async (a) => ({ name: a.name, data: await fetchBytes(a.url) })));
    const files = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (files.length) saveBlob(new Blob([zipStore(files, new Date(session.createdAt)) as BlobPart], { type: 'application/zip' }), `quickpic-${session.id}.zip`);
    if (files.length < assets.length) tell(t('common.downloadFailed', { n: assets.length - files.length }), true);
    setZipping(false);
  };

  return (
    <Dialog shape="side" title={title} onClose={onClose}>
      <p className="-mt-4 text-[15px] text-muted">
        {when} · {t('gallery.files', { n: assets.length })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void downloadAll()} disabled={zipping || !assets.length} className={ui.primary}>
          {zipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          {t('gallery.downloadAll')}
        </button>
        <button type="button" onClick={() => void copy(guestGalleryUrl(session.id, session.compositeUrl))} className={`${ui.ghost} h-11`}>
          <Link2 className="w-4 h-4" /> {t('gallery.copyLink')}
        </button>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => newer && onOpen(newer)} disabled={!newer} aria-label={t('gallery.previous')} className={ui.icon}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => older && onOpen(older)} disabled={!older} aria-label={t('gallery.next')} className={ui.icon}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="grid gap-3 grid-cols-2">
        {assets.map((a) => (
          <figure key={a.url} className="grid gap-2 min-w-0 content-start">
            {isVideo(a) ? (
              <video src={a.url} muted loop playsInline controls className="w-full aspect-[3/4] object-contain bg-paper-surface" />
            ) : a.name.endsWith('.gif') ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.url} alt={a.name} loading="lazy" className="w-full aspect-[3/4] object-contain bg-paper-surface" />
            ) : (
              <Picture url={a.url} alt={a.name} />
            )}
            <figcaption className="flex items-center justify-between gap-2 text-[14px]">
              <span className="text-muted truncate">{a.name}</span>
              <button type="button" onClick={() => void downloadUrl(a.url, `quickpic-${session.id}-${a.name}`)} aria-label={`${t('gallery.download')} ${a.name}`} className={ui.icon}>
                <Download className="w-4 h-4" />
              </button>
            </figcaption>
          </figure>
        ))}
      </div>
    </Dialog>
  );
}
