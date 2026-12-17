import test from 'node:test';
import assert from 'node:assert/strict';
import { StopDetector } from './detector.js';
import { HaltWave } from './system.js';
import { warningPlan, stoppingDistance } from '../shared/warning.js';

const run = (hw, from, to) => { for (let t = from; t <= to; t += 100) hw.tick(t); };

test('a passing vehicle never raises an alert', () => {
  const d = new StopDetector({ thresholdMs: 10000 });
  for (let t = 0; t < 2000; t += 100) assert.notEqual(d.update(12, t), 'HAZARD');
  for (let t = 2000; t < 4000; t += 100) d.update(null, t);
  assert.equal(d.state, 'SAFE');
});

test('slow moving traffic keeps restarting the timer', () => {
  const d = new StopDetector({ thresholdMs: 3000 });
  for (let t = 0; t < 9000; t += 100) d.update(5 + (t / 100) * 0.25 % 24, t);
  assert.notEqual(d.state, 'HAZARD');
});

test('a stopped vehicle goes through every step, and noise does not cancel it', () => {
  const d = new StopDetector({ thresholdMs: 10000 });
  const seen = new Set();
  for (let t = 0; t <= 12000; t += 100) seen.add(d.update(t % 1500 === 0 && t ? null : 12 + (t % 3) / 2, t));
  assert.deepEqual([...seen], ['PASSING', 'CHECKING', 'HAZARD']);
});

test('lights turn on in order and off when the truck leaves', () => {
  const hw = new HaltWave();
  hw.moveTruck('stop', 0);
  run(hw, 0, 4300);
  assert.equal(hw.state, 'HAZARD');
  const early = hw.lightPosts(4300).map(p => p.on);
  assert.equal(early[0], true);
  assert.equal(early[2], false);
  run(hw, 4400, 6000);
  assert.deepEqual(hw.lightPosts(6000).map(p => p.on), [true, true, true, false, false]);
  hw.moveTruck('leave', 6000);
  run(hw, 6100, 7500);
  assert.equal(hw.state, 'SAFE');
  assert.ok(hw.lightPosts(7500).every(p => !p.on));
  assert.ok(hw.events[0].end);
});

test('a dead last post is replaced by the one behind it', () => {
  const hw = new HaltWave();
  hw.togglePost(3);
  hw.moveTruck('stop', 0);
  run(hw, 0, 6000);
  assert.deepEqual(hw.lightPosts(6000).map(p => p.on), [true, true, false, true, false]);
});

test('warning distance grows with speed and rain', () => {
  assert.equal(Math.round(stoppingDistance(80, 2.5, 0.35)), 127);
  assert.equal(warningPlan(87, false).posts, 3);
  assert.equal(warningPlan(87, true).posts, 4);
  assert.ok(warningPlan(120, true).enough);
});

test('STOP and PASS tests are recorded correctly', () => {
  const hw = new HaltWave();
  assert.equal(hw.startTest('STOP', 0), null);
  run(hw, 0, 9000);
  assert.equal(hw.startTest('PASS', 9100), null);
  run(hw, 9100, 18000);
  assert.equal(hw.tests.length, 2);
  assert.ok(hw.tests.every(t => t.correct));
  assert.equal(hw.tests[0].allLights, true);
});

test('live mode reads ESP32 messages and notices a silent post', () => {
  const hw = new HaltWave();
  hw.setMode('live', 0);
  hw.receive({ id: 0, state: 'HAZARD', cm: 12, light: 0 }, 100);
  hw.receive({ id: 1, state: 'SAFE', cm: 0, light: 1 }, 100);
  hw.receive({ id: 99, light: 1 }, 100);
  assert.equal(hw.state, 'HAZARD');
  assert.deepEqual(hw.lightPosts(200).map(p => p.on), [true]);
  hw.receive({ id: 0, state: 'HAZARD', cm: 12 }, 5000);
  hw.tick(6000);
  assert.equal(hw.lightPosts(6000)[0].online, false);
  hw.tick(11000);
  assert.equal(hw.state, 'SAFE');
});

test('live: when the queue reaches post 1, post 2 is needed too', () => {
  const hw = new HaltWave();
  hw.setMode('live', 0);
  const send = (id, state, t) => hw.receive({ id, state, cm: state === 'HAZARD' ? 12 : 0 }, t);
  send(0, 'HAZARD', 100); send(1, 'SAFE', 100); send(2, 'SAFE', 100);
  assert.deepEqual(hw.lightPosts(100).map(p => p.needed), [true, false]);
  send(1, 'HAZARD', 200);
  assert.deepEqual(hw.lightPosts(200).map(p => p.needed), [true, true]);
  assert.equal(hw.queue, 2);
  send(0, 'SAFE', 300); // the first vehicle leaves, the second is still there
  assert.equal(hw.state, 'HAZARD');
});

test('a very long queue is reported as too long for the posts', () => {
  const hw = new HaltWave();
  hw.moveTruck('stop', 0);
  run(hw, 0, 5000);
  for (let i = 0; i < 5; i++) hw.addToQueue(5);
  assert.equal(hw.snapshot(5000).plan.enough, false);
});

test('heavy traffic never raises a false alert', () => {
  for (const gap of [300, 500, 800, 1200]) {
    const d = new StopDetector({ thresholdMs: 10000 });
    for (let t = 0; t < 120000; t += 100) {
      const cm = t % (600 + gap) < 600 ? 20 + Math.sin(t) : null;
      assert.notEqual(d.update(cm, t), 'HAZARD', `gap ${gap}`);
    }
  }
});

test('a stopped vehicle is still found while cars pass behind it', () => {
  const hw = new HaltWave();
  hw.setTraffic(true);
  run(hw, 0, 20000);
  assert.equal(hw.events.length, 0);
  hw.moveTruck('stop', 20000, 'car');
  run(hw, 20100, 26000);
  assert.equal(hw.state, 'HAZARD');
  assert.equal(hw.snapshot(26000).vehicle, 'car');
});

test('when more vehicles stop behind, the warning starts earlier', () => {
  const hw = new HaltWave();
  hw.moveTruck('stop', 0);
  run(hw, 0, 6000);
  assert.equal(hw.lightPosts(6000).filter(p => p.on).length, 3);
  for (let i = 0; i < 3; i++) hw.addToQueue();
  assert.equal(hw.lightPosts(6000).filter(p => p.on).length, 4);
  hw.moveTruck('leave', 6100);
  assert.equal(hw.queue, 1);
});

test('in heavy traffic the alert still ends when the vehicle leaves', () => {
  const hw = new HaltWave();
  hw.setTraffic(true);
  hw.moveTruck('stop', 0);
  run(hw, 0, 8000);
  assert.equal(hw.state, 'HAZARD');
  hw.moveTruck('leave', 8000);
  run(hw, 8100, 12000);
  assert.notEqual(hw.state, 'HAZARD');
  assert.ok(hw.events[0].end);
});
