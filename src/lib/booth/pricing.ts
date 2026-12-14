/**
 * Packages a guest can buy at a booth, built from the booth's synced pricing.
 * Pure module: unit tests import it directly.
 */
import type { BoothConfig } from './settings.ts';
import type { PhotoboothPackage } from '../../types/photobooth.ts';

export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

type Pricing = Pick<BoothConfig, 'price' | 'printCopies' | 'shotCount' | 'bundlePrints' | 'bundlePrice'>;

export function boothPackages(c: Pricing): PhotoboothPackage[] {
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
  if (c.bundlePrints <= 0 || c.bundlePrice <= 0) return [single];
  return [
    single,
    {
      ...single,
      id: 'bundle',
      name: 'Bundle',
      price: c.bundlePrice,
      formattedPrice: rupiah(c.bundlePrice),
      physicalPrintsCount: c.bundlePrints,
    },
  ];
}

export function paymentTotal(packagePrice: number, extraPrints: number, extraPrintPrice: number) {
  return Math.max(0, Math.round(packagePrice + Math.max(0, extraPrints) * extraPrintPrice));
}

/** Event mode never charges; regular mode always shows the payment step. */
export const needsPayment = (mode: BoothConfig['mode']) => mode === 'regular';
