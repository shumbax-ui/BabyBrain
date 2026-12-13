// Runs a job once a day at a fixed time in Europe/Bucharest.
export function bucharestParts(date) {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Bucharest', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return { dateKey: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}

export function startDaily({ hour = 8, minute = 0, job, tickMs = 30_000 }) {
  let lastRunKey = null;
  return setInterval(async () => {
    const p = bucharestParts(new Date());
    if (p.hour === hour && p.minute === minute && lastRunKey !== p.dateKey) {
      lastRunKey = p.dateKey;
      try { await job(); } catch (e) { console.error('Eroare în ciclu:', e.message); }
    }
  }, tickMs);
}
