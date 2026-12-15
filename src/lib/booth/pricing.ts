/**
 * Packages a guest can buy at a booth, built from the booth's synced pricing.
 * Pure module: unit tests import it directly.
 */
import type { BoothConfig } from './settings.ts';
import type { PhotoboothPackage } from '../../types/photobooth.ts';

export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

type Pricing = Pick<BoothConfig, 'price' | 'printCopies' | 'shotCount' | 'bundlePrints' | 'bundlePrice'> &
  Partial<Pick<BoothConfig, 'pricingModel' | 'bundle2Price' | 'bundle3Price' | 'categoryPrices'>>;

/** How many sessions a purchase covers. */
export const sessionsIn = (pkg: Pick<PhotoboothPackage, 'sessions'>) => pkg.sessions ?? 1;

export function boothPackages(c: Pricing): PhotoboothPackage[] {
  if (c.pricingModel === 'category') return categoryPackages(c);
  return bundlePackages(c);
}

/** One package per frame category that has a price. */
function categoryPackages(c: Pricing): PhotoboothPackage[] {
  const out = Object.entries(c.categoryPrices ?? {})
    .filter(([, p]) => p > 0)
    .map(([cat, p]): PhotoboothPackage => ({
      id: `cat:${cat}`,
      name: cat,
      description: '',
      price: p,
      formattedPrice: rupiah(p),
      shotsCount: c.shotCount,
      physicalPrintsCount: c.printCopies,
      includesLivePhotoGif: false,
      includesSoftFiles: true,
      category: cat,
    }));
  return out.length ? out : bundlePackages(c);
}

function bundlePackages(c: Pricing): PhotoboothPackage[] {
  const single: PhotoboothPackage = {
    id: 'session',
    name: 'Session',
    description: '',
    price: c.price,
    formattedPrice: rupiah(c.price),
    shotsCount: c.shotCount,
    physicalPrintsCount: c.printCopies,
    includesLivePhotoGif: false,
    includesSoftFiles: true,
  };
  const out = [single];
  for (const [n, price] of [[2, c.bundle2Price ?? 0], [3, c.bundle3Price ?? 0]] as const) {
    if (price > 0) out.push({ ...single, id: `sessions-${n}`, name: `${n} sessions`, price, formattedPrice: rupiah(price), sessions: n });
  }
  // Older booths: a single extra package of N prints.
  if (c.bundlePrints > 0 && c.bundlePrice > 0) {
    out.push({ ...single, id: 'bundle', name: 'Bundle', price: c.bundlePrice, formattedPrice: rupiah(c.bundlePrice), physicalPrintsCount: c.bundlePrints });
  }
  return out;
}

export function paymentTotal(packagePrice: number, extraPrints: number, extraPrintPrice: number) {
  return Math.max(0, Math.round(packagePrice + Math.max(0, extraPrints) * extraPrintPrice));
}

/** Event mode never charges; regular mode always shows the payment step. */
export const needsPayment = (mode: BoothConfig['mode']) => mode === 'regular';
