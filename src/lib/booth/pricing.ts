/**
 * Packages a guest can buy at a booth, built from the booth's synced pricing.
 * Pure module: unit tests import it directly.
 */
import { PRICE_FIELDS, stampFields, toConfig, type BoothConfig } from './settings.ts';
import type { PhotoboothPackage } from '../../types/photobooth.ts';

export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

export type Prices = Pick<BoothConfig, (typeof PRICE_FIELDS)[number]>;

export const pricesIn = (c: Prices) => Object.fromEntries(PRICE_FIELDS.map((k) => [k, c[k]])) as unknown as Prices;

/** The Owner's general price as it was saved, checked like a booth's settings. */
export const toPrices = (saved: Partial<Prices> = {}): Prices => pricesIn(toConfig(stampFields(saved)));

/**
 * What a booth is set to when it follows the general price.
 * Saving merges maps, so a category that only this booth had a price for is cleared with 0.
 */
export const followPrices = (general: Prices, booth?: Prices): Partial<BoothConfig> => ({
  ...general,
  categoryPrices: { ...Object.fromEntries(Object.keys(booth?.categoryPrices ?? {}).map((c) => [c, 0])), ...general.categoryPrices },
  bundlePrice: 0,
  priceFrom: 'general',
});

type Pricing = Pick<BoothConfig, 'price' | 'printCopies' | 'bundlePrints' | 'bundlePrice'> &
  Partial<Pick<BoothConfig, 'pricingModel' | 'bundle2Price' | 'bundle3Price' | 'categoryPrices' | 'printEnabled'>>;

/** How many sessions a purchase covers. */
export const sessionsIn = (pkg: Pick<PhotoboothPackage, 'sessions'>) => pkg.sessions ?? 1;

/** One session at the booth's price. With printing off it comes without prints. */
export const oneSession = (c: Pricing): PhotoboothPackage => ({
  id: 'session',
  name: 'Session',
  price: c.price,
  formattedPrice: rupiah(c.price),
  physicalPrintsCount: c.printEnabled === false ? 0 : c.printCopies,
});

/** `categories` are the frame categories guests can pick from now. A price for any other category is not offered. */
export function boothPackages(c: Pricing, categories?: string[]): PhotoboothPackage[] {
  const one = oneSession(c);
  if (c.pricingModel === 'category') {
    const priced = Object.entries(c.categoryPrices ?? {})
      .filter(([category, price]) => price > 0 && (!categories || categories.includes(category)))
      .map(([category, price]) => ({ ...one, id: `cat:${category}`, name: category, price, formattedPrice: rupiah(price), category }));
    if (priced.length) return priced;
  }
  const out = [one];
  for (const [n, price] of [[2, c.bundle2Price ?? 0], [3, c.bundle3Price ?? 0]] as const) {
    if (price > 0) out.push({ ...one, id: `sessions-${n}`, name: `${n} sessions`, price, formattedPrice: rupiah(price), sessions: n });
  }
  // Older booths: a single extra package of N prints.
  if (c.bundlePrints > 0 && c.bundlePrice > 0 && c.printEnabled !== false) {
    out.push({ ...one, id: 'bundle', name: 'Bundle', price: c.bundlePrice, formattedPrice: rupiah(c.bundlePrice), physicalPrintsCount: c.bundlePrints });
  }
  return out;
}

export function paymentTotal(packagePrice: number, extraPrints: number, extraPrintPrice: number) {
  return Math.max(0, Math.round(packagePrice + Math.max(0, extraPrints) * extraPrintPrice));
}

/** Event mode never charges; regular mode always shows the payment step. */
export const needsPayment = (mode: BoothConfig['mode']) => mode === 'regular';

/** What a guest pays for a session, as the one choice in a photobox's settings. */
export type PriceChoice = 'free' | BoothConfig['priceFrom'];

export const priceChoice = ({ mode, priceFrom }: Pick<BoothConfig, 'mode' | 'priceFrom'>): PriceChoice => (needsPayment(mode) ? priceFrom : 'free');

/** The price on the start screen: 0 is free, `from` where there are dearer ones too. None is shown where a User types it. */
export function startPrice({ mode, priceFrom }: Pick<BoothConfig, 'mode' | 'priceFrom'>, packages: PhotoboothPackage[]): { amount: number; from: boolean } | undefined {
  if (!needsPayment(mode)) return { amount: 0, from: false };
  if (priceFrom === 'staff') return undefined;
  const amount = Math.min(...packages.map((p) => p.price));
  return { amount, from: amount > 0 && packages.some((p) => p.price > amount) };
}
