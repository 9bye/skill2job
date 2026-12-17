import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { legacySchema, migrate, migrations } from '../database.mjs';

test('upgrades unversioned local data without changing existing applications or inventing history dates', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(legacySchema);
    db.exec(`
      INSERT INTO users (id, name, email, phone, password_hash, role)
      VALUES ('owner','Company','owner@example.test','+77000000001','fixture','employer'),
        ('candidate','Candidate','candidate@example.test','+77000000002','fixture','candidate');
      INSERT INTO jobs (id, owner_id, company, initials, bin, title, city, format, category, minimum, maximum,
        skills, color, description, created)
      VALUES ('job','owner','Company','C','999900000009','Engineer','Алматы','Гибрид','Разработка',500,700,
        'SQL','blue','Existing job with a previous application.',100);
      INSERT INTO applications (id, user_id, job_id, state, note, created)
      VALUES ('application','candidate','job','interview','Existing note',200);
      INSERT INTO messages (application_id, sender_id, body, created) VALUES ('application','owner','Existing message',210);
      INSERT INTO listed_candidates (user_id) VALUES ('candidate');
    `);
    migrate(db);
    migrate(db);

    assert.equal(db.prepare('PRAGMA user_version').get().user_version,migrations.length);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM users').get().count,2);
    assert.equal(db.prepare("SELECT openings FROM jobs WHERE id='job'").get().openings,1);
    assert.equal(db.prepare("SELECT experience FROM jobs WHERE id='job'").get().experience,'');
    const app = db.prepare("SELECT state, note, resume FROM applications WHERE id='application'").get();
    assert.deepEqual({...app},{state:'interview',note:'Existing note',resume:null});
    const history = db.prepare('SELECT state, created FROM application_events ORDER BY id').all().map(item => ({...item}));
    assert.deepEqual(history,[{state:'new',created:200},{state:'interview',created:null}]);
    assert.equal(db.prepare('SELECT body FROM messages').get().body,'Existing message');
    assert.equal(db.prepare('SELECT user_id FROM listed_candidates').get().user_id,'candidate');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM company_directory').get().count,20);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM jobs WHERE owner_id IS NOT NULL').get().count,1);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM external_vacancies').get().count,10);
    assert.equal(db.prepare(`SELECT COUNT(*) AS count FROM jobs j JOIN external_vacancies e ON e.id = j.id
      WHERE j.owner_id IS NULL AND j.state = 'published'`).get().count,10);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  } finally {
    db.close();
  }
});

test('opens a clean database and refuses a database from a newer version', () => {
  const db = new DatabaseSync(':memory:');
  try {
    migrate(db);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM notifications').get().count,0);
    const companies = db.prepare('SELECT code, source, website FROM company_directory').all();
    assert.equal(companies.length,20);
    for (const {code,source,website} of companies) {
      assert.equal(source,`https://kase.kz/en/issuers/${code}/`);
      assert.match(website,/^https?:\/\//);
    }
    const jobs = db.prepare('SELECT id, company, sector, source, published, valid_until FROM external_vacancies').all();
    assert.equal(jobs.length,10);
    assert.equal(new Set(jobs.map(job => job.company)).size,10);
    assert.equal(new Set(jobs.map(job => job.sector)).size,10);
    for (const job of jobs) {
      assert.equal(job.source,'https://hh.kz/vacancy/' + job.id.slice('ext-hh-'.length));
      assert.ok(job.valid_until > job.published);
    }
    db.exec('PRAGMA user_version = 999');
    assert.throws(() => migrate(db),/newer version/);
    assert.equal(db.prepare('PRAGMA user_version').get().user_version,999);
  } finally {
    db.close();
  }
});
