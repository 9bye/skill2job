import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';

delete process.env.VERCEL;
delete process.env.SKILL2JOB_DB_URL;
process.env.SKILL2JOB_DB = ':memory:';
const { default:handler } = await import('../api/entry.mjs');

test('imported demo vacancies accept private applications without duplicating catalog entries', async () => {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}/api`;
  let session;
  async function request(path, { data, status = 200, signedIn = true } = {}) {
    const headers = session && signedIn ? { cookie:session } : {};
    if (data) headers['Content-Type'] = 'application/json';
    const response = await fetch(origin + path, { method:data ? 'POST' : 'GET', headers, body:data ? JSON.stringify(data) : undefined });
    assert.equal(response.status, status, path);
    const cookie = response.headers.get('set-cookie');
    if (cookie) session = cookie.split(';')[0];
    return response.json();
  }

  try {
    const { jobs, externalJobs } = await request('/jobs');
    assert.equal(jobs.length, 6);
    assert.equal(externalJobs.length, 10);
    const first = externalJobs[0];
    await request(`/jobs/${first.id}/apply`, { data:{}, status:401 });
    await request('/register', { data:{
      name:'Сынақ Үміткер', email:'applicant@example.test', phone:'+77001112345',
      password:'Moss!Dawn_6930', role:'candidate',
    } });

    const applications = new Map();
    for (const job of externalJobs) {
      assert.equal(job.demoListing, true);
      const path = `/jobs/${job.id}`;
      assert.equal((await request(path)).accepting, true);
      const { application } = await request(path + '/apply', { data:{ note:'Сынақ өтінімі' } });
      assert.equal(application.demoListing, true);
      applications.set(job.id, application.id);
      assert.deepEqual((await request(path)).application, { id:application.id, state:'new' });
    }
    await request(`/jobs/${first.id}/apply`, { data:{}, status:409 });
    const dashboard = await request('/dashboard');
    assert.equal(dashboard.applications.length, 10);
    for (const row of dashboard.applications) {
      assert.equal(row.id, applications.get(row.job_id));
      assert.equal(row.chat_supported, 0);
    }
    const path = `/applications/${applications.get(first.id)}`;
    assert.equal((await request(path)).demoListing, true);
    await request(path, { signedIn:false, status:401 });
    await request(path + '/messages', { status:409 });
    await request(path + '/withdraw', { data:{} });
    assert.equal((await request(path)).history.at(-1).state, 'withdrawn');
  } finally {
    server.close();
    await once(server, 'close');
  }
});
