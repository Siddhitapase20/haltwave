// Keeps one WebSocket open to the server and gives every screen the latest state.
import { useEffect, useRef, useState } from 'react';

export function useLive() {
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);
  const [note, setNote] = useState(null);
  const [ports, setPorts] = useState(null);
  const socket = useRef(null);

  useEffect(() => {
    let stopped = false, retry;
    const open = () => {
      const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      socket.current = ws;
      ws.onopen = () => setConnected(true);
      ws.onmessage = e => {
        const msg = JSON.parse(e.data);
        if (msg.kind === 'state') setState(msg.state);
        if (msg.kind === 'note') setNote(msg.text);
        if (msg.kind === 'ports') setPorts(msg.ports);
      };
      ws.onclose = () => {
        setConnected(false);
        if (!stopped) retry = setTimeout(open, 1500); // try again if the server restarts
      };
    };
    open();
    return () => { stopped = true; clearTimeout(retry); socket.current?.close(); };
  }, []);

  const send = msg => {
    setNote(null);
    if (socket.current?.readyState === 1) socket.current.send(JSON.stringify(msg));
  };
  return { state, connected, note, setNote, ports, send };
}
