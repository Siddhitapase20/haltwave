// The brain: keeps the state of the road and works in two modes.
//   demo = the truck and posts are imitated by this file
//   live = real messages come from the ESP32
import { StopDetector } from './detector.js';
import { warningPlan, dangerLevel, MAX_POSTS, POST_SPACING_M, METRES_PER_QUEUED_VEHICLE } from '../shared/warning.js';

const LEVELS = ['SAFE', 'PASSING', 'CHECKING', 'HAZARD'];

const OFFLINE_MS = 5000;   // no message for 5 s = post is offline
const RELAY_MS = 180;      // demo only: gap between lights, so the wave is easy to see

export class HaltWave {
  constructor({ events = [], tests = [], onSave = () => {} } = {}) {
    this.mode = 'demo';
    this.settings = { speed: 87, wet: false, night: true, thresholdMs: 4000 };
    this.events = events;
    this.tests = tests;
    this.onSave = onSave;
    this.test = null;
    this.port = null;
    this.resetRoad();
  }

  resetRoad() {
    this.detector = new StopDetector({ thresholdMs: this.settings.thresholdMs });
    this.cm = null;
    this.state = 'SAFE';
    this.stoppedSince = null;
    this.hazardAt = null;
    this.truck = { action: 'none', at: 0 };
    this.vehicle = 'truck';     // demo: what has stopped, 'truck' or 'car'
    this.queue = 1;             // how many vehicles have stopped in a line
    this.traffic = false;       // demo: many cars keep passing
    this.broken = new Set();    // demo: posts switched off by the user
    this.seen = new Map();      // live: post id -> { at, light, role }
    this.currentEvent = null;
  }

  setMode(mode, now) {
    this.closeEvent(now);
    this.test = null;
    this.mode = mode;
    this.resetRoad();
  }

  set(changes) {
    const s = this.settings;
    if (Number.isFinite(changes.speed)) s.speed = Math.min(120, Math.max(30, changes.speed));
    if (typeof changes.wet === 'boolean') s.wet = changes.wet;
    if (typeof changes.night === 'boolean') s.night = changes.night;
    if (Number.isFinite(changes.thresholdMs)) s.thresholdMs = Math.min(30000, Math.max(2000, changes.thresholdMs));
    this.detector.thresholdMs = s.thresholdMs;
  }

  moveTruck(action, now, vehicle) {
    if (this.mode !== 'demo') return;
    this.truck = { action, at: now };
    this.queue = 1;
    if (vehicle === 'truck' || vehicle === 'car') this.vehicle = vehicle;
  }
  addToQueue(n = 1) {
    if (this.mode === 'demo' && this.truck.action === 'stop') this.queue = Math.min(30, this.queue + (n === 5 ? 5 : 1));
  }
  // How far back the line of stopped vehicles reaches, in metres (demo)
  queueMetres() { return (this.queue - 1) * METRES_PER_QUEUED_VEHICLE; }
  // On the model road each stop lights 1 post behind it, or 2 posts on a wet road
  reach() { return this.settings.wet ? 2 : 1; }
  setTraffic(on) { if (this.mode === 'demo') this.traffic = !!on; }
  togglePost(id) { this.broken.has(id) ? this.broken.delete(id) : this.broken.add(id); }

  // Live mode: one JSON line from the ESP32
  // { "id": 0, "state": "HAZARD", "cm": 12.4, "light": 0 }
  // Every post can have its own sensor, so the warning can follow the queue.
  receive(msg, now) {
    if (this.mode !== 'live' || !Number.isInteger(msg.id) || msg.id < 0 || msg.id > MAX_POSTS) return;
    this.seen.set(msg.id, {
      at: now, light: !!msg.light,
      state: LEVELS.includes(msg.state) ? msg.state : 'SAFE',
      cm: Number.isFinite(msg.cm) && msg.cm > 0 ? msg.cm : null,
    });
    this.readPosts(now);
  }

  // Live mode: the most serious state of any working post is the state of the road
  readPosts(now) {
    const working = [...this.seen.entries()].filter(([id]) => this.isOnline(id, now)).sort((a, b) => a[0] - b[0]).map(([, s]) => s);
    const worst = working.reduce((a, s) => (a && LEVELS.indexOf(a.state) >= LEVELS.indexOf(s.state) ? a : s), null);
    this.cm = worst?.cm ?? null;
    this.queue = Math.max(1, working.filter(s => s.state === 'HAZARD').length);
    this.changeState(worst?.state ?? 'SAFE', now);
  }

  tick(now) {
    if (this.mode === 'demo') {
      const { action, at } = this.truck;
      const there = action === 'stop' || (action === 'pass' && now - at < 900);
      const carPassing = this.traffic && now % 1200 < 500; // a car every 1.2 s, in the farther lane
      this.cm = this.broken.has(0) ? null
        : there ? 12 + Math.sin(now / 170) * 0.4
        : carPassing ? 22 + Math.sin(now / 90) : null;
      this.changeState(this.detector.update(this.cm, now), now);
    } else {
      this.readPosts(now);      // a silent post is not counted, so an old alert does not stay
    }
    this.checkTest(now);
  }

  changeState(next, now) {
    if (next === this.state) return;
    if (this.state === 'SAFE') this.stoppedSince = now;
    if (next === 'HAZARD') {
      this.hazardAt = now;
      this.currentEvent = { start: now, end: null, mode: this.mode, night: this.settings.night, wet: this.settings.wet };
      this.events.push(this.currentEvent);
      this.onSave('events', this.events);
    }
    if (this.state === 'HAZARD') this.closeEvent(now);
    if (next === 'SAFE') this.stoppedSince = null;
    this.state = next;
  }

  closeEvent(now) {
    if (!this.currentEvent) return;
    this.currentEvent.end = now;
    this.currentEvent = null;
    this.hazardAt = null;
    this.onSave('events', this.events);
  }

  isOnline(id, now) {
    if (this.mode === 'demo') return !this.broken.has(id);
    const s = this.seen.get(id);
    return !!s && now - s.at < OFFLINE_MS;
  }

  lightPosts(now) {
    const plan = warningPlan(this.settings.speed, this.settings.wet, this.queue);
    const ids = this.mode === 'demo'
      ? [1, 2, 3, 4, 5]
      : [...this.seen.keys()].filter(id => id > 0).sort((a, b) => a - b);

    let last = plan.posts;
    if (this.mode === 'demo') {
      // If the farthest post we need is dead, use the next working one behind it.
      while (last < MAX_POSTS && !this.isOnline(last, now)) last++;
    }
    return ids.map(id => {
      const online = this.isOnline(id, now);
      const standing = this.mode === 'demo'
        ? this.state === 'HAZARD' && this.queue > 1 && id * POST_SPACING_M <= this.queueMetres()
        : online && this.seen.get(id).state === 'HAZARD';
      const needed = this.mode === 'demo' ? id <= last
        : [...this.seen].some(([from, s]) => s.state === 'HAZARD' && this.isOnline(from, now) && id >= from && id - from <= this.reach());
      const on = this.mode === 'demo'
        ? this.state === 'HAZARD' && needed && online && now - this.hazardAt >= id * RELAY_MS
        : online && this.seen.get(id).light;
      return { id, distance: id * POST_SPACING_M, online, needed, standing, on };
    });
  }

  // ---- 50 + 50 tests ----
  startTest(type, now) {
    const busy = this.mode === 'demo' ? this.truck.action === 'stop' : this.state !== 'SAFE';
    if (this.test || busy) return 'Clear the road first, then start the test.';
    if (type !== 'STOP' && type !== 'PASS') return 'Unknown test type.';
    if (this.mode === 'live' && !this.isOnline(0, now)) return 'The sensor post is not sending data.';
    this.test = { type, start: now, alertAt: null };
    this.moveTruck(type === 'STOP' ? 'stop' : 'pass', now);
    return null;
  }

  checkTest(now) {
    const t = this.test;
    if (!t) return;
    const waited = now - t.start;
    if (t.alertAt === null && this.state === 'HAZARD') t.alertAt = now;

    const limit = this.settings.thresholdMs + (t.type === 'STOP' ? 10000 : 3000);
    const settled = t.alertAt !== null && now - t.alertAt >= 1500; // give every light time to turn on
    if (!settled && waited < limit) return;

    const needed = this.lightPosts(now).filter(p => p.needed);
    const alert = t.alertAt !== null;
    this.tests.push({
      no: this.tests.length + 1, type: t.type, mode: this.mode, time: now, alert,
      correct: alert === (t.type === 'STOP'),
      seconds: alert ? +((t.alertAt - t.start) / 1000).toFixed(2) : null,
      thresholdSeconds: this.settings.thresholdMs / 1000,
      allLights: alert ? needed.length > 0 && needed.every(p => p.on) : null,
      night: this.settings.night, wet: this.settings.wet,
    });
    this.onSave('tests', this.tests);
    this.test = null;
    this.moveTruck('leave', now);
  }

  clearTests() { this.tests.length = 0; this.onSave('tests', this.tests); }
  undoTest() { this.tests.pop(); this.onSave('tests', this.tests); }

  snapshot(now) {
    const { speed, wet, night } = this.settings;
    const seconds = this.stoppedSince ? (now - this.stoppedSince) / 1000 : 0;
    return {
      now, mode: this.mode, port: this.port, settings: this.settings,
      state: this.state, cm: this.cm === null ? null : +this.cm.toFixed(1), seconds,
      danger: this.state === 'HAZARD' ? dangerLevel({ seconds, night, wet }) : null,
      plan: warningPlan(speed, wet, this.queue),
      vehicle: this.vehicle, queue: this.queue, traffic: this.traffic,
      sensor: { online: this.isOnline(0, now) },
      posts: this.lightPosts(now),
      test: this.test && { type: this.test.type, waited: (now - this.test.start) / 1000 },
      events: this.events.slice(-50), tests: this.tests,
    };
  }
}
