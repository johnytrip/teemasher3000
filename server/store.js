// The shop's server's database (decision 82): D1 on Cloudflare, which is
// SQLite. Two tables, made the first time they are needed:
//
//   orders  each paid order: its number, what to print, and no name,
//           address or email (Stripe keeps those)
//   codes   the credits and gifts (step 16c, src/codes.js)
//
// worker.js hands it Cloudflare's database; the tests a SQLite of their own
// (test/d1.mjs). Times are ISO, to the second (2027-01-15T08:00:01Z), so they
// sort as text.
import { COLUMNS } from './main.js';

const TABLES = [
  // Each order's number is its row's: the next after the highest so far.
  // `marked`: the number is on Stripe's payment.
  `CREATE TABLE IF NOT EXISTS orders (
    number INTEGER PRIMARY KEY,
    session TEXT NOT NULL UNIQUE,
    paid TEXT NOT NULL,
    status TEXT NOT NULL,
    size TEXT, colour TEXT,
    front_upper TEXT, front_center TEXT, front_bottom TEXT,
    back_upper TEXT, back_center TEXT, back_bottom TEXT,
    shipping TEXT, total TEXT, credits TEXT, mode TEXT,
    marked INTEGER NOT NULL DEFAULT 0
  )`,
  // kind       'credit' or 'gift'
  // mode       'test' or 'live': a code works only with a key of its mode
  // made       when the server made it
  // earned_by  a credit: the order (number) it came with, and `nth`, its first or second
  // parent     a gift: the credit it was made from; `until`: the end of its 30 days
  // lent_as    a credit: its latest gift (it is lent while that gift is open)
  // held_by    the payment (Stripe's Checkout Session) it is in, while that is open
  // used_by    the order (number) it was used in
  `CREATE TABLE IF NOT EXISTS codes (
    code TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    mode TEXT NOT NULL,
    made TEXT NOT NULL,
    earned_by INTEGER, nth INTEGER,
    parent TEXT, until TEXT,
    lent_as TEXT,
    held_by TEXT,
    used_by INTEGER,
    UNIQUE (earned_by, nth)
  )`,
];

// A statement from a template: each value becomes a parameter (?1, ?2, …),
// and a list becomes one for each of its items.
function statement(db, strings, values) {
  const args = [];
  const param = (v) => { args.push(v); return `?${args.length}`; };
  let sql = strings[0];
  values.forEach((v, i) => {
    sql += Array.isArray(v) ? (v.length ? v.map(param).join(', ') : 'NULL') : param(v);
    sql += strings[i + 1];
  });
  return db.prepare(sql).bind(...args);
}

/**
 * The database's side of the shop. `made`: { done } shared by every request
 * of one Cloudflare instance, so the tables are made once.
 */
export function storeOf(db, made = { done: false }) {
  const sql = (strings, ...values) => statement(db, strings, values);
  async function ready() {
    if (made.done) return;
    await db.batch(TABLES.map((t) => db.prepare(t)));
    made.done = true;
  }
  const orders = {
    // What the database holds for these payments: Map session → { number, marked }.
    async known(sessions) {
      if (!sessions.length) return new Map();
      await ready();
      const { results } = await sql`SELECT session, number, marked FROM orders WHERE session IN (${sessions})`.all();
      return new Map(results.map((r) => [r.session, { number: r.number, marked: !!r.marked }]));
    },
    /**
     * A paid order, in one step (a transaction): added once (a payment
     * already there adds nothing), its codes `used` marked used (only those
     * of its mode, and never one held for another payment), and the credits
     * it earned made, once. Returns { number, marked, fresh, codes
     * (the credits it earned) }.
     */
    async save(row, { used = [], earned = [], mode, made: at }) {
      await ready();
      const s = row.session;
      const insert = statement(db, [`INSERT INTO orders (${COLUMNS.join(', ')}) VALUES (`, ') ON CONFLICT (session) DO NOTHING'],
        [COLUMNS.map((k) => row[k] ?? null)]);
      const steps = [insert, sql`SELECT number, marked FROM orders WHERE session = ${s}`];
      if (used.length) {
        steps.push(sql`UPDATE codes SET used_by = (SELECT number FROM orders WHERE session = ${s}), held_by = NULL
          WHERE used_by IS NULL AND mode = ${mode} AND (held_by IS NULL OR held_by = ${s}) AND code IN (${used})`);
      }
      earned.forEach((code, i) => steps.push(sql`INSERT INTO codes (code, kind, mode, made, earned_by, nth)
        VALUES (${code}, 'credit', ${mode}, ${at}, (SELECT number FROM orders WHERE session = ${s}), ${i + 1}) ON CONFLICT DO NOTHING`));
      steps.push(sql`SELECT code FROM codes WHERE earned_by = (SELECT number FROM orders WHERE session = ${s}) ORDER BY nth`);
      const res = await db.batch(steps);
      const r = res[1].results[0];
      return { number: r.number, marked: !!r.marked, fresh: res[0].meta.changes === 1, codes: res.at(-1).results.map((x) => x.code) };
    },
    async mark(session) {
      await sql`UPDATE orders SET marked = 1 WHERE session = ${session}`.run();
    },
  };

  const codes = {
    // These codes as the database has them, with the credits' latest gifts: Map code → row.
    async find(list, mode) {
      if (!list.length) return new Map();
      await ready();
      const { results } = await sql`SELECT c.code, c.kind, c.until, c.lent_as, c.held_by, c.used_by,
          g.until AS gift_until, g.used_by AS gift_used
        FROM codes c LEFT JOIN codes g ON g.code = c.lent_as
        WHERE c.mode = ${mode} AND c.code IN (${list})`.all();
      return new Map(results.map((r) => [r.code, { ...r }]));
    },
    /**
     * Holds these codes for a payment, all of them or none. Each must still
     * be usable and free: not used; held by no payment, or only by one of
     * `freed` (payments that are over); a credit not lent to a gift that is
     * still open (`back`: a gift made before it is over, its 30 days and an
     * hour more); a gift whose 30 days go on past `soon`. Returns whether it
     * did.
     */
    async hold(list, session, { mode, freed = [], back, soon }) {
      await ready();
      const { meta } = await sql`UPDATE codes SET held_by = ${session}
        WHERE mode = ${mode} AND code IN (${list}) AND used_by IS NULL
          AND (held_by IS NULL OR held_by IN (${freed}))
          AND (kind = 'credit' AND (lent_as IS NULL OR lent_as IN (SELECT code FROM codes WHERE used_by IS NOT NULL OR until <= ${back}))
            OR kind = 'gift' AND until > ${soon})`.run();
      if (meta.changes === list.length) return true;
      await sql`UPDATE codes SET held_by = NULL WHERE held_by = ${session}`.run();
      return false;
    },
    /**
     * Lends a credit as a gift, in one step: the gift is made, and the
     * credit lent, only if the credit is usable and free (as for hold).
     * Returns whether it did.
     */
    async lend(credit, gift, { mode, made: at, until, freed = [], back }) {
      await ready();
      const res = await db.batch([
        sql`INSERT INTO codes (code, kind, mode, made, parent, until)
          SELECT ${gift}, 'gift', ${mode}, ${at}, ${credit}, ${until}
          WHERE EXISTS (SELECT 1 FROM codes WHERE code = ${credit} AND kind = 'credit' AND mode = ${mode} AND used_by IS NULL
            AND (held_by IS NULL OR held_by IN (${freed}))
            AND (lent_as IS NULL OR lent_as IN (SELECT code FROM codes WHERE used_by IS NOT NULL OR until <= ${back})))`,
        sql`UPDATE codes SET lent_as = ${gift}, held_by = NULL
          WHERE code = ${credit} AND kind = 'credit' AND mode = ${mode} AND used_by IS NULL
            AND (held_by IS NULL OR held_by IN (${freed}))
            AND (lent_as IS NULL OR lent_as IN (SELECT code FROM codes WHERE used_by IS NOT NULL OR until <= ${back}))`,
      ]);
      return res[0].meta.changes === 1;
    },
  };

  return { orders, codes };
}
