import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer } from 'ws';
import { HaltWave } from './system.js';
import { load, save } from './store.js';
import { listPorts, openPort } from './serial.js';

const PORT = process.env.PORT || 3000;
const here = path.dirname(fileURLToPath(import.meta.url));

const system = new HaltWave({ events: load('events'), tests: load('tests'), onSave: save });
let esp32 = null;

const app = express();
app.use(express.static(path.join(here, '..', 'dashboard', 'dist')));
const server = http.createServer(app);
const sockets = new WebSocketServer({ server, path: '/ws' });

const broadcast = data => {
  const text = JSON.stringify(data);
  for (const s of sockets.clients) if (s.readyState === 1) s.send(text);
};
const sendSettings = () =>
  esp32?.send({ threshold: system.settings.thresholdMs, reach: system.reach() });

function goDemo() {
  const old = esp32;
  esp32 = null;
  system.port = null;
  old?.close();
  system.setMode('demo', Date.now());
}

async function handle(msg, reply) {
  const now = Date.now();
  switch (msg.cmd) {
    case 'truck': return system.moveTruck(msg.action, now, msg.vehicle);
    case 'queue': return system.addToQueue(msg.n);
    case 'traffic': return system.setTraffic(msg.on);
    case 'post': return system.mode === 'demo' && system.togglePost(msg.id);
    case 'settings': system.set(msg.changes ?? {}); return sendSettings();
    case 'ports': return reply({ kind: 'ports', ports: await listPorts() });
    case 'demo': return goDemo();
    case 'connect': {
      goDemo();
      const port = await openPort(
        msg.path,
        line => system.receive(line, Date.now()),
        () => { if (esp32 === port) { goDemo(); broadcast({ kind: 'note', text: 'ESP32 disconnected. Back to demo mode.' }); } },
      );
      esp32 = port;
      system.setMode('live', now);
      system.port = msg.path;
      return sendSettings();
    }
    case 'test': {
      const problem = system.startTest(msg.type, now);
      return problem && reply({ kind: 'note', text: problem });
    }
    case 'undoTest': return system.undoTest();
    case 'clearTests': return system.clearTests();
  }
}

sockets.on('connection', socket => {
  const reply = data => socket.send(JSON.stringify(data));
  socket.on('message', async raw => {
    try { await handle(JSON.parse(raw), reply); }
    catch (err) { reply({ kind: 'note', text: 'That did not work: ' + err.message }); }
  });
});

setInterval(() => {
  const now = Date.now();
  system.tick(now);
  broadcast({ kind: 'state', state: system.snapshot(now) });
}, 100);

server.on('error', err => {
  if (err.code === 'EADDRINUSE') console.error(`Port ${PORT} is busy. Close the other HaltWave window and try again.`);
  else console.error(err);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => console.log(`\n  HaltWave is running: http://localhost:${PORT}\n`));
