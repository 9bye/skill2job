import { companyDirectory } from './company-directory.mjs';
import { vacancySources } from './vacancy-sources.mjs';

export const legacySchema = `
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, phone TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('candidate','employer')),
    skills TEXT NOT NULL DEFAULT '', headline TEXT NOT NULL DEFAULT '', verified INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS companies (
    owner_id TEXT PRIMARY KEY REFERENCES users(id), bin TEXT NOT NULL UNIQUE, name TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY, owner_id TEXT REFERENCES users(id), company TEXT NOT NULL, initials TEXT NOT NULL,
    bin TEXT NOT NULL, title TEXT NOT NULL, city TEXT NOT NULL, format TEXT NOT NULL, category TEXT NOT NULL,
    minimum INTEGER NOT NULL, maximum INTEGER NOT NULL, skills TEXT NOT NULL, color TEXT NOT NULL,
    description TEXT NOT NULL, audit TEXT NOT NULL DEFAULT 'pending', state TEXT NOT NULL DEFAULT 'draft',
    created INTEGER NOT NULL, checked INTEGER, deposit INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS saved (
    user_id TEXT NOT NULL REFERENCES users(id), job_id TEXT NOT NULL REFERENCES jobs(id), PRIMARY KEY(user_id, job_id)
  );
  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), job_id TEXT NOT NULL REFERENCES jobs(id),
    state TEXT NOT NULL DEFAULT 'new', note TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(user_id, job_id)
  );
  CREATE TABLE IF NOT EXISTS interviews (
    user_id TEXT NOT NULL REFERENCES users(id), job_id TEXT NOT NULL REFERENCES jobs(id),
    score INTEGER NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(user_id, job_id)
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id),
    sender_id TEXT NOT NULL REFERENCES users(id), body TEXT NOT NULL, created INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS listed_candidates (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS invitations (
    id TEXT PRIMARY KEY, candidate_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE, message TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','declined')),
    created INTEGER NOT NULL, responded INTEGER,
    UNIQUE(candidate_id, job_id)
  );
  CREATE INDEX IF NOT EXISTS invitation_jobs ON invitations(job_id);
`;

export const migrations = [legacySchema,
`
  ALTER TABLE jobs ADD COLUMN openings INTEGER NOT NULL DEFAULT 1 CHECK(openings >= 1);
  UPDATE jobs SET openings = MAX(1, (
    SELECT COUNT(*) FROM applications a WHERE a.job_id = jobs.id AND a.state IN ('hired','paid')
  ));
  ALTER TABLE applications ADD COLUMN resume TEXT CHECK(resume IS NULL OR json_valid(resume));
  CREATE TABLE resumes (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    experience TEXT NOT NULL, education TEXT NOT NULL, city TEXT NOT NULL,
    expectedSalary INTEGER, portfolio TEXT NOT NULL
  );
  CREATE TABLE application_events (
    id INTEGER PRIMARY KEY, application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    state TEXT NOT NULL, created INTEGER
  );
  INSERT INTO application_events(application_id, state, created)
    SELECT id, 'new', created FROM applications;
  INSERT INTO application_events(application_id, state, created)
    SELECT id, state, NULL FROM applications WHERE state <> 'new';
  CREATE TABLE notifications (
    id INTEGER PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, title TEXT NOT NULL, actor TEXT NOT NULL, state TEXT,
    application_id TEXT REFERENCES applications(id) ON DELETE CASCADE,
    message_id INTEGER REFERENCES messages(id) ON DELETE CASCADE,
    created INTEGER NOT NULL, read_at INTEGER
  );
  CREATE INDEX application_events_order ON application_events(application_id, id);
  CREATE INDEX application_jobs ON applications(job_id, state);
  CREATE INDEX job_states ON jobs(state);
  CREATE INDEX message_threads ON messages(application_id, id);
  CREATE INDEX notification_inbox ON notifications(user_id, id);
  CREATE INDEX notification_unread ON notifications(user_id, kind) WHERE read_at IS NULL;
`,
`
  CREATE TABLE company_directory (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    sector TEXT NOT NULL,
    city TEXT NOT NULL,
    website TEXT NOT NULL,
    source TEXT NOT NULL,
    aliases TEXT NOT NULL,
    source_date TEXT NOT NULL
  );
`,
`
  CREATE TABLE external_vacancies (
    id TEXT PRIMARY KEY,
    company TEXT NOT NULL,
    title TEXT NOT NULL,
    original_title TEXT NOT NULL,
    city TEXT NOT NULL,
    sector TEXT NOT NULL,
    format TEXT NOT NULL,
    minimum INTEGER,
    maximum INTEGER,
    currency TEXT,
    salary_terms TEXT NOT NULL,
    description TEXT NOT NULL,
    source TEXT NOT NULL UNIQUE,
    published INTEGER NOT NULL,
    valid_until INTEGER NOT NULL CHECK (valid_until > published),
    verified_on TEXT NOT NULL,
    CHECK (minimum IS NULL OR minimum > 0),
    CHECK (maximum IS NULL OR maximum > 0),
    CHECK (minimum IS NULL OR maximum IS NULL OR minimum <= maximum)
  );
`,
`
  -- Ownerless jobs let imported listings use the existing application history and access checks.
  INSERT INTO jobs (id, company, initials, bin, title, city, format, category, minimum, maximum,
    skills, color, description, state, created)
  SELECT id, company, substr(company, 1, 1), '', title, city, format, '',
    coalesce(minimum, maximum, 0), coalesce(maximum, minimum, 0),
    '', 'blue', description, 'published', published
  FROM external_vacancies;
`,
`
  ALTER TABLE jobs ADD COLUMN experience TEXT NOT NULL DEFAULT '';
`,
];

export function migrationSeeds(version) {
  if (version === 3) {
    const sql = `INSERT INTO company_directory (code,name,sector,city,website,source,aliases,source_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    return companyDirectory.map(({ code, name, sector, city, website, source, aliases }) => ({
      sql, args:[code,name,sector,city,website,source,aliases,'2026-12-11'],
    }));
  }
  if (version === 4) {
    const sql = `INSERT INTO external_vacancies
      (id, company, title, original_title, city, sector, format, minimum, maximum, currency, salary_terms, description, source, published, valid_until, verified_on)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    return vacancySources.map(entry => ({
      sql, args:[entry.id, entry.company, entry.title, entry.original_title, entry.city, entry.sector, entry.format,
        entry.minimum, entry.maximum, entry.currency, entry.salary_terms, entry.description, entry.source, entry.published, entry.valid_until, entry.verified_on],
    }));
  }
  return [];
}

export function migrate(db) {
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec('BEGIN IMMEDIATE');
  try {
    let version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > migrations.length) throw new Error('This database needs a newer version of Skill2Job.');
    while (version < migrations.length) {
      db.exec(migrations[version]);
      version += 1;
      for (const { sql, args } of migrationSeeds(version)) db.prepare(sql).run(...args);
      db.exec(`PRAGMA user_version = ${version}`);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
