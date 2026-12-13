const WINDOW = 60_000;
const PER_VISITOR = 15;       // reactions a minute from one address
const PER_INSTANCE = 300;     // and from everyone, per running copy of the Worker

// A rough limit, kept in memory: each running copy of the Worker counts on
// its own and forgets on restart, which is plenty for a test.
const recent = new Map();
let everyone = [];
export function allow(visitor, now = Date.now()) {
  const fresh = (list) => list.filter((t) => now - t < WINDOW);
  const mine = fresh(recent.get(visitor) || []);
  everyone = fresh(everyone);
  if (mine.length >= PER_VISITOR || everyone.length >= PER_INSTANCE) return false;
  mine.push(now);
  everyone.push(now);
  if (recent.size > 10_000) recent.clear();
  recent.set(visitor, mine);
  return true;
}
