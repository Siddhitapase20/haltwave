// Draws the road, posts and vehicles. Traffic moves from left to right.
import { useEffect, useRef } from 'react';

const W = 1000, TRUCK_X = 850, SCALE = 1.45; // SCALE = drawing units per metre

export function Truck({ x, y, dark }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="0" y="-52" width="78" height="42" rx="2" fill={dark ? '#5d6a70' : '#8a979c'} />
      <path d="M81-40h17l12 16v14H81z" fill={dark ? '#4b565b' : '#70807f'} />
      <path d="M86-36h10l8 11H86z" fill="#20282b" />
      {[16, 34, 96].map(c => <circle key={c} cx={c} cy="-7" r="8" fill="#12171a" stroke="#6d777b" strokeWidth="2" />)}
    </g>
  );
}

function Car({ x, y, color }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0-12q0-8 8-9l6-9h17l8 9q8 1 8 9v6H0z" fill={color} />
      <path d="M16-27h14l5 7H12z" fill="#20282b" />
      {[11, 36].map(c => <circle key={c} cx={c} cy="-5" r="5.5" fill="#12171a" stroke="#6d777b" strokeWidth="1.5" />)}
    </g>
  );
}

// Cars that keep passing in the lane away from the posts. They slow down where the lights are on.
function Traffic({ slowFrom }) {
  const group = useRef(null), zone = useRef(slowFrom);
  zone.current = slowFrom;
  useEffect(() => {
    const cars = [...group.current.children].map((el, i) => ({ el, x: -60 - i * 330 }));
    let last = performance.now(), frame;
    const move = now => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      for (const c of cars) {
        const slow = zone.current !== null && c.x > zone.current && c.x < TRUCK_X + 60;
        c.x += (slow ? 120 : 290) * dt;
        if (c.x > W + 10) c.x = Math.min(-60, ...cars.map(o => o.x - 330));
        c.el.setAttribute('transform', `translate(${c.x} 0)`);
      }
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <g ref={group} aria-hidden="true">
      {['#7db7d9', '#c9cfcf', '#d98f7d', '#7db7d9', '#c9cfcf', '#a6c48a'].map((c, i) => (
        <g key={i} transform="translate(-200 0)"><Car x={0} y={233} color={c} /></g>
      ))}
    </g>
  );
}

export default function RoadView({ state, onPost }) {
  const { posts, sensor, settings, mode } = state;
  const hazard = state.state === 'HAZARD';
  const stopped = mode === 'live' ? state.cm !== null : state.state !== 'SAFE' && !(state.traffic && state.state === 'PASSING');
  const present = state.cm !== null;
  const night = settings.night;
  const farthest = posts.filter(p => p.on).at(-1);
  const label = hazard
    ? `${state.queue} stopped. ${posts.filter(p => p.on).length} warning lights are on.`
    : 'Road clear. Warning lights are off.';

  return (
    <div className="road-scroll" tabIndex="0" role="group" aria-label="Road view">
      <svg viewBox={`0 0 ${W} 300`} className="road" role="img" aria-label={label}>
        <defs>
          <radialGradient id="glow"><stop offset="0" stopColor="#ffb300" stopOpacity=".75" /><stop offset="1" stopColor="#ffb300" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width={W} height="300" fill={night ? '#171d20' : '#b9c7c6'} />
        <rect y="150" width={W} height="92" fill={night ? '#2a3134' : '#59646a'} />
        <path d={`M0 156H${W}M0 236H${W}`} stroke={night ? '#8d979a' : '#e9eeee'} strokeWidth="2" />
        <path d={`M0 190H${W}`} stroke={night ? '#8d979a' : '#e9eeee'} strokeWidth="3" strokeDasharray="34 26" />
        <text x="18" y="178" className={'r-dir ' + (night ? 'n' : '')}>Traffic this way  ›</text>

        {posts.map(p => {
          const x = TRUCK_X - p.distance * SCALE;
          return (
            <g key={p.id}>
              {p.on && <circle cx={x} cy="98" r="72" fill="url(#glow)" className="blink" style={{ animationDelay: `${p.id * 0.15}s` }} />}
              <path d={`M${x} 110V156`} stroke={night ? '#9aa5a8' : '#3f4a4e'} strokeWidth="4" />
              <path d={`M${x - 15} 122v-28a15 15 0 0 1 30 0v28z`} fill={p.online ? (p.on ? '#ffb300' : night ? '#4a5458' : '#e8ecec') : 'none'}
                stroke={p.online ? (p.on ? '#ffdf8a' : '#9aa5a8') : '#ff8d7a'} strokeWidth="2" strokeDasharray={p.online ? '' : '4 4'} className={p.on ? 'blink' : ''} style={{ animationDelay: `${p.id * 0.15}s` }} />
              {!p.online && <path d={`M${x - 7} 96l14 16m0-16l-14 16`} stroke="#ff8d7a" strokeWidth="3" />}
              <text x={x} y="264" className={'r-label ' + (night ? 'n' : '')}>Light {p.id}</text>
              <text x={x} y="283" className={'r-sub ' + (night ? 'n' : '')}>{!p.online ? 'Offline' : p.standing ? 'vehicle here' : `${p.distance} m back`}</text>
            </g>
          );
        })}

        <path d={`M${TRUCK_X + 50} 118V156`} stroke={night ? '#9aa5a8' : '#3f4a4e'} strokeWidth="4" />
        <rect x={TRUCK_X + 36} y="92" width="28" height="28" rx="4" fill={!sensor.online ? 'none' : present ? '#5fc3ff' : night ? '#4a5458' : '#e8ecec'} stroke={sensor.online ? '#9aa5a8' : '#ff8d7a'} strokeWidth="2" strokeDasharray={sensor.online ? '' : '4 4'} />
        <text x={TRUCK_X + 50} y="264" className={'r-label ' + (night ? 'n' : '')}>Sensor</text>
        <text x={TRUCK_X + 50} y="283" className={'r-sub ' + (night ? 'n' : '')}>{!sensor.online ? 'Offline' : present ? `sees ${state.cm} cm` : 'nothing near'}</text>
        {state.traffic && <Traffic slowFrom={farthest ? TRUCK_X - farthest.distance * SCALE : null} />}
        {stopped && mode === 'demo' && Array.from({ length: state.queue - 1 }, (_, i) => (
          <g key={i} transform={`translate(${TRUCK_X - 26 - i * 15 * SCALE} 186) scale(.38)`}><Car x={0} y={0} color={['#c9cfcf', '#d98f7d', '#a6c48a'][i % 3]} /></g>
        ))}
        {stopped && (state.vehicle === 'car'
          ? <Car x={TRUCK_X + 26} y={186} color="#e8c65a" />
          : <Truck x={TRUCK_X - 4} y={187} dark={night} />)}

        {farthest && (
          <g>
            <path d={`M${TRUCK_X - farthest.distance * SCALE} 40H${TRUCK_X}m-8-6l8 6-8 6M${TRUCK_X - farthest.distance * SCALE} 34v12`} fill="none" stroke={night ? '#e9eeee' : '#20282b'} strokeWidth="1.5" />
            <text x={TRUCK_X - farthest.distance * SCALE / 2} y="30" className={'r-label ' + (night ? 'n' : '')}>Warning starts {farthest.distance} m before the stop</text>
          </g>
        )}
      </svg>
    </div>
  );
}
