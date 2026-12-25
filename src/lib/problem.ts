// What went wrong with a read, a save or a sign-in, in terms a person can act on.
// Pure module: unit tests import it directly.

/** The cloud could not be reached. */
export class OfflineError extends Error {
  constructor(message = 'offline') {
    super(message);
    this.name = 'OfflineError';
  }
}

/** What was to be changed has been deleted meanwhile. */
export class GoneError extends Error {}

export type Problem = 'offline' | 'denied' | 'gone' | 'failed';

const codeOf = (err: unknown) => String((err as { code?: unknown } | null | undefined)?.code ?? '');

export function problemOf(err: unknown): Problem {
  const code = codeOf(err);
  if (err instanceof GoneError) return 'gone';
  if (code === 'permission-denied') return 'denied';
  if (err instanceof OfflineError || code === 'unavailable' || code === 'deadline-exceeded') return 'offline';
  return 'failed';
}

/** Gives up on work that takes longer than `ms`. Firestore waits forever while offline. */
export function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new OfflineError('timed out')), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** Thrown at the first sign-in while the email still has to be verified. */
export const VERIFY_EMAIL = 'quickpic/verify-email';

/** The text to show when signing in, signing up or resetting a password fails. */
export function authProblem(err: unknown) {
  switch (codeOf(err)) {
    case VERIFY_EMAIL:
      return 'auth.verify';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
    case 'auth/user-disabled':
      return 'auth.failed';
    case 'auth/email-already-in-use':
      return 'auth.exists';
    case 'auth/weak-password':
      return 'auth.weak';
    case 'auth/too-many-requests':
      return 'auth.tooMany';
    case 'auth/network-request-failed':
      return 'auth.offline';
    default:
      return problemOf(err) === 'offline' ? 'auth.offline' : 'auth.error';
  }
}
