import type { NextRequest } from 'next/server';

/**
 * What a booth's pass is signed with, or undefined when the booth is open to everybody: in the demo there
 * is nobody to ask who is paired. It is the secret that uploads need, so a new one has nothing to set up.
 */
export const boothSecret = () => (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.CLOUDINARY_API_SECRET) || undefined;

/** Kept for as long as browsers allow. How long a pass counts is written in it. */
export const keptCookie = (req: NextRequest) => ({
  path: '/',
  maxAge: 400 * 86_400,
  sameSite: 'lax' as const,
  secure: (req.headers.get('x-forwarded-proto') ?? req.nextUrl.protocol).startsWith('https'),
});
