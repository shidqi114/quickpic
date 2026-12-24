# QuickPic

Photobooth kiosks for events and venues, run by one owner from a dashboard.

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

## Publish it

- The website is deployed by Vercel on every push to `main`. The desktop app shows the website, so most changes reach the booths this way.
- Changes in `electron/` or `hardware-daemon/` need a new desktop version: raise `version` in `package.json` and push a tag such as `v0.1.13`.
- After changing `firestore.rules` or `firestore.indexes.json`, run `firebase deploy --only firestore`.

`CLAUDE.md` describes how the code is laid out.
