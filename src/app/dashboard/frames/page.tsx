'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { FrameBuilder } from '@/components/dashboard/FrameBuilder';
import { FramePreview } from '@/components/ui/FramePreview';
import { useDashT } from '@/lib/dashStrings';
import { currentOwnerId } from '@/lib/owner';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { detectTemplateSlots } from '@/lib/slotDetector';
import { shrinkImage, uploadDataUrl } from '@/lib/dashboard/imageUpload';
import { byOrder, frameIsLive, groupNames, liveCounts, moveFrame, regroup, type OwnerFrame } from '@/lib/booth/customFrames';
import { deleteFrame, listFrames, listGroups, saveFrame, saveGroups } from '@/lib/booth/frameRepo';

const input = 'h-10 px-3 rounded border border-paper-control bg-paper text-ink text-[15px]';
const ghost = 'h-10 px-3 rounded border border-paper-control text-[15px] cursor-pointer hover:bg-paper-surface inline-flex items-center gap-2';

function titleFromFile(name: string) {
  return name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim();
}

export default function FramesPage() {
  const { t } = useDashT();
  const [ownerId, setOwnerId] = useState('');
  const [frames, setFrames] = useState<OwnerFrame[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const [editing, setEditing] = useState<OwnerFrame | null>(null);
  const [busy, setBusy] = useState(false);
  const [naming, setNaming] = useState<{ from?: string; value: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const load = useCallback(async (owner: string) => {
    const [f, g] = await Promise.all([listFrames(owner), listGroups(owner)]);
    setFrames(f);
    setSaved(g);
  }, []);

  useEffect(() => {
    const id = currentOwnerId();
    setOwnerId(id);
    void load(id);
  }, [load]);

  const groups = groupNames(frames, saved);
  const today = new Date().toISOString().slice(0, 10);
  const ordered = byOrder(frames);
  const shown = filter ? ordered.filter((f) => f.group === filter) : ordered;
  const [dragId, setDragId] = useState<string | null>(null);

  /** Drops a frame where another sits; the order is saved for every frame that moved. */
  const drop = async (overId: string) => {
    if (!dragId || dragId === overId) return;
    const to = ordered.findIndex((f) => f.id === overId);
    const next = moveFrame(ordered, dragId, to);
    setDragId(null);
    setFrames(next);
    await Promise.all(next.filter((f) => ordered.find((o) => o.id === f.id)?.order !== f.order).map(saveFrame));
  };

  const pick = async (f: File) => {
    setBusy(true);
    try {
      const data = await shrinkImage(f, 1800, 'image/png');
      const r = await detectTemplateSlots(data).catch(() => null);
      setEditing({
        id: `frm-${Date.now().toString(36)}`,
        ownerId,
        name: titleFromFile(f.name) || 'Frame',
        group: filter ?? undefined,
        category: r?.category === '4r' ? '4r' : 'strip',
        layout: r?.layout ?? 'strip-3',
        slotCount: r?.slots.length ?? 0,
        slots: r?.slots ?? [],
        backgroundColor: r?.backgroundColor ?? '#ffffff',
        textColor: r?.textColor ?? '#111111',
        accentColor: r?.accentColor ?? '#111111',
        overlayPngUrl: data,
        customImageUrl: data,
        isCustom: true,
        aspectRatio: r?.aspectRatio,
        includeText: false,
        updatedAt: 0,
      });
    } finally {
      setBusy(false);
    }
  };

  const onSave = async (f: OwnerFrame) => {
    const url = await uploadDataUrl(f.overlayPngUrl!, 'quickpic_frames', ['frame']);
    await saveFrame({ ...f, overlayPngUrl: url, customImageUrl: url });
    setEditing(null);
    await load(ownerId);
  };

  const commitName = async () => {
    if (!naming) return;
    const name = naming.value.trim();
    if (!name || (name !== naming.from && groups.includes(name))) return setNaming(null);
    if (naming.from) {
      await Promise.all(regroup(frames, naming.from, name).map(saveFrame));
      await saveGroups(ownerId, saved.map((g) => (g === naming.from ? name : g)));
      if (filter === naming.from) setFilter(name);
    } else {
      await saveGroups(ownerId, [...saved, name]);
    }
    setNaming(null);
    await load(ownerId);
  };

  const removeGroup = async (g: string) => {
    if (!confirm(t('frame.confirmCategory', { name: g }))) return;
    await Promise.all(regroup(frames, g).map(saveFrame));
    await saveGroups(ownerId, saved.filter((x) => x !== g));
    setFilter(null);
    await load(ownerId);
  };

  const chip = (value: string | null, label: string) => {
    const c = liveCounts(value ? frames.filter((f) => f.group === value) : frames, today);
    return (
    <button
      key={value ?? 'all'}
      type="button"
      onClick={() => setFilter(value)}
      aria-pressed={filter === value}
      className={`h-10 px-4 rounded text-[15px] cursor-pointer ${filter === value ? 'bg-ink text-paper font-medium' : 'border border-paper-control hover:bg-paper-surface'}`}
    >
      {label} <span className="tabular-nums opacity-70">{c.live}/{c.total}</span>
    </button>
    );
  };

  return (
    <>
      <PageHeader title={t('nav.frames')}>
        {!editing && (
          <div className="flex items-center gap-3">
            <span className="text-[14px] text-muted hidden md:inline">{t('frame.png')}</span>
            <button type="button" disabled={busy} onClick={() => file.current?.click()} className="h-11 px-5 rounded bg-accent hover:bg-accent-press text-white text-[16px] font-medium cursor-pointer inline-flex items-center gap-2 disabled:opacity-50">
              <Upload className="w-4 h-4" /> {busy ? t('frame.detecting') : t('frame.add')}
            </button>
          </div>
        )}
        <input
          ref={file}
          type="file"
          accept="image/png"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pick(f);
          }}
        />
      </PageHeader>

      {editing ? (
        <FrameBuilder key={editing.id} initial={editing} groups={groups} onSave={onSave} onCancel={() => setEditing(null)} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 py-5">
            {chip(null, t('frame.all'))}
            {groups.map((g) =>
              naming?.from === g ? null : chip(g, g)
            )}
            {naming ? (
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void commitName();
                }}
              >
                <input autoFocus value={naming.value} onChange={(e) => setNaming({ ...naming, value: e.target.value })} className={input} aria-label={t('frame.category')} />
                <button type="submit" aria-label={t('common.save')} className="w-10 h-10 rounded border border-paper-control flex items-center justify-center cursor-pointer hover:bg-paper-surface">
                  <Check className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setNaming(null)} aria-label={t('common.cancel')} className="w-10 h-10 rounded border border-paper-control flex items-center justify-center cursor-pointer hover:bg-paper-surface">
                  <X className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <button type="button" onClick={() => setNaming({ value: '' })} className={ghost}>
                <Plus className="w-4 h-4" /> {t('frame.newCategory')}
              </button>
            )}
            {filter && !naming && (
              <span className="flex gap-2 ml-auto">
                <button type="button" onClick={() => setNaming({ from: filter, value: filter })} className={ghost}>
                  <Pencil className="w-4 h-4" /> {t('frame.rename')}
                </button>
                <button type="button" onClick={() => void removeGroup(filter)} className={`${ghost} text-negative`}>
                  <Trash2 className="w-4 h-4" /> {t('frame.delete')}
                </button>
              </span>
            )}
          </div>

          {shown.length === 0 ? (
            <p className="text-[16px] text-muted">{t('frame.none')}</p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
              {shown.map((f) => (
                <li
                  key={f.id}
                  draggable
                  onDragStart={() => setDragId(f.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => void drop(f.id)}
                  onDragEnd={() => setDragId(null)}
                  className={`flex flex-col gap-3 p-4 rounded border border-paper-line cursor-grab ${dragId === f.id ? 'opacity-50' : ''} ${frameIsLive(f, today) ? '' : 'bg-paper-surface'}`}
                >
                  <div className="flex justify-center h-[220px] items-center">
                    <FramePreview template={f} width={f.category === 'strip' ? '72px' : '140px'} />
                  </div>
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-[16px] font-medium truncate">{f.name}</p>
                      <p className="text-[14px] text-muted truncate">
                        {t('frame.slotCount', { n: f.slots.length })}
                        {f.group && ` · ${f.group}`}
                        {!frameIsLive(f, today) && ` · ${t('frame.hidden')}`}
                      </p>
                    </div>
                    <button type="button" onClick={() => setEditing(f)} aria-label={t('common.edit')} title={t('common.edit')} className="w-9 h-9 rounded border border-paper-control flex items-center justify-center cursor-pointer hover:bg-paper-surface">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!confirm(t('frame.confirmDelete', { name: f.name }))) return;
                        await deleteFrame(f.id);
                        await load(ownerId);
                      }}
                      aria-label={t('frame.delete')}
                      title={t('frame.delete')}
                      className="w-9 h-9 rounded border border-paper-control flex items-center justify-center text-negative cursor-pointer hover:bg-paper-surface"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {!filter && (
            <section className="mt-10 grid gap-4">
              <h2 className="text-[18px] font-semibold">{t('frame.presets')}</h2>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
                {FRAME_TEMPLATES.map((f) => (
                  <li key={f.id} className="flex flex-col gap-3 p-4 rounded border border-paper-line">
                    <div className="flex justify-center h-[220px] items-center">
                      <FramePreview template={f} width={f.category === 'strip' ? '72px' : '140px'} />
                    </div>
                    <div>
                      <p className="text-[16px] font-medium truncate">{f.name}</p>
                      <p className="text-[14px] text-muted">{t('frame.slotCount', { n: f.slots.length })}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
