import { categoryName } from '@/lib/booth/frames';
import { boothPackages, needsPayment, rupiah, type Prices } from '@/lib/booth/pricing';
import { MAX_PRICE, type BoothConfig } from '@/lib/booth/settings';
import { useDashT } from '@/lib/dashStrings';
import { NumberField, SegmentField } from './fields';

/** A price list to fill in: the general one, or a photobox's own. */
export function PriceFields({ value, categories, reprintsOnly = false, children, onChange }: {
  value: Prices;
  /** The frame categories that can have a price. */
  categories: string[];
  /** A free event photobox still sells reprints. */
  reprintsOnly?: boolean;
  /** Fields of this photobox only. */
  children?: React.ReactNode;
  onChange: (change: Partial<Prices>) => void;
}) {
  const { t, lang } = useDashT();
  const price = (label: string, amount: number, set: (n: number) => Partial<Prices>) => (
    <NumberField key={label} label={`${label} (Rp)`} value={amount} min={0} max={MAX_PRICE} onChange={(n) => onChange(set(n))} />
  );
  return (
    <>
      {!reprintsOnly && (
        <>
          <SegmentField
            label={t('price.by')}
            value={value.pricingModel}
            options={[
              ['bundle', t('booth.modelBundle')],
              ['category', t('booth.modelCategory')],
            ]}
            onChange={(pricingModel) => onChange({ pricingModel })}
          />
          {value.pricingModel === 'category' ? (
            categories.map((c) => price(categoryName(c, lang), value.categoryPrices[c] ?? 0, (n) => ({ categoryPrices: { ...value.categoryPrices, [c]: n } })))
          ) : (
            <>
              {price(t('photobox.colPrice'), value.price, (n) => ({ price: n }))}
              {price(t('booth.sessions', { n: 2 }), value.bundle2Price, (n) => ({ bundle2Price: n }))}
              {price(t('booth.sessions', { n: 3 }), value.bundle3Price, (n) => ({ bundle3Price: n }))}
              {children}
            </>
          )}
        </>
      )}
      {price(t('booth.extraPrint'), value.extraPrintPrice, (n) => ({ extraPrintPrice: n }))}
      <p className="col-span-full text-[14px] text-muted">{t('booth.zeroOff')}</p>
    </>
  );
}

/** What a photobox charges, in words. */
export function usePriceText() {
  const { t, lang } = useDashT();
  return {
    /** A few words for a list of photoboxes. */
    short: (c: BoothConfig) =>
      !needsPayment(c.mode) ? t('photobox.event') : c.priceFrom === 'staff' ? t('price.staff') : c.pricingModel === 'category' ? t('booth.modelCategory') : rupiah(c.price),
    /** Everything it sells, on one line. */
    list: (c: BoothConfig) => {
      const sold = needsPayment(c.mode)
        ? boothPackages(c).map((p) => {
            const name = p.category ? categoryName(p.category, lang) : p.sessions ? t('booth.sessions', { n: p.sessions }) : p.id === 'bundle' ? t('booth.prints', { n: p.physicalPrintsCount }) : '';
            return `${name} ${p.formattedPrice}`.trim();
          })
        : [];
      return [...sold, ...(c.extraPrintPrice ? [`${t('booth.extraPrint')} ${rupiah(c.extraPrintPrice)}`] : [])].join(' · ');
    },
  };
}
