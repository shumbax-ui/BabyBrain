// Persistent JSON store. Simple and dependency-free; can be swapped for SQLite later.
import fs from 'node:fs';
import path from 'node:path';

export class Store {
  constructor(file) {
    this.file = file;
    this.data = fs.existsSync(file)
      ? JSON.parse(fs.readFileSync(file, 'utf8'))
      : { observations: [], notified: {}, runs: [] };
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  addObservation(obs) { this.data.observations.push(obs); }
  observations(offerId) { return this.data.observations.filter((o) => o.offerId === offerId); }
  lastObservation(offerId) { const o = this.observations(offerId); return o[o.length - 1]; }
  wasNotified(key) { return key in this.data.notified; }
  markNotified(key, at) { this.data.notified[key] = at; }
  logRun(entry) { this.data.runs = [...this.data.runs, entry].slice(-200); }
}
