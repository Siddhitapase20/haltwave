import { useEffect, useRef, useState } from 'react';
import { comparePileUps, findExample, pileUp, FRAME, MODES, VEHICLES } from './pileup.js';
import { drawBurst, drawVehicle } from './vehicles.js';

const NAMES = { none: 'No warning', fixed: 'Lights at one place', moving: 'HaltWave: warning moves with the queue' };
const FAST = 2.5, RUNS = 60;

export default function PileUp({ s, controls }) {
  const [result, setResult] = useState(null);
  const [run, setRun] = useState(0);
  const [missing, setMissing] = useState(false);

  // This is heavy work, so wait until the slider stops moving
  useEffect(() => {
    setRun(0);
    const wait = setTimeout(() => setResult(comparePileUps(s, RUNS)), 200);
    return () => clearTimeout(wait);
  }, [s]);

  const most = result ? Math.max(0.1, ...MODES.map(m => result[m].crashed)) : 1;
  return (
    <>
      <Film s={s} run={run} onMissing={setMissing} />
      <div className="row film-row">
        <button className="main" onClick={() => setRun(run + 1)}>{run ? 'Play another example' : 'Play an example'}</button>
        <span className="small">{missing
          ? 'No crash to show in these conditions. Try night, fog or more distracted drivers.'
          : 'Watch the vehicle with the speed label. It is the same driver on all three roads.'}</span>
      </div>
      <p className="small film-row">Examples are picked to show the difference. The fair result is the average below.</p>
      <div className="cols">
        <section className="panel">
          <h3>Vehicles in a crash, out of {VEHICLES}</h3>
          {result ? MODES.map(m => (
            <div className="result" key={m}>
              <div className="result-top"><span>{NAMES[m]}</span><b>{result[m].crashed.toFixed(1)}</b></div>
              <div className="track"><div className={'fill ' + (m === 'moving' ? 'good' : m === 'none' ? 'bad' : 'mid')} style={{ width: `${(100 * result[m].crashed) / most}%` }} /></div>
            </div>
          )) : <p>Calculating…</p>}
          <p>Average of {RUNS} simulated blockages. Small differences can be chance.</p>
          <p>When the queue grows past the first light, drivers meet the last car <b>before</b> they meet the warning. So the warning has to move back too.</p>
        </section>
        {controls}
      </div>
    </>
  );
}

function Film({ s, run, onMissing }) {
  const ref = useRef(null);

  useEffect(() => {
    let frame, stopped = false, redraw = () => {};
    // Looking for a good example is heavy work, so wait until the slider stops
    const wait = setTimeout(() => {
      const example = findExample(s, 1000 + run * 1000);
      onMissing(!example);
      if (!example || stopped) return;
      const { stream, k } = example;
      const films = MODES.map(m => pileUp(stream, s, m, true));
      const endOf = v => v.hitAt ?? v.stopAt;
      const ends = MODES.map(m => endOf(example[m][k]));
      const start = Math.max(0, Math.min(...ends) - 13), end = Math.max(...ends) + 3;
      const cameras = films.map(() => null);
      const canvas = ref.current, ctx = canvas.getContext('2d');
      let began = null;

      const draw = now => {
        const ratio = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
        if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        began ??= now;
        const t = run ? Math.min(end, start + ((now - began) / 1000) * FAST) : start;
        films.forEach((film, i) => { cameras[i] = lane(ctx, w, h / 3, i, film, t, s, now, stream, k, example[MODES[i]][k], cameras[i]); });
        if (run && t < end) frame = requestAnimationFrame(draw);
      };
      redraw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
      redraw();
      addEventListener('resize', redraw);
      document.fonts?.ready.then(() => !stopped && redraw());
    }, 250);
    return () => { stopped = true; clearTimeout(wait); cancelAnimationFrame(frame); removeEventListener('resize', redraw); };
  }, [s, run]);

  return <canvas ref={ref} className="film tall-film" role="img" aria-label="Three roads seen from the side with the same vehicles: no warning, lights at one place, and a warning that moves back with the queue." />;
}

// Draws one road. The camera stays at the end of the queue. Returns the camera position.
function lane(ctx, w, h, i, film, t, s, now, stream, k, fate, camera) {
  const top = i * h, ground = top + h - 34, perM = Math.max(5, w / 122);
  const day = s.light === 'day', ink = day ? '#1c2427' : '#f1f4f3';
  const at = Math.min(film.frames.length - 1, t / FRAME), a = film.frames[Math.floor(at)], b = film.frames[Math.min(film.frames.length - 1, Math.floor(at) + 1)];
  const part = at % 1;
  const cars = a.cars.map(([x, v, hit, heavy], n) => ({ x: x + ((b.cars[n]?.[0] ?? x) - x) * part, v, hit, heavy, braking: v > 0.5 && (b.cars[n]?.[1] ?? v) < v - 0.02, n }));

  const target = -a.queue;
  const cam = camera === null ? target : camera + (target - camera) * 0.06;
  const X = m => w * 0.74 + (m - cam) * perM;

  // sky, road and trees that move with the camera
  ctx.save(); ctx.beginPath(); ctx.rect(0, top, w, h); ctx.clip();
  ctx.fillStyle = day ? '#c9d8dc' : s.light === 'fog' ? '#465155' : '#151b20'; ctx.fillRect(0, top, w, h);
  ctx.fillStyle = day ? '#8fa98a' : s.light === 'fog' ? '#3b4845' : '#1d2825'; ctx.fillRect(0, ground - 14, w, 14);
  for (let m = Math.floor((cam - 200) / 23) * 23; m < cam + 120; m += 23) {
    const x = X(m), size = 9 + (Math.abs(m * 7) % 9);
    ctx.beginPath(); ctx.arc(x, ground - 14 - size * 0.5, size, 0, 7); ctx.fill();
  }
  ctx.fillStyle = day ? '#59646a' : '#2d3539'; ctx.fillRect(0, ground - 5, w, 39);
  ctx.fillStyle = day ? '#e9eeee' : '#8d979a';
  for (let m = Math.floor((cam - 200) / 12) * 12; m < cam + 120; m += 12) ctx.fillRect(X(m), ground + 9, 5 * perM, 2);

  // warning posts, one every 100 m
  if (i) for (let m = -1000; m <= -100; m += 100) {
    const x = X(m), active = a.from !== null && m >= a.from, lit = active && Math.floor(now / 260 - m / 100) % 2 === 0;
    if (x < -60 || x > w + 60) continue;
    ctx.fillStyle = day ? '#5b676c' : '#9aa5a8'; ctx.fillRect(x - 2, ground - 58, 4, 54);
    if (lit) {
      const g = ctx.createRadialGradient(x, ground - 64, 0, x, ground - 64, 46);
      g.addColorStop(0, 'rgba(255,179,0,.85)'); g.addColorStop(1, 'rgba(255,179,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 46, ground - 110, 92, 92);
    }
    ctx.fillStyle = lit ? '#ffb300' : active ? '#a87f17' : '#4a5458';
    ctx.beginPath(); ctx.arc(x, ground - 64, 9, 0, 7); ctx.fill();
  }

  // vehicles, the front of the queue first
  for (const c of cars) {
    const x = X(c.x), len = (stream[c.n].length + (c.heavy ? 0.8 : 1.2)) * perM;
    if (x < -20 || x - len > w + 20) continue;
    drawVehicle(ctx, { x, y: ground + 3, len, heavy: c.heavy, index: c.n, dark: !day, brake: c.braking, hit: c.hit });
  }
  const me = cars[k], over = fate.hitAt !== null ? t >= fate.hitAt : fate.stopAt !== null && t >= fate.stopAt;
  if (me) {
    const x = X(me.x), len = stream[k].length * perM, high = ground - len * (me.heavy ? 0.3 : 0.4);
    if (over && fate.hitAt !== null) drawBurst(ctx, x, ground - 14, 26);
    ctx.textAlign = 'center'; ctx.font = '600 15px Barlow, sans-serif';
    const text = over ? '' : `${Math.round(me.v * 3.6)} km/h`;
    if (text && x > 0) {
      const mid = Math.max(34, x - len / 2);
      ctx.fillStyle = '#1c2427'; ctx.beginPath(); ctx.roundRect(mid - 34, high - 25, 68, 21, 5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(text, mid, high - 10);
    }
  }

  // names and result
  ctx.font = '600 17px Barlow, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = ink;
  ctx.fillText(NAMES[MODES[i]], 14, top + 25);
  const crashes = a.cars.filter(c => c[2]).length;
  ctx.font = '600 15px Barlow, sans-serif'; ctx.fillStyle = crashes ? (day ? '#a3200d' : '#ff8a75') : (day ? '#0b5d3b' : '#7fe0a8');
  ctx.fillText(crashes ? `Vehicles in a crash so far: ${crashes}` : 'No crash so far', 14, top + 46);
  if (over) {
    const bad = fate.hitAt !== null, words = bad ? `Crashed at ${Math.round(fate.impact)} km/h` : 'Stopped safely', wide = ctx.measureText(words).width + 24;
    ctx.fillStyle = bad ? '#a3200d' : '#0b5d3b'; ctx.beginPath(); ctx.roundRect(w - wide - 12, top + 8, wide, 27, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(words, w - wide, top + 27);
  } else if (w > 560) {
    ctx.font = '500 15px Barlow, sans-serif'; ctx.textAlign = 'right'; ctx.fillStyle = ink;
    ctx.fillText(`Queue: ${Math.round(a.queue)} m long`, w - 14, top + 25);
  }
  if (i) { ctx.fillStyle = '#eef1ee'; ctx.fillRect(0, top, w, 3); }
  ctx.restore();
  return cam;
}
