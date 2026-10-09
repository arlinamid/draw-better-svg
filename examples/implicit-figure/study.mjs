#!/usr/bin/env node
// Elbow, knee, and head studies with the same engine: `node study.mjs`.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, v3, group, render, bands, lines, featureCurve, onSurface, regionPath } from '../../plugins/draw-better-svg/skills/draw-better-svg/scripts/lib/sdfkit.mjs';
config.minGap = 0.0024 * Math.hypot(1200, 1360);
import { arm, leg, head, headFeatures, LOOMIS } from '../../plugins/draw-better-svg/skills/draw-better-svg/scripts/lib/anatomy.mjs';
const { add, mul, norm } = v3;

const KEY = norm([-0.68, -0.6, 0.42]), BOUNCE = norm([0.45, 0.85, -0.1]);
const SKIN = [[-99, '#b4868a'], [-0.12, '#946470'], [0.004, '#c47660'], [0.09, '#d39a7d'], [0.2, '#dcab8c'], [0.34, '#e6bb9c'], [0.5, '#efcaae'], [0.68, '#f6dcc6']];
const LIP = [[-99, '#9c5a63'], [-0.12, '#7d4450'], [0.004, '#b25d62'], [0.13, '#c46f6f'], [0.42, '#d98b85'], [0.72, '#e8a79d']];
const HAIR = [[-99, '#2e1f17'], [-0.12, '#1c120c'], [0.004, '#3c2416'], [0.13, '#4d321f'], [0.42, '#6a4630'], [0.72, '#7b5337']];
const D = (a) => (a * Math.PI) / 180;

let cellN = 0;
function cell(scene, box, opts = {}) {
  const prefix = `c${++cellN}-`;
  const F = render(scene, { ...box, step: opts.step ?? 1, key: KEY, bounce: BOUNCE });
  const body = [
    bands(F, 'skin', SKIN, { blur: opts.blur ?? 'st-soft', specLevel: 0.6, specColor: '#fff3ea', specOpacity: 0.35, prefix }),
    bands(F, 'lip', LIP, { blur: 'st-soft', specLevel: 0.5, specColor: '#ffe6df', specOpacity: 0.5, prefix }),
    bands(F, 'hair', HAIR, { blur: 'st-soft', specLevel: 0.35, specColor: '#b9895f', specOpacity: 0.7, prefix }),
    lines(F, { jump: opts.jump ?? 5, prefix }),
  ];
  return { F, svg: body.join('') };
}
// Outline of each primitive on its own: the construction ghost, from the same geometry.
function ghosts(items, box) {
  return items.filter((it) => it.op !== 'sub' && it.op !== 'int' && !/hand/.test(it.part ?? '')).map((it) => {
    const F = render([group('g', 'x', [{ prim: it.prim }])], { ...box, step: 2, key: KEY, bounce: BOUNCE, ao: false, shadows: false });
    const f = new Float32Array(F.W * F.H); for (let q = 0; q < f.length; q++) f[q] = F.hit[q];
    const d = regionPath(F, f, 0.5, { eps: 0.6 });
    return d ? `<path d="${d}" fill="none" stroke="#2f6fb0" stroke-width="0.8" opacity=".55"/>` : '';
  }).join('');
}
const label = (x, y, t, a = 'middle') => `<text x="${x}" y="${y}" font-size="14" font-family="Georgia, serif" fill="#4a4048" text-anchor="${a}">${t}</text>`;

const parts = [];
// ------------------------------------------------------------------ elbows
const angles = [0, 50, 100, 140];
angles.forEach((ang, n) => {
  const ox = 40 + n * 290, oy = 70;
  const sh = [ox + 90, oy + 30, 0], el = add(sh, [0, 140, 0]);
  const wr = add(el, mul([Math.sin(D(ang)), Math.cos(D(ang)), 0], 125));
  const items = arm({ sh, el, wr, front: [1, 0, 0], lateral: -1, hand: { bend: 12, length: 72 } });
  const scene = [group('arm', 'skin', items)];
  const box = { x0: ox, y0: oy, w: 270, h: 330 };
  const c = cell(scene, box);
  parts.push(`<g id="elbow-${ang}">${c.svg}${ghosts(items, box)}
    <path d="M${sh[0]} ${sh[1]} L${el[0]} ${el[1]} L${wr[0]} ${wr[1]}" stroke="#c0392b" stroke-width="1.5" fill="none" opacity=".7"/>
    ${label(ox + 135, oy + 352, `könyök ${ang}°`)}</g>`);
});
// ------------------------------------------------------------------ knees
angles.forEach((ang, n) => {
  const ox = 40 + n * 290, oy = 450;
  const hip = [ox + 60, oy + 40, 0], knee = add(hip, mul([Math.sin(D(ang * 0.45)), Math.cos(D(ang * 0.45)), 0], 200));
  // the shin folds back (−x) as the knee bends; the thigh lifts forward by 0.6 of the angle
  const dirS = [Math.sin(D(ang * 0.45 - ang)), Math.cos(D(ang * 0.45 - ang)), 0];
  const ankle = add(knee, mul(dirS, 195));
  const toe = add(ankle, mul(norm([Math.cos(D(ang * 0.45 - ang)), -Math.sin(D(ang * 0.45 - ang)), 0]), 60));
  const items = leg({ hip, knee, ankle, front: [1, 0, 0], lateral: -1, toe, scale: 0.85 });
  const scene = [group('leg', 'skin', items)];
  const box = { x0: ox - 20, y0: oy, w: 290, h: 470 };
  const c = cell(scene, box);
  parts.push(`<g id="knee-${ang}">${c.svg}${ghosts(items, box)}
    <path d="M${hip[0]} ${hip[1]} L${knee[0]} ${knee[1]} L${ankle[0]} ${ankle[1]}" stroke="#c0392b" stroke-width="1.5" fill="none" opacity=".7"/>
    ${label(ox + 135, oy + 492, `térd ${ang}°`)}</g>`);
});
// ------------------------------------------------------------------ heads
[[0, 0, 0], [-35, -8, 4], [-75, 6, 0]].forEach(([yaw, pitch, roll], n) => {
  const ox = 60 + n * 390, oy = 990, R = 70;
  const center = [ox + 160, oy + 150, 0];
  const H = head({ center, R, yaw, pitch, roll });
  const scene = [group('head', 'skin', H.items), group('hair', 'hair', H.hair)];
  const box = { x0: ox, y0: oy, w: 330, h: 330 };
  const c = cell(scene, box, { step: 0.5, jump: 4, blur: 'st-face' });
  const fts = headFeatures(H.frame);
  const proj = (pts) => pts.map((p) => onSurface(scene, center, v3.sub(p, center), R * 3)).map((p) => add(p, mul(norm(v3.sub(p, center)), 0.6)));
  const fc = [
    ...fts.lids.map((p) => featureCurve(c.F, proj(p), { width: 2.2, color: '#3b2630', tol: 4 })),
    ...fts.creases.map((p) => featureCurve(c.F, proj(p), { width: 1, color: '#8f5f68', tol: 4 })),
    ...fts.brows.map((p) => featureCurve(c.F, proj(p), { width: 3.4, color: '#4a2f22', tol: 4 })),
    ...fts.mouth.map((p) => featureCurve(c.F, proj(p), { width: 1.8, color: '#6e3640', tol: 4 })),
    ...fts.nostrils.map((p) => featureCurve(c.F, proj(p), { width: 1.6, color: '#7a4a52', tol: 4 })),
  ].join('');
  // Loomis overlay: thirds and the eye line, as head-local curves on the ball
  const ring = (y, z0 = 0) => Array.from({ length: 49 }, (_, i) => { const a = -Math.PI / 2 + (i / 48) * Math.PI; const rr = Math.sqrt(Math.max(0, 1.15 - y * y)); return H.frame.toWorld([Math.sin(a) * rr, y, Math.cos(a) * rr + z0]); });
  const guide = (pts, col) => featureCurve(c.F, pts, { tol: 40, width: 1, color: col, extra: ' opacity=".55" stroke-dasharray="4 3"' });
  const overlay = [guide(ring(-LOOMIS.T), '#c0392b'), guide(ring(0), '#c0392b'), guide(ring(LOOMIS.T), '#c0392b'), guide(ring(LOOMIS.eyeY), '#2f6fb0')].join('');
  parts.push(`<g id="head-${n}">${c.svg}${fc}${overlay}${label(ox + 165, oy + 345, `fej: elfordulás ${-yaw}°`)}</g>`);
});

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1360" width="1200" height="1360">
<title>Ízületek és fej: implicit (SDF) tanulmány</title>
<defs><filter id="st-face" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.1"/></filter><filter id="st-soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2"/></filter></defs>
<rect width="1200" height="1360" fill="#efe8de"/>
${label(40, 40, 'Könyök: felkar + alkar + olecranon, epicondylusok — sima unió (smin), csontpontok kis keverési sugárral', 'start')}
${label(40, 438, 'Térd: patella, condylusok, vastus medialis, vádli (belső fej lejjebb), bokacsontok (belső magasabban)', 'start')}
${label(40, 975, 'Fej: Loomis-gömb oldalsíkkal; harmadolás (piros), szemvonal (kék); a vonások a felületre vetítve', 'start')}
${parts.join('\n')}
</svg>`;
writeFileSync(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'study.svg'), svg);
