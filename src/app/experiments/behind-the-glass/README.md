# Behind the Glass

A monochrome cross between **Hand**, **Frosted Glass**, and **Endless Scroll**. The camera sits inside an all-black phone screen looking out. The photo feed on the glass reads back to front, mirrored, because you see it from behind. A 3D hand on the other side, palm facing you, reaches forward with its pointer finger to scroll the endless feed.

Route: [`/experiments/behind-the-glass`](./page.tsx). Registered in [`experiments.ts`](../../data/experiments.ts) under **Glass & Refraction**, status `wip`.

## Pieces

- [`Feed.tsx`](./Feed.tsx) + [`FeedIcons.tsx`](./FeedIcons.tsx) + [`posts.ts`](./posts.ts) — the mirrored, all-black feed in the current post layout: time and place in the header with a Follow pill, inline like, comment, repost, and share counts, carousel dots, "Liked by", and a two-line caption with "more". The avatar ring, verified badge, more dots, heart, comment, send, and bookmark are traced from the dark card in Vecteezy's *New Instagram feed interface design update in dark and light* (#65740357), reduced to black and white; the repost icon is drawn to match. Like, save, Follow, and "more" toggle. Photo placeholders are faint washes so the hand stays visible through them.
- [`gesture.ts`](./gesture.ts) — pure scroll-to-hand gesture state machine (`idle → approach → touching → reposition → lift`). It stays wrap-safe across Lenis's infinite seam and locks 1:1 in world units to the glass plane's exact projective height (`pixelsToGlassWorldY`). Tests are in [`gesture.test.ts`](./gesture.test.ts).
- [`HandRig.tsx`](./HandRig.tsx) — poses `public/models/hand/hand.glb` palm-forward with an extended pointer finger, softly tucked middle/ring/little fingers, and distal press yield on glass contact. Per-frame alignment makes the fingertip pad meet the glass plane cleanly.
- [`FrostedHandCanvas.tsx`](./FrostedHandCanvas.tsx) — hosts the R3F canvas, `LenisTicker`, and the `H`-key `lil-gui` panel. `LenisTicker` drives Lenis on the same frame right before `HandRig`, so DOM scroll and the 3D fingertip move on one vsync with zero lag.
- [`FrostedPass.tsx`](./FrostedPass.tsx) + [`extractStratum.frag`](./extractStratum.frag) / [`blur.frag`](./blur.frag) / [`frostedComposite.frag`](./frostedComposite.frag) — renders the monochrome hand with a hardware depth texture and splits depth behind the pane into five overlapping smoothstep strata. Each stratum blurs at its physical scattering radius, then composites front-to-back onto a dark etched pane with 24fps film grain. The pressed fingertip pad lifts toward `contactTone`.
- [`Scene.tsx`](./Scene.tsx) — the endless Lenis feed adapted from [`endless-scroll`](../endless-scroll/EndlessScroll.tsx), feeding scroll and pointer telemetry to the WebGL canvas behind it.
- [`tuning.ts`](./tuning.ts) — camera/glass framing constants plus live look and motion defaults, editable via the hidden `lil-gui` panel (press `H` on the page).
