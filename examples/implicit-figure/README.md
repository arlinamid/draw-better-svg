# An implicit figure: joints and faces from a 3D skeleton

<img src="figure.svg" width="640" alt="Left: construction sheet with head units, a 3D skeleton (bones, joints, the forward knee marked z +76), the outlines of every anatomical primitive, the Loomis ball, the line of action and the balance line. Right: the rendered dancer in a teal top and plum leggings, one arm raised over her head, the other hand on her hip, lit from the upper left.">

The same dancer as [contrapposto-figure](../contrapposto-figure/), rebuilt to fix what
2D tubes cannot do: joints that keep their landmarks when they bend, and a face that
works at any angle. Method and principles:
[joints-and-faces.md](../../plugins/draw-better-svg/skills/draw-better-svg/references/joints-and-faces.md).

| File | What it is |
| --- | --- |
| [`build.mjs`](build.mjs) | The figure generator (`node build.mjs`, about 12 s); no dependencies |
| [`study.mjs`](study.mjs) | Elbow and knee at 0°, 50°, 100°, 140°; the head at yaw 0°, 35°, 75° |
| [`figure.svg`](figure.svg), [`study.svg`](study.svg) | The generated sheets |
| [`evidence/value-checks.png`](evidence/value-checks.png) | Colour, greyscale, two-tone, 64 px thumbnail |
| [`evidence/study.png`](evidence/study.png) | The joint and head study |

The engine lives in the skill: `scripts/lib/sdfkit.mjs` (primitives, smooth union, ray
march, marching squares, lines, seams, projected feature curves) and
`scripts/lib/anatomy.mjs` (arm, hand, leg, and Loomis head builders).

## How it is built

- **3D skeleton.** Joints with depth; knees and elbows from two-bone IK with a pole. The
  free knee comes forward by 76 px and foreshortens by itself.
- **Anatomy as primitives in bone frames.** Deltoid cap, biceps, triceps, olecranon and
  epicondyles; forearm widest in its upper third, wrist a box; palm box, thumb pad, three
  phalanges per finger; knee box with the patella on its front plane; vastus medialis,
  calf heads at different heights, Achilles tendon, malleoli, a wedge foot.
- **Smooth union.** Soft tissue blends with large radii, bony points with small ones, so
  a bent joint gets a crease inside and a hard corner outside.
- **Loomis head.** Ball with side planes, one jaw mass, wedge nose, shallow sockets,
  cupid's-bow lips; lids, brows, mouth, and nostrils are curves projected onto the
  surface and hidden where the face turns away.
- **Clothing as shells.** The top is the torso inflated by 2 px and blended smoothly,
  cut by a neckline sphere, armholes, and a tilted hem plane; leggings end at a tilted
  ankle plane. Hems and necklines are cross-contours without being drawn as such.
- **One light.** Key from the upper left at about 45°, bounce from the floor on the
  other side, AO, and soft shadows; the same light shades every material.
- **Vector output.** Seven tone levels per material, occlusion lines with light-weighted
  width, seams, and 0.5 px detail passes for the head and hands.

## Checks

| Check | Result |
| --- | --- |
| `audit_svg.py` | 0 errors on both sheets; 2 standard warnings (live text, filters) |
| `path_audit.py --strict` | 0 findings on both sheets |
| Renderers | Figure: librsvg 0.16 %, resvg 0.20 % of pixels differ from Chromium; study: 0.60 %, 0.61 % |
| Greyscale | Light, halftone, core, reflected light, and cast shadow separate on skin, top, and leggings |
| Two-tone | The top shows one coherent shadow shape; dark leggings go mostly black, so judge them on their highlights |
| 64 px thumbnail | The pose, the raised arm, and the hand on the hip read |

## Still open

The hands read as hands but not yet as elegant ones; the free foot is long in this
view; the generated SVG is about 400 KB. Editing means changing the generator, not the paths.

## Rebuild and check

```bash
node examples/implicit-figure/build.mjs
node examples/implicit-figure/study.mjs
S=plugins/draw-better-svg/skills/draw-better-svg/scripts
python $S/path_audit.py examples/implicit-figure/figure.svg --strict
node $S/render_review.mjs examples/implicit-figure/figure.svg review/implicit 240,480,960
```
