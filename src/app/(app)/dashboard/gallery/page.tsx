'use client';

import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, Download, Link2, Loader2, MonitorPlay, Trash2 } from 'lucide-react';
import { DashLink, useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Picture } from '@/components/dashboard/Picture';
import { Check, Dialog, Ready, Refresh, ui } from '@/components/dashboard/ui';
import { useCopy } from '@/components/dashboard/useCopy';
import { toConfig } from '@/lib/booth/settings';
import { listBooths, listTemplates } from '@/lib/dashboard/boothRepo';
import { deletePhotos } from '@/lib/dashboard/deletePhotos';
import { eventShareHref, groupByDay, monthGrid, sessionAssets, type Asset } from '@/lib/dashboard/gallery';
import { countDays, forgetSessions, galleryPart, joinParts, onlineSession } from '@/lib/dashboard/records';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { addDays, dayKey } from '@/lib/day';
import { downloadUrl, saveBlob } from '@/lib/download';
import { dashboardHref, guestGalleryUrl } from '@/lib/routes';
import type { ShownSession } from '@/lib/sessionRecord';
import { zipStore } from '@/lib/zip';

const WIDE = '(min-width: 64rem)';
const watchWidth = (cb: () => void) => {
  const media = matchMedia(WIDE);
  media.addEventListener('change', cb);
  return () => media.removeEventListener('change', cb);
};
/** Whether there is room for the calendar. */
const useCalendar = () => useSyncExternalStore(watchWidth, () => matchMedia(WIDE).matches, () => false);

export default function GalleryPage() {
  const { t, locale } = useDashT();
  const { ownerId } = useDash();
  const { tell } = useFeedback();
  const wanted = useSearchParams().get('session');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState(() => dayKey().slice(0, 7));
  const [boothId, setBoothId] = useState('');
  const [consentOnly, setConsentOnly] = useState(false);
  const [openId, setOpenId] = useState(wanted);
  const [adding, setAdding] = useState(false);
  const calendar = useCalendar();

  const booths = useLoad(useCallback(() => listBooths(ownerId), [ownerId]));
  const gallery = useLoad(useCallback(() => galleryPart(ownerId, { day, boothId, consentOnly }), [ownerId, day, boothId, consentOnly]));
  const lastListed = gallery.data?.next && gallery.data.sessions.at(-1);
  /** The day that the list stops in for now, unless the calendar has it. */
  const cutDay = lastListed && !(calendar && dayKey(lastListed.createdAt).startsWith(month)) ? dayKey(lastListed.createdAt) : null;
  const counts = useLoad(
    useCallback(() => {
      const days = [...(calendar ? monthGrid(month).flat() : []), cutDay];
      return countDays(ownerId, days.filter((d) => d !== null), { boothId, consentOnly });
    }, [ownerId, calendar, month, cutDay, boothId, consentOnly])
  );
  const linked = useLoad(useCallback(async () => (wanted ? onlineSession(ownerId, wanted) : null), [ownerId, wanted]));

  const names = useMemo(() => new Map(booths.data?.map((b) => [b.id, b.name])), [booths.data]);
  const boothName = (s: ShownSession) => names.get(s.boothId ?? '') ?? s.boothName ?? t('gallery.unknownBooth');
  const listed = gallery.data?.sessions ?? [];
  const open = [...listed, linked.data].find((s) => s?.id === openId);
  /** Where the open session stands in the list on screen. One that is filtered out has no neighbours. */
  const place = listed.findIndex((s) => s.id === openId);
  const keepDays = booths.data?.length ? Math.max(...booths.data.map((b) => toConfig(b.fields).retentionDays)) : null;

  const pickDay = (d: string) => {
    setDay(d);
    if (d) setMonth(d.slice(0, 7));
  };
  const addMore = async () => {
    const from = gallery.data?.next;
    if (!from || adding) return;
    setAdding(true);
    try {
      const part = await galleryPart(ownerId, from.filter, from.until);
      // Meanwhile somebody may have asked for something else.
      gallery.change((now) => (now.next === from ? joinParts(now, part) : now));
    } catch (err) {
      console.warn('Loading failed:', err);
      tell(t('common.loadFailed'), true);
    }
    setAdding(false);
  };
  const openSession = (id: string) => {
    setOpenId(id);
    // What follows is there before somebody gets to it.
    if (listed.findIndex((s) => s.id === id) >= listed.length - 3) void addMore();
  };

  const clock = (at: number) => new Date(at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const longDay = (at: number | string) =>
    new Date(typeof at === 'string' ? `${at}T12:00:00` : at).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <PageHeader title={t('nav.gallery')}>
        <div className="flex items-center gap-2">
          <Refresh
            of={{
              busy: gallery.busy,
              reload: () => {
                forgetSessions();
                gallery.reload();
                counts.reload();
              },
            }}
          />
          <DashLink href={dashboardHref('/gallery/live')} className={ui.second}>
            <MonitorPlay className="w-4 h-4" /> {t('gallery.live')}
          </DashLink>
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-[300px_1fr] items-start">
        <div className="grid gap-4 lg:sticky lg:top-7">
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
            <input type="date" value={day} onChange={(e) => pickDay(e.target.value)} className={`${ui.tool} lg:hidden`} aria-label={t('gallery.date')} />
            <select value={boothId} onChange={(e) => setBoothId(e.target.value)} className={ui.tool} aria-label={t('gallery.booth')}>
              <option value="">{t('gallery.allBooths')}</option>
              {booths.data?.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          {calendar && <Calendar month={month} onMonth={setMonth} day={day} counts={counts.data} onPick={(d) => pickDay(d === day ? '' : d)} />}
          <Check label={t('gallery.consentOnly')} checked={consentOnly} onChange={setConsentOnly} />
          <ShareEvent />
          {keepDays !== null && <p className="text-[14px] text-muted">{t('gallery.keep', { n: keepDays })}</p>}
        </div>
        <div className="min-w-0">
          <Ready of={gallery}>
            {({ sessions, next }) =>
              sessions.length === 0 ? (
                <p className={ui.note}>{t('gallery.none')}</p>
              ) : (
                <div className="grid gap-8">
                  {groupByDay(sessions).map((g, i, all) => (
                    <section key={g.day} className="grid gap-4">
                      <h2 className={ui.heading}>
                        {longDay(g.day)}{' '}
                        <span className="ml-1 text-muted">{next && i === all.length - 1 ? (counts.data?.get(g.day) ?? `${g.sessions.length}+`) : g.sessions.length}</span>
                      </h2>
                      <div className="grid gap-x-4 gap-y-5 grid-cols-[repeat(auto-fill,minmax(140px,1fr))]">
                        {g.sessions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => openSession(s.id)}
                            className="group text-left grid gap-2 content-start cursor-pointer"
                          >
                            <Picture url={s.compositeUrl} className="w-full aspect-[3/4] p-3 rounded-2xl object-contain bg-paper-surface group-hover:bg-paper-line" />
                            <span className="px-1 text-[14px] min-w-0">
                              <span className="block font-medium tabular-nums">{clock(s.createdAt)}</span>
                              <span className="block text-muted truncate">{boothName(s)}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                  {next && (
                    <div>
                      <button type="button" onClick={() => void addMore()} disabled={adding} className={ui.ghost}>
                        {adding && <Loader2 className="w-4 h-4 animate-spin" />}
                        {t('common.more')}
                      </button>
                    </div>
                  )}
                </div>
              )
            }
          </Ready>
        </div>
      </div>

      {open && (
        <SessionPanel
          key={open.id}
          session={open}
          title={boothName(open)}
          when={`${longDay(open.createdAt)} · ${clock(open.createdAt)}`}
          newer={place > 0 ? listed[place - 1].id : undefined}
          older={place >= 0 ? listed[place + 1]?.id : undefined}
          onOpen={openSession}
          onClose={() => setOpenId(null)}
          onDeleted={(id) => {
            gallery.change((now) => ({ ...now, sessions: now.sessions.filter((s) => s.id !== id) }));
            linked.change((s) => (s?.id === id ? null : s));
            counts.reload();
          }}
        />
      )}
    </>
  );
}

/** `counts` has the days with photos, once the cloud has counted them. */
function Calendar({ month, onMonth, day, counts, onPick }: { month: string; onMonth: (month: string) => void; day: string; counts?: Map<string, number>; onPick: (day: string) => void }) {
  const { t, locale } = useDashT();
  // 1 January 2024 was a Monday.
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: 'short' }));
  return (
    <div className={`grid gap-2 p-3 ${ui.card}`}>
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => onMonth(addDays(`${month}-01`, -1).slice(0, 7))} aria-label={t('gallery.prevMonth')} className={ui.icon}>
          <ChevronLeft className="w-4 h-4" />
        </button>
        <p className="text-[15px] font-medium capitalize">{new Date(`${month}-01T12:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' })}</p>
        <button type="button" onClick={() => onMonth(addDays(`${month}-28`, 4).slice(0, 7))} aria-label={t('gallery.nextMonth')} className={ui.icon}>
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
                className={`h-10 rounded-lg text-[14px] leading-tight grid content-center cursor-pointer ${day === d ? 'bg-ink text-paper' : 'hover:bg-paper-surface'}`}
              >
                <span>{Number(d.slice(8))}</span>
                <span className={`text-[12px] leading-none tabular-nums ${!counts?.has(d) ? 'invisible' : day === d ? 'text-paper' : 'text-accent'}`}>{counts?.get(d) ?? 0}</span>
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
function SessionPanel({ session, title, when, newer, older, onOpen, onClose, onDeleted }: {
  session: ShownSession;
  title: string;
  when: string;
  newer?: string;
  older?: string;
  onOpen: (id: string) => void;
  onClose: () => void;
  onDeleted: (id: string) => void;
}) {
  const { t } = useDashT();
  const { ask, tell, act } = useFeedback();
  const copy = useCopy();
  const [zipping, setZipping] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const assets = sessionAssets(session);
  const look = 'w-full aspect-[3/4] rounded-2xl object-contain bg-paper-surface';

  const downloadAll = async () => {
    setZipping(true);
    const results = await Promise.allSettled(assets.map(async (a) => ({ name: a.name, data: await fetchBytes(a.url) })));
    const files = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    if (files.length) saveBlob(new Blob([zipStore(files, new Date(session.createdAt)) as BlobPart], { type: 'application/zip' }), `quickpic-${session.id}.zip`);
    if (files.length < assets.length) tell(t('common.downloadFailed', { n: assets.length - files.length }), true);
    setZipping(false);
  };

  const remove = async () => {
    if (!(await ask({ text: t('gallery.confirmDelete'), action: t('common.delete') }))) return;
    setDeleting(true);
    const done = await act(() => deletePhotos(session), t('gallery.deleted'));
    setDeleting(false);
    if (done) onDeleted(session.id);
  };

  return (
    <Dialog shape="side" title={title} onClose={onClose}>
      <div className="-mt-3 flex items-center justify-between gap-2">
        <p className="text-[15px] text-muted">
          {when} · {t('gallery.files', { n: assets.length })}
        </p>
        <div className="shrink-0 flex">
          <button type="button" onClick={() => newer && onOpen(newer)} disabled={!newer} aria-label={t('gallery.previous')} className={ui.icon}>
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => older && onOpen(older)} disabled={!older} aria-label={t('gallery.next')} className={ui.icon}>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void downloadAll()} disabled={zipping || !assets.length} className={ui.primary}>
          {zipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          {t('gallery.downloadAll')}
        </button>
        <button type="button" onClick={() => void copy(guestGalleryUrl(session.id, session.compositeUrl))} className={ui.second}>
          <Link2 className="w-4 h-4" /> {t('gallery.copyLink')}
        </button>
        <button type="button" onClick={() => void remove()} disabled={deleting} className={`${ui.second} text-negative`}>
          {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
          {t('gallery.delete')}
        </button>
      </div>
      <div className="grid gap-3 grid-cols-2">
        {assets.map((a) => (
          <figure key={a.url} className="grid gap-2 min-w-0 content-start">
            {isVideo(a) ? (
              <video src={a.url} muted loop playsInline controls className={look} />
            ) : a.name.endsWith('.gif') ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.url} alt={a.name} loading="lazy" className={look} />
            ) : (
              <Picture url={a.url} alt={a.name} className={look} />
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
