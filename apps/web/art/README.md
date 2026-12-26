# Aircraft part artwork

`gear.html`, `engine.html` and `propeller.html` are original three.js models. `kit.js` holds the paint, metals and lights the engine and propeller share. No manufacturer drawing, photo or stock asset was used. The parts wear one livery: ivory and racing green paint with champagne metal.

To render them again, in an empty folder outside the repository:

1. Copy these files there, then run `npm init -y` and `npm i three@0.170 sharp`.
2. Change the repository path at the top of `render.mjs` and `parts.mjs` if yours differs. They borrow Playwright from this project.
3. Landing gear: run `node render.mjs`, then `node web.mjs <repository>/apps/web/public/gear`.
4. Engine and propeller: run `node parts.mjs`, then use sharp to save `engine.png` at 1400px wide and `propeller.png` at 1800px wide as WebP in `apps/web/public/parts`.

| File | Contents |
|---|---|
| `gear/base.webp` | The landing gear |
| `gear/attach.webp`, `torque.webp`, `brake.webp` | Amber layers for the three parts in the example revision |
| `parts/engine.webp` | Turbofan at the top of the front page |
| `parts/propeller.webp` | Propeller and wing at the end of the front page |

`apps/web/public/screens` holds real captures of this app with its starting records. Retake them after a visible change to those screens.
