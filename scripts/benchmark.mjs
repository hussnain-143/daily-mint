#!/usr/bin/env node
/**
 * Daily Mint performance benchmark.
 *
 * Measures the REAL schema and the REAL queries against node:sqlite at
 * personal-finance scale. These are measurements, not estimates.
 *
 * Caveat stated up front: this runs on a desktop CPU, not a mid-range Android
 * phone. Treat the numbers as RELATIVE — they show which operations scale
 * badly, not what a device will do. Absolute device figures need a build.
 *
 * Run: node scripts/benchmark.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Pull the SQL out of the migration files without needing a TS build step. */
function sqlFrom(file) {
  const text = readFileSync(join(ROOT, 'src/database/migrations', file), 'utf8');
  const start = text.indexOf('up: `') + 5;
  const end = text.indexOf('`,\n}');
  return text.slice(start, end);
}

const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON');
db.exec(sqlFrom('001_initial.ts'));
db.exec(sqlFrom('002_repeating_budgets.ts'));

const now = Date.now();
db.prepare(`INSERT INTO accounts (id,name,type,opening_balance,currency_code,created_at,updated_at)
  VALUES ('a1','Cash','cash',10000000,'PKR',?,?)`).run(now, now);
db.prepare(`INSERT INTO accounts (id,name,type,opening_balance,currency_code,created_at,updated_at)
  VALUES ('a2','Bank','bank',0,'PKR',?,?)`).run(now, now);
const CATEGORIES = 12;
for (let i = 0; i < CATEGORIES; i++) {
  db.prepare(`INSERT INTO categories (id,name,kind,created_at,updated_at) VALUES (?,?,?,?,?)`)
    .run(`c${i}`, `Category ${i}`, i % 4 === 0 ? 'income' : 'expense', now, now);
}

const time = (label, fn) => {
  const t0 = process.hrtime.bigint();
  const result = fn();
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  return { label, ms, result };
};

const SIZES = [1_000, 10_000, 50_000];
const rows = [];

for (const size of SIZES) {
  db.exec('DELETE FROM transactions');

  const insert = db.prepare(
    `INSERT INTO transactions (id,type,amount,currency_code,currency_minor_units,account_id,
      counter_account_id,category_id,occurred_on,description,note,refund_of_id,created_at,updated_at)
     VALUES (?,?,?,'PKR',2,?,?,?,?,?,NULL,NULL,?,?)`
  );

  // Deterministic pseudo-random, so runs are comparable.
  let seed = 123456789;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed;
  };

  const write = time(`insert ${size}`, () => {
    db.exec('BEGIN IMMEDIATE');
    for (let i = 0; i < size; i++) {
      const isTransfer = i % 17 === 0;
      const type = isTransfer ? 'transfer' : i % 5 === 0 ? 'income' : 'expense';
      // Dates come from an LCG, not from i % n. Correlated moduli (i % 3 for
      // the year and i % 12 for the month) made some year/month pairs
      // IMPOSSIBLE, so the month query matched nothing and timed an empty scan.
      const r1 = rand();
      const year = 2024 + (r1 % 3);
      const month = String((rand() % 12) + 1).padStart(2, '0');
      const day = String((rand() % 28) + 1).padStart(2, '0');
      insert.run(
        `t${i}`, type, (i % 90000) + 1, i % 2 === 0 ? 'a1' : 'a2',
        isTransfer ? (i % 2 === 0 ? 'a2' : 'a1') : null,
        isTransfer ? null : `c${i % CATEGORIES}`,
        `${year}-${month}-${day}`, `Transaction ${i}`, now, now
      );
    }
    db.exec('COMMIT');
  });

  const all = time('load whole ledger', () => db.prepare('SELECT * FROM transactions').all());
  const month = time('one month (indexed)', () =>
    db.prepare('SELECT * FROM transactions WHERE occurred_on BETWEEN ? AND ?').all('2025-06-01', '2025-06-30')
  );
  const byAccount = time('account history (indexed)', () =>
    db.prepare('SELECT * FROM transactions WHERE account_id = ? OR counter_account_id = ? ORDER BY occurred_on DESC LIMIT 50')
      .all('a1', 'a1')
  );
  const search = time('description search (scan)', () =>
    db.prepare('SELECT * FROM transactions WHERE description LIKE ? LIMIT 50').all('%Transaction 4242%')
  );
  const balance = time('derive balances in JS', () => {
    const list = all.result;
    let a1 = 10_000_000;
    let a2 = 0;
    for (const r of list) {
      const delta = r.type === 'expense' ? -r.amount : r.amount;
      if (r.type === 'transfer') {
        if (r.account_id === 'a1') { a1 -= r.amount; a2 += r.amount; } else { a2 -= r.amount; a1 += r.amount; }
      } else if (r.account_id === 'a1') a1 += delta;
      else a2 += delta;
    }
    return { a1, a2 };
  });

  rows.push({ size, write, all, month, byAccount, search, balance });
}

const pad = (s, n) => String(s).padEnd(n);
const num = (n) => `${n.toFixed(1)} ms`.padStart(11);

console.log('\nDaily Mint — query performance (node:sqlite, in-memory, desktop CPU)\n');
console.log(pad('transactions', 14) + ['bulk insert', 'load all', 'month', 'account', 'search', 'balances'].map((h) => pad(h.padStart(11), 13)).join(''));
console.log('-'.repeat(14 + 13 * 6));
for (const r of rows) {
  console.log(
    pad(r.size.toLocaleString(), 14) +
      [r.write, r.all, r.month, r.byAccount, r.search, r.balance].map((m) => pad(num(m.ms), 13)).join('')
  );
}
const last = rows.at(-1);
console.log(`\nrows matched — month: ${last.month.result.length}, account: ${last.byAccount.result.length}, search: ${last.search.result.length}`);
if (last.month.result.length === 0) {
  console.error('\nBENCHMARK INVALID: the month query matched no rows, so its timing is meaningless.');
  process.exit(1);
}
console.log('\nDesktop CPU, in-memory database. Figures are RELATIVE, not device numbers.\n');

db.close();
