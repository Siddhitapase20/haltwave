// Shared maths. The server and the simulator both use this file,
// so the "smart warning distance" is always calculated the same way.

const G = 9.81; // gravity, m/s^2

export const POST_SPACING_M = 100;
export const MAX_POSTS = 5;
export const METRES_PER_QUEUED_VEHICLE = 15; // our estimate, including the gap

// Careful design values: slow reaction and gentle grip, so we warn early.
export const DESIGN = { reaction: 2.5, gripDry: 0.35, gripWet: 0.25, readSignSeconds: 5 };

// Distance needed to stop = distance covered while reacting + distance while braking
export function stoppingDistance(speedKmh, reactionS, grip) {
  const v = speedKmh / 3.6; // km/h -> m/s
  return v * reactionS + (v * v) / (2 * G * grip);
}

// How far back must the first warning light be, and how many posts is that?
// queue = how many vehicles have stopped. The warning must reach back from the LAST one.
export function warningPlan(speedKmh, wet, queue = 1) {
  const grip = wet ? DESIGN.gripWet : DESIGN.gripDry;
  const stop = stoppingDistance(speedKmh, DESIGN.reaction, grip);
  const notice = (speedKmh / 3.6) * DESIGN.readSignSeconds; // time to notice and understand
  const needed = stop + notice + Math.max(0, queue - 1) * METRES_PER_QUEUED_VEHICLE;
  const posts = Math.min(MAX_POSTS, Math.max(1, Math.ceil(needed / POST_SPACING_M)));
  return { stop, needed, posts, distance: posts * POST_SPACING_M, enough: posts * POST_SPACING_M >= needed };
}

// Simple danger level. One point for each thing that makes it worse.
export function dangerLevel({ seconds, night, wet }) {
  let points = 1;
  if (night) points += 1;
  if (wet) points += 1;
  if (seconds > 300) points += 1; // standing for more than 5 minutes
  return points >= 3 ? 'HIGH' : points === 2 ? 'MEDIUM' : 'LOW';
}
