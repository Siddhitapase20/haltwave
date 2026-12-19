// What a driver coming towards the stop would see on a phone or car screen.
// This is an OPTIONAL extra: the roadside lights work for every driver without it.
// The screen gets the alert from the HaltWave server (for example through a navigation app),
// so it can warn earlier than the first light post.
import { useEffect, useRef, useState } from 'react';
import { safeSpeed } from '../../shared/speed.js';
import { METRES_PER_QUEUED_VEHICLE } from '../../shared/warning.js';

const START_M = 1500;   // the drive starts 1.5 km before the end of the queue
const ALERT_M = 1000;   // the screen warns from 1 km away
const STOP_GAP_M = 20;  // the driver aims to stop 20 m behind the last vehicle
const REACTION_S = 1.5; // assumption: time to start braking after the warning
const FAST = 3;         // the drive is played 3x faster than real life

const LINES = {
  en: {
    alert: m => `Warning. Stopped vehicle ${m} metres ahead. Slow down.`,
    near: 'Stopped vehicles very close. Brake now.',
    safe: 'You have stopped safely. Turn on your hazard lights.',
    clear: 'The road ahead is clear.',
  },
  hi: {
    alert: m => `सावधान। ${m} मीटर आगे गाड़ी रुकी है। धीरे चलें।`,
    near: 'रुकी गाड़ियाँ बहुत पास हैं। अभी ब्रेक लगाएँ।',
    safe: 'आप सुरक्षित रुक गए हैं। हैज़र्ड लाइट चालू करें।',
    clear: 'आगे रास्ता साफ़ है।',
  },
};

function speak(lang, text) {
  try {
    if (lang === 'off' || !('speechSynthesis' in window)) return;
    const voice = speechSynthesis.getVoices().find(v => v.lang.toLowerCase().startsWith(lang));
    const words = new SpeechSynthesisUtterance(voice || lang === 'en' ? text : LINES.en.clear);
    if (voice) words.voice = voice;
    words.lang = lang === 'hi' && voice ? 'hi-IN' : 'en-IN';
    speechSynthesis.cancel();
    speechSynthesis.speak(words);
  } catch { /* no voice on this computer: the screen still works */ }
}

export default function DriverView({ state }) {
  const { settings, plan } = state;
  const hazard = state.state === 'HAZARD';
  const queueM = hazard ? (state.queue - 1) * METRES_PER_QUEUED_VEHICLE : 0;
  const lightsFrom = Math.max(0, plan.distance - queueM); // first lit post, counted from the end of the queue
  const limit = safeSpeed({ limit: 100, wet: settings.wet, light: settings.night ? 'night' : 'day' });

  const [lang, setLang] = useState('off');
  const [view, setView] = useState({ d: START_M, v: settings.speed, stage: 'clear', seen: false });
  const car = useRef(null);
  const live = useRef({});
  live.current = { hazard, lightsFrom, speed: settings.speed, lang };

  const drive = () => {
    car.current = { d: START_M, v: settings.speed / 3.6, warnedAt: null, stage: 'clear', seen: false };
  };

  // When more vehicles stop behind, the end of the queue comes closer to the driver
  const lastQueue = useRef(state.queue);
  useEffect(() => {
    const added = (state.queue - lastQueue.current) * METRES_PER_QUEUED_VEHICLE;
    if (car.current && added > 0) car.current.d = Math.max(STOP_GAP_M, car.current.d - added);
    lastQueue.current = state.queue;
  }, [state.queue]);

  // A new stop starts a new drive towards it
  useEffect(() => { if (hazard) drive(); else { car.current = null; setView(v => ({ ...v, stage: 'clear', d: START_M })); } }, [hazard]);

  useEffect(() => {
    let frame, before = performance.now(), t = 0;
    const step = now => {
      const dt = Math.min(0.05, (now - before) / 1000) * FAST;
      before = now; t += dt;
      const c = car.current, L = live.current;
      if (c && L.hazard) {
        const old = c.stage;
        if (c.warnedAt === null && c.d <= ALERT_M) c.warnedAt = t;
        if (c.d <= L.lightsFrom) c.seen = true; // driving past the first flashing post
        const braking = c.warnedAt !== null && t - c.warnedAt >= REACTION_S;
        if (braking && c.v > 0) {
          const room = Math.max(1, c.d - STOP_GAP_M);
          const target = c.d > 300 ? 60 / 3.6 : 0;          // slow to 60 first, then stop
          const need = c.v > target ? (c.v * c.v - target * target) / (2 * Math.max(1, room - (target ? 200 : 0))) : 0;
          c.v = Math.max(target && c.d > 300 ? target : 0, c.v - Math.min(6, Math.max(need, 0.8)) * dt);
        }
        c.d = Math.max(STOP_GAP_M, c.d - c.v * dt);
        if (c.d <= STOP_GAP_M + 0.5) c.v = 0;
        c.stage = c.v === 0 ? 'stopped' : c.d <= 200 ? 'near' : c.warnedAt !== null ? 'alert' : 'clear';
        if (c.stage !== old) {
          const words = LINES[L.lang] || LINES.en;
          if (c.stage === 'alert') speak(L.lang, words.alert(Math.round(c.d / 50) * 50));
          if (c.stage === 'near') speak(L.lang, words.near);
          if (c.stage === 'stopped') speak(L.lang, words.safe);
        }
        setView({ d: c.d, v: c.v * 3.6, stage: c.stage, seen: c.seen });
      } else if (!c) {
        setView(v => (v.stage === 'clear' && v.v === L.speed ? v : { d: START_M, v: L.speed, stage: 'clear', seen: false }));
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, []);

  const { d, v, stage, seen } = view;
  const advice = stage === 'near' ? 0 : stage === 'alert' ? Math.min(limit, 60) : limit;
  const tooFast = stage !== 'stopped' && v > advice + 2;
  const look = {
    clear: ['ok', 'Road clear ahead', hazard ? 'HaltWave is watching the road' : 'No stopped vehicle reported'],
    alert: ['amber', `${state.vehicle === 'car' ? 'Stopped car' : 'Stopped truck'} ahead`, state.queue > 1 ? `Queue of ${state.queue} vehicles` : 'Lane blocked'],
    near: ['red', 'BRAKE NOW', 'Stopped vehicles very close'],
    stopped: ['ok', 'Stopped safely', 'Turn on your hazard lights'],
  }[stage];
  const shown = stage === 'stopped' ? `${Math.round(d)} m behind` : stage === 'clear' ? '' : `${d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m'}`;
  const along = Math.min(100, Math.max(0, (1 - (d - STOP_GAP_M) / (START_M - STOP_GAP_M)) * 100));
  const lightAt = Math.min(100, Math.max(0, (1 - (lightsFrom - STOP_GAP_M) / (START_M - STOP_GAP_M)) * 100));

  return (
    <section className="panel driver">
      <div className="driver-grid">
        <div className={'screen ' + look[0]} role="img" aria-label={`Driver screen: ${look[1]}. ${shown}`}>
          <div className="screen-top"><span>HaltWave alert</span><span>{settings.night ? 'Night' : 'Day'}{settings.wet ? ' · wet road' : ''}</span></div>
          <div className="screen-main">
            <div className="sign">{stage === 'clear' ? '✓' : stage === 'stopped' ? '✓' : '!'}</div>
            <div>
              <p className="big">{look[1]}</p>
              <p>{look[2]}{shown && <> · <b>{shown}</b></>}</p>
            </div>
          </div>
          <div className="trip" aria-hidden="true">
            <div className="trip-line" />
            {hazard && <div className="trip-lights" style={{ left: `${lightAt}%` }} title="First flashing post" />}
            {hazard && <div className="trip-stop">▮▮</div>}
            <div className="trip-car" style={{ left: `${hazard ? along : 0}%` }}>▶</div>
          </div>
          <div className="speeds">
            <div className={tooFast ? 'bad' : ''}><span>Your speed</span><b>{Math.round(v)}</b><small>km/h</small></div>
            <div><span>{stage === 'near' ? 'Stop' : 'Safe speed'}</span><b>{stage === 'near' ? '0' : advice}</b><small>km/h</small></div>
          </div>
          {tooFast && <p className="slow">▼ SLOW DOWN</p>}
        </div>

        <div>
          <h3>What the driver sees</h3>
          <p>An extra for drivers with a phone or a connected car. The server already knows where the stop is, so a navigation app could show this screen <b>1 km before</b> the stop, earlier than the first flashing post ({Math.round(lightsFrom)} m).</p>
          <p>The roadside lights still warn every driver, with or without a phone.</p>
          <ul className="small">
            <li>Distance to the last stopped vehicle, counting down</li>
            <li>The driver's speed against the safe speed for night, fog or rain</li>
            <li>Spoken warning in Hindi or English</li>
            <li>{seen ? 'This driver has passed the first flashing post.' : 'The flashing posts start where the amber mark is.'}</li>
          </ul>
          <div className="row">
            <button className="main" disabled={!hazard} onClick={drive}>Drive towards it again</button>
            <label className="check">Driver voice
              <select value={lang} onChange={e => setLang(e.target.value)}>
                <option value="off">Off</option><option value="en">English</option><option value="hi">हिन्दी</option>
              </select>
            </label>
          </div>
          {!hazard && <p className="small">Stop a truck to start a drive. Played {FAST} times faster than real life.</p>}
          <p className="small">Not built yet: the link to a navigation app. This screen shows what it would display.</p>
        </div>
      </div>
    </section>
  );
}
