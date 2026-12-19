// When a vehicle stays stopped too long, it may be a breakdown or a crash.
// The dashboard then asks the patrol to act, and prepares the message to send.
import { useEffect, useState } from 'react';

// In the demo we wait 20 s; on a real road 10 minutes.
export const escalateAfter = thresholdMs => (thresholdMs <= 4000 ? 20 : 600);
const PLACE = 'Demo km 27, Nagpur → Mumbai carriageway'; // a real post would know its own km mark

export default function PatrolAlert({ state }) {
  const [sentAt, setSentAt] = useState(null);
  const [copied, setCopied] = useState(false);
  const hazard = state.state === 'HAZARD';
  const wait = escalateAfter(state.settings.thresholdMs);

  useEffect(() => { if (!hazard) { setSentAt(null); setCopied(false); } }, [hazard]);
  if (!hazard || state.seconds < wait) return null;

  const { settings, plan } = state;
  const minutes = Math.max(1, Math.round(state.seconds / 60));
  const what = state.vehicle === 'car' ? 'A car' : 'A truck';
  const message = [
    `HaltWave alert: ${what} has been stopped at ${PLACE} for ${state.seconds < 60 ? Math.round(state.seconds) + ' seconds' : minutes + ' min'}.`,
    state.queue > 1 ? `Queue behind it: ${state.queue} vehicles.` : 'No queue yet.',
    `${settings.night ? 'Night' : 'Day'}, ${settings.wet ? 'wet' : 'dry'} road. Danger level: ${state.danger}.`,
    `Warning lights are on for ${plan.distance} m.`,
    'Please send highway patrol and a tow vehicle; check for injuries.',
  ].join(' ');

  const copy = async () => {
    try { await navigator.clipboard.writeText(message); setCopied(true); } catch { setCopied(false); }
  };

  return (
    <section className="patrol" role="alert">
      <div>
        <h3>{sentAt ? 'Patrol informed' : 'Patrol alert: possible breakdown or crash'}</h3>
        <p>Stopped for more than {wait < 60 ? `${wait} seconds (demo)` : `${wait / 60} minutes`}. {PLACE}.</p>
        <blockquote>{message}</blockquote>
        {sentAt && <p className="small">Marked as sent at {new Date(sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. The alert stays until the road is clear.</p>}
      </div>
      <div className="row">
        <button className="main" onClick={copy}>{copied ? 'Copied' : 'Copy message'}</button>
        <button disabled={!!sentAt} onClick={() => setSentAt(Date.now())}>{sentAt ? 'Patrol informed' : 'Mark patrol informed'}</button>
      </div>
      <p className="small">The message can go to the highway patrol, a tow service or the NHAI helpline 1033. Sending it automatically (SMS or app) is not built yet.</p>
    </section>
  );
}
