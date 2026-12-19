// Plan a stretch: how many posts a road needs, and roughly what it costs.
// Every price here is OUR ESTIMATE, to be checked against vendor quotes. The user can change each one.
import { useState } from 'react';

const rupees = n => '₹' + Math.round(n).toLocaleString('en-IN');
const lakh = n => (n >= 10000000 ? `₹${(n / 10000000).toFixed(2)} crore`
  : n >= 100000 ? `₹${+(n / 100000).toFixed(n >= 1000000 ? 1 : 2)} lakh` : rupees(n));

export function planStretch({ mode, km, spots, spotKm, spacing, postCost, displays, displayCost, upkeep }) {
  const covered = mode === 'spots' ? spots * spotKm : km;      // km that get posts
  const posts = Math.ceil((covered * 1000) / spacing) + (mode === 'spots' ? spots : 1); // +1 at each end
  const build = posts * postCost + displays * displayCost;
  const yearly = posts * upkeep;
  return { covered, posts, build, yearly, perKm: covered ? build / covered : 0, fiveYears: build + 5 * yearly };
}

export default function Planner() {
  const [p, setP] = useState({
    mode: 'spots', km: 100, spots: 8, spotKm: 1.5, spacing: 100,
    postCost: 20000, displays: 4, displayCost: 60000, upkeep: 1500,
  });
  const set = (key, value) => setP(old => ({ ...old, [key]: value }));
  const num = (key, min, max, step = 1) => (
    <input type="number" min={min} max={max} step={step} value={p[key]}
      onChange={e => set(key, Math.min(max, Math.max(min, +e.target.value || min)))} />
  );
  const r = planStretch(p);
  const whole = planStretch({ ...p, mode: 'whole' });

  return (
    <>
      <div className="head">
        <h2>Plan a stretch</h2>
        <p>How many posts a road needs and roughly what it costs. Posts go only where the risk is: dhabas, toll exits, bridges, sharp curves and the places the hotspot report finds.</p>
      </div>

      <div className="cols">
        <section className="panel">
          <h3>The road</h3>
          <div className="row">
            <label className="check"><input type="radio" name="mode" checked={p.mode === 'spots'} onChange={() => set('mode', 'spots')} /> Only risky spots</label>
            <label className="check"><input type="radio" name="mode" checked={p.mode === 'whole'} onChange={() => set('mode', 'whole')} /> The whole stretch</label>
          </div>
          {p.mode === 'spots' ? (
            <div className="form">
              <label className="field"><span>Risky spots on the road</span>{num('spots', 1, 200)}</label>
              <label className="field"><span>Length covered at each spot (km)</span>{num('spotKm', 0.5, 5, 0.5)}</label>
            </div>
          ) : (
            <label className="field"><span>Length of the stretch (km)</span>{num('km', 1, 1000)}</label>
          )}
          <label className="field"><span>Distance between posts</span>
            <select value={p.spacing} onChange={e => set('spacing', +e.target.value)}>
              <option value="50">50 m (sharp curves, fog belts)</option>
              <option value="100">100 m (normal)</option>
              <option value="200">200 m (straight, well-lit road)</option>
            </select>
          </label>

          <h3>Prices (our estimates, change them)</h3>
          <div className="form">
            <label className="field"><span>One post: sensor, amber light, solar, pole (₹)</span>{num('postCost', 1000, 200000, 500)}</label>
            <label className="field"><span>Speed display boards</span>{num('displays', 0, 100)}</label>
            <label className="field"><span>One speed display board (₹)</span>{num('displayCost', 0, 500000, 1000)}</label>
            <label className="field"><span>Upkeep per post per year (₹)</span>{num('upkeep', 0, 50000, 100)}</label>
          </div>
        </section>

        <section className="panel planner">
          <h3>Result</h3>
          <dl className="score">
            <div><dt>Posts</dt><dd>{r.posts}</dd></div>
            <div><dt>To build</dt><dd>{lakh(r.build)}</dd></div>
            <div><dt>Per km covered</dt><dd>{lakh(r.perKm)}</dd></div>
          </dl>
          <table>
            <tbody>
              <tr><td>Road covered with posts</td><td className="num">{r.covered.toFixed(1)} km</td></tr>
              <tr><td>Upkeep every year (cleaning, batteries)</td><td className="num">{lakh(r.yearly)}</td></tr>
              <tr><td>Total for 5 years</td><td className="num">{lakh(r.fiveYears)}</td></tr>
              {p.mode === 'spots' && <tr><td>Posts on the whole {p.km} km instead</td><td className="num">{whole.posts} posts, {lakh(whole.build)}</td></tr>}
            </tbody>
          </table>
          {p.mode === 'spots' && <p>Covering only the risky spots needs <b>{Math.round((1 - r.build / whole.build) * 100)}% less money</b> than covering all {p.km} km.</p>}
          <p className="small">Needs no fibre, SIM card or electricity line: posts run on solar power and talk to each other by radio. These prices are rough estimates for planning, not quotes.</p>
        </section>
      </div>

      <section className="panel">
        <h3>How it grows</h3>
        <ol>
          <li><b>Pilot:</b> one risky 5 km stretch with a road agency (NHAI, a state road corporation or the concessionaire).</li>
          <li><b>District:</b> all the risky spots on one highway, chosen from the hotspot report and NHAI's list of illegal-parking locations.</li>
          <li><b>State and beyond:</b> the same post design everywhere; the dashboard shows all stretches to the patrol.</li>
        </ol>
      </section>
    </>
  );
}
