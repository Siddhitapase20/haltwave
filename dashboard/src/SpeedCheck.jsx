// Speed check: two sensor posts measure each vehicle's speed.
// A display post after them shows the speed, and flashes SLOW DOWN when it is too fast.
// This page runs in the browser only. It is a demo: the vehicles are made up.
import { useEffect, useRef, useState } from 'react';
import { SENSOR_GAP_M, LIMITS, safeSpeed, speedKmh, judge, summary } from '../../shared/speed.js';
import { random } from './sim.js';
import { drawVehicle } from './vehicles.js';
import Bars from './Bars.jsx';

const A = 120, B = A + SENSOR_GAP_M, SIGN = B + 90, END = 470; // metres along the road
const FAST = 3;        // the film runs 3x faster than real time
const OBEY = 0.7;      // assumption: 7 of 10 speeding drivers slow down when the sign flashes
const DT_MS = 10;      // the sensor is read every 10 ms, so times are rounded like on the ESP32

// INVENTED demo data, to show what the report would look like. Not real places.
const DEMO_PLACES = [
  { name: 'Demo km 12', value: 41 }, { name: 'Demo km 27', value: 18 }, { name: 'Demo km 33', value: 29 },
  { name: 'Demo km 41', value: 52 }, { name: 'Demo km 58', value: 12 },
];
const DEMO_HOURS = [
  { name: '06–12', value: 14 }, { name: '12–18', value: 19 }, { name: '18–24', value: 33 }, { name: '00–06', value: 46 },
];

const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const round = x => Math.round(x);

export default function SpeedCheck() {
  const [limit, setLimit] = useState(80);
  const [light, setLight] = useState('night');
  const [wet, setWet] = useState(false);
  const [average, setAverage] = useState(75);
  const [log, setLog] = useState([]);       // newest first
  const [last, setLast] = useState(null);
  const canvas = useRef(null);
  const world = useRef(null);
  const safe = safeSpeed({ limit, wet, light });
  const settings = useRef({});
  settings.current = { safe, average, light };

  // The moving road. Vehicles are kept in a ref, so React only redraws the lists.
  useEffect(() => {
    const r = random(42);
    const w = world.current = { r, cars: [], next: 0, t: 0, n: 0, sign: null, extra: [] };
    let frame, before = performance.now();

    const add = (speed, heavy) => w.cars.push({
      n: w.n++, x: -20, lane: r() < 0.5 ? 0 : 1, heavy, len: heavy ? 13 : 4.5,
      want: speed / 3.6, v: speed / 3.6, atA: null, atB: null, measured: null, warned: false, obeys: r() < OBEY,
    });
    w.add = add;

    const step = now => {
      const dt = Math.min(0.05, (now - before) / 1000) * FAST;
      before = now;
      const s = settings.current;
      w.t += dt * 1000;

      if (w.t >= w.next) {                                   // a new vehicle enters
        const heavy = r() < 0.25;
        add(Math.max(35, s.average + normal(r) * 12 - (heavy ? 8 : 0)), heavy);
        w.next = w.t + 1800 + r() * 3500;
      }
      for (const add of w.extra.splice(0)) add();

      for (const c of w.cars) {
        const old = c.x;
        // Do not drive through the vehicle ahead: overtake in the other lane, or follow it
        const ahead = lane => w.cars.filter(o => o !== c && o.lane === lane && o.x > c.x - 1).sort((p, q) => p.x - q.x)[0];
        const near = (o, room) => o && o.x - o.len - c.x < room;
        const front = ahead(c.lane);
        if (near(front, 30) && front.v < c.v) {
          const other = 1 - c.lane, blocked = w.cars.some(o => o !== c && o.lane === other && Math.abs(o.x - c.x) < 30);
          if (!blocked) c.lane = other; else c.v = Math.min(c.v, front.v);
        }
        if (c.warned && c.obeys && c.x > SIGN - 70 && c.v > s.safe / 3.6) c.v = Math.max(s.safe / 3.6, c.v - 2.5 * dt);
        c.x += c.v * dt;
        // Each post notices the front of the vehicle; the time is rounded to the sensor's 10 ms
        const when = edge => Math.round((w.t - ((c.x - edge) / Math.max(0.1, c.x - old)) * dt * 1000) / DT_MS) * DT_MS;
        if (c.atA === null && old < A && c.x >= A) c.atA = when(A);
        if (c.atB === null && old < B && c.x >= B) {
          c.atB = when(B);
          const kmh = speedKmh(SENSOR_GAP_M, c.atA, c.atB);
          c.measured = kmh;
          const verdict = judge(kmh, s.safe);
          c.warned = verdict !== 'ok';
          w.sign = { kmh, verdict, until: w.t + 2600 };
          const row = { n: c.n, time: new Date(), kmh, verdict, heavy: c.heavy, safe: s.safe, car: c };
          setLast(row);
          setLog(l => [row, ...l].slice(0, 300));
        }
      }
      w.cars = w.cars.filter(c => c.x - c.len < END + 20);
      if (w.sign && w.t > w.sign.until) w.sign = null;
      draw(canvas.current, w, s, now);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  const speeding = () => world.current?.extra.push(() => world.current.add(settings.current.safe + 35, true));
  const speeds = log.map(r => r.kmh);
  const sum = summary(speeds, safe);
  const fast = log.filter(r => r.verdict !== 'ok');
  const slowed = fast.filter(r => r.car.obeys).length;

  return (
    <>
      <div className="head">
        <h2>Speed check</h2>
        <p>The same posts also measure speed. A vehicle passes sensor A, then sensor B, {SENSOR_GAP_M} m later.
          Speed = distance ÷ time. A display post after them shows the speed and flashes <b>SLOW DOWN</b> when it is too fast for the conditions.</p>
      </div>

      <section className={'status ' + (last ? { ok: 'safe', over: 'checking', danger: 'hazard' }[last.verdict] : 'safe')} aria-live="polite">
        <div>
          <h2>{last ? `${round(last.kmh)} km/h` : 'Waiting for a vehicle'}</h2>
          <p>{!last ? 'The first vehicle is on its way.'
            : last.verdict === 'ok' ? 'Within the safe speed. The sign shows the speed in green.'
            : last.verdict === 'over' ? `Above the safe speed of ${last.safe} km/h. The sign flashes SLOW DOWN.`
            : `Far above the safe speed of ${last.safe} km/h. Counted for the police and the hotspot report.`}</p>
        </div>
        <dl>
          <div><dt>Safe speed now</dt><dd>{safe} km/h</dd></div>
          <div><dt>Vehicles counted</dt><dd>{sum.count}</dd></div>
          <div><dt>Too fast</dt><dd>{sum.count ? `${round(sum.overShare * 100)}%` : '–'}</dd></div>
        </dl>
      </section>

      <div className="road-scroll"><canvas ref={canvas} className="film" style={{ minWidth: 720, height: 270 }} role="img" aria-label="A road seen from the side. Vehicles pass sensor A, sensor B and a display post that shows their speed." /></div>
      <p className="small film-row">Played {FAST} times faster than real life. The vehicles are made up for the demo.</p>

      <div className="cols">
        <section className="panel">
          <h3>Road and conditions</h3>
          <label className="field"><span>Posted speed limit</span>
            <select value={limit} onChange={e => setLimit(+e.target.value)}>
              {Object.entries(LIMITS).reverse().map(([v, name]) => <option key={v} value={v}>{v} km/h: {name}</option>)}
            </select>
          </label>
          <div className="row">
            {['day', 'night', 'fog'].map(l => (
              <label className="check" key={l}><input type="radio" name="light" checked={light === l} onChange={() => setLight(l)} /> {l[0].toUpperCase() + l.slice(1)}</label>
            ))}
            <label className="check"><input type="checkbox" checked={wet} onChange={e => setWet(e.target.checked)} /> Wet road</label>
          </div>
          <label className="field"><span>Average traffic speed <b>{average} km/h</b></span>
            <input type="range" min="40" max="120" value={average} onChange={e => setAverage(+e.target.value)} />
          </label>
          <div className="row">
            <button className="main" onClick={speeding}>Send a speeding truck</button>
            <button onClick={() => { setLog([]); setLast(null); }}>Clear the count</button>
          </div>
          <p>Safe speed = the highest speed at which a driver can still stop within what they can see.
            In fog or on a wet road it drops below the posted limit, so the sign asks for less.</p>
          <p className="small">Assumptions: drivers see 250 m by day, 120 m at night, 60 m in fog; reaction 1.5 s; 7 of 10 warned drivers slow down.</p>
        </section>

        <section className="panel">
          <h3>What the posts measured</h3>
          <dl className="score">
            <div><dt>Average</dt><dd>{sum.average ? round(sum.average) : '–'}</dd></div>
            <div><dt>85th percentile</dt><dd>{sum.p85 ? round(sum.p85) : '–'}</dd></div>
            <div><dt>Obeyed the sign</dt><dd>{fast.length ? `${slowed}/${fast.length}` : '–'}</dd></div>
          </dl>
          <p className="small">85th percentile: 85 of 100 vehicles are slower than this. Road engineers use it to check whether a limit fits the road.</p>
          {log.length > 0 && (
            <div className="scroll tall"><table>
              <thead><tr><th>Time</th><th>Vehicle</th><th className="num">Speed</th><th>Result</th></tr></thead>
              <tbody>
                {log.slice(0, 8).map(r => (
                  <tr key={r.n}>
                    <td>{r.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</td>
                    <td>{r.heavy ? 'Truck or bus' : 'Car'}</td>
                    <td className="num">{round(r.kmh)} km/h</td>
                    <td className={r.verdict === 'ok' ? 'good' : 'bad'}>{{ ok: 'OK', over: 'Too fast', danger: 'Far too fast' }[r.verdict]}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </section>
      </div>

      <section className="panel">
        <h3>Overspeed hotspot report <span className="tag">Invented demo data</span></h3>
        <p>Every post keeps counting. Over weeks this shows where and when drivers are too fast, so police and NHAI know where to check speed, add rumble strips or lower the limit.</p>
        <div className="cols">
          <div><p className="lab">Share of vehicles too fast, by place (%)</p>
            <Bars rows={DEMO_PLACES} unit="%" label="Share too fast by place" highlight={r => r.value === Math.max(...DEMO_PLACES.map(p => p.value))} /></div>
          <div><p className="lab">Share of vehicles too fast, by time of day (%)</p>
            <Bars rows={DEMO_HOURS} unit="%" label="Share too fast by time of day" highlight={r => r.name === '00–06'} /></div>
        </div>
      </section>
    </>
  );
}

// ---- drawing ----
function draw(canvas, w, s, now) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d'), ratio = devicePixelRatio || 1;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const day = s.light === 'day', perM = width / END, X = m => m * perM;
  const ground = height - 70, lanes = [ground + 22, ground + 58];

  ctx.fillStyle = day ? '#c9d8dc' : s.light === 'fog' ? '#465155' : '#151b20'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = day ? '#8fa98a' : '#1d2825'; ctx.fillRect(0, ground - 14, width, 14);
  ctx.fillStyle = day ? '#59646a' : '#2d3539'; ctx.fillRect(0, ground - 2, width, 74);
  ctx.fillStyle = day ? '#e9eeee' : '#8d979a';
  for (let m = 0; m < END; m += 12) ctx.fillRect(X(m), ground + 31, 5 * perM, 2);

  // the measured stretch between A and B
  ctx.fillStyle = 'rgba(255,200,40,.10)'; ctx.fillRect(X(A), ground - 2, X(B) - X(A), 72);
  ctx.font = '600 15px Barlow, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = day ? '#1c2427' : '#f1f4f3';
  ctx.fillText(`← ${SENSOR_GAP_M} m: time A to B gives the speed →`, (X(A) + X(B)) / 2, ground - 104);

  for (const [m, name] of [[A, 'Sensor A'], [B, 'Sensor B']]) {
    ctx.fillStyle = day ? '#5b676c' : '#9aa5a8'; ctx.fillRect(X(m) - 2, ground - 54, 4, 52);
    const seen = w.cars.some(c => c.x >= m && c.x - c.len <= m);
    ctx.fillStyle = seen ? '#ffb300' : '#4a5458'; ctx.beginPath(); ctx.arc(X(m), ground - 58, 7, 0, 7); ctx.fill();
    ctx.fillStyle = day ? '#1c2427' : '#f1f4f3'; ctx.fillText(name, X(m), ground - 74);
  }

  // display post with the speed
  const sx = X(SIGN), top = ground - 128;
  ctx.fillStyle = day ? '#5b676c' : '#9aa5a8'; ctx.fillRect(sx - 3, top + 66, 6, ground - top - 66);
  ctx.fillStyle = '#0d1113'; ctx.beginPath(); ctx.roundRect(sx - 62, top, 124, 66, 8); ctx.fill();
  if (w.sign) {
    const blink = w.sign.verdict !== 'ok' && Math.floor(now / 300) % 2 === 0;
    const color = w.sign.verdict === 'ok' ? '#5fe08f' : w.sign.verdict === 'over' ? '#ffb300' : '#ff5a43';
    if (w.sign.verdict !== 'ok' && blink) {
      const g = ctx.createRadialGradient(sx, top + 33, 0, sx, top + 33, 110);
      g.addColorStop(0, 'rgba(255,179,0,.55)'); g.addColorStop(1, 'rgba(255,179,0,0)');
      ctx.fillStyle = g; ctx.fillRect(sx - 110, top - 77, 220, 220);
      ctx.fillStyle = '#0d1113'; ctx.beginPath(); ctx.roundRect(sx - 62, top, 124, 66, 8); ctx.fill();
    }
    ctx.fillStyle = color; ctx.font = '700 30px Barlow, sans-serif'; ctx.fillText(`${Math.round(w.sign.kmh)}`, sx, top + 33);
    ctx.font = '700 15px Barlow, sans-serif';
    ctx.fillText(w.sign.verdict === 'ok' ? 'THANK YOU' : blink ? 'SLOW DOWN' : `LIMIT ${s.safe}`, sx, top + 55);
  } else {
    ctx.fillStyle = '#5fe08f'; ctx.font = '700 15px Barlow, sans-serif'; ctx.fillText(`SAFE SPEED`, sx, top + 28); ctx.font = '700 24px Barlow, sans-serif'; ctx.fillText(`${s.safe}`, sx, top + 55);
  }

  // vehicles, with their measured speed above them (a label is skipped if it would cover another)
  const labels = [];
  for (const c of w.cars) {
    const x = X(c.x), y = lanes[c.lane], len = c.len * perM * (c.heavy ? 3.2 : 4.2); // drawn larger than real, so they are easy to see
    const braking = c.warned && c.obeys && c.v > s.safe / 3.6 && c.x > SIGN - 70;
    drawVehicle(ctx, { x, y, len, heavy: c.heavy, index: c.n, dark: !day, brake: braking, hit: false });
    if (c.measured !== null && c.x < END) {
      const label = `${Math.round(c.v * 3.6)} km/h`, bad = c.v * 3.6 > s.safe + 0.5; // green once it is at a safe speed
      ctx.font = '600 14px Barlow, sans-serif';
      const wide = ctx.measureText(label).width + 14, mid = Math.max(wide / 2, x - len / 2), hy = y - len * (c.heavy ? 0.3 : 0.4) - 24;
      if (labels.some(o => Math.abs(o.mid - mid) < (o.wide + wide) / 2 + 4 && Math.abs(o.hy - hy) < 30)) continue;
      labels.push({ mid, wide, hy });
      ctx.fillStyle = bad ? '#a3200d' : '#0b5d3b'; ctx.beginPath(); ctx.roundRect(mid - wide / 2, hy, wide, 20, 5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(label, mid, hy + 15);
    }
  }
}
