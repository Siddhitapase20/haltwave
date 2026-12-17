// Saves events and test results in small JSON files
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const folder = fileURLToPath(new URL('./saved/', import.meta.url));
export function load(name) {
  try { return JSON.parse(fs.readFileSync(folder + name + '.json', 'utf8')); } catch { return []; }
}
export function save(name, rows) {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(folder + name + '.json', JSON.stringify(rows, null, 2));
}
