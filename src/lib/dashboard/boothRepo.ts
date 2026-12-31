import { localStore, ownerStore, stripUndefined, type DocData, type DocStore } from '@/lib/cloud';
import type { HelpRequest, Wants } from '@/lib/booth/help';
import { generatePairingCode, newBoothId, PAIRING_TTL_MS, toBooth, type BoothDoc } from '@/lib/booth/pairing';
import { followPrices, toPrices, type Prices } from '@/lib/booth/pricing';
import { stampFields, toConfig, type BoothConfig } from '@/lib/booth/settings';
import { MAIN_OUTLET, mergeTemplates, templateOutletIds, toTemplate } from '@/lib/booth/templates';
import { mapIn, textIn, type Raw } from '@/lib/clean';
import { timeNow } from '@/lib/clock';
import { GoneError, problemOf } from '@/lib/problem';
import type { OutletEvent } from '@/types/photobooth';

/** A booth as the dashboard lists it. `kind` says where it is saved: in the cloud, or only in this browser. */
export type BoothRow = BoothDoc & { id: string; kind: DocStore['kind'] };
export type PairingCode = { code: string; expiresAt: number };

export async function listBooths(ownerId: string): Promise<BoothRow[]> {
  const rows = new Map<string, BoothRow>();
  for (const s of [localStore(), ownerStore()]) {
    for (const b of await s.list<Raw>('booths', [['ownerId', ownerId]])) rows.set(b.id, { ...toBooth(b), kind: s.kind });
  }
  return [...rows.values()].sort((a, b) => a.createdAt - b.createdAt);
}

/** A new code for pairing a device with the booth. It works once, for 15 minutes. */
export async function newPairingCode({ id, ownerId, outletId, kind }: BoothRow): Promise<PairingCode> {
  const code = generatePairingCode();
  const expiresAt = timeNow() + PAIRING_TTL_MS;
  await ownerStore(kind).set(`pairingCodes/${code}`, { boothId: id, ownerId, outletId, expiresAt });
  return { code, expiresAt };
}

/** A new photobox, at the general price. */
export async function createBooth(ownerId: string, name: string): Promise<BoothRow> {
  const store = ownerStore();
  const id = newBoothId();
  const fields = stampFields(followPrices(await generalPrices(ownerId)));
  const booth: BoothDoc = { ownerId, outletId: MAIN_OUTLET, name, createdAt: timeNow(), fields };
  await store.set(`booths/${id}`, { ...booth });
  return { ...booth, id, kind: store.kind };
}

/** Saves the booth's name, location and changed settings in one go, and answers the booth as it is now. */
export async function updateBooth(booth: BoothRow, change: { name?: string; location?: string; config?: Partial<BoothConfig> }): Promise<BoothRow> {
  const { config = {}, ...rest } = change;
  const patch: DocData = stripUndefined(rest);
  const fields = stampFields(config, booth.fields);
  if (Object.keys(config).length) patch.fields = fields;
  if (Object.keys(patch).length) {
    await ownerStore(booth.kind)
      .set(`booths/${booth.id}`, patch, { merge: true })
      .catch(async (err) => {
        // The cloud answers the same for a photobox that was deleted meanwhile.
        const gone = problemOf(err) === 'denied' && !(await listBooths(booth.ownerId)).some((b) => b.id === booth.id);
        throw gone ? new GoneError() : err;
      });
  }
  return { ...booth, ...patch, fields: { ...booth.fields, ...fields } };
}

/** Changes the settings of several photoboxes, and answers them as they are now. One that was deleted meanwhile drops out. */
export async function updateBooths(booths: BoothRow[], config: (booth: BoothRow) => Partial<BoothConfig>): Promise<BoothRow[]> {
  const rows = await Promise.all(
    booths.map((b) =>
      updateBooth(b, { config: config(b) }).catch((err) => {
        if (err instanceof GoneError) return null;
        throw err;
      })
    )
  );
  return rows.filter((b) => b !== null);
}

export async function unpairBooth({ id, kind }: BoothRow) {
  await ownerStore(kind).set(`booths/${id}`, { unpairedAt: timeNow(), deviceUid: '' }, { merge: true });
}

export async function deleteBooth({ id, kind }: BoothRow) {
  await ownerStore(kind).remove(`booths/${id}`);
}

const outletsOf = (ownerId: string) => `users/${ownerId}/outlets`;
const eventsOf = (ownerId: string, outletId: string) => `${outletsOf(ownerId)}/${outletId}/events`;
/** Holds the general price. */
const mainOf = (ownerId: string) => `${outletsOf(ownerId)}/${MAIN_OUTLET}`;

/** The price list of every photobox without a price of its own. */
export async function generalPrices(ownerId: string): Promise<Prices> {
  return toPrices(mapIn((await ownerStore().get<Raw>(mainOf(ownerId)))?.prices));
}

/**
 * Saves the general price and copies it to the photoboxes in `followers`, so they sell at it without internet too.
 * A photobox that no longer follows it keeps the prices it has as its own.
 */
export async function saveGeneralPrices(ownerId: string, prices: Prices, booths: BoothRow[], followers: string[]): Promise<BoothRow[]> {
  await ownerStore().set(mainOf(ownerId), { prices }, { merge: true });
  return updateBooths(booths, (b) => {
    const now = toConfig(b.fields);
    if (followers.includes(b.id)) return followPrices(prices, now);
    return now.priceFrom === 'general' ? { priceFrom: 'own' } : {};
  });
}

/** Outlet names by id. Only older vouchers still point at an outlet. */
export async function outletNames(ownerId: string): Promise<Map<string, string>> {
  const outlets = await ownerStore().list<Raw>(outletsOf(ownerId));
  return new Map(outlets.map((o) => [o.id, textIn(o.name) || o.id]));
}

/** All templates of the Owner, newest first. Older accounts filed them under several outlets. */
export async function listTemplates(ownerId: string, booths: BoothRow[]): Promise<OutletEvent[]> {
  const store = ownerStore();
  const outlets = await store.list(outletsOf(ownerId));
  const ids = templateOutletIds(outlets.map((o) => o.id), booths);
  const lists = await Promise.all(
    ids.map(async (outletId) => (await store.list<Raw>(eventsOf(ownerId, outletId))).map((e) => toTemplate(e, outletId)))
  );
  return mergeTemplates(lists);
}

export async function saveTemplate(ownerId: string, template: OutletEvent) {
  await ownerStore().set(`${eventsOf(ownerId, template.outletId)}/${template.id}`, stripUndefined({ ...template, updatedAt: timeNow() }));
}

export async function deleteTemplate(ownerId: string, template: OutletEvent) {
  await ownerStore().remove(`${eventsOf(ownerId, template.outletId)}/${template.id}`);
}

/** Follows one photobox. */
export function watchPhotobox({ id, kind }: BoothRow, onData: (booth: BoothRow) => void, onError: (err: unknown) => void) {
  return ownerStore(kind).watch<Raw>(
    `booths/${id}`,
    (raw) => raw && onData({ ...toBooth({ ...raw, id }), kind }),
    () => onError(new Error('denied'))
  );
}

/** Asks a photobox to check itself, to fix itself or to start again. It answers in `checkup`. */
export async function askHelp({ id, kind }: BoothRow, wants: Wants): Promise<HelpRequest> {
  const help: HelpRequest = { id: crypto.randomUUID(), wants, at: timeNow() };
  await ownerStore(kind).set(`booths/${id}`, { help }, { merge: true });
  return help;
}

/** Calls back once a device has paired with the booth. */
export function onPaired({ id, kind, pairedAt }: BoothRow, done: () => void) {
  return ownerStore(kind).watch<BoothDoc>(`booths/${id}`, (b) => {
    if (b?.pairedAt && b.pairedAt !== pairedAt) done();
  });
}

/** Keeps the prices of a renamed frame category under its new name, and drops those of a deleted one. */
export async function moveCategoryPrice(ownerId: string, from: string, to?: string) {
  // Saving merges maps, so a price is cleared with 0.
  const move = (prices: Record<string, number>) => ({ ...prices, [from]: 0, ...(to ? { [to]: prices[from] } : {}) });
  const general = (await generalPrices(ownerId)).categoryPrices;
  if (general[from]) await ownerStore().set(mainOf(ownerId), { prices: { categoryPrices: move(general) } }, { merge: true });
  for (const booth of await listBooths(ownerId)) {
    const { categoryPrices } = toConfig(booth.fields);
    if (categoryPrices[from]) await updateBooth(booth, { config: { categoryPrices: move(categoryPrices) } });
  }
}
