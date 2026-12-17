import test from 'node:test';
import assert from 'node:assert/strict';
import { compare, drive, makeDrivers } from './sim.js';
import { makeStream, pileUp, comparePileUps, MODES } from './pileup.js';

const base = { speed: 75, reaction: 1.5, obey: 70, works: 80, away: 10, flow: 900, road: 'dry', light: 'night' };

test('a vehicle follows the stopping-distance formula', () => {
  const v = 75 / 3.6, need = v * 1.5 + (v * v) / (2 * 0.6 * 9.81); // about 68 m
  const d = { speed: 75, reaction: 1.5, obeys: true, works: true };
  assert.equal(drive(d, { ...base, light: 'day' }, false).stopped, true);
  assert.ok(need > 60);
  assert.equal(drive(d, base, false).stopped, false);
  assert.equal(drive(d, base, true).stopped, true);
});

test('HaltWave changes nothing if no driver obeys or the system never works', () => {
  for (const s of [{ ...base, obey: 0 }, { ...base, works: 0 }]) {
    const r = compare(s, 300);
    assert.equal(r.without.failed, r.with.failed);
  }
});

test('it never makes a driver worse, and the same settings give the same result', () => {
  for (const road of ['dry', 'wet']) for (const light of ['day', 'night', 'fog']) {
    const s = { ...base, road, light };
    const r = compare(s, 400);
    assert.ok(r.with.failed <= r.without.failed);
    assert.deepEqual(compare(s, 400), r);
  }
  assert.equal(makeDrivers(5, base).length, 5);
});

test('attentive drivers who can see well almost never crash', () => {
  // Not exactly zero: a loaded truck close behind a car can still fail to stop.
  const r = comparePileUps({ ...base, light: 'day', away: 0 }, 60);
  assert.ok(r.none.crashed < 0.5, String(r.none.crashed));
});

test('in the dark, a moving warning is better than a fixed one', () => {
  const r = comparePileUps(base, 60);
  assert.ok(r.fixed.crashed < r.none.crashed);
  assert.ok(r.moving.crashed < r.fixed.crashed);
});

test('every vehicle ends up standing, in order, without overlapping', () => {
  const stream = makeStream(base, 3);
  for (const m of MODES) {
    const last = pileUp(stream, base, m, true).frames.at(-1).cars;
    assert.equal(last.length, stream.length);
    for (let k = 1; k < last.length; k++) assert.ok(last[k][0] <= last[k - 1][0] - stream[k - 1].length + 0.01);
  }
});

test('a warning nobody obeys changes nothing in a pile-up', () => {
  const r = comparePileUps({ ...base, obey: 0 }, 8);
  assert.equal(r.none.crashed, r.fixed.crashed);
  assert.equal(r.none.crashed, r.moving.crashed);
});
