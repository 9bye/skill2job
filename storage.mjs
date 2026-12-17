import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrate, migrations, migrationSeeds } from './database.mjs';
import { sampleJobRows } from './catalog.mjs';

const seedSql = `INSERT INTO jobs
  (id, company, initials, bin, title, city, format, category, minimum, maximum, skills, color, description, audit, state, created, checked, deposit, experience)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET title = excluded.title, description = excluded.description, skills = excluded.skills,
    experience = excluded.experience
  WHERE jobs.owner_id IS NULL AND (
    jobs.title <> excluded.title OR jobs.description <> excluded.description OR jobs.skills <> excluded.skills OR
    jobs.experience <> excluded.experience
  )`;

function catalogStatements() {
  return sampleJobRows().map(job => ({
    sql:seedSql, args:[job.id, job.company, job.initials, job.bin, job.title, job.city, job.format, job.category,
      job.minimum, job.maximum, job.skills, job.color, job.description, job.audit, job.created, job.checked, job.deposit, job.experience],
  }));
}

async function localDriver() {
  const path = process.env.SKILL2JOB_DB || join(import.meta.dirname, 'data', 'skill2job.sqlite');
  if (path !== ':memory:') mkdirSync(dirname(resolve(path)), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  migrate(db);
  for (const { sql, args } of catalogStatements()) db.prepare(sql).run(...args);
  const execute = (method, sql, args) => db.prepare(sql)[method](...args);
  let queue = Promise.resolve();
  function serial(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  }
  return {
    execute: (...args) => serial(() => execute(...args)),
    transaction: work => serial(async () => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await work(execute);
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    }),
  };
}

async function remoteTransaction(client, write) {
  const tx = await client.transaction('write');
  try {
    const result = await write(tx);
    await tx.commit();
    return result;
  } finally {
    tx.close();
  }
}

async function readRemoteSchemaVersion(connection) {
  const { rows } = await connection.execute(
    "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'skill2job_schema'",
  );
  if (!rows.length) return null;
  const { rows:[schema] } = await connection.execute('SELECT version FROM skill2job_schema WHERE id = 1');
  return schema.version;
}

async function remoteDriver(url) {
  const { createClient } = await import('@libsql/client/web');
  const client = createClient({ url, authToken:process.env.SKILL2JOB_DB_TOKEN });
  if (await readRemoteSchemaVersion(client) !== migrations.length) {
    await remoteTransaction(client, async tx => {
      let version = await readRemoteSchemaVersion(tx);
      if (version === null) {
        // Import the schema version written by older releases. Turso only permits reading this pragma.
        const { rows:[legacy] } = await tx.execute('PRAGMA user_version');
        version = legacy.user_version;
      }
      if (version > migrations.length) throw new Error('This database needs a newer version of Skill2Job.');
      while (version < migrations.length) {
        await tx.executeMultiple(migrations[version]);
        version += 1;
        const seeds = migrationSeeds(version);
        if (seeds.length) await tx.batch(seeds);
      }
      await tx.execute(`CREATE TABLE IF NOT EXISTS skill2job_schema (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        version INTEGER NOT NULL
      )`);
      await tx.execute({
        sql: 'INSERT INTO skill2job_schema (id, version) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET version = excluded.version',
        args: [version],
      });
    });
  }
  await client.batch(catalogStatements(), 'write');
  function query(target) {
    return async (method, sql, args) => {
      const result = await target.execute({ sql, args });
      if (method === 'run') return { changes:result.rowsAffected, lastInsertRowid:result.lastInsertRowid };
      return method === 'all' ? result.rows : result.rows[0];
    };
  }
  return { execute:query(client), transaction:work => remoteTransaction(client, tx => work(query(tx))) };
}

let opening;
export function initStorage() {
  if (opening) return opening;
  const url = process.env.SKILL2JOB_DB_URL;
  if (process.env.VERCEL && !url) throw new Error('Set SKILL2JOB_DB_URL and SKILL2JOB_DB_TOKEN for Vercel.');
  opening = (url ? remoteDriver(url) : localDriver()).catch(error => {
    opening = undefined;
    throw error;
  });
  return opening;
}

const scope = new AsyncLocalStorage();
async function execute(method, sql, args) {
  const current = scope.getStore();
  if (current) return current(method, sql, args);
  return (await initStorage()).execute(method, sql, args);
}

export function q(sql) {
  return {
    all: (...args) => execute('all', sql, args),
    get: (...args) => execute('get', sql, args),
    run: (...args) => execute('run', sql, args),
  };
}

export async function transaction(work) {
  return (await initStorage()).transaction(connection => scope.run(connection, work));
}

export function isUniqueError(error) {
  return error.errcode === 2067 || error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    (error.code === 'SQLITE_CONSTRAINT' && error.message.includes('UNIQUE constraint failed'));
}
