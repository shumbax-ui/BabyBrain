import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './store.js';
import { runCycle } from './agent.js';
import { deliver } from './notifier.js';
import { startDaily } from './scheduler.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const store = new Store(path.join(root, 'data', 'babybrain.json'));
const outDir = path.join(root, 'outbox');

function loadWatchlist() {
  const items = JSON.parse(fs.readFileSync(path.join(root, 'config', 'watchlist.json'), 'utf8'));
  return items.filter((i) => !i.disabled);
}

async function once() {
  const watchlist = loadWatchlist();
  if (watchlist.length === 0) {
    console.log('Lista de urmărire este goală. Adaugă produse în config/watchlist.json.');
    return;
  }
  const res = await runCycle({ watchlist, store, outDir, deliver });
  console.log(`Verificate: ${res.checked} | modificări: ${res.changes.length} | probleme: ${res.problems.length}`);
  for (const p of res.problems) console.log(`  ! ${p}`);
  if (res.delivered) console.log(`Raport trimis (${res.delivered}).`);
}

const cmd = process.argv[2] ?? 'once';
if (cmd === 'once') {
  await once();
} else if (cmd === 'daemon') {
  console.log('BabyBrain rulează zilnic la 08:00 (Europe/Bucharest). Oprește cu Ctrl+C.');
  startDaily({ hour: 8, minute: 0, job: once });
} else {
  console.log('Utilizare: node src/index.js once | daemon');
}
