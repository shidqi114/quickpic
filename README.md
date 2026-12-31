# QuickPic

Photobooth kiosks for events and venues, run by one owner from a dashboard.

- `/` and `/id`: the public website, in English and Indonesian
- `/booth`: the kiosk, shown by the desktop app
- `/dashboard`: photoboxes, frames, vouchers, gallery, income and users
- `/g/[id]`: a guest's photos, opened from the QR code

## Run it

```bash
npm ci
npm run dev
```

Without Firebase settings it runs as a demo and keeps everything in the browser. For the real thing, copy `.env.example` to `.env.local` and fill it in.

## Check it

```bash
npx tsc --noEmit
npm run lint
node --experimental-strip-types --test __tests__/*.ts
npm run test:rules
```

Printing and installing are tried on GitHub, on Windows and on a Mac: **Test Desktop App** under Actions. It publishes nothing. A run keeps its installers for seven days under Artifacts, to try on a real booth before a release.

## Publish it

- Vercel deploys every push to `main`. The desktop app loads its screens from there when it starts, so most changes reach the booths this way.
- Changes in `electron/` or `hardware-daemon/` need a new desktop version: raise `version` in `package.json` and push a tag such as `v0.2.1`.
- After changing `firestore.rules` or `firestore.indexes.json`, run `firebase deploy --only firestore`.

## Change the public website

- The pages are in `src/app/(site)`, their text in `src/components/site`. Addresses, titles and descriptions are in `src/lib/site/pages.ts`. Every page exists in both languages.
- When a page's text changes, raise its `updated` date in `pages.ts`. Search engines and the legal pages show it.
- `public/site/screens` holds pictures of the real app with drawn guests. Take new ones when those screens change.
- To be listed in Google, add the address in [Search Console](https://search.google.com/search-console), put the code it gives you in Vercel as `GOOGLE_SITE_VERIFICATION`, and submit `/sitemap.xml`.
- With a domain of your own, set `NEXT_PUBLIC_APP_URL` in Vercel to it.

`CLAUDE.md` describes how the code is laid out.
