# Behind the Glass

A monochrome cross between **Hand**, **Frosted Glass**, and **Endless Scroll**. The camera looks outward from inside a frosted screen while a 3D hand on the other side — palm facing you — reaches forward with its pointer finger to push and scroll an endless black-and-white list of names.

Route: [`/experiments/behind-the-glass`](./page.tsx). Registered in [`experiments.ts`](../../data/experiments.ts) under **Glass & Refraction**, status `wip`.

## Pieces

- [`gesture.ts`](./gesture.ts) — pure scroll-to-hand gesture state machine (`idle → approach → touching → reposition → lift`), wrap-safe across Lenis's infinite seam and locked 1:1 in world units to the glass plane's exact projective height (`pixelsToGlassWorldY`), with tests in [`gesture.test.ts`](./gesture.test.ts).
- [`HandRig.tsx`](./HandRig.tsx) — poses `public/models/hand/hand.glb` palm-forward with an extended pointer finger, softly tucked middle/ring/little fingers, distal press yield on glass contact, and per-frame alignment so the fingertip pad meets the glass plane cleanly.
- [`FrostedHandCanvas.tsx`](./FrostedHandCanvas.tsx) — hosts the R3F canvas, `LenisTicker` (driving Lenis on the same frame right before `HandRig` so DOM scroll and 3D fingertip move on one vsync with zero lag), and the `H`-key `lil-gui` panel.
- [`FrostedPass.tsx`](./FrostedPass.tsx) + [`extractStratum.frag`](./extractStratum.frag) / [`blur.frag`](./blur.frag) / [`frostedComposite.frag`](./frostedComposite.frag) — renders the monochrome hand with a hardware depth texture, splits depth behind the pane into five overlapping smoothstep strata, blurs each stratum at its physical scattering radius, and composites front-to-back onto an etched frosted pane with 24fps film grain.
- [`Scene.tsx`](./Scene.tsx) — black-and-white endless Lenis list adapted from [`endless-scroll`](../endless-scroll/EndlessScroll.tsx), feeding scroll and pointer telemetry to the WebGL canvas behind it.
- [`tuning.ts`](./tuning.ts) — camera/glass framing constants plus live look and motion defaults, editable via the hidden `lil-gui` panel (press `H` on the page).
