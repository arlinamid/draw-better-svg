// Unit checks for the implicit-figure engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { roundCone, sphere, roundBox, smin, ik3, contours, smooth, config } from '../../plugins/draw-better-svg/skills/draw-better-svg/scripts/lib/sdfkit.mjs';

test('round cone distance: on the axis, beside a cap, and inside', () => {
  const c = roundCone([0, 0, 0], [0, 100, 0], 20, 10);
  assert.ok(Math.abs(c.d(0, -30, 0) - 10) < 1e-9);          // beyond the big cap
  assert.ok(Math.abs(c.d(0, 130, 0) - 20) < 1e-9);          // beyond the small cap
  assert.ok(c.d(0, 50, 0) < 0);                              // inside
});

test('rounded box distance along an axis', () => {
  const b = roundBox([0, 0, 0], [10, 5, 5], 2);
  assert.ok(Math.abs(b.d(20, 0, 0) - 10) < 1e-9);
});

test('smooth min never exceeds min and blends inside k', () => {
  assert.equal(smin(3, 9, 2), 3);
  assert.ok(smin(3, 3.5, 2) < 3);
});

test('3D IK keeps both bone lengths and bends toward the pole', () => {
  const a = [0, 0, 0], c = [0, 300, 0];
  const j = ik3(a, c, 200, 150, [0, 150, 100]);
  assert.ok(Math.abs(Math.hypot(...j) - 200) < 1e-6);
  assert.ok(Math.abs(Math.hypot(j[0] - c[0], j[1] - c[1], j[2] - c[2]) - 150) < 1e-6);
  assert.ok(j[2] > 0);
});

test('marching squares returns one closed loop around a disc', () => {
  const W = 40, H = 40, f = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) f[j * W + i] = 12 - Math.hypot(i - 20, j - 20);
  const loops = contours(f, W, H, 0);
  assert.equal(loops.length, 1);
  const r = loops[0].map(([x, y]) => Math.hypot(x - 20, y - 20));
  assert.ok(Math.max(...r) < 12.3 && Math.min(...r) > 11.7);
});

test('smooth keeps the minimum gap between kept points', () => {
  config.minGap = 3;
  const pts = Array.from({ length: 50 }, (_, i) => [i * 0.5, Math.sin(i / 8) * 10]);
  const d = smooth(pts);
  const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
  const ends = []; for (let i = 0; i < nums.length; i += 2) ends.push([nums[i], nums[i + 1]]);
  const anchors = [ends[0], ...ends.slice(1).filter((_, k) => k % 3 === 2)];
  for (let k = 1; k < anchors.length - 1; k++) assert.ok(Math.hypot(anchors[k][0] - anchors[k - 1][0], anchors[k][1] - anchors[k - 1][1]) >= 3 - 1e-6);
});
