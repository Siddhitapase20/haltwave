import test from 'node:test';
import assert from 'node:assert/strict';
import { speedKmh, stopWithinSight, safeSpeed, judge, percentile, summary } from './speed.js';

test('speed from the time between two posts', () => {
  assert.equal(speedKmh(100, 0, 4000), 90);          // 100 m in 4 s = 25 m/s = 90 km/h
  assert.equal(Math.round(speedKmh(100, 1000, 4600)), 100);
  assert.equal(speedKmh(100, 5000, 5000), null);     // same moment: impossible
  assert.equal(speedKmh(100, 6000, 5000), null);     // B before A: wrong direction
});

test('a driver who can stop in time is not slowed down', () => {
  // the stopping distance at this speed fits exactly in the sight distance
  const v = stopWithinSight(120, false) / 3.6;
  const needed = v * 1.5 + (v * v) / (2 * 0.6 * 9.81);
  assert.ok(Math.abs(needed - 120) < 0.01);
});

test('safe speed drops in the dark, in fog and on a wet road', () => {
  assert.equal(safeSpeed({ limit: 100, light: 'day' }), 100);
  assert.equal(safeSpeed({ limit: 100, light: 'night' }), 100);
  assert.equal(safeSpeed({ limit: 100, light: 'night', wet: true }), 90);
  assert.equal(safeSpeed({ limit: 100, light: 'fog' }), 60);
  assert.equal(safeSpeed({ limit: 100, light: 'fog', wet: true }), 50);
  assert.equal(safeSpeed({ limit: 40, light: 'fog' }), 40); // never above the posted limit
});

test('judging a speed', () => {
  assert.equal(judge(60, 60), 'ok');
  assert.equal(judge(75, 60), 'over');
  assert.equal(judge(80, 60), 'danger');
});

test('85th percentile and summary', () => {
  const speeds = Array.from({ length: 20 }, (_, i) => 50 + i * 2); // 50 ... 88
  assert.equal(percentile(speeds, 85), 82);
  const s = summary(speeds, 80);
  assert.equal(s.count, 20);
  assert.equal(s.average, 69);
  assert.equal(s.overShare, 4 / 20);
  assert.equal(summary([], 80).count, 0);
});
