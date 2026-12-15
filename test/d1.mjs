// A database like Cloudflare's D1, for the tests: SQLite, which D1 is, in
// memory (Node's own, node:sqlite). It answers as D1's client does: prepare
// → bind → first / all / run, and batch (one transaction). `calls` counts
// the calls, as Cloudflare counts calls out; `raw` is the SQLite itself.
import { createRequire } from 'node:module';

export function d1() {
  // Loaded here, so the files that only import this one don't load SQLite.
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const use = { calls: 0 };
  // Rows as plain objects (SQLite's have no prototype).
  const plain = (rows) => rows.map((r) => ({ ...r }));
  function step(sql, args) {
    const st = raw.prepare(sql);
    if (/^\s*(SELECT|WITH)\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) {
      const results = plain(st.all(...args));
      return { success: true, results, meta: { changes: /^\s*(SELECT|WITH)\b/i.test(sql) ? 0 : results.length } };
    }
    const r = st.run(...args);
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  const prepared = (sql, args = []) => ({
    bind: (...a) => prepared(sql, a),
    step: () => step(sql, args),
    async first(col) {
      use.calls++;
      const row = step(sql, args).results[0] ?? null;
      return col ? row?.[col] ?? null : row;
    },
    async all() { use.calls++; return step(sql, args); },
    async run() { use.calls++; return step(sql, args); },
  });
  return {
    prepare: (sql) => prepared(sql),
    async batch(list) {
      use.calls++;
      raw.exec('BEGIN');
      try {
        const out = list.map((p) => p.step());
        raw.exec('COMMIT');
        return out;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    },
    raw,
    use,
  };
}
