// Speed check: two sensor posts a known distance apart.
// A vehicle passes post A, then post B. Speed = distance / time between the two.
// The server, the dashboard and (later) the ESP32 can all use this same maths.

const G = 9.81; // gravity, m/s^2

export const SENSOR_GAP_M = 100;     // post A to post B on a real road (on the model road: 20 cm)
export const REACTION_S = 1.5;       // assumption: an alert driver's reaction time
export const GRIP = { dry: 0.6, wet: 0.4 };          // assumption: hard braking grip
export const SIGHT_M = { day: 250, night: 120, fog: 60 }; // assumption: how far a driver can see
export const LIMITS = { 100: 'Highway', 80: 'State highway', 60: 'Rural road', 40: 'Village, school or sharp curve' };

// Time from A to B in milliseconds -> speed in km/h. null if the readings make no sense.
export function speedKmh(gapM, msAtA, msAtB) {
  const seconds = (msAtB - msAtA) / 1000;
  if (!(seconds > 0) || !(gapM > 0)) return null;
  return (gapM / seconds) * 3.6;
}

// Highest speed at which a driver can still stop within what they can see.
// Solves: speed x reaction time + speed² / (2 x grip x g) = sight distance
export function stopWithinSight(sightM, wet) {
  const a = 1 / (2 * (wet ? GRIP.wet : GRIP.dry) * G), b = REACTION_S;
  const v = (-b + Math.sqrt(b * b + 4 * a * sightM)) / (2 * a); // m/s
  return v * 3.6;
}

// The speed shown to drivers: the posted limit, or lower when it is dark, foggy or wet.
// Rounded down to a multiple of 10, like a real sign.
export function safeSpeed({ limit, wet = false, light = 'day' }) {
  const physics = Math.floor(stopWithinSight(SIGHT_M[light] ?? SIGHT_M.day, wet) / 10) * 10;
  return Math.max(20, Math.min(limit, physics));
}

// ok = at or under the safe speed, over = above it, danger = 20 km/h or more above it
export function judge(kmh, safe) {
  if (kmh <= safe) return 'ok';
  return kmh >= safe + 20 ? 'danger' : 'over';
}

// The speed that p% of vehicles stay under (road engineers use the 85th)
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((x, y) => x - y);
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[i];
}

export function summary(speeds, safe) {
  if (!speeds.length) return { count: 0, average: null, p85: null, overShare: null };
  const over = speeds.filter(s => s > safe).length;
  return {
    count: speeds.length,
    average: speeds.reduce((a, s) => a + s, 0) / speeds.length,
    p85: percentile(speeds, 85),
    overShare: over / speeds.length,
  };
}
