// Simple horizontal bar chart made with HTML, so it works offline.
export default function Bars({ rows, highlight, unit = '', label }) {
  const max = Math.max(...rows.map(r => r.value));
  return (
    <ul className="bars" aria-label={label}>
      {rows.map(r => (
        <li key={r.name} title={`${r.name}: ${r.value.toLocaleString('en-IN')} ${unit}`}>
          <span className="bar-name">{r.name}</span>
          <span className="bar-area">
            <span className={'bar' + (highlight(r) ? ' hi' : '')} style={{ width: `${(76 * r.value) / max}%` }} />
            <span className="bar-val">{r.value.toLocaleString('en-IN')}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
