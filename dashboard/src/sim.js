// Simulator: the same drivers meet the same stopped truck twice,
// once without HaltWave and once with it.
// Nobody steers around the truck, so this counts "could not stop in time",
// which is not the same as real crashes.
import { warningPlan } from '../../shared/warning.js';

export const SIGHT = { day: 200, night: 60, fog: 40 };   // metres at which an unlit truck is noticed (assumption)
export const AWAY_SIGHT = 35;                            // metres: a sleepy or distracted driver notices this late (assumption)
export const GRIP = { dry: 0.6, wet: 0.4 };              // hard emergency braking (assumption)
export const SLOW_TO = 40;                               // km/h a warned driver slows to (assumption)
const SOFT_BRAKE = 2;                                    // m/s^2, comfortable braking
const DT = 0.05;                                         // seconds per step

// Small repeatable random generator: same seed = same drivers = fair comparison
export function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function makeDrivers(n, s, seed = 7) {
  const r = random(seed);
  return Array.from({ length: n }, () => ({
    speed: clamp(s.speed + normal(r) * 11.35, 30, 140),
    reaction: clamp(s.reaction + normal(r) * 0.4, 0.7, 4),
    away: r() * 100 < s.away,        // sleepy, or looking at a phone
    obeys: r() * 100 < s.obey,       // slows down when the lights flash
    works: r() * 100 < s.works,      // HaltWave detected the truck and the lights worked
  }));
}

export function warnDistance(s) {
  return warningPlan(s.speed + 11.35, s.road === 'wet').distance; // plan for the faster drivers
}

export function drive(driver, s, haltwave, keepPath = false) {
  const hard = GRIP[s.road] * 9.81;
  const warn = haltwave && driver.obeys && driver.works ? warnDistance(s) : 0;
  let left = 650, v = driver.speed / 3.6, t = 0, sawTruck = null, sawLight = null;
  const path = [];
  while (v > 0 && left > 0) {
    if (keepPath) path.push({ t, left, v: v * 3.6 });
    const awake = !driver.away || (sawLight !== null && t - sawLight >= driver.reaction);
    const sight = awake ? SIGHT[s.light] : Math.min(SIGHT[s.light], AWAY_SIGHT);
    if (sawTruck === null && left <= sight) sawTruck = t;
    if (sawLight === null && left <= warn) sawLight = t;
    let brake = 0;
    if (sawTruck !== null && t - sawTruck >= driver.reaction) brake = hard;
    else if (sawLight !== null && t - sawLight >= driver.reaction && v > SLOW_TO / 3.6) brake = SOFT_BRAKE;
    v = Math.max(0, v - brake * DT);
    left -= v * DT;
    t += DT;
  }
  const stopped = left > 0;
  if (keepPath) path.push({ t, left: Math.max(0, left), v: v * 3.6 });
  return { stopped, impact: stopped ? 0 : v * 3.6, path, time: t };
}

export function compare(s, n = 1000) {
  const drivers = makeDrivers(n, s);
  const total = on => {
    const runs = drivers.map(d => drive(d, s, on));
    const hits = runs.filter(r => !r.stopped);
    return { failed: hits.length, impact: hits.length ? hits.reduce((a, r) => a + r.impact, 0) / hits.length : 0 };
  };
  return { n, without: total(false), with: total(true) };
}
