// Real traffic test: HaltWave's stop detector running on REAL recorded vehicles.
// Data: NGSIM I-80, Emeryville, California, 13 April 2005 (US FHWA, public domain), lane 2.
// The replay is 140 s of a stop-and-go jam. The detector is the same code as the server and the ESP32.
// The full numbers come from scripts/real_traffic_test.py on the whole 27 minutes of data.
import { useEffect, useRef, useState } from 'react';
import { StopDetector } from '../../server/detector.js';
import { drawVehicle } from './vehicles.js';
import Bars from './Bars.jsx';
import replay from '../../data/real_traffic/i80_lane2_replay.json';
import results from '../../data/real_traffic/results.json';

const POSTS = [50, 150, 250, 350, 450]; // virtual sensor posts, metres along the road
const FAST = 4;                         // replay runs 4x faster than real life
const SIDE_CM = id => 10 + ((id * 7) % 15); // each vehicle's side distance as the sensor sees it

// One frame of the data -> list of vehicles
const unpack = f => {
  const cars = [];
  for (let i = 0; i < f.length; i += 5) cars.push({ id: f[i], y: f[i + 1] / 10, len: f[i + 2] / 10, kmh: f[i + 3] / 10, heavy: f[i + 4] === 3 });
  return cars;
};
const FRAMES = replay.frames.map(unpack);

export default function RealTraffic() {
  const [threshold, setThreshold] = useState(10);
  const [playing, setPlaying] = useState(true);
  const [view, setView] = useState({ frame: 0, alerts: 0, states: POSTS.map(() => 'SAFE') });
  const canvas = useRef(null);
  const sim = useRef(null);
  const play = useRef(playing);
  play.current = playing;

  // (Re)start the replay with a fresh detector on every post
  const restart = th => {
    sim.current = { clock: 0, frame: -1, alerts: 0, dets: POSTS.map(() => new StopDetector({ thresholdMs: th * 1000 })), states: POSTS.map(() => 'SAFE') };
  };
  useEffect(() => restart(threshold), [threshold]);

  useEffect(() => {
    let raf, before = performance.now();
    const step = now => {
      const s = sim.current, dt = Math.min(0.1, (now - before) / 1000) * FAST;
      before = now;
      if (s && play.current) {
        s.clock += dt;
        const want = Math.min(FRAMES.length - 1, Math.floor(s.clock / replay.dt));
        while (s.frame < want) {                 // feed every frame to the detectors, in order
          s.frame++;
          const cars = FRAMES[s.frame], ms = Math.round(s.frame * replay.dt * 1000);
          POSTS.forEach((p, i) => {
            const car = cars.find(c => c.y - c.len <= p && c.y >= p);
            const before = s.states[i];
            s.states[i] = s.dets[i].update(car ? SIDE_CM(car.id) : null, ms);
            if (s.states[i] === 'HAZARD' && before !== 'HAZARD') s.alerts++;
          });
        }
        if (s.frame >= FRAMES.length - 1) restart(threshold);
        setView({ frame: Math.max(0, s.frame), alerts: s.alerts, states: [...s.states] });
      }
      draw(canvas.current, FRAMES[Math.max(0, sim.current?.frame ?? 0)], sim.current?.states ?? [], now);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [threshold]);

  const r = results;
  const second = Math.round(view.frame * replay.dt);
  const stopped = FRAMES[view.frame].filter(c => c.kmh < 2).length;

  return (
    <>
      <div className="head">
        <h2>Real traffic test</h2>
        <p>HaltWave's stop detector on <b>{r.vehicles} real vehicles</b> recorded on a jammed highway (NGSIM I-80, USA). Five virtual posts, 100 m apart, watch the road. The same code runs in the dashboard and on the ESP32.</p>
      </div>

      <section className="status safe">
        <div>
          <h2>{r.falseAlarms} false alarms in {r.sensorPasses.toLocaleString('en-IN')} vehicle passes</h2>
          <p>Stop-and-go traffic: vehicles stopped over a sensor {r.fullStopsOverSensor} times, but only {r.realLongStays} stood there for {r.thresholdS} s or more. HaltWave alerted for {r.found === r.realLongStays ? 'exactly that one' : `${r.found} of them`}.</p>
        </div>
        <dl>
          <div><dt>Real stops found</dt><dd>{r.found} of {r.realLongStays}</dd></div>
          <div><dt>Speed within 1 km/h</dt><dd>{r.speedWithin1Kmh} of {r.speedChecks}</dd></div>
        </dl>
      </section>

      <div className="road-scroll"><canvas ref={canvas} className="film" style={{ minWidth: 760, height: 210 }} role="img"
        aria-label="Replay of real vehicles on a highway with five sensor posts. Posts turn yellow while checking a standing vehicle and red when they raise an alert." /></div>
      <div className="row film-row">
        <button className="main" onClick={() => setPlaying(p => !p)}>{playing ? 'Pause' : 'Play'}</button>
        <span>Alert after</span>
        {[2, 4, 10].map(s => (
          <label className="check" key={s}><input type="radio" name="th" checked={threshold === s} onChange={() => setThreshold(s)} /> {s} s{s === 10 ? ' (real road)' : ''}</label>
        ))}
        <span className="small">Second {second} of {Math.round((FRAMES.length - 1) * replay.dt)} · {stopped} vehicles standing now · alerts in this replay: <b>{view.alerts}</b> · played {FAST}× faster</span>
      </div>

      <div className="cols">
        <section className="panel">
          <h3>Why HaltWave waits 10 seconds</h3>
          <p>In a jam, vehicles stop and start all the time. A short wait would flash the lights again and again, and drivers would learn to ignore them.</p>
          <p className="lab">Alerts in the whole recording ({r.minutes} min), by waiting time</p>
          <Bars rows={r.alertsByThreshold.map(a => ({ name: `${a.seconds} s`, value: a.alerts }))} unit="" label="Alerts by waiting time" highlight={row => row.name === `${r.thresholdS} s`} />
          <p className="small">Same vehicles, same sensors. Only the waiting time changes.</p>
        </section>

        <section className="panel planner">
          <h3>Speed check on real vehicles</h3>
          <dl className="score">
            <div><dt>Vehicles timed</dt><dd>{r.speedChecks}</dd></div>
            <div><dt>Typical error</dt><dd>{r.speedErrorMedianKmh} km/h</dd></div>
            <div><dt>95% within</dt><dd>{r.speedError95Kmh} km/h</dd></div>
          </dl>
          <p>Each vehicle was timed between two sensors 100 m apart, reading every 0.1 s, and compared with its exact crossing times. {r.speedChecks - r.speedWithin1Kmh} vehicles were off by more, because of gaps in their recorded track.</p>
        </section>
      </div>

      <section className="panel">
        <h3>What this test does and does not show</h3>
        <ul>
          <li><b>Shows:</b> in real stop-and-go traffic the detector stays quiet, and it alerts when a vehicle really stands still for {r.thresholdS} s. Timing two sensors gives the true speed.</li>
          <li><b>Does not show:</b> a real breakdown (the recording has none; the firmware simulation tests that), Indian mixed traffic without lane discipline, rain, fog or night. These need the road pilot.</li>
          <li>Data: NGSIM I-80, Emeryville, California, 13 April 2005, US Federal Highway Administration, public domain. Reproduce: <code>python scripts/real_traffic_test.py</code>.</li>
        </ul>
      </section>
    </>
  );
}

function draw(canvas, cars, states, now) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d'), ratio = devicePixelRatio || 1;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (canvas.width !== Math.round(width * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const M = replay.roadMetres, X = m => 20 + (m / M) * (width - 40), ground = height - 74, lane = ground + 36;

  ctx.fillStyle = '#151b20'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#2d3539'; ctx.fillRect(0, ground, width, 74);
  ctx.fillStyle = '#8d979a';
  for (let m = 0; m < M; m += 12) ctx.fillRect(X(m), ground + 6, 12, 2), ctx.fillRect(X(m), ground + 66, 12, 2);
  ctx.font = '600 14px Barlow, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#c9d3d1';
  ctx.fillText('Traffic this way ›', 24, ground + 26);

  // vehicles: real positions and lengths (drawn a little taller so they are easy to see)
  for (const c of cars) {
    const len = Math.max(10, (c.len / M) * (width - 40) * 1.9);
    drawVehicle(ctx, { x: X(c.y), y: lane + 14, len, heavy: c.heavy, index: c.id, dark: true, brake: c.kmh < 15, hit: false });
  }

  // posts: grey = clear, yellow = checking a standing vehicle, red = alert; the post behind an alert flashes amber
  const blink = Math.floor(now / 300) % 2 === 0;
  POSTS.forEach((p, i) => {
    const st = states[i] || 'SAFE', behind = states[i + 1] === 'HAZARD';
    const x = X(p);
    ctx.fillStyle = '#9aa5a8'; ctx.fillRect(x - 2, ground - 56, 4, 56);
    let color = '#4a5458';
    if (st === 'CHECKING') color = '#f5b700';
    if (st === 'HAZARD') color = '#ff5a43';
    if (behind && st !== 'HAZARD' && blink) color = '#ffb300';
    if (color !== '#4a5458') {
      const g = ctx.createRadialGradient(x, ground - 64, 0, x, ground - 64, 46);
      g.addColorStop(0, color + 'aa'); g.addColorStop(1, color + '00');
      ctx.fillStyle = g; ctx.fillRect(x - 46, ground - 110, 92, 92);
    }
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, ground - 64, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#f1f4f3'; ctx.textAlign = 'center'; ctx.font = '600 13px Barlow, sans-serif';
    ctx.fillText(`${p} m`, x, ground - 84);
    ctx.font = '500 12px Barlow, sans-serif'; ctx.fillStyle = '#9fb0ad';
    ctx.fillText(st === 'HAZARD' ? 'ALERT' : st === 'CHECKING' ? 'checking' : behind ? 'warning' : '', x, ground - 100);
  });
}
