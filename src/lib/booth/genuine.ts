/**
 * The booth's code goes only to paired photoboxes (src/proxy.ts). Whoever has one can still copy the files,
 * and nothing makes those unreadable. But our server sends a cookie along with the page. A copy that runs
 * anywhere else has none, and stamps SAMPLE on every strip, on paper too.
 * Whoever finds this can take it out: it stops copying, not rewriting.
 * Pure module: unit tests import it directly.
 */
export const HOME_COOKIE = 'quickpic_home';

/** Whether this page came from our own server. */
export const isFromUs = (cookies: string) => cookies.split('; ').includes(`${HOME_COOKIE}=1`);

/** The stamp across a copy's strips, in the guest's language. */
export const sampleStamp = (language: 'en' | 'id') => (language === 'id' ? 'CONTOH · QuickPic' : 'SAMPLE · QuickPic');
