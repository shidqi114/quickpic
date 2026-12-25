'use client';

import React, { useCallback, useRef, useState } from 'react';
import { Check, Loader2, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { FrameBuilder } from '@/components/dashboard/FrameBuilder';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { Count, Part, Ready, Segments, ui } from '@/components/dashboard/ui';
import { FramePreview } from '@/components/ui/FramePreview';
import { byOrder, frameIsLive, groupNames, liveCounts, moveFrame, regroup, type OwnerFrame } from '@/lib/booth/customFrames';
import { deleteFrame, listFrames, listGroups, saveFrame, saveGroups } from '@/lib/booth/frameRepo';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { moveCategoryPrice } from '@/lib/dashboard/boothRepo';
import { BadPicture, shrinkImage, uploadPicture } from '@/lib/dashboard/imageUpload';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { dayKey } from '@/lib/day';
import { problemOf } from '@/lib/problem';
import { detectTemplateSlots } from '@/lib/slotDetector';
import type { FrameTemplate } from '@/types/photobooth';

interface Library {
  frames: OwnerFrame[];
  /** Category names saved on their own, so an empty category stays. */
  groups: string[];
}

const grid = 'grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-4 gap-y-6';
const titleFromFile = (name: string) => name.replace(/\.[^/.]+$/, '').replace(/[-_]+/g, ' ').trim();

export default function FramesPage() {
  const { t } = useDashT();
  const { ownerId, can } = useDash();
  const { ask, act, tell } = useFeedback();
  const library = useLoad<Library>(
    useCallback(async () => {
      const [frames, groups] = await Promise.all([listFrames(ownerId), listGroups(ownerId)]);
      return { frames, groups };
    }, [ownerId])
  );
  const [group, setGroup] = useState<string | null>(null);
  const [editing, setEditing] = useState<OwnerFrame | null>(null);
  const [detecting, setDetecting] = useState(false);
  const [naming, setNaming] = useState<{ from?: string; value: string } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const today = dayKey();
  const frames = byOrder(library.data?.frames ?? []);
  const groups = groupNames(frames, library.data?.groups);

  const pick = async (f: File) => {
    setDetecting(true);
    try {
      const picture = await shrinkImage(f, 1800, 'image/png');
      const found = await detectTemplateSlots(picture).catch(() => null);
      setEditing({
        id: `frm-${Date.now().toString(36)}`,
        ownerId,
        name: titleFromFile(f.name) || 'Frame',
        group: group ?? undefined,
        category: found?.category === '4r' ? '4r' : 'strip',
        layout: found?.layout ?? 'strip-3',
        slotCount: found?.slots.length ?? 0,
        slots: found?.slots ?? [],
        backgroundColor: found?.backgroundColor ?? '#ffffff',
        textColor: found?.textColor ?? '#111111',
        accentColor: found?.accentColor ?? '#111111',
        overlayPngUrl: picture,
        aspectRatio: found?.aspectRatio,
        includeText: false,
        updatedAt: 0,
      });
    } catch (err) {
      tell(t(err instanceof BadPicture ? 'frame.badFile' : 'common.notSaved'), true);
    }
    setDetecting(false);
  };

  const save = (frame: OwnerFrame) =>
    act(async () => {
      const url = await uploadPicture(frame.overlayPngUrl!, 'frame');
      const stored = { ...frame, name: frame.name.trim(), overlayPngUrl: url };
      await saveFrame(stored);
      library.change((d) => ({ ...d, frames: d.frames.some((f) => f.id === stored.id) ? d.frames.map((f) => (f.id === stored.id ? stored : f)) : [stored, ...d.frames] }));
      setEditing(null);
    });

  const remove = async (frame: OwnerFrame) => {
    if (!(await ask({ text: t('frame.confirmDelete', { name: frame.name }), action: t('common.delete') }))) return;
    await act(async () => {
      await deleteFrame(frame.id);
      library.change((d) => ({ ...d, frames: d.frames.filter((f) => f.id !== frame.id) }));
    });
  };

  /** Drops a frame where another one sits. Only frames whose place changed are saved. */
  const drop = async (overId: string) => {
    setDragId(null);
    if (!dragId || dragId === overId) return;
    const next = moveFrame(frames, dragId, frames.findIndex((f) => f.id === overId));
    const moved = next.filter((f) => f.order !== frames.find((o) => o.id === f.id)?.order);
    library.change((d) => ({ ...d, frames: next }));
    if (!(await act(() => Promise.all(moved.map(saveFrame))))) library.reload();
  };

  /** Renames a category, or deletes it when there is no new name. Its frames and prices go along. */
  const changeGroup = (from: string, to?: string) =>
    act(async () => {
      const changed = regroup(frames, from, to);
      const names = (library.data?.groups ?? []).flatMap((g) => (g !== from ? [g] : to ? [to] : []));
      await Promise.all(changed.map(saveFrame));
      await saveGroups(ownerId, names);
      await moveCategoryPrice(ownerId, from, to).catch((err) => {
        // Older rules let only Roles with the Photobox page change a price.
        if (can('photobox') || problemOf(err) !== 'denied') throw err;
      });
      library.change((d) => ({ frames: d.frames.map((f) => changed.find((c) => c.id === f.id) ?? f), groups: names }));
      setGroup(to ?? null);
    });

  const nameGroup = async () => {
    const name = naming?.value.trim();
    if (naming && name && !groups.includes(name)) {
      const saved = naming.from
        ? await changeGroup(naming.from, name)
        : await act(async () => {
            const names = [...(library.data?.groups ?? []), name];
            await saveGroups(ownerId, names);
            library.change((d) => ({ ...d, groups: names }));
          });
      if (!saved) return;
    }
    setNaming(null);
  };

  const removeGroup = async (name: string) => {
    if (await ask({ text: t('frame.confirmCategory', { name }), action: t('common.delete') })) await changeGroup(name);
  };

  if (editing) {
    return (
      <>
        <PageHeader title={editing.name || t('nav.frames')} />
        <FrameBuilder key={editing.id} initial={editing} groups={groups} isNew={!frames.some((f) => f.id === editing.id)} onSave={save} onCancel={() => setEditing(null)} />
      </>
    );
  }

  /** A category, with how many of its frames guests can pick today. */
  const segment = (id: string, name: string) => {
    const { live, total } = liveCounts(id ? frames.filter((f) => f.group === id) : frames, today);
    return {
      id,
      label: (
        <>
          {name}
          <Count>{live === total ? total : `${live}/${total}`}</Count>
        </>
      ),
    };
  };

  return (
    <>
      <PageHeader title={t('nav.frames')}>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[14px] text-muted">{t('frame.png')}</span>
          <button type="button" disabled={detecting} onClick={() => file.current?.click()} className={ui.primary}>
            {detecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} {t(detecting ? 'frame.detecting' : 'frame.add')}
          </button>
        </div>
        <input
          ref={file}
          type="file"
          accept="image/png,image/webp"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void pick(f);
          }}
        />
      </PageHeader>

      <Ready of={library}>
        {() => {
          const shown = group === null ? frames : frames.filter((f) => f.group === group);
          return (
            <>
              <div className="flex flex-wrap items-center gap-2 pb-5">
                <Segments label={t('frame.category')} value={group ?? ''} options={[segment('', t('frame.all')), ...groups.map((g) => segment(g, g))]} onChange={(id) => setGroup(id || null)} />
                {naming ? (
                  <form
                    className="flex items-center gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void nameGroup();
                    }}
                  >
                    <input autoFocus value={naming.value} maxLength={40} onChange={(e) => setNaming({ ...naming, value: e.target.value })} aria-label={t('frame.category')} className={ui.tool} />
                    <button type="submit" aria-label={t('common.save')} title={t('common.save')} className={ui.icon}>
                      <Check className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => setNaming(null)} aria-label={t('common.cancel')} title={t('common.cancel')} className={ui.icon}>
                      <X className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <button type="button" onClick={() => setNaming({ value: '' })} className={ui.ghost}>
                    <Plus className="w-4 h-4" /> {t('frame.newCategory')}
                  </button>
                )}
                {group !== null && !naming && (
                  <span className="flex gap-2 md:ml-auto">
                    <button type="button" onClick={() => setNaming({ from: group, value: group })} className={ui.ghost}>
                      <Pencil className="w-4 h-4" /> {t('frame.rename')}
                    </button>
                    <button type="button" onClick={() => void removeGroup(group)} className={`${ui.ghost} text-negative`}>
                      <Trash2 className="w-4 h-4" /> {t('common.delete')}
                    </button>
                  </span>
                )}
              </div>

              {shown.length === 0 ? (
                <p className={ui.note}>{t('frame.none')}</p>
              ) : (
                <ul className={grid}>
                  {shown.map((f) => (
                    <FrameCard
                      key={f.id}
                      frame={f}
                      details={[f.group, !frameIsLive(f, today) && t('frame.hidden')]}
                      dim={!frameIsLive(f, today)}
                      className={`cursor-grab ${dragId === f.id ? 'opacity-50' : ''}`}
                      draggable
                      onDragStart={() => setDragId(f.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => void drop(f.id)}
                      onDragEnd={() => setDragId(null)}
                    >
                      <button type="button" onClick={() => setEditing(f)} aria-label={`${t('common.edit')} ${f.name}`} title={t('common.edit')} className={ui.icon}>
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => void remove(f)} aria-label={`${t('common.delete')} ${f.name}`} title={t('common.delete')} className={`${ui.icon} text-negative`}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </FrameCard>
                  ))}
                </ul>
              )}

              {group === null && (
                <Part title={t('frame.presets')}>
                  <ul className={grid}>
                    {FRAME_TEMPLATES.map((f) => (
                      <FrameCard key={f.id} frame={f} />
                    ))}
                  </ul>
                </Part>
              )}
            </>
          );
        }}
      </Ready>
    </>
  );
}

function FrameCard({ frame, details = [], dim = false, className = '', children, ...rest }: { frame: FrameTemplate; details?: Array<string | false | undefined>; dim?: boolean } & React.ComponentProps<'li'>) {
  const { t } = useDashT();
  return (
    <li {...rest} className={`grid gap-3 content-start ${className}`}>
      <div className="h-[260px] rounded-2xl bg-paper-surface grid place-items-center">
        <div className={`shadow-[0_6px_18px_rgb(0_0_0/0.18)] ${dim ? 'opacity-40' : ''}`}>
          <FramePreview template={frame} width={frame.category === 'strip' ? '74px' : '146px'} />
        </div>
      </div>
      <div className="flex items-start min-w-0">
        <div className="flex-1 min-w-0 px-1">
          <p className="text-[16px] font-medium truncate" title={frame.name}>
            {frame.name}
          </p>
          <p className="text-[14px] text-muted break-words">{[t('frame.slotCount', { n: frame.slots.length }), ...details].filter(Boolean).join(' · ')}</p>
        </div>
        {children}
      </div>
    </li>
  );
}
