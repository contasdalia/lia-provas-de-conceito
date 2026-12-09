// Imitação mínima da API do D1 sobre node:sqlite, para testar o Worker sem a Cloudflare.
import { DatabaseSync } from 'node:sqlite';

export function d1Memoria() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, params = []) => ({
    bind: (...p) => stmt(sql, p),
    all: async () => ({ results: db.prepare(sql).all(...params) }),
    first: async () => db.prepare(sql).get(...params) ?? null,
    run: async () => { const r = db.prepare(sql).run(...params); return { meta: { changes: r.changes } }; },
    _exec: () => { const s = db.prepare(sql); return s.columns().length ? { results: s.all(...params) } : (s.run(...params), { results: [] }); },
  });
  return {
    prepare: (sql) => stmt(sql),
    batch: async (lista) => {
      db.exec('BEGIN');
      try { const r = lista.map((s) => s._exec()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}
