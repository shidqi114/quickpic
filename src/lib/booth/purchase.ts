/**
 * What one guest gets: a free session, or a paid package of one or more sessions.
 * Pure module: unit tests import it directly.
 */
import type { PaymentDetails, PhotoboothPackage } from '../../types/photobooth.ts';
import { oneSession, paymentTotal, sessionsIn } from './pricing.ts';

/** The printer takes them in one go, and a slip of the finger must not cost a fortune. */
export const MAX_EXTRA_PRINTS = 10;

export interface Purchase {
  /** The session at hand. */
  sessionId: string;
  pkg: PhotoboothPackage;
  /** None in event mode. */
  payment: PaymentDetails | null;
  extraPrints: number;
  /** Price before the voucher. */
  gross: number;
  /** The User who skipped the payment, or typed the price. */
  staffId?: string;
  /** Sessions of the package that are still to come. */
  sessionsLeft: number;
  /** True once a session is finished: the sale is saved, and the extra prints are printed. */
  recorded: boolean;
}

const newSessionId = () => `session_${crypto.randomUUID().replace(/-/g, '')}`;

/** Event mode. Prices per category don't limit the frames here. */
export const freeSession = (c: Parameters<typeof oneSession>[0]): Purchase => ({
  sessionId: newSessionId(),
  pkg: oneSession(c),
  payment: null,
  extraPrints: 0,
  gross: 0,
  sessionsLeft: 0,
  recorded: false,
});

export const paidSession = (pkg: PhotoboothPackage, payment: PaymentDetails, extraPrints: number, extraPrintPrice: number, staffId?: string): Purchase => ({
  sessionId: newSessionId(),
  pkg,
  payment,
  extraPrints,
  gross: paymentTotal(pkg.price, extraPrints, extraPrintPrice),
  staffId,
  sessionsLeft: sessionsIn(pkg) - 1,
  recorded: false,
});

export const newPaymentId = () => `TRX_${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;

/** One session at the price a User typed: cash they took, or a Bypass. */
export const typedSession = (c: Parameters<typeof oneSession>[0], price: number, paid: boolean, staffId?: string): Purchase =>
  paidSession(
    oneSession({ ...c, price }),
    { method: paid ? 'cash' : 'cash_bypass', amount: price, transactionId: `CASH_${newPaymentId()}`, status: paid ? 'settled' : 'bypassed' },
    0,
    0,
    staffId
  );

/** The next session of a package, which is paid already. */
export const nextSession = (p: Purchase): Purchase => ({ ...p, sessionId: newSessionId(), sessionsLeft: p.sessionsLeft - 1 });

/** Prints of the session at hand. Extra prints are bought once, so they come with the first session. */
export const printsNow = (p: Purchase) => p.pkg.physicalPrintsCount + (p.recorded ? 0 : p.extraPrints);
