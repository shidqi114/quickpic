# Make a copied client worthless, not unreadable

Anyone can read the JavaScript a browser runs, and the booth is a web app inside an
Electron shell, so its client code will always be readable by someone determined.
Chasing obfuscation that "can't be breached" would be a promise we can't keep. The
decision instead: spend nothing on hiding the client, and everything on making a copy
of it worthless — the value is in the owner's data and their backend, which the server
guards, not in the bundle.

So a stolen bundle gets the thief nothing that works, and visibly so:

- **Nothing real is in the client.** Prices, frames, filters, vouchers, staff PINs and
  sessions live behind Firebase Auth and `firestore.rules`. A booth reaches them only
  after it pairs with a code issued from the owner's dashboard. A copied client has no
  pairing and no credentials, so it reads and writes nothing of the owner's.
- **A copy runs the decoy.** A client with neither the genuine desktop shell nor a wired
  backend is, by [`genuine.ts`](../../src/lib/booth/genuine.ts), a `decoy`: it runs in
  demo mode and every strip it draws is stamped `SAMPLE` by the compositor. It looks like
  the app, but it can't produce a clean print or touch real data. Real deployments are
  never the decoy — the desktop kiosk carries the genuine shell, and a browser kiosk
  (tablet) carries the owner's backend.
- **The build gives nothing away.** Production ships no browser source maps and sends no
  `X-Powered-By` header, so a copy is minified with nothing mapping it back to source.
- **The desktop binary resists tampering.** Electron fuses turn off `runAsNode`, the
  `NODE_OPTIONS` variable and the `--inspect` arguments, and set `onlyLoadAppFromAsar`,
  so the packaged app can't be relaunched as a Node shell or made to load swapped-in
  code. On a locked kiosk, developer tools are off, so no console can be opened.
- **The daemon only answers its own app.** The hardware daemon on port 8000 takes a
  request only with the booth's token or from the booth's own origin, so a page on
  another origin can't drive the camera or printer.

## Consequences

- We do not claim the client can't be read or copied, because it can. We claim a copy is
  worthless: no data, no clean prints, a `SAMPLE` stamp, and a binary that won't run as a
  tampering tool.
- The decoy rides on signals the app already has (backend configured, genuine shell), so
  it adds no detection that could wrongly brand a real booth — and the choice is pure and
  unit-tested in `__tests__/genuine.test.ts`.
- Demo mode is deliberately a decoy: a build with no backend is a sample, never a sellable
  product. Anyone standing up a real browser kiosk must wire the owner's Firebase config,
  which they would do anyway.
- CSP keeps `'unsafe-eval'` out of production (it is allowed only in development), so a copy
  can't lean on `eval` either.
