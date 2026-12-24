/**
 * Packages a guest can buy at a booth, built from the booth's synced pricing.
 * Pure module: unit tests import it directly.
 */
import type { BoothConfig } from './settings.ts';
import type { PhotoboothPackage } from '../../types/photobooth.ts';

export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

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
