// Minimal robots.txt parser. Picks the BabyBrain group if present, otherwise '*'.
export function parseRobots(text, agent = 'babybrainbot') {
  const groups = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key === 'user-agent') {
      if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
    } else if ((key === 'allow' || key === 'disallow') && cur) {
      cur.rules.push({ type: key, path: val });
    }
  }
  const group =
    groups.find((g) => g.agents.some((a) => a !== '*' && agent.includes(a))) ||
    groups.find((g) => g.agents.includes('*'));
  return group ? group.rules : [];
}

export function isAllowed(rules, urlPath) {
  let best = null;
  for (const r of rules) {
    if (!r.path || !urlPath.startsWith(r.path)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.type === 'allow')) best = r;
  }
  return !best || best.type === 'allow';
}
