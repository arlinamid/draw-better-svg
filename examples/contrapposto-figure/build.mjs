#!/usr/bin/env node
// A dancer in contrapposto: construction sheet (left) and rendered figure (right).
// Every shade is derived from one 3D light vector; every body part is a "tube"
// (two edge polylines) shaded with the cylinder model from form-and-light.md.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const f = (v) => Math.round(v * 10) / 10;
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const len = (a) => Math.hypot(a[0], a[1]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const P = (p) => `${f(p[0])} ${f(p[1])}`;

// ------------------------------------------------------------------ light
// Upper left and in front of the figure. x right, y down, z toward the viewer.
const L3 = (() => { const v = [-0.55, -0.62, 0.56]; const m = Math.hypot(...v); return v.map((c) => c / m); })();

// ------------------------------------------------------------------ curves
// Catmull-Rom through points → cubic Bézier path (open).
// Near-duplicate points (collapsed bands, short tubes) make tiny segments and rounding
// kinks, so drop points closer than `minGap` and write controls at 0.01 precision.
const P2 = (p) => `${Math.round(p[0] * 100) / 100} ${Math.round(p[1] * 100) / 100}`;
function smooth(raw, closed = false, minGap = 4) {
  const pts = raw.filter((p, i) => i === 0 || len(sub(p, raw[i - 1])) >= minGap);
  if (closed && pts.length > 2 && len(sub(pts[0], pts[pts.length - 1])) < minGap) pts.pop();
  const n = pts.length;
  if (n < 3) return '';
  const at = (i) => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${P2(pts[0])}`;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    // Catmull-Rom handles, shortened where neighbours are unevenly spaced (no overshoot)
    const chord = len(sub(p2, p1));
    const cap = (v) => { const l = len(v); return l > chord * 0.4 ? mul(v, (chord * 0.4) / l) : v; };
    // where the curve doubles back (a band's end), make a clean corner instead of a
    // near-zero handle whose rounded direction would read as a kink
    const sharp1 = len(sub(p2, p0)) < chord * 0.25, sharp2 = len(sub(p3, p1)) < chord * 0.25;
    const c1 = sharp1 ? lerp(p1, p2, 1 / 3) : add(p1, cap(mul(sub(p2, p0), 1 / 6)));
    const c2 = sharp2 ? lerp(p2, p1, 1 / 3) : sub(p2, cap(mul(sub(p3, p1), 1 / 6)));
    d += ` C${P2(c1)} ${P2(c2)} ${P2(p2)}`;
  }
  return closed ? d + ' Z' : d;
}
// Sample a Catmull-Rom spline through control points into ~n evenly spaced points.
function spline(ctrl, n = 40) {
  const dense = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < 20; k++) {
      const t = k / 20, t2 = t * t, t3 = t2 * t;
      dense.push([0, 1].map((j) => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  dense.push(ctrl[ctrl.length - 1]);
  const acc = [0];
  for (let i = 1; i < dense.length; i++) acc.push(acc[i - 1] + len(sub(dense[i], dense[i - 1])));
  const total = acc[acc.length - 1], out = [];
  for (let k = 0, j = 0; k <= n; k++) {
    const s = (total * k) / n;
    while (j < acc.length - 2 && acc[j + 1] < s) j++;
    const t = (s - acc[j]) / ((acc[j + 1] - acc[j]) || 1);
    out.push(lerp(dense[j], dense[j + 1], t));
  }
  return out;
}
// Piecewise-linear profile, eased: [[t, w], ...] → w(t).
const prof = (pts) => (t) => {
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, w0] = pts[i], [t1, w1] = pts[i + 1];
    if (t <= t1) { const u = (t - t0) / (t1 - t0); const e = u * u * (3 - 2 * u); return w0 + (w1 - w0) * e; }
  }
  return pts[pts.length - 1][1];
};

// Two-bone IK: joint between a and c with bone lengths l1, l2; side ±1 picks the bend.
function ik(a, c, l1, l2, side) {
  const d = Math.min(len(sub(c, a)), l1 + l2 - 0.01);
  const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
  const k = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
  return add(a, [Math.cos(ang + side * k) * l1, Math.sin(ang + side * k) * l1]);
}

// ------------------------------------------------------------------ tubes
// Axis (control points) + side widths → edges A (+n) and B (−n).
function limb(ctrl, wA, wB, n = 22) {
  const ax = spline(ctrl, n);
  const A = [], B = [];
  for (let i = 0; i <= n; i++) {
    const tan = norm(sub(ax[Math.min(n, i + 1)], ax[Math.max(0, i - 1)]));
    const nn = [-tan[1], tan[0]];
    const t = i / n;
    A.push(add(ax[i], mul(nn, wA(t)))); B.push(add(ax[i], mul(nn, -wB(t))));
  }
  return { A, B, ax };
}
// Edges given directly (torso): sample both splines to the same count.
function edges(ctrlA, ctrlB, n = 48) {
  const A = spline(ctrlA, n), B = spline(ctrlB, n);
  return { A, B, ax: A.map((a, i) => lerp(a, B[i], 0.5)) };
}
// Point across the tube at angle α (−90° = edge B, +90° = edge A).
function across(tube, i, alpha) {
  const c = lerp(tube.A[i], tube.B[i], 0.5);
  const s = Math.sin(alpha);
  return s >= 0 ? lerp(c, tube.A[i], s) : lerp(c, tube.B[i], -s);
}
// Shading frame per sample: α0 = brightest angle, terminator side and angle.
function frame(tube, i) {
  const v = sub(tube.A[i], tube.B[i]);
  const n = norm(v);                       // in-plane normal toward edge A
  const a = n[0] * L3[0] + n[1] * L3[1];
  const b = L3[2];
  const a0 = Math.atan2(a, b);
  const side = a0 >= 0 ? -1 : 1;           // shadow on B when the light leans to A
  const term = a0 >= 0 ? a0 - Math.PI / 2 : a0 + Math.PI / 2;
  return { a0, term, side };
}
const clampA = (x) => Math.max(-Math.PI / 2, Math.min(Math.PI / 2, x));
// A band between two angle functions. With sideSel (±1) the band exists only where the
// shadow lies on that side and collapses onto that edge elsewhere, so one continuous
// polygon per side replaces runs that would be cut (and blurred) where the side flips.
function band(tube, from, to, sideSel = 0) {
  const p = [], q = [];
  for (let i = 0; i < tube.A.length; i++) {
    const fr = frame(tube, i);
    const on = !sideSel || fr.side === sideSel;
    const e = sideSel * Math.PI / 2;
    p.push(across(tube, i, on ? clampA(from(fr)) : e));
    q.push(across(tube, i, on ? clampA(to(fr)) : e));
  }
  return smooth([...p, ...q.reverse()], true);
}
const outline = (t) => smooth([...t.A, ...t.B.slice().reverse()], true);

let uid = 0;
// Render a shaded tube. pal: {light, half, turn, core, shadow, spec?}
function shade(tube, pal, opt = {}) {
  const id = `fg-clip-${++uid}`;
  const w = len(sub(tube.A[Math.floor(tube.A.length / 2)], tube.B[Math.floor(tube.B.length / 2)]));
  const blur = opt.blur ?? (w > 60 ? 'fg-blur-l' : w > 30 ? 'fg-blur-m' : 'fg-blur-s');
  const D = Math.PI / 180;
  const parts = [
    `<path d="${band(tube, (r) => r.a0 - 55 * D, (r) => r.a0 + 55 * D)}" fill="${pal.light}" filter="url(#${blur})"/>`,
    // saturated transition on the lit side of the terminator
  ];
  for (const sd of [-1, 1]) parts.push(
    `<path d="${band(tube, (r) => r.term, (r) => r.term - r.side * 22 * D, sd)}" fill="${pal.turn}" filter="url(#${blur})" opacity=".85"/>`,
    // shadow shape: terminator → shadow edge
    `<path d="${band(tube, (r) => r.term, (r) => r.side * 90 * D, sd)}" fill="${pal.shadow}" filter="url(#fg-blur-s)"/>`,
    // core shadow just past the terminator; the edge keeps the lighter reflected value
    `<path d="${band(tube, (r) => r.term + r.side * 4 * D, (r) => r.term + r.side * 34 * D, sd)}" fill="${pal.core}" filter="url(#${blur})"/>`);
  if (pal.spec) parts.push(`<path d="${band(tube, (r) => r.a0 - 9 * D, (r) => r.a0 + 9 * D)}" fill="${pal.spec}" opacity="${opt.specOpacity ?? 0.7}" filter="url(#fg-blur-s)"/>`);
  const o = outline(tube);
  return `<g${opt.id ? ` id="${opt.id}"` : ''}><clipPath id="${id}"><path d="${o}"/></clipPath>
    <path d="${o}" fill="${pal.half}"/>
    <g clip-path="url(#${id})">${parts.filter((x) => !x.includes('d=""')).join('')}${opt.extra ?? ''}</g>
    ${opt.edge === false ? '' : contour(tube, pal.core)}</g>`;
}
// Line weight: a tapered dark band hugs the shadow-side edge (it thins out where the
// shadow side turns away and vanishes where the light grazes), plus a hairline outline.
function contour(full, color) {
  // a buried start (deltoid, wrist) gets no line: it lies inside the part it joins
  const k = full.skip ?? 0;
  const tube = { A: full.A.slice(k), B: full.B.slice(k) };
  const D = Math.PI / 180, out = [];
  for (const sd of [-1, 1]) { const d = band(tube, (r) => r.side * 90 * D, (r) => r.side * 80 * D, sd); if (d) out.push(`<path d="${d}" fill="${color}"/>`); }
  return `<g opacity=".75">${out.join('')}<path d="${k ? smooth([...tube.A, ...tube.B.slice().reverse()]) : outline(tube)}" fill="none" stroke="${color}" stroke-width="0.7"/></g>`;
}

// ------------------------------------------------------------------ palettes (warm light, cool shadow)
const SKIN = { light: '#f4d3b8', half: '#dba685', turn: '#c9745d', core: '#94636a', shadow: '#ad7f82', spec: '#fbe7d6' };
const TOP = { light: '#4f9c9b', half: '#2c7375', turn: '#1d6170', core: '#102c3a', shadow: '#1d4354', spec: '#8fcac4' };
const LEG = { light: '#76627f', half: '#4b3d56', turn: '#3e2e4f', core: '#18121e', shadow: '#2b2234', spec: '#b3a2bb' };
const SHOE = { light: '#eec1b4', half: '#cf9183', turn: '#b96e66', core: '#6a4251', shadow: '#87596a', spec: '#fae1d8' };
const HAIR = { light: '#7b5337', half: '#4d321f', turn: '#3c2416', core: '#1c120c', shadow: '#2d1f17', spec: '#b9895f' };
const PAPER = '#efe8de';

// ------------------------------------------------------------------ pose (H = head height)
const H = 108, TOP_Y = 50;
const y = (u) => TOP_Y + u * H;
const neckPit = [238, 202];
const shL = [154, 214], shR = [322, 228];              // shoulder joints: weight side (R) lower
const hipL = [202, 478], hipR = [284, 466];            // hip joints: weight side (R) higher
const ankleR = [262, 896], ankleL = [170, 884];        // R = weight leg, under the neck pit
const THIGH = 222, SHIN = 210;
const kneeR = ik(hipR, ankleR, THIGH, SHIN, 1);
const kneeL = ik(hipL, ankleL, 212, 203, -1);           // forward-bent knee: foreshortened bones, slight inward fall
const UPPER = 142, FORE = 128;
const wristL = [206, 14];                              // raised arm, hand over the head
const elbowL = ik(shL, wristL, UPPER, FORE, -1);
const wristR = [322, 438];                             // hand on hip
const elbowR = ik(shR, wristR, UPPER, FORE, -1);
const headC = [230, 106], headTilt = -9;

// ------------------------------------------------------------------ parts
// Legs go down (+y), so edge A is the viewer's left: outer for legL, inner for legR.
const legR = limb([[280, 398], hipR, lerp(hipR, kneeR, 0.55), kneeR, lerp(kneeR, ankleR, 0.45), ankleR, add(ankleR, [0, 14])],
  prof([[0, 38], [0.15, 36], [0.3, 30], [0.5, 21], [0.6, 24], [0.75, 22], [0.92, 13], [1, 14]]),
  prof([[0, 26], [0.08, 44], [0.15, 48], [0.3, 40], [0.5, 25], [0.6, 29], [0.73, 27], [0.92, 15], [1, 16]]));
const legL = limb([[204, 402], hipL, lerp(hipL, kneeL, 0.55), kneeL, lerp(kneeL, ankleL, 0.45), ankleL, add(ankleL, [-2, 14])],
  prof([[0, 16], [0.08, 38], [0.15, 44], [0.3, 38], [0.5, 24], [0.6, 28], [0.73, 26], [0.92, 15], [1, 16]]),
  prof([[0, 40], [0.15, 36], [0.3, 30], [0.5, 21], [0.6, 24], [0.75, 22], [0.92, 13], [1, 14]]));

const torso = edges(
  // A edge: viewer's left (free side, stretched): neck, trapezius, one long side curve
  [[218, 146], [219, 176], [214, 194], [180, 206], [166, 236], [168, 272], [174, 312], [184, 352], [190, 384], [182, 414], [168, 446], [161, 470], [158, 494]],
  // B edge: viewer's right (weight side, compressed): waist pinched, hip pushed out
  [[250, 146], [255, 178], [265, 197], [300, 212], [314, 240], [308, 278], [304, 316], [296, 350], [300, 374], [318, 400], [330, 432], [334, 462], [336, 488]], 26);
// Crease where the weight side compresses
const crease = `M284 360 C292 364 298 370 300 380`;
// Bust as a cross-contour: under-bust shadow arcs and a lit upper plane on the light side.
const bust = `<path d="M192 304 C202 324 226 326 236 314" fill="none" stroke="#0f2c38" stroke-width="6" opacity=".18" filter="url(#fg-blur-m)"/>
  <path d="M246 314 C258 326 280 322 290 304" fill="none" stroke="#0f2c38" stroke-width="7" opacity=".26" filter="url(#fg-blur-m)"/>
  <ellipse cx="208" cy="282" rx="24" ry="20" fill="#6fb3ae" opacity=".35" filter="url(#fg-blur-l)"/>
  <path d="M240 300 C244 330 246 360 248 400" fill="none" stroke="#0f2c38" stroke-width="3" opacity=".18" filter="url(#fg-blur-m)"/>`;

const neck = limb(  // construction only: the rendered neck is the top of the torso tube
  [[236, 150], [238, 176], [240, 206]], prof([[0, 19], [1, 24]]), prof([[0, 19], [1, 25]]), 14);

const armL = Object.assign(limb([add(shL, [22, 14]), shL, lerp(shL, elbowL, 0.5), elbowL, lerp(elbowL, wristL, 0.5), wristL],
  prof([[0, 0], [0.03, 15], [0.08, 24], [0.2, 23], [0.48, 14], [0.55, 14], [0.75, 13], [1, 10]]),
  prof([[0, 0], [0.03, 15], [0.08, 25], [0.25, 21], [0.48, 13], [0.58, 16], [0.8, 12], [1, 10]])), { skip: 6 });
const handL = Object.assign(limb([lerp(elbowL, wristL, 0.88), wristL, [232, 4], [256, 10], [270, 26]], prof([[0, 0], [0.08, 10], [0.2, 10], [0.45, 15], [0.8, 9], [1, 1]]), prof([[0, 0], [0.08, 10], [0.2, 10], [0.45, 13], [0.8, 8], [1, 1]]), 14), { skip: 6 });

const armR = Object.assign(limb([add(shR, [-24, 4]), shR, lerp(shR, elbowR, 0.5), elbowR, lerp(elbowR, wristR, 0.5), wristR],
  prof([[0, 0], [0.03, 15], [0.08, 25], [0.2, 24], [0.48, 14], [0.55, 15], [0.78, 13], [1, 11]]),
  prof([[0, 0], [0.03, 15], [0.08, 24], [0.25, 20], [0.48, 13], [0.6, 16], [0.82, 12], [1, 11]])), { skip: 6 });
const handR = Object.assign(limb([lerp(elbowR, wristR, 0.88), wristR, [316, 462], [306, 488], [296, 506]], prof([[0, 0], [0.08, 11], [0.2, 11], [0.48, 16], [0.82, 11], [1, 2]]), prof([[0, 0], [0.08, 11], [0.2, 11], [0.48, 15], [0.82, 10], [1, 2]]), 14), { skip: 6 });

// Feet in slippers: weight foot faces the viewer (foreshortened), free foot turned out.
const footR = limb([[262, 880], [265, 902], [269, 922], [271, 938]], prof([[0, 14], [0.45, 19], [0.8, 21], [1, 4]]), prof([[0, 14], [0.45, 20], [0.8, 22], [1, 4]]), 14);
const footL = limb([[176, 880], [164, 900], [140, 916], [116, 922]], prof([[0, 14], [0.5, 13], [0.85, 11], [1, 3]]), prof([[0, 16], [0.5, 15], [0.85, 12], [1, 3]]), 14);

// Finger grooves: lines along the hand axis from the knuckles to near the tip.
function fingers(hand, from, to, count = 3) {
  const n = hand.A.length - 1, out = [];
  for (let k = 1; k <= count; k++) {
    const u = k / (count + 1), pts = [];
    for (let i = Math.round(n * from); i <= Math.round(n * to); i++) pts.push(lerp(hand.B[i], hand.A[i], u));
    out.push(`<path d="${smooth(pts)}" fill="none" stroke="${SKIN.core}" stroke-width="1.1" opacity=".55" stroke-linecap="round"/>`);
  }
  const i = Math.round(n * from);
  out.push(`<path d="M${P(lerp(hand.B[i], hand.A[i], 0.12))} Q${P(add(hand.ax[i], [0, 0]))} ${P(lerp(hand.B[i], hand.A[i], 0.88))}" fill="none" stroke="${SKIN.core}" stroke-width="1" opacity=".4"/>`);
  return out.join('');
}

// ------------------------------------------------------------------ head
function head() {
  const [hx, hy] = headC;
  const rx = 41, ry = 54;
  const face = `<ellipse cx="${hx}" cy="${hy}" rx="${rx}" ry="${ry}" fill="url(#fg-head)"/>`;
  // jaw/chin: egg narrower at the bottom
  const egg = `M${hx} ${hy - ry} C${hx + rx * 1.05} ${hy - ry} ${hx + rx * 1.02} ${hy + ry * 0.35} ${hx + rx * 0.55} ${hy + ry * 0.8} C${hx + rx * 0.3} ${hy + ry * 1.02} ${hx - rx * 0.3} ${hy + ry * 1.02} ${hx - rx * 0.55} ${hy + ry * 0.8} C${hx - rx * 1.02} ${hy + ry * 0.35} ${hx - rx * 1.05} ${hy - ry} ${hx} ${hy - ry} Z`;
  const eyeY = hy + 4;
  const eyes = [-1, 1].map((s) => {
    const ex = hx + s * 16;
    return `<path d="M${ex - 10} ${eyeY} Q${ex} ${eyeY + 6} ${ex + 10} ${eyeY - 0.5}" fill="none" stroke="#3b2630" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M${ex - 9} ${eyeY - 2} Q${ex} ${eyeY - 7} ${ex + 9} ${eyeY - 2.5}" fill="none" stroke="#b07f6d" stroke-width="1.1" opacity=".7"/>
      <path d="M${ex - 12} ${eyeY - 13} Q${ex} ${eyeY - 18} ${ex + 12} ${eyeY - 13}" fill="none" stroke="#4a2f22" stroke-width="2.6" stroke-linecap="round"/>`;
  }).join('');
  const nose = `<path d="M${hx + 3} ${hy + 8} Q${hx + 9} ${hy + 22} ${hx + 6} ${hy + 27} Q${hx + 1} ${hy + 30} ${hx - 5} ${hy + 27}" fill="#a26f6c" opacity=".55" filter="url(#fg-blur-s)"/>
    <path d="M${hx - 6} ${hy + 27} Q${hx} ${hy + 30} ${hx + 7} ${hy + 27}" fill="none" stroke="#7a4e52" stroke-width="1.6" stroke-linecap="round"/>`;
  const mouth = `<path d="M${hx - 11} ${hy + 38} Q${hx} ${hy + 41} ${hx + 11} ${hy + 37.5}" fill="none" stroke="#8a4a50" stroke-width="2" stroke-linecap="round"/>
    <path d="M${hx - 8} ${hy + 41} Q${hx} ${hy + 46} ${hx + 8} ${hy + 41}" fill="#c47a74" opacity=".8"/>
    <ellipse cx="${hx - 2}" cy="${hy + 42.5}" rx="3" ry="1" fill="#f3c6b6" opacity=".8"/>`;
  const cheeks = [-1, 1].map((s) => `<ellipse cx="${hx + s * 23}" cy="${hy + 22}" rx="9" ry="6" fill="#e48f7f" opacity=".28" filter="url(#fg-blur-m)"/>`).join('');
  const ears = [-1, 1].map((s) => `<path d="M${hx + s * 38} ${hy - 4} c${s * 7} -3 ${s * 9} 4 ${s * 8} 11 c${-s * 1} 7 ${-s * 4} 11 ${-s * 9} 12" fill="${s < 0 ? SKIN.half : SKIN.shadow}" stroke="${SKIN.core}" stroke-width="1.1"/>
    <path d="M${hx + s * 40} ${hy + 1} c${s * 3} 0 ${s * 4} 5 ${s * 2} 9" fill="none" stroke="${SKIN.core}" stroke-width="1" opacity=".6"/>`).join('');
  // hair mass: hairline across the forehead, pulled back into a bun
  const hairD = `M${hx - rx - 3} ${hy + 4} C${hx - rx - 6} ${hy - 50} ${hx - 20} ${hy - ry - 8} ${hx + 2} ${hy - ry - 7} C${hx + 30} ${hy - ry - 7} ${hx + rx + 6} ${hy - 44} ${hx + rx + 3} ${hy + 4} C${hx + rx - 6} ${hy - 22} ${hx + 26} ${hy - 30} ${hx + 6} ${hy - 31} C${hx - 14} ${hy - 32} ${hx - rx + 4} ${hy - 24} ${hx - rx - 3} ${hy + 4} Z`;
  const bun = `<circle cx="${hx + 2}" cy="${hy - ry - 14}" r="22" fill="url(#fg-bun)"/>
    <path d="M${hx - 16} ${hy - ry - 18} Q${hx + 2} ${hy - ry - 32} ${hx + 20} ${hy - ry - 16}" fill="none" stroke="${HAIR.spec}" stroke-width="2" opacity=".55"/>`;
  const hairShine = `<path d="M${hx - 30} ${hy - 30} Q${hx - 8} ${hy - 52} ${hx + 18} ${hy - 46}" fill="none" stroke="${HAIR.spec}" stroke-width="5" opacity=".45" filter="url(#fg-blur-s)" stroke-linecap="round"/>`;
  return `<g id="head" transform="rotate(${headTilt} ${hx} ${hy + 40})">
    ${ears}${bun}
    <clipPath id="fg-headclip"><path d="${egg}"/></clipPath>
    <path d="${egg}" fill="${SKIN.half}"/>
    <g clip-path="url(#fg-headclip)">${face}
      <!-- planes of the head: the side plane past the temple and cheekbone turns away from the light -->
      <path d="M${hx + 26} ${hy - 40} C${hx + 22} ${hy - 18} ${hx + 18} ${hy + 4} ${hx + 24} ${hy + 18} C${hx + 22} ${hy + 34} ${hx + 14} ${hy + 46} ${hx + 4} ${hy + 54} L${hx + rx + 4} ${hy + 40} L${hx + rx + 4} ${hy - 40} Z" fill="${SKIN.core}" opacity=".55" filter="url(#fg-blur-m)"/>
      <path d="M${hx - 26} ${hy - 6} Q${hx - 16} ${hy - 12} ${hx - 6} ${hy - 6} M${hx + 6} ${hy - 6} Q${hx + 16} ${hy - 12} ${hx + 26} ${hy - 6}" fill="none" stroke="${SKIN.core}" stroke-width="7" opacity=".22" filter="url(#fg-blur-s)"/>
      <ellipse cx="${hx + 1}" cy="${hy + 48}" rx="7" ry="2.6" fill="${SKIN.core}" opacity=".45" filter="url(#fg-blur-s)"/>
      ${cheeks}${nose}${eyes}${mouth}
      <ellipse cx="${hx}" cy="${hy + ry + 4}" rx="${rx * 0.7}" ry="8" fill="${SKIN.core}" opacity=".35" filter="url(#fg-blur-m)"/></g>
    <path d="${egg}" fill="none" stroke="${SKIN.core}" stroke-width="1" opacity=".6"/>
    <path d="${hairD}" fill="url(#fg-hair)"/>${hairShine}
  </g>`;
}

// ------------------------------------------------------------------ clothing masks
const garment = `M110 292 L168 258 L178 206 L198 200 C204 246 272 252 280 204 L304 208 L308 262 L370 292 L372 436 L340 438 C304 478 190 482 152 442 L110 436 Z`;
const hem = `M152 444 C190 482 304 478 340 440`;

// ------------------------------------------------------------------ rendered figure
function rendered() {
  const neckShadow = `<path d="M214 150 C226 176 250 182 268 164 L268 196 C252 204 230 200 214 192 Z" fill="${SKIN.core}" opacity=".5" filter="url(#fg-blur-m)"/>`;
  const torsoSkin = `<g clip-path="url(#fg-skinzone)">${shade(torso, SKIN, { id: 'torso-skin', extra: neckShadow })}</g>`;
  const torsoTop = `<g clip-path="url(#fg-garment)">${shade(torso, TOP, { id: 'top', specOpacity: 0.3, extra: bust + `<path d="${crease}" fill="none" stroke="${TOP.core}" stroke-width="2.5" stroke-linecap="round" filter="url(#fg-blur-s)"/>` })}
      <path d="M198 200 C204 246 272 252 280 204" fill="none" stroke="#0e2630" stroke-width="2"/>
</g>`;
  const hemShadow = `<path d="${hem}" fill="none" stroke="${LEG.core}" stroke-width="5" opacity=".5" filter="url(#fg-blur-s)"/>`;
  const shadowFloor = `<ellipse cx="300" cy="930" rx="150" ry="18" fill="url(#fg-cast)"/>
    <ellipse cx="268" cy="934" rx="30" ry="5" fill="#2a2430" opacity=".5" filter="url(#fg-blur-s)"/>
    <ellipse cx="132" cy="924" rx="30" ry="4" fill="#2a2430" opacity=".45" filter="url(#fg-blur-s)"/>`;
  return `<g id="figure">
    ${shadowFloor}
    ${shade(footR, SHOE, { id: 'foot-weight' })}
    ${shade(footL, SHOE, { id: 'foot-free' })}
    <g clip-path="url(#fg-hems)">
    ${shade(legR, LEG, { id: 'leg-weight' })}
    ${shade(legL, LEG, { id: 'leg-free' })}</g>
    ${torsoSkin}
    ${torsoTop}
    <g clip-path="url(#fg-legclip)">${hemShadow}</g>
    ${head()}
    ${shade(armL, SKIN, { id: 'arm-raised', specOpacity: 0.45 })}
    ${shade(handL, SKIN, { id: 'hand-raised', extra: fingers(handL, 0.55, 0.92) })}
    ${shade(armR, SKIN, { id: 'arm-hip', specOpacity: 0.45 })}
    ${shade(handR, SKIN, { id: 'hand-hip', extra: fingers(handR, 0.52, 0.93) })}
  </g>`;
}

// ------------------------------------------------------------------ construction sheet
function construction() {
  const red = '#c0392b', blue = '#2f6fb0', green = '#2e8b57';
  const units = Array.from({ length: 9 }, (_, k) => `<line x1="30" x2="450" y1="${y(k)}" y2="${y(k)}" stroke="${red}" stroke-width="0.8" stroke-dasharray="4 5" opacity=".55"/>
    ${k ? `<text x="22" y="${y(k) - 6}" font-size="13" fill="${red}" text-anchor="middle">${k}</text>` : ''}`).join('');
  const action = `<path d="M${P(wristL)} C150 40 200 150 236 260 S290 520 ${P(ankleR)}" fill="none" stroke="${green}" stroke-width="3.5" stroke-linecap="round"/>`;
  const plumb = `<line x1="${neckPit[0]}" y1="${neckPit[1]}" x2="${neckPit[0]}" y2="940" stroke="#555" stroke-width="1.2" stroke-dasharray="2 4"/>`;
  const tilt = (a, b, c) => { const d = norm(sub(b, a)); return `<line x1="${f(a[0] - d[0] * 30)}" y1="${f(a[1] - d[1] * 30)}" x2="${f(b[0] + d[0] * 30)}" y2="${f(b[1] + d[1] * 30)}" stroke="${c}" stroke-width="2.5"/>`; };
  const ghost = [legL, legR, torso, neck, armL, armR, handL, handR, footL, footR].map((t) => `<path d="${outline(t)}" fill="#fff" fill-opacity=".55" stroke="#8a8090" stroke-width="1"/>`).join('');
  // cross-contour rings on the limbs: front arcs only
  const rings = [legL, legR, armL, armR, neck].map((t) => {
    const n = t.A.length - 1, out = [];
    for (let i = 2, k = 0; i < n; i += 3, k++) {
      const a = t.A[i], b = t.B[i], c = lerp(a, b, 0.5), r = len(sub(a, b)) / 2, ry = r * 0.28;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      out.push(`<path d="M${P(a)} A${f(r)} ${f(ry)} ${f(ang)} 0 0 ${P(b)}" fill="none" stroke="${k % 2 ? blue : red}" stroke-width="1.1" opacity=".8"/>`);
    }
    return out.join('');
  }).join('');
  const joints = [shL, shR, elbowL, elbowR, wristL, wristR, hipL, hipR, kneeL, kneeR, ankleL, ankleR].map((p) => `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="8" fill="none" stroke="${blue}" stroke-width="2"/>`).join('');
  const headEgg = `<g transform="rotate(${headTilt} ${headC[0]} ${headC[1] + 40})">
    <ellipse cx="${headC[0]}" cy="${headC[1]}" rx="41" ry="54" fill="none" stroke="${blue}" stroke-width="2"/>
    <path d="M${headC[0]} ${headC[1] - 54} Q${headC[0] + 8} ${headC[1]} ${headC[0]} ${headC[1] + 54}" fill="none" stroke="${red}" stroke-width="1.5"/>
    <path d="M${headC[0] - 41} ${headC[1] + 2} Q${headC[0]} ${headC[1] + 12} ${headC[0] + 41} ${headC[1] + 2}" fill="none" stroke="${red}" stroke-width="1.5"/></g>`;
  const ribs = `<ellipse cx="240" cy="276" rx="66" ry="84" transform="rotate(5 240 276)" fill="none" stroke="${blue}" stroke-width="2"/>`;
  const pelvis = `<path d="M176 410 L320 398 L314 486 L190 498 Z" fill="none" stroke="${blue}" stroke-width="2"/>`;
  const sun = `<g transform="translate(70 70)"><circle r="12" fill="#f2b84b"/><path d="M18 18 L56 58" stroke="#d99a2b" stroke-width="2.5"/><path d="M56 58 l-12 -2 l10 -8 z" fill="#d99a2b"/>
    <text x="0" y="-20" font-size="13" fill="#9a6a1a" text-anchor="middle">fény</text></g>`;
  const labels = `<g font-size="13" font-family="Georgia, serif" fill="#333">
    <text x="320" y="560" fill="${green}">cselekvésvonal</text>
    <text x="246" y="952" fill="#555">egyensúly: nyakgödör → álló láb</text>
    <text x="336" y="196" fill="${blue}">vállvonal ↘</text>
    <text x="344" y="482" fill="${blue}">csípővonal ↗</text>
    <text x="440" y="${y(8) - 8}" text-anchor="end" fill="${red}">8 fejegység</text></g>`;
  return `<g id="construction">${units}${ghost}${rings}${ribs}${pelvis}${headEgg}${joints}
    ${tilt(shL, shR, blue)}${tilt(hipL, hipR, blue)}${plumb}${action}${sun}${labels}</g>`;
}

// ------------------------------------------------------------------ assemble
const defs = `<defs>
  <filter id="fg-blur-s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
  <filter id="fg-blur-m" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>
  <filter id="fg-blur-l" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="8"/></filter>
  <radialGradient id="fg-head" cx="38%" cy="34%" r="95%" fx="32%" fy="28%">
    <stop offset="0" stop-color="${SKIN.light}"/><stop offset="0.32" stop-color="${SKIN.half}"/>
    <stop offset="0.55" stop-color="${SKIN.turn}"/><stop offset="0.66" stop-color="${SKIN.core}"/><stop offset="0.8" stop-color="${SKIN.shadow}"/>
  </radialGradient>
  <radialGradient id="fg-hair" cx="34%" cy="20%" r="85%" fx="30%" fy="14%">
    <stop offset="0" stop-color="${HAIR.light}"/><stop offset="0.35" stop-color="${HAIR.half}"/><stop offset="0.7" stop-color="${HAIR.core}"/><stop offset="0.85" stop-color="${HAIR.shadow}"/>
  </radialGradient>
  <radialGradient id="fg-bun" cx="36%" cy="34%" r="78%" fx="30%" fy="28%">
    <stop offset="0" stop-color="${HAIR.light}"/><stop offset="0.3" stop-color="${HAIR.half}"/><stop offset="0.62" stop-color="${HAIR.core}"/><stop offset="0.8" stop-color="${HAIR.shadow}"/>
  </radialGradient>
  <radialGradient id="fg-cast" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#3b3442" stop-opacity=".45"/><stop offset="1" stop-color="#3b3442" stop-opacity="0"/>
  </radialGradient>
  <!-- ankle hems are cross-contours: seen from above, the front arc bows down -->
  <clipPath id="fg-hems"><path d="M0 0 H480 V880 H${ankleR[0] + 22} L${ankleR[0] + 18} 897 Q${ankleR[0]} 908 ${ankleR[0] - 18} 897 L${ankleL[0] + 16} 893 Q${ankleL[0]} 902 ${ankleL[0] - 18} 890 L0 880 Z"/></clipPath>
  <clipPath id="fg-garment"><path d="${garment}"/></clipPath>
  <clipPath id="fg-skinzone"><path d="M0 0 H480 V292 L370 292 L308 262 L304 208 L280 204 C272 252 204 246 198 200 L178 206 L168 258 L110 292 L0 292 Z"/></clipPath>
  <clipPath id="fg-legclip"><path d="${outline(legL)}"/><path d="${outline(legR)}"/></clipPath>
</defs>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 1000" width="960" height="1000" role="img" aria-labelledby="fg-title">
<title id="fg-title">Táncosnő kontraposztban: szerkesztés és kidolgozott alak</title>
${defs}
<rect width="960" height="1000" fill="${PAPER}"/>
<g id="sheet-construction" transform="translate(0 20)">${construction()}</g>
<line x1="480" y1="30" x2="480" y2="970" stroke="#d6cdbf" stroke-width="1.5"/>
<g id="sheet-rendered" transform="translate(480 20)">${rendered()}</g>
</svg>`;
writeFileSync(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'figure.svg'), svg);
