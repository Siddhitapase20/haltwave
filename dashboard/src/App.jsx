import { useEffect, useState } from 'react';
import { useLive } from './useLive.js';
import Live from './Live.jsx';
import Simulator from './Simulator.jsx';
import DataPage from './DataPage.jsx';
import Tests from './Tests.jsx';
import SpeedCheck from './SpeedCheck.jsx';
import Planner from './Planner.jsx';
import RealTraffic from './RealTraffic.jsx';

const PAGES = { live: 'Live road', speed: 'Speed check', simulator: 'Simulator', real: 'Real traffic', data: 'Data and hotspots', plan: 'Plan a stretch', tests: 'Test log' };
const fromUrl = () => (PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'live');

export default function App() {
  const [page, setPage] = useState(fromUrl);
  const live = useLive();

  useEffect(() => {
    const change = () => setPage(fromUrl());
    addEventListener('hashchange', change);
    return () => removeEventListener('hashchange', change);
  }, []);

  const needsServer = page === 'live' || page === 'tests';
  return (
    <>
      <header className="sign">
        <div className="sign-in">
          <h1>HaltWave</h1>
          <nav aria-label="Pages">
            {Object.entries(PAGES).map(([id, name]) => (
              <a key={id} href={'#' + id} aria-current={page === id ? 'page' : undefined}>{name}</a>
            ))}
          </nav>
          {live.state && live.connected && (
            <span className={'mode ' + live.state.mode}>
              {live.state.mode === 'demo' ? 'Demo mode' : 'ESP32 on ' + live.state.port}
            </span>
          )}
        </div>
      </header>
      <main>
        {live.note && (
          <p className="note" role="status">{live.note} <button className="link" onClick={() => live.setNote(null)}>Close</button></p>
        )}
        {needsServer && (!live.connected || !live.state)
          ? <p className="note" role="status">Waiting for the server. Keep the <code>npm start</code> window open.</p>
          : <>
              {page === 'live' && <Live {...live} />}
              {page === 'tests' && <Tests {...live} />}
            </>}
        {page === 'speed' && <SpeedCheck />}
        {page === 'plan' && <Planner />}
        {page === 'real' && <RealTraffic />}
        {page === 'simulator' && <Simulator />}
        {page === 'data' && <DataPage events={live.state?.events ?? []} />}
      </main>
    </>
  );
}
