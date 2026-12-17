// Talks to the ESP32 over the USB cable. Every message is one line of JSON.
export async function listPorts() {
  try {
    const { SerialPort } = await import('serialport');
    return (await SerialPort.list()).map(p => ({ path: p.path, name: p.friendlyName || p.manufacturer || '' }));
  } catch { return []; }
}
export async function openPort(path, onMessage, onClose) {
  const { SerialPort, ReadlineParser } = await import('serialport');
  const port = new SerialPort({ path, baudRate: 115200, autoOpen: false });
  await new Promise((ok, fail) => port.open(err => (err ? fail(err) : ok())));
  port.pipe(new ReadlineParser({ delimiter: '\n' })).on('data', line => {
    try { onMessage(JSON.parse(line)); } catch { /* not JSON: ignore */ }
  });
  port.on('close', onClose);
  port.on('error', onClose);
  return { send: obj => port.write(JSON.stringify(obj) + '\n'), close: () => port.isOpen && port.close() };
}
