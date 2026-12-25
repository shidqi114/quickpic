'use client';

import { use, useCallback, useState } from 'react';
import { BoothEditor } from '@/components/dashboard/BoothEditor';
import { useDash } from '@/components/dashboard/DashContext';
import { useFeedback } from '@/components/dashboard/Feedback';
import { PageHeader } from '@/components/dashboard/PageHeader';
import { TemplatesDialog } from '@/components/dashboard/TemplatesDialog';
import { Ready, ui } from '@/components/dashboard/ui';
import { mergeFrames } from '@/lib/booth/customFrames';
import { changedTemplate, templateConfig } from '@/lib/booth/eventLook';
import { listFilters } from '@/lib/booth/filterRepo';
import { allFilters } from '@/lib/booth/filters';
import { listFrames } from '@/lib/booth/frameRepo';
import { toConfig, type BoothConfig } from '@/lib/booth/settings';
import { boothLocations, mergeTemplates } from '@/lib/booth/templates';
import { FRAME_TEMPLATES } from '@/lib/constants';
import { deleteTemplate, generalPrices, listBooths, listTemplates, saveTemplate, updateBooth, type BoothRow } from '@/lib/dashboard/boothRepo';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import type { OutletEvent } from '@/types/photobooth';

export default function BoothEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t } = useDashT();
  const { ownerId } = useDash();
  const { act } = useFeedback();
  const [managing, setManaging] = useState(false);
  const setup = useLoad(
    useCallback(async () => {
      const booths = await listBooths(ownerId);
      const [general, templates, frames, filters] = await Promise.all([generalPrices(ownerId), listTemplates(ownerId, booths), listFrames(ownerId), listFilters(ownerId)]);
      return { booths, general, templates, frames: mergeFrames(FRAME_TEMPLATES, frames), filters: allFilters(filters) };
    }, [ownerId])
  );
  const booths = setup.data?.booths ?? [];
  const booth = booths.find((b) => b.id === id);

  const running = (templateId: string) => booths.filter((b) => toConfig(b.fields).activeEventId === templateId);
  /** Saves a setting on every photobox that runs a template. */
  const send = (templateId: string, config: (now: BoothConfig) => Partial<BoothConfig>) =>
    Promise.all(running(templateId).map((b) => updateBooth(b, { config: config(toConfig(b.fields)) })));
  const show = (rows: BoothRow[], templates: (list: OutletEvent[]) => OutletEvent[] = (list) => list) =>
    setup.change((d) => ({ ...d, booths: d.booths.map((b) => rows.find((r) => r.id === b.id) ?? b), templates: templates(d.templates) }));

  const save = (template: OutletEvent) =>
    act(async () => {
      await saveTemplate(ownerId, template);
      const before = setup.data?.templates.find((e) => e.id === template.id);
      show(await send(template.id, (now) => changedTemplate(now, before, template)), (list) => mergeTemplates([[template], list]));
    }, t('common.saved'));

  const remove = (template: OutletEvent) =>
    act(async () => {
      await deleteTemplate(ownerId, template);
      show(await send(template.id, () => templateConfig(undefined)), (list) => list.filter((e) => e.id !== template.id));
    });

  return (
    <>
      <PageHeader back="/photobox" title={booth?.name ?? t('photobox.title')} />
      <Ready of={setup}>
        {({ general, templates, frames, filters }) =>
          booth ? (
            <>
              <BoothEditor
                booth={booth}
                general={general}
                locations={boothLocations(booths)}
                templates={templates}
                frames={frames}
                filters={filters}
                onSaved={(row) => show([row])}
                onTemplates={() => setManaging(true)}
              />
              {managing && (
                <TemplatesDialog
                  templates={templates}
                  frames={frames}
                  filters={filters}
                  inUse={(e) => running(e).length}
                  onSave={save}
                  onDelete={(e) => void remove(e)}
                  onClose={() => setManaging(false)}
                />
              )}
            </>
          ) : (
            <p className={ui.note}>{t('photobox.notFound')}</p>
          )
        }
      </Ready>
    </>
  );
}
