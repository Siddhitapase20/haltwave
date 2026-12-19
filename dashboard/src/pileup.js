// Many vehicles arrive behind one blocked road. Three roads get the SAME vehicles:
//   none   = no warning
//   fixed  = lights only behind the first stopped vehicle
//   moving = every post has a sensor, so the warning moves back with the end of the queue
import { random, warnDistance, SIGHT, GRIP, SLOW_TO, AWAY_SIGHT } from './sim.js';

export const MODES = ['none', 'fixed', 'moving'];
export const VEHICLES = 60;
const START = -1800;        // metres: where vehicles enter. The blocked place is 0
const MOVING_POSTS = 10;    // 1 km of posts, for example portable ones
const DETECT_S = 10, DT = 0.1;
export const FRAME = DT; // seconds between two saved pictures
const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function makeStream(s, seed) {
  const r = random(seed), average = 3600 / s.flow;
  let t = 0;
  return Array.from({ length: VEHICLES }, () => {
    const heavy = r() < 0.25;                      // trucks: longer, slower and weaker brakes
    t += 2 - Math.log(1 - r()) * Math.max(0.2, average - 2);
    return {
      enter: t, heavy, length: heavy ? 14 : 4.5,
      speed: clamp(s.speed + normal(r) * 11.35 - (heavy ? 10 : 0), 30, heavy ? 90 : 140) / 3.6,
      reaction: clamp(s.reaction + normal(r) * 0.4, 0.7, 4),
      away: r() * 100 < s.away, obeys: r() * 100 < s.obey, works: r() * 100 < s.works,
    };
  });
}

export function pileUp(stream, s, mode, keep = false) {
  const warn = warnDistance(s), sight = SIGHT[s.light], slow = SLOW_TO / 3.6;
  const on = stream.map(d => ({ d, x: START, v: d.speed, in: false, saw: null, lit: null, hit: false, hitAt: null, stopAt: null, impact: 0 }));
  const frames = [];
  let worst = 0, t = 0, step = 0, queue = 0, from = null;

  for (; t < 1200; t += DT, step++) {
    // Where does the warning begin now?
    from = null;
    if (mode !== 'none' && t > DETECT_S) {
      const back = mode === 'fixed' ? 0 : Math.floor(queue / 100) * 100; // last post that sees a standing vehicle
      from = -(mode === 'fixed' ? warn : Math.min(MOVING_POSTS * 100, back + warn));
    }

    let standing = true; // still inside the unbroken line of stopped vehicles
    for (let k = 0; k < on.length; k++) {
      const c = on[k], lead = on[k - 1];
      const rear = lead ? lead.x - lead.d.length : 0, leadV = lead ? lead.v : 0;
      if (!c.in) {
        if (t < c.d.enter || (lead && (!lead.in || rear - c.x < 25))) break;
        c.in = true;
      }
      if (c.v > 0) {
        const gap = rear - c.x - 2;
        const awake = !c.d.away || (c.lit !== null && t - c.lit >= c.d.reaction);
        if (c.saw === null && leadV < c.v - 2 && gap <= (awake ? sight : Math.min(sight, AWAY_SIGHT))) c.saw = t;
        if (c.lit === null && from !== null && c.x >= from && c.d.obeys && c.d.works) c.lit = t;

        // Normal driving: ease off when the vehicle ahead is closer than 1.8 seconds
        let brake = gap < c.v * 1.8 ? clamp((c.v - leadV) * 0.8 + (c.v * 1.8 - gap) * 0.1, 0, 2.5) : 0;
        if (c.lit !== null && t - c.lit >= c.d.reaction && c.v > slow) brake = 2;
        if (c.saw !== null && t - c.saw >= c.d.reaction && c.v > leadV) {
          const need = (c.v * c.v - leadV * leadV) / (2 * Math.max(0.3, gap));
          if (need > 0.8) brake = Math.max(brake, Math.min(need * 1.1, GRIP[s.road] * 9.81 * (c.d.heavy ? 0.65 : 1)));
        }
        c.v = Math.max(0, c.v - brake * DT);
        c.x += c.v * DT;
        if (c.v < 0.3 && gap < 3) c.v = 0;
        if (c.x >= rear) {
          const speed = (c.v - leadV) * 3.6;
          if (speed > 5) {
            if (c.hitAt === null) { c.hitAt = t; c.impact = speed; c.queue = -rear; }
            c.hit = true;
            if (lead) lead.hit = true;
            worst = Math.max(worst, speed);
          }
          c.x = rear;
          c.v = Math.min(c.v, leadV);
        }
        if (c.v === 0 && c.stopAt === null) c.stopAt = t;
      }
      if (standing && c.v < 0.5) queue = Math.max(queue, -(c.x - c.d.length)); else standing = false;
    }
    if (keep) frames.push({ t, from, queue, cars: on.filter(c => c.in).map(c => [c.x, c.v, c.hit, c.d.heavy]) });
    if (on.every(c => c.in && c.v === 0)) break;
  }
  return {
    crashed: on.filter(c => c.hit).length, worst, queue, frames, time: t,
    vehicles: on.map(c => ({ hit: c.hit, hitAt: c.hitAt, stopAt: c.stopAt, impact: c.impact, queue: c.queue })),
  };
}

// Finds one driver who crashes without a warning AND with lights at one place,
// but stops safely when the warning moves. Returns null when there is none.
export function findExample(s, seed) {
  let best = null, score = -Infinity;
  for (let i = 0; i < 250; i++) {
    const stream = makeStream(s, seed + i);
    const none = pileUp(stream, s, 'none').vehicles;
    const k = none.findIndex(v => v.hitAt !== null && v.queue > 60);
    if (k < 0) continue;
    const road = pileUp(stream, s, 'moving'), moving = road.vehicles;
    if (moving[k].hit) continue;
    const fixed = pileUp(stream, s, 'fixed').vehicles;
    // Clearest example: a hard crash on both other roads, and no crash at all on the HaltWave road
    const points = none[k].impact + (fixed[k].hitAt !== null ? 100 : 0) - 1000 * road.crashed;
    if (points > score) { score = points; best = { stream, k, none, fixed, moving }; }
    if (road.crashed === 0 && score > 135) break;
  }
  return best;
}

export function comparePileUps(s, runs = 40) {
  const total = Object.fromEntries(MODES.map(m => [m, { crashed: 0, worst: 0 }]));
  for (let i = 0; i < runs; i++) {
    const stream = makeStream(s, 500 + i);
    for (const m of MODES) {
      const r = pileUp(stream, s, m);
      total[m].crashed += r.crashed / runs;
      total[m].worst += r.worst / runs;
    }
  }
  return total;
}
