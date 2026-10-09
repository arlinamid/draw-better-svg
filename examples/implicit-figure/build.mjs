#!/usr/bin/env node
// Dancer in contrapposto from a 3D skeleton dressed in implicit anatomy: `node build.mjs`.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, v3, group, render, bands, lines, seams, featureCurve, onSurface, regionPath, smooth, ellipsoid, roundCone, sphere, plane, ik3 } from '../../plugins/draw-better-svg/skills/draw-better-svg/scripts/lib/sdfkit.mjs';
config.minGap = 0.0024 * Math.hypot(960, 1024);
import { arm, leg, head, headFeatures, LOOMIS } from '../../plugins/draw-better-svg/skills/draw-better-svg/scripts/lib/anatomy.mjs';
const { add, sub, mul, norm, lerp } = v3;
const f1 = (v) => Math.round(v * 10) / 10;

// ------------------------------------------------------------------ light and palettes (warm light, cool shadow)
const KEY = norm([-0.68, -0.6, 0.42]), BOUNCE = norm([0.45, 0.85, -0.1]);
const ramp = (refl, core, turn, ...lit) => [[-99, refl], [-0.12, core], [0.004, turn], ...lit.map((c, i) => [[0.09, 0.2, 0.34, 0.5, 0.68][i], c])];
const PAL = {
  skin: ramp('#b4868a', '#946470', '#c47660', '#d39a7d', '#dcab8c', '#e6bb9c', '#efcaae', '#f6dcc6'),
  lip: ramp('#9c5a63', '#7d4450', '#b25d62', '#bd6868', '#c47070', '#cc7c78', '#d68b84', '#e2a096'),
  top: ramp('#1d4354', '#102c3a', '#1d6170', '#256b72', '#2c7375', '#367f80', '#43908f', '#56a3a0'),
  leg: ramp('#2b2234', '#18121e', '#3e2e4f', '#43354f', '#4b3d56', '#544563', '#5f4f6d', '#6d5c7a'),
  shoe: ramp('#87596a', '#6a4251', '#b96e66', '#c4837a', '#cf9183', '#d9a193', '#e3b2a5', '#eec1b4'),
  hair: ramp('#2e1f17', '#1c120c', '#3c2416', '#442a1a', '#4d321f', '#5b3d27', '#6a4630', '#7b5337'),
};
const SPEC = { skin: ['#fff3ea', 0.6, 0.3], lip: ['#ffe6df', 0.5, 0.45], top: ['#8fcac4', 0.55, 0.35], leg: ['#b3a2bb', 0.45, 0.6], shoe: ['#fae1d8', 0.5, 0.5], hair: ['#b9895f', 0.35, 0.7] };

// ------------------------------------------------------------------ skeleton (panel units: H = 108, top of head y = 50)
const H = 108, TOP = 50;
const J = {
  neckPit: [238, 204, 10],
  shL: [156, 214, -4], shR: [322, 228, -4],
  hipL: [200, 476, 0], hipR: [286, 464, 0],
  ankleL: [170, 884, 14], ankleR: [262, 896, 0],
  wristL: [206, 20, 22], wristR: [322, 436, 24],
};
J.kneeR = ik3(J.hipR, J.ankleR, 222, 210, [262, 680, 200]);
J.kneeL = ik3(J.hipL, J.ankleL, 222, 210, [214, 690, 260]);   // the free knee bends toward the viewer
J.elbowL = ik3(J.shL, J.wristL, 142, 128, [40, 100, -30]);
J.elbowR = ik3(J.shR, J.wristR, 142, 128, [440, 330, -80]);
J.toeL = add(J.ankleL, [-52, 18, 30]);
J.toeR = add(J.ankleR, [6, 22, 60]);

// ------------------------------------------------------------------ body group: torso and legs blend at the hips
const E = (c, r, u, vh = [1, 0, 0]) => ellipsoid(c, r, u, vh);
const torso = [
  { prim: E([236, 282, -6], [84, 62, 46], [-0.04, 1, 0], [1, 0.07, 0]), part: 'torso' },                    // ribcage
  { prim: E([240, 372, 0], [44, 50, 38], [0, 1, 0]), k: 40, part: 'torso' },                                 // waist
  { prim: E([246, 450, -4], [48, 82, 50], [0.08, 1, 0], [1, -0.1, 0]), k: 36, part: 'torso' },              // pelvis
  { prim: E([210, 298, 34], [20, 23, 18], [0, 1, 0]), k: 22, part: 'torso' },                                // bust
  { prim: E([266, 304, 32], [20, 23, 18], [0, 1, 0]), k: 22, part: 'torso' },
  { prim: roundCone([236, 188, -14], [166, 212, -8], 15, 9), k: 14, part: 'torso' },                         // trapezius
  { prim: roundCone([240, 190, -14], [312, 224, -8], 15, 9), k: 14, part: 'torso' },
  { prim: roundCone([236, 206, 12], [172, 210, 6], 4.5, 4), k: 6, part: 'torso' },                           // clavicles
  { prim: roundCone([240, 207, 12], [308, 222, 6], 4.5, 4), k: 6, part: 'torso' },
  { prim: roundCone([234, 146, -14], [238, 206, -6], 20, 24), k: 14, part: 'torso' },                        // neck
];
const legs = [
  ...leg({ hip: J.hipR, knee: J.kneeR, ankle: J.ankleR, front: [0, 0, 1], lateral: 1, toe: J.toeR, name: 'R-', footMat: 'shoe', scale: 1.15 }),
  ...leg({ hip: J.hipL, knee: J.kneeL, ankle: J.ankleL, front: [0, 0, 1], lateral: -1, toe: J.toeL, name: 'L-', footMat: 'shoe', scale: 1.15 }),
].map((it) => (it.k ? it : { ...it, k: 18 }));
// the hems are 3D cuts, so they come out as cross-contours by themselves
const bodyMat = ([x, y, z]) => {
  // the top is its own shell; under it the body is skin, below the hem plane it is leggings
  if (y - 0.3 * z > 432) return y - 0.25 * z > (x > 215 ? 878 : 866) ? 'skin' : 'leg';
  return 'skin';
};
const armL = arm({ sh: J.shL, el: J.elbowL, wr: J.wristL, front: [0, 0, 1], lateral: 1, name: 'L-', hand: { bend: 30, length: 70, curl: 18, spread: 2, twist: -35 } });
const armR = arm({ sh: J.shR, el: J.elbowR, wr: J.wristR, front: [0, 0, 1], lateral: 1, name: 'R-', hand: { bend: 14, length: 72, curl: 12, spread: 3, twist: 15 } });
const HEAD = head({ center: [231, 93, 2], R: 43, yaw: -8, pitch: 10, roll: -9 });

// The top is a shell, not paint: the torso primitives inflated by 2 px and blended with a
// large radius, so the fabric bridges hollows (between the breasts, at the waist) instead of
// following them. Neckline and armholes are cut out; the hem is a tilted plane.
const inflate = (prim, t) => ({ d: (x, y, z) => prim.d(x, y, z) - t, c: prim.c, R: prim.R + t });
const topShell = [
  ...torso.slice(0, 3).map((it) => ({ prim: inflate(it.prim, 2), k: Math.max(it.k ?? 0, 46), part: 'torso' })),
  { prim: E([238, 300, 30], [26, 54, 24], [0, 1, 0], [1, 0.05, 0]), k: 40, part: 'torso' },   // one chest mass: the fabric spans the bust
  { prim: sphere([240, 184, 40], 66), op: 'sub', k: 3, part: 'torso' },
  { prim: sphere([J.shL[0] + 6, J.shL[1] + 30, 0], 30), op: 'sub', k: 3, part: 'torso' },   // armholes below the straps
  { prim: sphere([J.shR[0] - 6, J.shR[1] + 30, 0], 30), op: 'sub', k: 3, part: 'torso' },
  { prim: plane([0, 1, -0.3], 445), op: 'int', k: 3, part: 'torso' },
  // straps: over the trapezius from the front of the neckline to the back
  ...[[[205, 242, 36], [186, 206, 6], [190, 236, -34]], [[275, 246, 34], [294, 216, 6], [292, 244, -34]]].flatMap(([a, b, c]) => [
    { prim: roundCone(a, b, 5, 5), k: 2, part: 'torso' }, { prim: roundCone(b, c, 5, 5), k: 2, part: 'torso' }]),
];
const scene = [
  // arms join the body group so the deltoid blends into the trapezius and chest; the hand's
  // small blend radius keeps it a separate form where it rests on the hip
  group('body', bodyMat, [...torso, ...legs, ...[...armL, ...armR].map((it) => ({ ...it, k: it.k || 14, mat: 'skin' }))]),
  group('top', 'top', topShell),
  group('head', 'skin', HEAD.items), group('hair', 'hair', HEAD.hair),
];

// ------------------------------------------------------------------ render
const t0 = Date.now();
const F = render(scene, { x0: 60, y0: -28, w: 400, h: 988, step: 1, key: KEY, bounce: BOUNCE });
console.error(`render ${((Date.now() - t0) / 1000).toFixed(1)} s, parts: ${F.parts.join(' ')}`);
const mats = ['leg', 'shoe', 'top', 'skin', 'lip', 'hair'];
const art = mats.map((m) => bands(F, m, PAL[m], { blur: m === 'top' ? 'dn-cloth' : 'dn-soft', specLevel: SPEC[m][1], specColor: SPEC[m][0], specOpacity: SPEC[m][2], prefix: 'dn-' })).join('');
// Detail passes at 0.5 px for the head and the hands, drawn over the body render.
// The full scene still takes part (occlusion, shadows); only the chosen parts are kept.
function detail(box, keep, mats, prefix, blur) {
  const FF = render(scene, { ...box, step: 0.5, key: KEY, bounce: BOUNCE });
  for (let q = 0; q < FF.mat.length; q++) {
    const pn = FF.parts[FF.part[q]] ?? '';
    if (!keep.some((k) => pn.startsWith(k))) { FF.mat[q] = null; FF.hit[q] = 0; FF.part[q] = -1; }
  }
  const svg = mats.map((m) => bands(FF, m, PAL[m], { blur, specLevel: SPEC[m][1], specColor: SPEC[m][0], specOpacity: SPEC[m][2], prefix })).join('') +
    lines(FF, { jump: 4, prefix, wDark: 1.8, wLit: 0.5 });
  return { FF, svg };
}
const boxOf = (items, pad = 6) => {
  const xs = items.flatMap((it) => [it.prim.c[0] - it.prim.R, it.prim.c[0] + it.prim.R]), ys = items.flatMap((it) => [it.prim.c[1] - it.prim.R, it.prim.c[1] + it.prim.R]);
  return { x0: Math.min(...xs) - pad, y0: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad };
};
const headPass = detail({ x0: 170, y0: 22, w: 125, h: 145 }, ['head/', 'hair/'], ['skin', 'lip', 'hair'], 'dnh-', 'dn-face');
const FH = headPass.FF;
const handL = detail(boxOf(armL.filter((it) => it.part === 'L-hand')), ['body/L-hand'], ['skin'], 'dnl-', 'dn-face');
const handR = detail(boxOf(armR.filter((it) => it.part === 'R-hand')), ['body/R-hand'], ['skin'], 'dnr-', 'dn-face');
const headArt = headPass.svg;
const seamSvg = seams(F, ['top', 'leg', 'shoe'], { prefix: 'dn-', color: '#1f1a24', width: 1 });
const lineSvg = lines(F, { jump: 5, prefix: 'dn-', wDark: 2.2, wLit: 0.6 });

// face: features on the surface, depth-tested
const C = HEAD.frame.origin, R = HEAD.frame.s;
const proj = (pts) => pts.map((p) => onSurface(scene, C, sub(p, C), R * 3)).map((p) => add(p, mul(norm(sub(p, C)), 0.5)));
const fts = headFeatures(HEAD.frame);
const face = [
  ...fts.lids.map((p) => featureCurve(FH, proj(p), { width: 1.7, color: '#3b2630', tol: 3 })),
  ...fts.creases.map((p) => featureCurve(FH, proj(p), { width: 0.8, color: '#8f5f68', tol: 3 })),
  ...fts.brows.map((p) => featureCurve(FH, proj(p), { width: 2.4, color: '#4a2f22', tol: 3 })),
  ...fts.mouth.map((p) => featureCurve(FH, proj(p), { width: 1.3, color: '#6e3640', tol: 3 })),
  ...fts.nostrils.map((p) => featureCurve(FH, proj(p), { width: 1.2, color: '#7a4a52', tol: 3 })),
].join('');
// hair strands: meridians from the hairline back to the bun
const strands = Array.from({ length: 13 }, (_, n) => {
  const phi = -0.75 + (n / 12) * 1.5;
  const pts = Array.from({ length: 30 }, (_, i) => {
    const b = 0.6 + (i / 29) * 2.0;  // from just above the front hairline, over the top, toward the bun
    return HEAD.frame.toWorld([Math.sin(phi) * Math.cos(b) * 1.05, -Math.sin(b) * 1.04 - 0.06, Math.cos(phi) * Math.cos(b) * 1.07]);
  });
  return featureCurve(FH, proj(pts), { width: 0.8, color: '#a5774f', tol: 3, extra: ' opacity=".55"' });
}).join('');

// ------------------------------------------------------------------ construction panel (same joints)
function construction() {
  const red = '#c0392b', blue = '#2f6fb0', green = '#2e8b57', P = (p) => `${f1(p[0])} ${f1(p[1])}`;
  const y = (u) => TOP + u * H;
  const units = Array.from({ length: 9 }, (_, k) => `<line x1="30" x2="450" y1="${y(k)}" y2="${y(k)}" stroke="${red}" stroke-width="0.8" stroke-dasharray="4 5" opacity=".5"/>${k ? `<text x="22" y="${y(k) - 6}" font-size="13" fill="${red}" text-anchor="middle">${k}</text>` : ''}`).join('');
  // primitive ghosts: each primitive rendered alone at low resolution, outline only
  const ghostItems = [...torso, ...legs, ...armL.filter((it) => it.part !== 'L-hand'), ...armR.filter((it) => it.part !== 'R-hand')]
    .filter((it) => it.op !== 'sub' && it.op !== 'int');
  const ghosts = ghostItems.map((it) => {
    const c = it.prim.c, Rr = it.prim.R + 2;
    const G = render([group('g', 'x', [{ prim: it.prim }])], { x0: c[0] - Rr, y0: c[1] - Rr, w: 2 * Rr, h: 2 * Rr, step: 1, key: KEY, bounce: BOUNCE, ao: false, shadows: false });
    const fld = new Float32Array(G.W * G.H); for (let q = 0; q < fld.length; q++) fld[q] = G.hit[q];
    const d = regionPath(G, fld, 0.5, { eps: 0.6 });
    return d ? `<path d="${d}" fill="#fff" fill-opacity=".25" stroke="${blue}" stroke-width="0.7" opacity=".6"/>` : '';
  }).join('');
  const bones = [[J.shL, J.elbowL, J.wristL], [J.shR, J.elbowR, J.wristR], [J.hipL, J.kneeL, J.ankleL, J.toeL], [J.hipR, J.kneeR, J.ankleR, J.toeR], [J.shL, J.neckPit, J.shR], [J.hipL, J.hipR]]
    .map((ch) => `<path d="M${ch.map(P).join(' L')}" fill="none" stroke="${red}" stroke-width="1.6"/>`).join('');
  const joints = ['shL', 'shR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR']
    .map((n) => `<circle cx="${f1(J[n][0])}" cy="${f1(J[n][1])}" r="${n === 'kneeL' ? 9 : 7}" fill="none" stroke="${blue}" stroke-width="1.8"/>`).join('');
  const action = `<path d="M${P(J.wristL)} C150 40 205 150 236 260 S292 520 ${P(J.ankleR)}" fill="none" stroke="${green}" stroke-width="3.5" stroke-linecap="round"/>`;
  const plumb = `<line x1="${J.neckPit[0]}" y1="${J.neckPit[1]}" x2="${J.neckPit[0]}" y2="940" stroke="#555" stroke-width="1.2" stroke-dasharray="2 4"/>`;
  // Loomis ball and thirds, projected from the head frame
  const ring = (yy) => Array.from({ length: 41 }, (_, i) => { const a = -Math.PI / 2 + (i / 40) * Math.PI, rr = Math.sqrt(Math.max(0, 1.15 - yy * yy)); return HEAD.frame.toWorld([Math.sin(a) * rr, yy, Math.cos(a) * rr]); });
  const loomis = [-LOOMIS.T, 0, LOOMIS.T].map((yy) => `<path d="${smooth(ring(yy))}" fill="none" stroke="${red}" stroke-width="1.2"/>`).join('') +
    `<circle cx="${f1(C[0])}" cy="${f1(C[1])}" r="${R}" fill="none" stroke="${blue}" stroke-width="1.6"/>`;
  const knee = `<text x="${f1(J.kneeL[0]) - 14}" y="${f1(J.kneeL[1]) + 4}" font-size="12" fill="${blue}" text-anchor="end">z +${Math.round(J.kneeL[2])}</text>`;
  const labels = `<g font-size="13" font-family="Georgia, serif">
    <text x="320" y="560" fill="${green}">cselekvésvonal</text>
    <text x="246" y="956" fill="#555">egyensúly: nyakgödör → álló láb</text>
    <text x="300" y="980" fill="${blue}">3D csontváz + implicit izmok</text></g>`;
  return `<g id="construction">${units}${ghosts}${bones}${joints}${loomis}${plumb}${action}${knee}${labels}</g>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 1024" width="960" height="1024" role="img" aria-labelledby="dn-title">
<title id="dn-title">Táncosnő kontraposztban, 3D csontvázból: szerkesztés és kidolgozott alak</title>
<defs>
  <filter id="dn-soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.2"/></filter>
  <filter id="dn-cloth" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.4"/></filter>
  <filter id="dn-face" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="0.9"/></filter>
  <radialGradient id="dn-cast" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#3b3442" stop-opacity=".45"/><stop offset="1" stop-color="#3b3442" stop-opacity="0"/></radialGradient>
</defs>
<rect width="960" height="1024" fill="#efe8de"/>
<g id="sheet-construction" transform="translate(0 30)">${construction()}</g>
<line x1="480" y1="30" x2="480" y2="994" stroke="#d6cdbf" stroke-width="1.5"/>
<g id="sheet-rendered" transform="translate(480 30)">
  <ellipse cx="300" cy="932" rx="150" ry="17" fill="url(#dn-cast)"/>
  ${art}${seamSvg}${lineSvg}<g id="dn-head">${headArt}</g><g id="dn-hands">${handL.svg}${handR.svg}</g><g id="dn-features">${face}</g><g id="dn-hair-strands">${strands}</g>
</g>
</svg>`;
writeFileSync(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), 'figure.svg'), svg);
