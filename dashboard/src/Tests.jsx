import { useState } from 'react';
import { clock } from './Live.jsx';

// Minimum targets used for UK smart motorways (Office of Rail and Road)
const GOAL = { detect: 80, falseAlarm: 15, seconds: 20 };

export default function Tests({ state, send }) {
  const [sure, setSure] = useState(false);
  const { tests, test, mode, settings } = state;
  const rows = tests.filter(t => t.mode === mode);
  const stops = rows.filter(t => t.type === 'STOP'), passes = rows.filter(t => t.type === 'PASS');
  const found = stops.filter(t => t.alert);
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
  const detect = pct(found.length, stops.length);
  const wrong = pct(passes.filter(t => t.alert).length, passes.length);
  const avg = found.length ? found.reduce((a, t) => a + t.seconds, 0) / found.length : null;

  const download = () => {
    const keys = ['no', 'type', 'mode', 'alert', 'correct', 'seconds', 'thresholdSeconds', 'allLights', 'night', 'wet'];
    const text = [[...keys, 'time'].join(','), ...tests.map(t => [...keys.map(k => t[k] ?? ''), new Date(t.time).toISOString()].join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = 'haltwave_test_results.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <>
      <div className="head">
        <h2>Test log: 50 stops and 50 passes</h2>
        <p>{mode === 'demo'
          ? 'You are in demo mode. These rows only check the software. Connect the ESP32 to record results for the README.'
          : 'Press the button at the same moment you move the toy vehicle.'}</p>
      </div>

      <section className="panel">
        <div className="row">
          <button className="main" disabled={!!test} onClick={() => send({ cmd: 'test', type: 'STOP' })}>Truck stops now</button>
          <button disabled={!!test} onClick={() => send({ cmd: 'test', type: 'PASS' })}>Car passes now</button>
          <span role="status">{test
            ? `Watching the ${test.type === 'STOP' ? 'stop' : 'pass'} test: ${test.waited.toFixed(1)} s`
            : `${stops.length} of 50 stops and ${passes.length} of 50 passes done`}</span>
        </div>
        <dl className="score">
          <Score name="Stops detected" value={detect} unit="%" ok={detect >= GOAL.detect} goal={`Target: ${GOAL.detect}% or more`} />
          <Score name="False alarms" value={wrong} unit="%" ok={wrong <= GOAL.falseAlarm} goal={`Target: ${GOAL.falseAlarm}% or less of passes`} />
          <Score name="Average time to alert" value={avg === null ? null : avg.toFixed(1)} unit=" s" ok={avg < GOAL.seconds} goal={`Target: under ${GOAL.seconds} s. Includes the ${settings.thresholdMs / 1000} s wait`} />
        </dl>
        <p className="small">The targets are the ones the UK set for radar on smart motorways. They count false alarms differently, so use them as a guide.</p>
      </section>

      <section className="panel">
        <h3>{mode === 'demo' ? 'Demo results' : 'ESP32 results'}</h3>
        {rows.length === 0 ? <p>No tests yet. Press “Truck stops now” to record the first one.</p> : (
          <div className="scroll tall"><table>
            <thead><tr><th>No.</th><th>Test</th><th>Alert</th><th>Result</th><th className="num">Time to alert</th><th>Lights</th><th>Clock</th></tr></thead>
            <tbody>{[...rows].reverse().map(t => (
              <tr key={t.no}><td>{t.no}</td><td>{t.type === 'STOP' ? 'Stop' : 'Pass'}</td><td>{t.alert ? 'Yes' : 'No'}</td>
                <td className={t.correct ? 'good' : 'bad'}>{t.correct ? '✓ Correct' : '✗ Wrong'}</td>
                <td className="num">{t.seconds === null ? '–' : t.seconds.toFixed(1) + ' s'}</td>
                <td>{t.allLights === null ? '–' : t.allLights ? 'All on' : 'Some missing'}</td><td>{clock(t.time)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        <div className="row">
          <button disabled={!tests.length} onClick={download}>Download all as CSV</button>
          <button disabled={!tests.length || !!test} onClick={() => send({ cmd: 'undoTest' })}>Remove last row</button>
          {sure
            ? <><button className="danger" onClick={() => { send({ cmd: 'clearTests' }); setSure(false); }}>Delete all {tests.length} rows</button><button onClick={() => setSure(false)}>Keep them</button></>
            : <button disabled={!tests.length || !!test} onClick={() => setSure(true)}>Delete all</button>}
        </div>
      </section>
    </>
  );
}

function Score({ name, value, unit, ok, goal }) {
  return (
    <div><dt>{name}</dt><dd>{value === null ? '–' : value + unit}</dd>
      <p className={'small ' + (value === null ? '' : ok ? 'good' : 'bad')}>{value === null ? '' : ok ? '✓ ' : '✗ '}{goal}</p></div>
  );
}
