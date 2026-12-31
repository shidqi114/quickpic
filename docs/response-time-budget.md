# Response-time budget

The booth is judged in the moment: a guest who taps and waits, or staff fixing a
jam between customers, feel every hundred milliseconds. So each interaction has a
written target, and the numbers live in code — [`src/lib/perf.ts`](../src/lib/perf.ts)
— used three ways from one list: to mark spans in the running app, to warn in
development when one is overshot, and to fail CI (`__tests__/perf.test.ts`) if the
budget drifts out of its tier.

## Why these tiers

The ceilings come from long-standing limits on how people perceive delay
(Nielsen's 0.1 s / 1 s / 10 s thresholds), narrowed to what this app controls:

| Tier | Ceiling | Feels like |
|---|---|---|
| `instant` | 100 ms | a direct physical response; no delay noticed |
| `immediate` | 300 ms | keeps the train of thought |
| `quick` | 1 s | a short, obvious wait; still one action |
| `responsive` | 2.5 s | a noticeable wait that needs a cue (spinner, countdown) |
| `patient` | 15 s | a long wait tolerated once, with clear progress |
| `background` | 120 s | work nobody waits on, behind a usable screen |

A target is the moment the person gets a **useful response**, not the moment all
background work finishes. Uploads, prints and cloud writes run behind a screen the
guest can already use — above all the QR, which shows as soon as the strip is drawn
on the booth, while photos upload behind it (`result.qrShown` ≤ 2.5 s).

## The headline targets

- **`result.qrShown` ≤ 2.5 s** — the strip is composited locally; the guest never waits on the network to see their QR.
- **`tap.feedback` ≤ 100 ms** and **`screen.transition` ≤ 300 ms** — the booth must never feel dead.
- **`capture.shutterLead` = 800 ms** — a measured EOS R100 latency the capture code leaves room for, kept here so code and budget cite one number.
- **`troubleshoot.scan` ≤ 4 s**, **`troubleshoot.fixCommon` ≤ 15 s** — staff fixing a problem between customers get a prompt answer.
- Dashboard `dash.ready` ≤ 2 s, `dash.pageData` ≤ 3 s, `dash.save` ≤ 2 s; website `site.load` ≤ 2.5 s.

See `BUDGET` in `src/lib/perf.ts` for the full list, each with a one-line rationale.

## Measured against the budget

Measured headless (Playwright) against a production build (`next build` + `next start`)
in demo mode, loopback — so these are app/render costs with network latency excluded.
A real venue adds network on top, which is why the budgets leave headroom.

| Page | TTFB | FCP | DOMContentLoaded | Load | Budget | Verdict |
|---|---|---|---|---|---|---|
| Landing (EN) | 13 ms | 112 ms | 108 ms | 137 ms | 2500 ms | PASS |
| Landing (ID) | 12 ms | 76 ms | 40 ms | 96 ms | 2500 ms | PASS |
| Help | 12 ms | 68 ms | 61 ms | 94 ms | 2500 ms | PASS |
| Features | 13 ms | 80 ms | 36 ms | 87 ms | 2500 ms | PASS |
| Download | 9 ms | 60 ms | 55 ms | 85 ms | 2500 ms | PASS |
| Dashboard (sign-in) | 13 ms | — | 56 ms | 166 ms | 2000 ms | PASS |
| Booth (pairing) | 9 ms | — | 87 ms | 144 ms | 2000 ms | PASS |

(FCP is blank where the client shell paints after the measurement window; DOMContentLoaded
is the usable proxy there, and both pages are interactive within ~90 ms.)

The capture, print and troubleshoot spans are marked at runtime with `measure()` /
`startSpan()` from `perf.ts`; they need the camera, printer and cloud, so they are
checked on the booth rather than in this headless run. A missed budget logs a
`[perf]` warning in development naming the span, its time and its rationale.
