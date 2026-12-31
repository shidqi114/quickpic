# How fast QuickPic has to answer

Every target is the time from what a person does until they see the answer. The targets are in [`perf.ts`](../src/lib/perf.ts), each with its reason. They follow from who is waiting:

- A tap has to show within 0.1 s, or people tap again.
- A guest who has just posed looks for the photo, and one who is done wants the QR code. Neither should wait for the printer or the internet, so the booth shows both from what it already has and does the rest behind the screen.
- Staff who fix something have guests in line. A check may take a moment, a fix half a minute at most.
- A page may take as long as people wait without wondering: 2.5 s to open one, 1 s to go from one to the next.

## Targets and results

"Before" is `main` at version 0.2.1. A dash means that it wasn't there, or wasn't timed.

| | Target | Before | Now |
|---|---|---|---|
| **A guest at the booth** | | | |
| `tap`: slowest tap of a session | 0.1 s | 0.06 s | 0.06 s |
| `screen`: from one screen to the next | 0.3 s | 0.03 s | 0.04 s |
| `start`: start screen, app open already | 2 s | 0.24 s | 0.26 s |
| `start`: app closed and opened again | 2 s | – | 0.6 s |
| `photo`: shutter to photo, Canon | 0.5 s | **1.0 s** | 0.03 s |
| `photo`: shutter to photo, webcam | 0.5 s | 0.07 s | 0.05 s |
| `qr`: last question to QR code | 1.5 s | **6.5 s** | 0.2 s |
| `print`: last question to print job | 2 s | 0.3 s | 0.4 s |
| `printAnswer`: printer stopped, jammed or unplugged | 10 s | – | 2 to 3 s |
| `printAnswer`: paper ran out | 10 s | – | 8.6 s |
| `online`: last question to strip on the phone | 10 s | – | 2.9 s |
| `online`: last question to all files online | 10 s | – | 8.1 s |
| **Staff at the booth** | | | |
| `pin`: last digit to menu | 0.4 s | – | 0.04 s |
| `check`: Troubleshoot's answers | 3 s | – | 0.1 to 0.6 s |
| `check`: a Canon that hangs | 3 s | – | **7.1 s** |
| `fix`: a stopped printer | 20 s | – | 2.6 s |
| `fix`: camera and printer service that hangs | 20 s | – | 11.3 s |
| **The dashboard** | | | |
| `page`: opening the Gallery | 2.5 s | **3.0 s** | 1.6 s |
| `page`: opening any other page | 2.5 s | 1.0 s | 1.0 s |
| `turn`: going to the Gallery | 1 s | **2.7 s** | 0.4 s |
| `turn`: going to any other page | 1 s | 0.5 s | 0.4 s |
| `save`: Save to its tick | 1 s | – | 0.2 s |
| `remote`: a booth checks itself and answers | 15 s | – | 0.8 s |
| **Phones** | | | |
| `gallery`: a guest's strip | 2.5 s | 2.2 s | 1.0 s |
| `gallery`: an event's page | 2.5 s | – | 2.1 s |
| `site`: any page of the website | 2.5 s | – | 0.6 s |

One target is missed. A Canon that hangs is known only after 7 seconds, because a healthy one can need several to wake up. Troubleshoot shows everything else after half a second and says that it is still looking at the camera.

On a computer four times slower the QR code comes after 1.0 s instead of 7.1 s, and the slowest tap takes 0.10 s instead of 0.14 s. On a phone with a poor connection (1.6 Mbit/s) the strip shows after 3.4 s instead of 8.5 s.

## What made the difference

- **QR code.** The booth used to wait for the printer before it showed the QR code. Now both start together.
- **Canon.** The guest sees the last picture of the live view at once. The camera's own photo takes its place when it arrives, and it is the one on the strip.
- **Gallery.** It read every session of the last weeks at each visit: 6,000 records with 200 guests a day, an eighth of what Firestore's free plan allows for a day. It now reads the newest 60 and lets the cloud count the rest, about 100 reads in all. This needs the indexes in `firestore.indexes.json`. Without them it reads everything as before.
- **Guest's page.** The server puts the strip into the page. The other photos wait until the strip is there.

## How it was measured

On 31 December 2026 in Chromium, with production builds of both versions. The booth ran with the real camera and printer service, a simulated printer and a simulated Canon that needs about a second for a photo. Firestore's emulator held 30 days of 200 guests, and a local server stood in for Cloudinary. The dashboard had a venue's Wi-Fi (10 Mbit/s, 30 ms), phones had mobile data (9 Mbit/s, 60 ms) and a processor four times slower.

So the numbers leave out the distance to the real servers and what a real Canon and printer add. Print times end when the job is sent: the paper takes another 8 to 15 seconds.

## A booth watches itself

The booth times its own taps, photos and QR codes ([`useSpeed.ts`](../src/lib/booth/useSpeed.ts)). When more than one in four take over twice their target, Troubleshoot says which part is slow. That is how you find out about a real booth. For a page, open Chrome's developer tools, set the network and the processor as above, and reload.
