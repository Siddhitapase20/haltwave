import { useEffect, useMemo, useRef, useState } from 'react';
import { compare, drive, makeDrivers, warnDistance, SIGHT, GRIP, SLOW_TO, AWAY_SIGHT } from './sim.js';
import PileUp from './PileUp.jsx';
import { drawBurst, drawVehicle } from './vehicles.js';

const START = { speed: 75, reaction: 1.5, obey: 70, works: 80, away: 10, flow: 900, road: 'dry', light: 'night' };
const SHOW = 8, FAST = 8; // show 8 drivers, 8 times faster than real life

export default function Simulator() {
  const [s, setS] = useState(START);
  const [playing, setPlaying] = useState(0); // a new number starts a new film
  const [many, setMany] = useState(true);
  const result = useMemo(() => compare(s), [s]);
  const set = change => { setS({ ...s, ...change }); setPlaying(0); };
  const fewer = result.without.failed ? Math.round(100 * (1 - result.with.failed / result.without.failed)) : 0;

  const controls = (
        <section className="panel">
          <h3>Change the conditions</h3>
          <Range label="Average speed" unit="km/h" min={40} max={110} value={s.speed} on={v => set({ speed: v })} />
          <Range label="Reaction time" unit="s" min={1} max={2.5} step={0.1} value={s.reaction} on={v => set({ reaction: v })} />
          <Range label="Drivers who obey the lights" unit="%" min={0} max={100} value={s.obey} on={v => set({ obey: v })} />
          <Range label="Times the system works" unit="%" min={0} max={100} value={s.works} on={v => set({ works: v })} />
          <div className="row">
            <Pick label="Road" value={s.road} options={{ dry: 'Dry', wet: 'Wet' }} on={v => set({ road: v })} />
            <Pick label="Light" value={s.light} options={{ day: 'Day', night: 'Night', fog: 'Fog' }} on={v => set({ light: v })} />
          </div>
          <Range label="Sleepy or distracted drivers" unit="%" min={0} max={40} value={s.away} on={v => set({ away: v })} />
          {many && <Range label="Traffic" unit="vehicles an hour" min={300} max={1500} step={100} value={s.flow} on={v => set({ flow: v })} />}
        </section>
  );

  return (
    <>
      <div className="head">
        <h2>{many ? 'The road is blocked and vehicles keep coming' : 'Same drivers, same stopped truck, with and without HaltWave'}</h2>
        <p>This is a computer simulation. It is not a result from a real road.</p>
        <div className="row">
          <button aria-pressed={many} className="toggle" onClick={() => setMany(true)}>Many vehicles (pile-up)</button>
          <button aria-pressed={!many} className="toggle" onClick={() => setMany(false)}>One driver at a time</button>
        </div>
      </div>

      {many ? <PileUp s={s} controls={controls} /> : <>
      <Film s={s} run={playing} />
      <div className="row film-row">
        <button className="main" onClick={() => setPlaying(playing + 1)}>{playing ? 'Play again' : `Play ${SHOW} drivers`}</button>
        <span className="small">Played {FAST} times faster than real life.</span>
      </div>

      <div className="cols">
        <section className="panel">
          <h3>Out of 1,000 drivers, how many could not stop in time?</h3>
          <Result name="Without HaltWave" r={result.without} n={result.n} kind="bad" />
          <Result name="With HaltWave" r={result.with} n={result.n} kind="good" />
          <p>{result.without.failed === 0
            ? 'Everyone can stop in these conditions, so a warning changes nothing.'
            : <><b>{fewer}% fewer</b> in this simulation. The answer depends mostly on how many drivers obey the lights.</>}</p>
        </section>

        {controls}
      </div>
      </>}

      <section className="panel">
        <h3>What we assumed</h3>
        <ul className="plain">
          <li>Average speed starts at 75 km/h. A study of Indian four-lane highways gives 87 km/h for the 85th percentile, with a spread of 11.35 km/h between places. 75 is our estimate from those two numbers.</li>
          <li>An unlit truck is noticed from {SIGHT.day} m by day, {SIGHT.night} m at night and {SIGHT.fog} m in fog. These are our assumptions.</li>
          <li>Hard braking uses a grip of {GRIP.dry} on a dry road and {GRIP.wet} on a wet road.</li>
          <li>Some drivers are sleepy or distracted. They notice a stopped vehicle only from {AWAY_SIGHT} m, unless the lights wake them. A fully sleeping driver would not be helped.</li>
          <li>A driver who obeys slows gently to {SLOW_TO} km/h. The share who obey is our guess, so test it in a pilot.</li>
          <li>The system works 80% of the time, which is the minimum detection target used for UK smart motorways.</li>
          <li>In the pile-up, one in four vehicles is a truck with weaker brakes. A truck that hits a queue can push many cars. We count only direct hits, so real pile-ups can be bigger.</li>
          <li>Nobody steers around the truck. Real drivers sometimes can, so real crashes would be fewer in both cases.</li>
        </ul>
      </section>
    </>
  );
}

function Result({ name, r, n, kind }) {
  return (
    <div className="result" title={`${name}: ${r.failed} of ${n} could not stop. Average speed at impact ${Math.round(r.impact)} km/h.`}>
      <div className="result-top"><span>{name}</span><b>{r.failed}</b></div>
      <div className="track"><div className={'fill ' + kind} style={{ width: `${(100 * r.failed) / n}%` }} /></div>
      <p className="small">{r.failed ? `Average speed at impact: ${Math.round(r.impact)} km/h` : 'No impacts'}</p>
    </div>
  );
}

function Range({ label, unit, value, on, ...rest }) {
  return (
    <label className="field"><span>{label} <b>{value} {unit}</b></span>
      <input type="range" value={value} onChange={e => on(+e.target.value)} {...rest} /></label>
  );
}
function Pick({ label, value, options, on }) {
  return (
    <label className="check">{label}
      <select value={value} onChange={e => on(e.target.value)}>
        {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select></label>
  );
}

// ---- The moving picture ----
function Film({ s, run }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d');
    const drivers = makeDrivers(SHOW, s, 100 + run);
    const runs = drivers.map(d => [drive(d, s, false, true), drive(d, s, true, true)]);
    const lengths = runs.map(([a, b]) => Math.max(a.time, b.time) / FAST + 0.7);
    const done = [[], []];
    let frame, began = null, index = 0, finished = run === 0;

    const draw = now => {
      const ratio = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      began ??= now;
      let t = (now - began) / 1000;
      if (!finished && t > lengths[index]) {
        runs[index].forEach((r, i) => done[i].push(r));
        index++; began = now; t = 0;
        if (index >= SHOW) finished = true;
      }
      [0, 1].forEach(i => road(ctx, w, h / 2, i, s, finished ? null : runs[index][i], t * FAST, done[i], now));
      if (!finished) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    const redraw = () => finished && requestAnimationFrame(draw);
    addEventListener('resize', redraw);
    document.fonts?.ready.then(redraw);
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', redraw); };
  }, [s, run]);

  return <canvas ref={ref} className="film" role="img" aria-label="Two roads. The top road has no warning. The lower road has HaltWave lights before the stopped truck." />;
}

function road(ctx, w, h, i, s, run, t, done, now) {
  const top = i * h, ground = top + h - 34, truckX = w - 84, perM = (truckX - 10) / 650;
  const X = left => truckX - left * perM;
  const day = s.light === 'day', ink = day ? '#1c2427' : '#f1f4f3';
  const font = (px, bold) => `${bold ? 600 : 500} ${px}px Barlow, sans-serif`;

  ctx.fillStyle = day ? '#b9c7c6' : s.light === 'fog' ? '#3b4548' : '#171d20';
  ctx.fillRect(0, top, w, h);
  ctx.fillStyle = day ? '#59646a' : '#2a3134';
  ctx.fillRect(0, ground - 22, w, 34);
  if (i) { ctx.fillStyle = '#eef1ee'; ctx.fillRect(0, top - 2, w, 4); }

  ctx.textAlign = 'left'; ctx.fillStyle = ink; ctx.font = font(16, true);
  ctx.fillText(i ? 'With HaltWave' : 'Without HaltWave', 14, top + 26);

  // result so far: tick = stopped, cross = could not stop
  done.forEach((r, k) => {
    const x = 22 + k * 22, y = top + 46;
    ctx.strokeStyle = r.stopped ? (day ? '#0b5d3b' : '#5fd39b') : (day ? '#a3200d' : '#ff8d7a'); ctx.lineWidth = 3; ctx.beginPath();
    if (r.stopped) { ctx.moveTo(x - 6, y); ctx.lineTo(x - 2, y + 5); ctx.lineTo(x + 6, y - 5); }
    else { ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); }
    ctx.stroke();
  });

  if (i) {
    const posts = warnDistance(s) / 100;
    for (let p = 1; p <= posts; p++) {
      const x = X(p * 100), on = !run || Math.floor(now / 220 + p) % 2 === 0;
      if (on) {
        const g = ctx.createRadialGradient(x, ground - 46, 0, x, ground - 46, 30);
        g.addColorStop(0, 'rgba(255,179,0,.7)'); g.addColorStop(1, 'rgba(255,179,0,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 30, ground - 76, 60, 60);
      }
      ctx.fillStyle = '#9aa5a8'; ctx.fillRect(x - 1.5, ground - 42, 3, 20);
      ctx.fillStyle = on ? '#ffb300' : '#6b5a2a';
      ctx.beginPath(); ctx.arc(x, ground - 46, 6, 0, 7); ctx.fill();
    }
  }

  // the stopped truck: no lights, so it is hard to see
  drawVehicle(ctx, { x: truckX + 72, y: ground + 1, len: 70, heavy: true, index: 0 });

  if (!run) return;
  const at = run.path[Math.min(run.path.length - 1, Math.floor(t / 0.05))];
  const over = t >= run.time, x = X(at.left);
  if (!day) {
    const reach = 60 * perM, g = ctx.createLinearGradient(x, 0, x + reach, 0);
    g.addColorStop(0, 'rgba(255,245,210,.55)'); g.addColorStop(1, 'rgba(255,245,210,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, ground - 10); ctx.lineTo(x + reach, ground - 20); ctx.lineTo(x + reach, ground + 4); ctx.lineTo(x, ground - 4); ctx.fill();
  }
  drawVehicle(ctx, { x, y: ground + 1, len: 40, heavy: false, index: 2, brake: over || at.v < (run.path[Math.max(0, Math.floor(t / 0.05) - 1)]?.v ?? at.v) });
  if (over && !run.stopped) drawBurst(ctx, x, ground - 10, 18);

  ctx.textAlign = 'right'; ctx.font = font(16, true); ctx.fillStyle = ink;
  ctx.fillText(over ? (run.stopped ? 'Stopped in time' : `Could not stop: ${Math.round(run.impact)} km/h at impact`) : `${Math.round(at.v)} km/h`, w - 14, top + 26);
}
