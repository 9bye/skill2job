import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';

process.env.VERCEL = '1';
process.env.SKILL2JOB_DB_URL = 'libsql://skill2job-test.invalid';
delete process.env.SKILL2JOB_DB_TOKEN;
const { default:handler } = await import('../api/entry.mjs');

const server = createServer(handler);
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;

try {
  await test('visitors can browse when the database URL is set but the token is missing', async () => {
    const account = await fetch(origin + '/api/me', { headers:{ cookie:'s2j_session=' + 'a'.repeat(64) } });
    assert.deepEqual(await account.json(), {user:null});
    const response = await fetch(origin + '/api/entry?__s2j_route=/api/jobs');
    assert.equal(response.status, 200);
    const list = await response.json();
    assert.equal(list.catalogOnly, true);
    assert.equal(list.jobs.length, 6);
    assert.equal(list.externalJobs.length, 10);
    assert.ok(list.jobs.some(job => job.city === 'Астана'));
    assert.deepEqual(list.saved, []);
    assert.ok(list.jobs.every(job => job.demoListing && !('owner_id' in job)));

    for (const sample of [list.jobs[0], ...list.externalJobs]) {
      const detail = await fetch(origin + '/api/jobs/' + sample.id);
      assert.equal(detail.status, 200);
      const { job, application, accepting } = await detail.json();
      assert.equal(job.title, sample.title);
      assert.equal(application, null);
      assert.equal(accepting, false);
      if (sample.external) {
        assert.ok(!('source' in sample));
        assert.ok(!('source' in job));
        assert.deepEqual(job.details, sample.details);
        for (const section of ['responsibilities','requirements','conditions']) {
          assert.ok(job.details[section].length > 0, sample.id + ' is missing ' + section);
        }
      }
      const page = await fetch(origin + '/job/' + sample.id);
      assert.equal(page.status, 200);
      assert.ok((await page.text()).includes(`<title>${sample.title} · Skill2Job</title>`));
    }
    assert.equal((await fetch(origin + '/job/unknown-vacancy')).status, 404);
    assert.equal((await fetch(origin + '/api/register', { method:'POST' })).status, 503);
  });
} finally {
  server.close();
  await once(server, 'close');
}
