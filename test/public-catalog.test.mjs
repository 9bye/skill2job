import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { experienceLabels } from '../public/options.js';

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

    for (const sample of [...list.jobs, ...list.externalJobs]) {
      const detail = await fetch(origin + '/api/jobs/' + sample.id);
      assert.equal(detail.status, 200);
      const { job, application, accepting } = await detail.json();
      assert.equal(job.title, sample.title);
      assert.ok(Object.hasOwn(experienceLabels, sample.experience), sample.id);
      assert.equal(job.experience, sample.experience);
      assert.equal(application, null);
      assert.equal(accepting, false);
      for (const section of ['responsibilities','requirements','conditions']) {
        assert.ok(job.details[section].length > 0, sample.id + ' is missing ' + section);
      }
      if (sample.external) {
        assert.ok(!('source' in sample));
        assert.ok(!('source' in job));
        assert.deepEqual(job.details, sample.details);
      }
      const page = await fetch(origin + '/job/' + sample.id);
      assert.equal(page.status, 200);
      assert.ok((await page.text()).includes(`<title>${sample.title} · Skill2Job</title>`));
    }
    assert.equal((await fetch(origin + '/job/unknown-vacancy')).status, 404);
    assert.equal((await fetch(origin + '/api/register', { method:'POST' })).status, 503);
  });
  await test('public company pages link to the matching vacancies and share their company status', async () => {
    for (const [companyId, jobId, status] of [
      ['kcel', 'ext-hh-140216952', 'pending'],
      ['forma-studio', 'design-01', 'verified'],
      ['oima-lab', 'market-04', 'sandbox'],
      ['blocked-demo', null, 'blocked'],
    ]) {
      const response = await fetch(origin + '/api/company-directory/' + companyId);
      assert.equal(response.status, 200);
      const { company } = await response.json();
      assert.equal(company.status, status);
      assert.ok(company.description);
      const profilePage = await fetch(origin + '/companies/' + companyId);
      assert.equal(profilePage.status, 200);
      assert.ok((await profilePage.text()).includes(`<title>${company.name} · Skill2Job</title>`));
      assert.deepEqual(company.vacancies.map(job => job.id), jobId ? [jobId] : []);
      if (jobId) {
        const detail = await fetch(origin + '/api/jobs/' + jobId);
        const listing = await detail.json();
        assert.deepEqual(listing.company, { id:company.id, name:company.name, status });
      }
    }
    const directory = await fetch(origin + '/api/company-directory?q=Kcell');
    const { companies } = await directory.json();
    assert.equal(companies[0].firstVacancy, 'ext-hh-140216952');
    assert.equal(companies[0].website, 'https://www.kcell.kz/');
    assert.equal((await fetch(origin + '/companies/nonexistent-company')).status, 404);
  });
} finally {
  server.close();
  await once(server, 'close');
}
