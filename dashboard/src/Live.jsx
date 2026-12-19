import { useEffect, useRef, useState } from 'react';
import RoadView from './RoadView.jsx';
import Voice from './Voice.jsx';
import DriverView from './DriverView.jsx';
import PatrolAlert from './PatrolAlert.jsx';

const WORDS = {
  SAFE: ['Road clear', 'Nothing is standing in front of the sensor.'],
  PASSING: ['Vehicle passing', 'A vehicle is in front of the sensor. No alert yet.'],
  CHECKING: ['Checking', 'The vehicle has not moved. Waiting to be sure.'],
  HAZARD: ['Stopped vehicle', 'Warning lights are on behind it.'],
};

export const clock = ms => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const duration = s => (s < 60 ? `${Math.round(s)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`);

export default function Live({ state, send, ports }) {
  const { settings, plan, posts } = state;
  const demo = state.mode === 'demo';
  const moving = state.traffic && ['SAFE', 'PASSING'].includes(state.state);
  let [title, help] = moving ? ['Traffic is moving', 'Cars are passing. None has stopped, so there is no alert.'] : WORDS[state.state];
  if (state.state === 'HAZARD' && state.queue > 1) {
    title = demo ? `${state.queue} vehicles stopped` : `Queue has reached ${state.queue} posts`;
    help = 'The warning has moved back to stay behind the last vehicle.';
  }
  const offline = [...(state.sensor.online ? [] : ['Sensor']), ...posts.filter(p => !p.online).map(p => `Light ${p.id}`)];
  const set = changes => send({ cmd: 'settings', changes });

  return (
    <>
      <section className={'status ' + state.state.toLowerCase()} aria-live="polite">
        <div>
          <h2>{title}</h2>
          <p>{help}</p>
        </div>
        <dl>
          <div><dt>Standing for</dt><dd>{state.state === 'SAFE' || moving ? '–' : duration(state.seconds)}</dd></div>
          <div><dt>Danger level</dt><dd>{state.danger ? state.danger[0] + state.danger.slice(1).toLowerCase() : '–'}</dd></div>
          <div><dt>Lights on</dt><dd>{posts.filter(p => p.on).length} of {posts.length}</dd></div>
        </dl>
      </section>

      <RoadView state={state} />

      <PatrolAlert state={state} />

      <DriverView state={state} />

      {demo && state.state === 'HAZARD' && !plan.enough && (
        <p className="warn" role="alert"><b>The queue is longer than these posts can cover.</b> Patrol: place a portable post {Math.ceil(plan.needed / 100) * 100} m before the stop.</p>
      )}

      {offline.length > 0 && (
        <p className="warn" role="alert"><b>Self-check:</b> {offline.join(', ')} {offline.length > 1 ? 'are' : 'is'} offline. Send a repair team.</p>
      )}

      <div className="cols">
        <section className="panel">
          <h3>{demo ? 'Demo controls' : 'Live hardware'}</h3>
          {demo ? (
            <>
              <NightScenario state={state} send={send} />
              <div className="row">
                <button className="main" onClick={() => send({ cmd: 'truck', action: 'stop', vehicle: 'truck' })}>Stop a truck</button>
                <button className="main" onClick={() => send({ cmd: 'truck', action: 'stop', vehicle: 'car' })}>Stop a car</button>
                <button disabled={state.state !== 'HAZARD' || state.queue >= 30} onClick={() => send({ cmd: 'queue' })}>One more stops behind</button>
                <button disabled={state.state !== 'HAZARD' || state.queue >= 30} onClick={() => send({ cmd: 'queue', n: 5 })}>Five more stop behind</button>
                <button onClick={() => send({ cmd: 'truck', action: 'leave' })}>Clear the road</button>
                <button aria-pressed={state.traffic} className="toggle" onClick={() => send({ cmd: 'traffic', on: !state.traffic })}>Heavy traffic {state.traffic ? 'on' : 'off'}</button>
              </div>
            </>
          ) : (
            <p>Messages are coming from the ESP32 on {state.port}. Place any toy vehicle in front of the sensor.</p>
          )}
          <details className="more">
            <summary>More: post self-check, voice, real ESP32</summary>
            {demo && <>
              <p className="lab">Switch a post off to see the self-check</p>
              <div className="row">
                {posts.map(p => (
                  <button key={p.id} aria-pressed={!p.online} onClick={() => send({ cmd: 'post', id: p.id })}>Light {p.id} {p.online ? 'on duty' : 'off'}</button>
                ))}
              </div>
            </>}
            <Voice hazard={state.state === 'HAZARD'} />
            <Connect demo={demo} ports={ports} send={send} />
          </details>
        </section>

        <section className="panel">
          <h3>Smart warning distance</h3>
          <label className="field">
            <span>Traffic speed <b>{settings.speed} km/h</b></span>
            <input type="range" min="40" max="120" value={settings.speed} onChange={e => set({ speed: +e.target.value })} />
          </label>
          <div className="row">
            <label className="check"><input type="checkbox" checked={settings.wet} onChange={e => set({ wet: e.target.checked })} /> Wet road</label>
            <label className="check"><input type="checkbox" checked={settings.night} onChange={e => set({ night: e.target.checked })} /> Night</label>
            <label className="check">Alert after
              <select value={settings.thresholdMs} onChange={e => set({ thresholdMs: +e.target.value })}>
                <option value="4000">4 s (demo)</option><option value="10000">10 s (real)</option>
              </select>
            </label>
          </div>
          <p>A vehicle needs <b>{Math.round(plan.stop)} m</b> to stop, and more to notice the light. So warn from <b>{plan.distance} m</b>, using <b>{plan.posts} posts</b>.</p>
          {!demo && <p className="small">On the model road a stop lights 1 post behind it, or 2 posts when “Wet road” is ticked.</p>}
        </section>
      </div>

      <section className="panel">
        <h3>Recent stops</h3>
        {state.events.length === 0 ? <p>No stopped vehicles yet. Press “Stop a truck” or “Stop a car” to record one.</p> : (
          <div className="scroll"><table>
            <thead><tr><th>Alert time</th><th>Alert lasted</th><th>Conditions</th><th>Source</th></tr></thead>
            <tbody>
              {state.events.slice(-6).reverse().map(e => (
                <tr key={e.start}>
                  <td>{clock(e.start)}</td>
                  <td>{e.end ? duration((e.end - e.start) / 1000) : 'Still there'}</td>
                  <td>{e.night ? 'Night' : 'Day'}, {e.wet ? 'wet' : 'dry'}</td>
                  <td>{e.mode === 'demo' ? 'Demo' : 'ESP32'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
    </>
  );
}

function Connect({ demo, ports, send }) {
  const [path, setPath] = useState('');
  if (!demo) return <button onClick={() => send({ cmd: 'demo' })}>Disconnect and go to demo mode</button>;
  return (
    <div className="connect">
      <p className="lab">Use the real ESP32</p>
      <div className="row">
        <button onClick={() => send({ cmd: 'ports' })}>Find USB ports</button>
        {ports?.length > 0 && (
          <>
            <select aria-label="USB port" value={path || ports[0].path} onChange={e => setPath(e.target.value)}>
              {ports.map(p => <option key={p.path} value={p.path}>{p.path} {p.name}</option>)}
            </select>
            <button onClick={() => send({ cmd: 'connect', path: path || ports[0].path })}>Connect</button>
          </>
        )}
      </div>
      {ports?.length === 0 && <p className="small">No USB device found. Plug in the sensor ESP32 with a data cable and try again.</p>}
    </div>
  );
}

// One click plays a night pile-up like the one on the Samruddhi Expressway (13 Nov 2026):
// a vehicle stops at night, traffic is fast, and a queue builds up behind it.
// The steps are fixed so the demo is the same every time.
const STEPS = [
  [0, s => s({ cmd: 'settings', changes: { speed: 100, night: true, wet: false, thresholdMs: 4000 } })],
  [300, s => s({ cmd: 'truck', action: 'leave' })],
  [900, s => s({ cmd: 'truck', action: 'stop', vehicle: 'truck' })],
  [7500, s => s({ cmd: 'queue' })], [10000, s => s({ cmd: 'queue' })], [12500, s => s({ cmd: 'queue' })],
  [15000, s => s({ cmd: 'queue', n: 5 })], [19000, s => s({ cmd: 'queue', n: 5 })],
];

function NightScenario({ state, send }) {
  const [running, setRunning] = useState(false);
  const timers = useRef([]);
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = []; setRunning(false); };
  useEffect(() => stop, []);
  const play = () => {
    stop(); setRunning(true);
    timers.current = STEPS.map(([ms, act]) => setTimeout(() => act(send), ms));
    timers.current.push(setTimeout(() => setRunning(false), 19500));
  };
  return (
    <div className="scenario">
      <button className="main" onClick={running ? stop : play}>{running ? 'Stop the scenario' : '▶ Play a night pile-up (like Samruddhi)'}</button>
      <p className="small">Night, 100 km/h traffic, a truck stops and 13 more vehicles stop behind it over 20 seconds. Watch the warning move back, the driver screen and the patrol alert.</p>
    </div>
  );
}
