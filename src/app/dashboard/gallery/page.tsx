'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Link2, Loader2, X } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { listBooths } from '@/lib/booth/repo';
import { toConfig } from '@/lib/booth/settings';
import { getOutletEvents, getUserOutlets } from '@/lib/firebase';
import { getOwnerSessions, type ExtendedPhotoSession } from '@/lib/firebase';
import { dayCounts, dayKey, eventShareHref, filterSessions, groupByDay, monthGrid, sessionAssets, type Asset } from '@/lib/dashboard/gallery';
import { zipStore } from '@/lib/zip';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const ghost = 'h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2';

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fetchBytes(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return new Uint8Array(await res.arrayBuffer());
}

function isVideo(a: Asset) {
  return /\.(mp4|webm)$/.test(a.name);
}

export default function GalleryPage() {
  const { t, lang } = useDashT();
  const [sessions, setSessions] = useState<ExtendedPhotoSession[] | null>(null);
  const [booths, setBooths] = useState<Record<string, string>>({});
  const [day, setDay] = useState('');
  const [boothId, setBoothId] = useState('');
  const [open, setOpen] = useState<ExtendedPhotoSession | null>(null);
  const [zipping, setZipping] = useState(false);
  const [missing, setMissing] = useState(0);
  const [consentOnly, setConsentOnly] = useState(false);
  const [keepDays, setKeepDays] = useState(7);
  const [events, setEvents] = useState<Array<{ id: string; name: string }>>([]);
  const [shareId, setShareId] = useState('');
  const [copied, setCopied] = useState(false);
  const [owner, setOwner] = useState('');
  const now = new Date();
  const [cal, setCal] = useState({ y: now.getFullYear(), m: now.getMonth() });

  useEffect(() => {
    let live = true;
    (async () => {
      const owner = currentOwnerId();
      const list = await listBooths(owner);
      const found = await getOwnerSessions(owner, list.map((b) => b.id));
      if (!live) return;
      setBooths(Object.fromEntries(list.map((b) => [b.id, b.name])));
      setSessions(found);
      setOwner(owner);
      setKeepDays(list.length ? Math.max(...list.map((b) => toConfig(b.fields).retentionDays)) : 7);
      const outlets = await getUserOutlets(owner);
      const evs = (await Promise.all(outlets.map((o) => getOutletEvents(owner, o.id)))).flat();
      if (live) setEvents(evs.map((e) => ({ id: e.id, name: e.name })));
    })();
    return () => {
      live = false;
    };
  }, []);

  const groups = useMemo(() => groupByDay(filterSessions(sessions ?? [], { day, boothId, consentOnly })), [sessions, day, boothId, consentOnly]);
  const counts = useMemo(() => dayCounts(filterSessions(sessions ?? [], { boothId, consentOnly }), cal.y, cal.m), [sessions, boothId, consentOnly, cal]);
  const monthName = new Date(cal.y, cal.m, 1).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { month: 'long', year: 'numeric' });
  const stepMonth = (n: number) => setCal((c) => { const d = new Date(c.y, c.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const copyShare = async () => {
    await navigator.clipboard.writeText(eventShareHref(window.location.origin, owner, shareId));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const assets = open ? sessionAssets(open) : [];
  const boothName = (id?: string) => (id && booths[id]) || t('gallery.unknownBooth');
  const dayLabel = (d: string) =>
    new Date(`${d}T00:00:00`).toLocaleDateString(lang === 'id' ? 'id-ID' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const downloadAll = async () => {
    if (!open) return;
    setZipping(true);
    setMissing(0);
    const files: Array<{ name: string; data: Uint8Array }> = [];
    let failed = 0;
    for (const a of assets) {
      try {
        files.push({ name: a.name, data: await fetchBytes(a.url) });
      } catch {
        failed++;
      }
    }
    if (files.length) save(new Blob([zipStore(files, new Date(open.createdAt)) as BlobPart], { type: 'application/zip' }), `quickpic-${open.id}.zip`);
    setMissing(failed);
    setZipping(false);
  };

  const close = () => {
    setOpen(null);
    setMissing(0);
  };

  return (
    <>
      <PageHeader title={t('nav.gallery')}>
        <div className="flex flex-wrap gap-2">
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className={input} aria-label={t('gallery.date')} />
          <select value={boothId} onChange={(e) => setBoothId(e.target.value)} className={input} aria-label={t('gallery.booth')}>
            <option value="">{t('gallery.allBooths')}</option>
            {Object.entries(booths).map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-[15px] h-10">
            <input type="checkbox" checked={consentOnly} onChange={(e) => setConsentOnly(e.target.checked)} className="w-4 h-4 accent-accent" />
            {t('gallery.consentOnly')}
          </label>
        </div>
      </PageHeader>

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr] items-start">
        <div className="grid gap-4">
          <div className="rounded border border-paper-line p-3 grid gap-2">
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => stepMonth(-1)} aria-label="Previous month" className="w-9 h-9 rounded grid place-items-center cursor-pointer hover:bg-paper-surface"><ChevronLeft className="w-4 h-4" /></button>
              <p className="text-[15px] font-medium capitalize">{monthName}</p>
              <button type="button" onClick={() => stepMonth(1)} aria-label="Next month" className="w-9 h-9 rounded grid place-items-center cursor-pointer hover:bg-paper-surface"><ChevronRight className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[12px] uppercase text-muted">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}
            </div>
            {monthGrid(cal.y, cal.m).map((week, wi) => (
              <div key={wi} className="grid grid-cols-7 gap-1">
                {week.map((d, di) =>
                  d ? (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDay(day === d ? '' : d)}
                      aria-pressed={day === d}
                      className={`h-11 rounded text-[14px] grid content-center cursor-pointer ${day === d ? 'bg-ink text-paper' : 'hover:bg-paper-surface'}`}
                    >
                      <span>{Number(d.slice(8))}</span>
                      <span className={`text-[11px] tabular-nums ${counts[d] ? (day === d ? 'text-paper' : 'text-accent') : 'opacity-0'}`}>{counts[d] ?? 0}</span>
                    </button>
                  ) : (
                    <span key={di} />
                  )
                )}
              </div>
            ))}
          </div>
          <p className="text-[14px] text-muted">{t('gallery.keep', { n: keepDays })}</p>
          {events.length > 0 && (
            <div className="grid gap-2">
              <select value={shareId} onChange={(e) => setShareId(e.target.value)} className={input} aria-label={t('gallery.shareEvent')}>
                <option value="">{t('gallery.shareEvent')}</option>
                {events.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
              {shareId && (
                <button type="button" onClick={() => void copyShare()} className={ghost}>
                  <Link2 className="w-4 h-4" /> {copied ? t('gallery.copied') : t('gallery.copyLink')}
                </button>
              )}
            </div>
          )}
        </div>
        <div>

      {sessions === null ? (
        <Loader2 className="mt-6 w-5 h-5 animate-spin text-muted" />
      ) : groups.length === 0 ? (
        <p className="mt-6 text-[16px] text-muted">{t('gallery.none')}</p>
      ) : (
        <div className="mt-6 grid gap-8">
          {groups.map((g) => (
            <section key={g.day} className="grid gap-3">
              <h2 className="text-[16px] font-semibold">
                {dayLabel(g.day)} <span className="font-normal text-muted">· {g.sessions.length}</span>
              </h2>
              <div className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
                {g.sessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setOpen(s)}
                    className="text-left grid gap-2 rounded border border-paper-line p-2 cursor-pointer hover:bg-paper-surface"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.compositeUrl} alt="" className="w-full aspect-[3/4] object-contain bg-paper-surface" />
                    <span className="text-[14px]">
                      {clock(s.createdAt)} <span className="text-muted">· {boothName(s.boothId)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-ink/40 flex justify-end" onClick={close}>
          <aside
            className="w-full max-w-[640px] h-full overflow-y-auto bg-paper text-ink p-6 grid gap-5 content-start"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={open.id}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-[20px] font-semibold">{boothName(open.boothId)}</h2>
                <p className="text-[15px] text-muted">
                  {dayLabel(dayKey(open.createdAt))} · {clock(open.createdAt)} · {t('gallery.files', { n: assets.length })}
                </p>
              </div>
              <button type="button" onClick={close} className="p-2 cursor-pointer text-muted hover:text-ink" aria-label={t('common.cancel')}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={downloadAll}
                disabled={zipping || !assets.length}
                className="h-11 px-5 rounded bg-accent hover:bg-accent-press disabled:opacity-50 text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2"
              >
                {zipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {t('gallery.downloadAll')}
              </button>
              {missing > 0 && <span className="text-[14px] text-negative">{t('gallery.missing', { n: missing })}</span>}
            </div>
            <div className="grid gap-3 grid-cols-2">
              {assets.map((a) => (
                <figure key={a.url} className="grid gap-2">
                  {isVideo(a) ? (
                    <video src={a.url} muted loop playsInline controls className="w-full aspect-[3/4] object-contain bg-paper-surface" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={a.url} alt={a.name} className="w-full aspect-[3/4] object-contain bg-paper-surface" />
                  )}
                  <figcaption className="flex items-center justify-between gap-2 text-[14px]">
                    <span className="text-muted truncate">{a.name}</span>
                    <a href={a.url} download={a.name} target="_blank" rel="noreferrer" className={ghost} aria-label={a.name}>
                      <Download className="w-4 h-4" />
                    </a>
                  </figcaption>
                </figure>
              ))}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
