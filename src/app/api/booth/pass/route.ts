import { NextRequest, NextResponse } from 'next/server';
import { passTime, PASS_COOKIE, readPass, writePass } from '@/lib/server/boothPass';
import { callerOf, claimsOf } from '@/lib/server/caller';
import { boothSecret, keptCookie } from '@/lib/server/boothSecret';

const answer = (status: number) => NextResponse.json({ ok: status === 200 }, { status });

/**
 * Gives a paired photobox the pass that its page needs. 403 is for a device that isn't one.
 * 401 and 503 mean that nobody knows: it couldn't say who it is, or the cloud gave no answer.
 */
export async function POST(req: NextRequest) {
  const secret = boothSecret();
  if (!secret) return answer(200);
  const now = Date.now();
  let paired: boolean | undefined;
  let signedInAt = now;
  try {
    const claims = await claimsOf(req);
    if (!claims) return answer(401);
    signedInAt = claims.signedInAt;
    paired = (await callerOf(req))?.kind === 'device';
  } catch (err) {
    console.warn('[Booth pass] No answer from the cloud:', err);
  }
  const time = passTime(paired, readPass(req.cookies.get(PASS_COOKIE)?.value, secret) > 0, signedInAt, now);
  if (!time) return answer(paired === undefined ? 503 : 403);
  const response = answer(200);
  response.cookies.set(PASS_COOKIE, writePass(now + time, secret), { ...keptCookie(req), httpOnly: true });
  return response;
}

/** A photobox that is no longer paired gives its pass back. */
export function DELETE() {
  const response = answer(200);
  response.cookies.delete(PASS_COOKIE);
  return response;
}
