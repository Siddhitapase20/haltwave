import Bars from './Bars.jsx';
import { duration } from './Live.jsx';
import collisionsText from '../../data/collision_type_2023_2024.csv?raw';
import timeText from '../../data/time_of_day_2024.csv?raw';
import weatherText from '../../data/weather_2024.csv?raw';
import hotspots from '../../data/demo_hotspots.json';

// Turns CSV text into a list of objects
const csv = text => {
  const [head, ...lines] = text.trim().split(/\r?\n/).map(l => l.split(','));
  return lines.map(l => Object.fromEntries(head.map((h, i) => [h, l[i]])));
};
const collisions = csv(collisionsText), times = csv(timeText), weather = csv(weatherText);
const parked = collisions.find(c => c.collision_type === 'With parked vehicle');
const sum = list => list.reduce((a, t) => a + +t.accidents_2024, 0);
const nightShare = (100 * sum(times.filter(t => t.period === 'Night'))) / sum(times);

// Score = total truck-hours standing there every week
const ranked = hotspots.places
  .map(p => ({ ...p, hours: (p.stops_per_week * p.average_minutes) / 60 }))
  .sort((a, b) => b.hours - a.hours);

export default function DataPage({ events }) {
  const live = events.filter(e => e.mode === 'live' && e.end);
  return (
    <>
      <div className="head">
        <h2>{(+parked.killed_2024).toLocaleString('en-IN')} people died in crashes with parked vehicles in 2024</h2>
        <p>This counts all parked vehicles in India, not only trucks. Source: MoRTH, Road Accidents in India 2024.</p>
      </div>

      <div className="cols">
        <section className="panel">
          <h3>Deaths per 100 accidents, by weather</h3>
          <Bars label="Deaths per 100 accidents by weather" unit="deaths per 100 accidents" highlight={r => r.name === 'Foggy & misty'}
            rows={weather.filter(w => w.weather !== 'Others').map(w => ({ name: w.weather, value: +w.deaths_per_100_accidents }))} />
          <p>Crashes in fog are deadlier than crashes in clear weather.</p>
        </section>
        <section className="panel">
          <h3>Accidents by time of day, 2024</h3>
          <Bars label="Accidents by time of day" unit="accidents" highlight={r => r.night}
            rows={times.filter(t => t.period !== 'Unknown').map(t => ({ name: t.time_interval + ' h', value: +t.accidents_2024, night: t.period === 'Night' }))} />
          <p><span className="key hi" /> 6 pm to 6 am: {nightShare.toFixed(1)}% of all accidents. <span className="key" /> Daytime.</p>
        </section>
      </div>

      <section className="panel">
        <h3>Where is truck parking needed? <span className="tag">Demo data, places are not real</span></h3>
        <p>When vehicles keep stopping at one place, a warning is not enough. That place needs proper parking.</p>
        <div className="scroll"><table>
          <thead><tr><th>Place</th><th className="num">Stops a week</th><th className="num">Average stop</th><th className="num">Hours a week</th><th>Suggestion</th></tr></thead>
          <tbody>{ranked.map(p => (
            <tr key={p.name}><td>{p.name}</td><td className="num">{p.stops_per_week}</td><td className="num">{p.average_minutes} min</td><td className="num">{p.hours.toFixed(1)}</td>
              <td>{p.hours >= 10 ? 'Build truck parking' : p.hours >= 5 ? 'Fixed warning posts' : 'Keep watching'}</td></tr>
          ))}</tbody>
        </table></div>
        <p className="small">Our rule: 10 hours or more a week means parking, 5 to 10 means fixed posts. These limits are our own choice.</p>
        <p>{live.length
          ? `The model road has recorded ${live.length} real sensor stops, ${duration(live.reduce((a, e) => a + (e.end - e.start) / 1000, 0))} in total.`
          : 'Stops recorded by the ESP32 on the model road will be counted here.'}</p>
      </section>

      <section className="panel">
        <h3>All crash types, 2024</h3>
        <div className="scroll"><table>
          <thead><tr><th>Crash type</th><th className="num">Accidents</th><th className="num">Killed</th><th className="num">Injured</th></tr></thead>
          <tbody>{collisions.map(c => (
            <tr key={c.collision_type} className={c === parked ? 'mark' : ''}><td>{c.collision_type}</td>
              {['accidents_2024', 'killed_2024', 'injured_2024'].map(k => <td key={k} className="num">{(+c[k]).toLocaleString('en-IN')}</td>)}</tr>
          ))}</tbody>
        </table></div>
      </section>
    </>
  );
}
