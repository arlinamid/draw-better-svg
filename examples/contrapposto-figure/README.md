# A dancer in contrapposto

<img src="figure.svg" width="640" alt="Left: construction sheet with eight head units, line of action, balance line, tilted shoulder and hip lines, ribcage egg, pelvis box, ball joints, and cross-contour rings. Right: the same pose rendered, a dancer with one arm raised over her head and the other hand on her hip, lit from the upper left.">

The test case for [form-and-light.md](../../plugins/draw-better-svg/skills/draw-better-svg/references/form-and-light.md):
one standing figure, built the way a construction drawing is taught, then shaded
from a single light. The left half is the construction pass and the right half is the
finished drawing, both made from the same joint positions.

| File | What it is |
| --- | --- |
| [`build.mjs`](build.mjs) | The generator (`node build.mjs`); no dependencies |
| [`figure.svg`](figure.svg) | The deliverable: one static SVG, live Hungarian labels, 250 KB |
| [`evidence/value-checks.png`](evidence/value-checks.png) | Colour, greyscale, two-tone, and 64 px thumbnail of the rendered half |

## How it is built

- **Pose before anatomy.** Eight head units (`H = 108`), a line of action from the
  raised hand to the standing foot, and contrapposto: the weight-side hip is
  higher and the weight-side shoulder lower. The plumb line from the neck pit
  lands on the standing foot.
- **Computed joints.** Knees and elbows come from two-bone IK. The relaxed knee
  bends toward the viewer, so its bones are shortened in the picture plane
  (212 + 203 instead of 222 + 210); with full lengths the knee crossed the other leg.
  That knee is nearer, so the free leg is drawn after the standing leg.
- **Every part is a tube.** Two edge polylines, from an axis and a width profile
  (limbs, hands, feet) or from landmark splines (torso and neck in one piece).
- **One light, solved per sample.** For each cross-section the in-plane normal `n`
  and the light `L = (−0.55, −0.62, 0.56)` give the brightest angle
  `α₀ = atan2(n·L, L_z)` and the terminator 90° from it. The light, transition,
  shadow, core, and specular bands are drawn between those angles, blurred, and
  clipped to the tube. Shadows sit on the far side of the body, the arms, and the
  legs without any per-part decision.
- **Clothing is a clip.** The torso is shaded once in skin and once in the top's
  palette; the garment clip uses a scoop neckline and a hem that are cross-contours
  (both bow downward, since they are below eye level), and the ankle hems curve the
  same way.
- **Buried joins.** Arms and hands start inside the part they join with a rounded
  start and no contour, so shoulders and wrists show no flat caps or rings.

## Checks

| Check | Result |
| --- | --- |
| `audit_svg.py` | 0 errors; 2 standard warnings (live text, filters) |
| `path_audit.py --strict` | 0 findings (an intermediate build had 538 near-kinks and 450 tiny segments; see below) |
| Renderers | librsvg and resvg differ from Chromium in 0.17 % and 0.19 % of pixels |
| Greyscale | Light, halftone, core shadow, and cast shadow are separate on the top, legs, and face |
| Two-tone at one threshold | The top shows one coherent shadow shape on the far side. The dark leggings go mostly black and the light skin mostly white: judge each material at its own halftone |
| 64 px thumbnail | The pose and the raised arm read |

## What the build taught the skill

| Defect seen | Cause | Fix now in the reference |
| --- | --- | --- |
| Pale bands across the arms | The shadow polygon was cut into runs where the shadow changed sides, and blur exposed every cut | One continuous band per side that collapses onto its edge where it does not apply |
| Flat caps at the shoulders and a ring at each wrist | Tubes started at the joint | Start the tube inside the parent with a rounded start and no contour there |
| A line across the neck | Separate neck tube under the torso's top edge | Neck and torso as one tube |
| A face with no form | Radial gradient only | A side plane past the temple and cheekbone, eye-socket shading, a shadow under the lower lip |
| 538 near-kinks, 450 tiny segments | Dense samples, 0.1 px rounding, collapsed band ends | Fewer samples, drop points closer than 4 px, 0.01 px controls, capped handles, clean corners where a band doubles back |

## Rebuild and check

```bash
node examples/contrapposto-figure/build.mjs
S=plugins/draw-better-svg/skills/draw-better-svg/scripts
python $S/audit_svg.py examples/contrapposto-figure/figure.svg
python $S/path_audit.py examples/contrapposto-figure/figure.svg --strict
node $S/render_review.mjs examples/contrapposto-figure/figure.svg review/figure 240,480,960
```
