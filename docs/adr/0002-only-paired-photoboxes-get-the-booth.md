# Only paired photoboxes get the booth's code

Whatever a browser runs, the person in front of it can read, and nothing changes that. So the server doesn't hand the booth to just anyone. At `/booth` a stranger gets the pairing screen, and a paired photobox gets the booth ([`proxy.ts`](../../src/proxy.ts)).

- **A pass.** A photobox signs in as a device of its own. When the server sees that this device is paired, it gives it a signed cookie for 30 days, and the booth asks for a new one every day ([`/api/booth/pass`](../../src/app/api/booth/pass/route.ts)). If the cloud doesn't answer, a computer that was a photobox before goes on for a day: an outage must not close a venue.
- **An address nobody can guess.** The booth is a page of its own, and its address is made from a secret of the server. A check inside the page would come too late: Next.js names the page's files even on the "not found" it shows instead.
- **A copy marks itself.** Whoever has a paired photobox can copy the files. Our server sends a cookie along with the page. Without it the booth seems to work, but writes SAMPLE across every photo of the strip, on paper too ([`genuine.ts`](../../src/lib/booth/genuine.ts)).
- **No source in the installer.** The desktop app loads its screens from the website, and carries its camera and printer service as a finished program only.

The data never depended on any of this. Who may read and write what is decided by `firestore.rules` and the API routes, whichever client asks.

## Consequences

- One import can undo it: if a page that everybody can open uses a part of the booth, everybody gets that part. `__tests__/booth-only.test.ts` follows the imports and names the way out. What the dashboard shares with the booth goes in a file of its own, like `checks.ts` next to `troubleshoot.ts`.
- The pass is signed with `CLOUDINARY_API_SECRET`, which uploads need anyway. Without it, and in the demo, everybody gets the booth.
- `/booth` always answers 200, because the desktop app takes anything else for a website that is down.

## What it doesn't do

- **This repository is public, and all of the source is in it.** As long as it is, the above only stops people who don't look here.
- Anyone can make an account with an email address and pair a browser as a photobox. They then have the booth's code, though without names or comments, and we know the account.
- Whoever can read the code can take the mark out again.
- The dashboard's code can be loaded by everybody. It has no data in it, and not how Troubleshoot finds a problem.

## Making the repository private

That is the Owner of the repository's decision. Installed apps look for updates in the releases here, so the order matters:

1. Make a public repository for the installers alone. Point `publish` in `package.json` at it, and give `build-executables.yml` a token that may publish there.
2. Release one more version from here. It looks for its updates in the new place. Wait until every photobox has it.
3. Change `GITHUB` in `src/lib/site/pages.ts`, and what the website says about the source being public (About, Contact, Privacy and the footer).
4. Make this repository private.
