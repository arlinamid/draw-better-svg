# Examples

Finished work made with the skill, with the evidence behind it. Every SVG here
passes `audit_svg.py` and `path_audit.py`; `npm run check` re-audits them. These
files are not part of the installed skill.

## Case studies

| | |
| --- | --- |
| <img src="bicycle-boy/boy-bike.svg" width="320" alt="A boy riding a bicycle"> | **[A boy riding his bicycle](bicycle-boy/)** — an animated character: IK legs and arm, one 16 s clock, character-motion principles, and four review rounds with the user, each shown next to its fix |
| <img src="contrapposto-figure/figure.svg" width="320" alt="A dancer in contrapposto: construction sheet and rendered figure"> | **[A dancer in contrapposto](contrapposto-figure/)** — a shaded human figure: head units, line of action, IK joints, and every shade solved from one 3D light; the construction sheet and the finished drawing come from the same joints |
| <img src="implicit-figure/figure.svg" width="320" alt="The dancer rebuilt from a 3D skeleton: construction and rendered figure"> | **[An implicit figure](implicit-figure/)** — the same dancer from a 3D skeleton dressed in implicit anatomy: joints keep their landmarks when bent, the Loomis head works at any angle, and a joint-and-head study sheet shows both |
| <img src="orbit-logo/logo-animated.svg" width="320" alt="The Orbit logo"> | **[Orbit](orbit-logo/)** — a logo reveal: draw-on without a start artifact, overshoot pop, wipe, pixel-exact end state, and a dark-background fix |

## Gallery

The skill's built-in study set, regenerated with
`node plugins/draw-better-svg/skills/draw-better-svg/scripts/generate_examples.mjs examples/gallery`.

| | | | |
| --- | --- | --- | --- |
| <img src="gallery/01-book-icon.svg" width="120" alt="Book icon"><br>Icon · native primitives | <img src="gallery/02-boolean-mark.svg" width="120" alt="Boolean mark"><br>Mark · Paper.js booleans | <img src="gallery/03-editorial-scene.svg" width="160" alt="Editorial scene"><br>Illustration · SVG.js | <img src="gallery/04-rough-botanical.svg" width="160" alt="Botanical sketch"><br>Sketch · Rough.js |
| <img src="gallery/05-data-chart.svg" width="160" alt="Data chart"><br>Chart · D3 scales | <img src="gallery/06-layout-diagram.svg" width="160" alt="Layout diagram"><br>Diagram · ELK layout | <img src="gallery/07-pressure-ink.svg" width="160" alt="Pressure ink"><br>Ink · Perfect Freehand | <img src="gallery/08-repeat-pattern.svg" width="120" alt="Repeat pattern"><br>Pattern · tiles |

[`svg-types-atlas.svg`](gallery/svg-types-atlas.svg) puts all eight on one sheet.
