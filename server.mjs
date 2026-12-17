import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { initStorage, isUniqueError, q, transaction } from './storage.mjs';
import { nextStates, withdrawable } from './public/recruiting.js';
import { sampleJobs, sampleJobRows } from './catalog.mjs';
import { vacancySources } from './vacancy-sources.mjs';
import { companyProfiles } from './company-profiles.mjs';
import { categories, cities, formats, experienceLabels } from './public/options.js';

const root = import.meta.dirname;
const candidateIsListed = async id => Boolean(await q('SELECT 1 FROM listed_candidates WHERE user_id = ?').get(id));

const derive = promisify(scrypt);
const digest = token => createHash('sha256').update(token).digest('hex');
const nonexistentHash = await passwordHash(randomBytes(32).toString('hex'));
const sessionTime = 7 * 86400000;
const weakWords = /password|qwerty|123456|654321|пароль|йцукен|құпия\s*сөз|qupiasoz|skill2job|letmein|admin123|welcome123|asdfgh|abc123/iu;
const attempts = new Map();
const clean = value => typeof value === 'string' ? value.trim() : '';
const normalizedPhone = value => {
  const digits = clean(value).replace(/[+\s()-]/g, '');
  if (/^8\d{10}$/.test(digits)) return '+7' + digits.slice(1);
  return /^7\d{10}$/.test(digits) ? '+' + digits : '';
};
const publicUser = async user => user && ({
  id: user.id, role: user.role, name: user.name, email: user.email, phone: user.phone,
  verified: Boolean(user.verified), skills: user.skills, headline: user.headline,
  discoverable: user.role === 'candidate' && await candidateIsListed(user.id),
  ...(user.role === 'candidate' && { resume:await readResume(user.id) }),
});
const sampleJobDetails = new Map(sampleJobs.map(({ id, details }) => [id, details]));
const publicJob = ({ owner_id, ...job }) => ({
  ...job, demoListing:!owner_id, ...(!owner_id && { details:sampleJobDetails.get(job.id) }),
});
const externalJobDetails = new Map(vacancySources.map(({ id, details, experience }) => [id, { details, experience }]));
const externalVacancy = ({ source, ...job }) => ({
  ...job, ...externalJobDetails.get(job.id), external:true, demoListing:true,
});
const databaseConfigured = process.env.SKILL2JOB_DB_URL?.trim() && process.env.SKILL2JOB_DB_TOKEN?.trim();
const catalogOnly = Boolean(process.env.VERCEL && !databaseConfigured);
const catalogUnavailable = 'Жеке кабинет қазір қолжетімсіз. Бос орындарды тіркелмей қарай аласыз.';
const bundledJobs = catalogOnly ? sampleJobRows() : [];
const bundledExternalJobs = catalogOnly ? vacancySources.map(externalVacancy)
  .sort((a, b) => b.published - a.published || a.id.localeCompare(b.id)) : [];
const bundledStats = catalogOnly ? {
  verified:bundledJobs.filter(job => ['verified','platinum'].includes(job.audit)).length,
  escrow:bundledJobs.filter(job => job.audit === 'sandbox').length,
  blocked:0,
} : null;

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function field(value, min, max, label) {
  const result = clean(value);
  if (result.length < min || result.length > max) {
    const length = min === 0 ? `${max} таңбадан аспауы` : `${min}–${max} таңбадан тұруы`;
    fail(400, `«${label}» өрісіндегі мәтін ${length} керек.`);
  }
  return result;
}

async function readResume(id) {
  return await q('SELECT experience, education, city, expectedSalary, portfolio FROM resumes WHERE user_id = ?').get(id) ??
    { experience:'', education:'', city:'', expectedSalary:null, portfolio:'' };
}

async function saveResume(userId, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(400, 'Түйіндеме деректерін тексеріңіз.');
  const experience = field(input.experience, 0, 2400, 'Жұмыс тәжірибесі');
  const education = field(input.education, 0, 1000, 'Білімі');
  const city = field(input.city, 0, 80, 'Қала');
  const portfolio = field(input.portfolio, 0, 300, 'Портфолио сілтемесі');
  const expectedSalary = input.expectedSalary === '' || input.expectedSalary == null ? null : Number(input.expectedSalary);
  if (expectedSalary !== null && (!Number.isInteger(expectedSalary) || expectedSalary < 1 || expectedSalary > 100000000)) {
    fail(400, 'Қалаған жалақыны 1 мен 100 000 000 теңге аралығында енгізіңіз.');
  }
  if (portfolio) {
    const url = URL.parse(portfolio);
    if (!url || !['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
      fail(400, 'Портфолио сілтемесі https:// немесе http:// деп басталуы керек.');
    }
  }
  await q(`INSERT INTO resumes (user_id, experience, education, city, expectedSalary, portfolio) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET experience=excluded.experience, education=excluded.education, city=excluded.city,
      expectedSalary=excluded.expectedSalary, portfolio=excluded.portfolio`)
    .run(userId, experience, education, city, expectedSalary, portfolio);
}

function validatePassword(password, email, phone, name) {
  const emailName = email.split('@')[0].toLowerCase();
  const lower = password.toLowerCase();
  if (password.length < 12 || password.length > 128 || !/\p{L}/u.test(password) || !/\p{N}/u.test(password) ||
      !/[\p{P}\p{S}]/u.test(password) || weakWords.test(password) || new Set(lower).size < 7 ||
      (emailName.length >= 4 && lower.includes(emailName)) || lower.includes(phone.slice(-7)) ||
      name.toLowerCase().split(/\s+/).some(part => part.length >= 4 && lower.includes(part))) {
    fail(400, 'Құпиясөз 12–128 таңбадан тұруы және әріп, цифр мен арнайы таңбаны қамтуы керек. Жиі қолданылатын құпиясөзді немесе жеке деректеріңізді пайдаланбаңыз.');
  }
}

async function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + (await derive(password, salt, 64)).toString('hex');
}

async function checkPassword(password, hash) {
  const [salt, existing] = hash.split(':');
  const calculated = await derive(password, salt, 64);
  return timingSafeEqual(calculated, Buffer.from(existing, 'hex'));
}

function secureCookie(req) {
  return Boolean(process.env.VERCEL || req.socket?.encrypted ||
    req.headers['x-forwarded-proto']?.split(',')[0].trim() === 'https');
}

async function setSession(req, res, userId) {
  const token = randomBytes(32).toString('hex');
  await q('DELETE FROM sessions WHERE expires <= ? OR token = ?').run(Date.now(), digest(cookieToken(req)));
  await q('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)').run(digest(token), userId, Date.now() + sessionTime);
  res.setHeader('Set-Cookie', sessionCookie(req, token, sessionTime / 1000));
}

function sessionCookie(req, token, age) {
  return `s2j_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secureCookie(req) ? '; Secure' : ''}`;
}

function cookieToken(req) {
  return req.headers.cookie?.match(/(?:^|;\s*)s2j_session=([a-f0-9]{64})(?:;|$)/)?.[1] || '';
}

async function signedIn(req) {
  const token = cookieToken(req);
  return token ? await q(`SELECT users.* FROM users JOIN sessions ON users.id = sessions.user_id
    WHERE sessions.token = ? AND sessions.expires > ?`).get(digest(token), Date.now()) : null;
}

function requireRole(user, role) {
  if (!user) fail(401, 'Жалғастыру үшін аккаунтыңызға кіріңіз.');
  if (role && user.role !== role) fail(403, 'Аккаунтыңызда бұл әрекетке рұқсат жоқ.');
}

async function readCompany(user) {
  const company = await q('SELECT name, bin FROM companies WHERE owner_id = ?').get(user.id);
  if (!company) fail(409, 'Алдымен компания деректерін толтырыңыз.');
  return company;
}

async function requireRecruiter(user) {
  requireRole(user, 'employer');
  if (!user.verified) fail(403, 'Алдымен басшының өкілеттігін ЭЦҚ арқылы растаңыз.');
  await readCompany(user);
}

async function searchCandidates(url, user) {
  await requireRecruiter(user);
  const search = clean(url.searchParams.get('q')).slice(0, 120);
  const fold = value => value.normalize('NFKC').toLocaleLowerCase('kk-KZ');
  const terms = fold(search).split(/\s+/).filter(Boolean);
  const matches = (await q(`SELECT u.id, u.name, u.headline, u.skills
    FROM listed_candidates p JOIN users u ON u.id = p.user_id WHERE u.role = 'candidate'
    ORDER BY u.name, u.id`).all()).filter(profile => {
    const value = fold([profile.name, profile.headline, profile.skills].join(' '));
    return terms.every(term => value.includes(term));
  });
  const limit = 20;
  const pages = Math.max(1, Math.ceil(matches.length / limit));
  const requested = Number(url.searchParams.get('page'));
  const page = Number.isSafeInteger(requested) ? Math.max(1, Math.min(pages, requested)) : 1;
  return { search, candidates: matches.slice((page - 1) * limit, page * limit), total: matches.length, page, pages };
}

const auditPriority = { pending:0, verified:1, platinum:1, sandbox:2, blocked:3 };

function companyWithVacancies(profile, jobs) {
  let status = profile.audit ?? 'pending';
  for (const job of jobs) {
    if (auditPriority[job.audit] > auditPriority[status]) status = job.audit;
  }
  const vacancies = jobs.map(({ id, title, city, format, minimum, maximum, currency }) =>
    ({ id, title, city, format, minimum, maximum, currency }));
  const { audit, ...details } = profile;
  return { ...details, status:status === 'platinum' ? 'verified' : status, vacancies };
}

const sampleVacanciesByCompany = Map.groupBy([...vacancySources, ...sampleJobs], job => job.company);
const fixedCompanyProfiles = new Map(companyProfiles.map(profile =>
  [profile.id, companyWithVacancies(profile, sampleVacanciesByCompany.get(profile.name) ?? [])]));
const companyIdByName = new Map(companyProfiles.map(profile => [profile.name, profile.id]));

async function registeredCompanyJobs(bin = '') {
  if (catalogOnly) return [];
  return await q(`SELECT j.id, j.title, j.city, j.format, j.minimum, j.maximum, j.audit, c.name AS company, c.bin
    FROM companies c JOIN jobs j ON j.owner_id = c.owner_id
    WHERE j.state = 'published'${bin ? ' AND c.bin = ?' : ''}
    ORDER BY j.created DESC, j.id`).all(...(bin ? [bin] : []));
}

function registeredCompanyProfile(jobs) {
  const [first] = jobs;
  return companyWithVacancies({
    id:'employer-' + first.bin, bin:first.bin, name:first.company,
    description:'Бұл жұмыс беруші бос орындарын Skill2Job платформасында жариялайды.',
    city:jobs.every(job => job.city === first.city) ? first.city : '',
  }, jobs);
}

async function readCompanyProfile(id) {
  if (fixedCompanyProfiles.has(id)) return fixedCompanyProfiles.get(id);
  const bin = id.match(/^employer-(\d{12})$/)?.[1];
  if (!bin) return null;
  const jobs = await registeredCompanyJobs(bin);
  return jobs.length ? registeredCompanyProfile(jobs) : null;
}

function companySummary({ aliases, vacancies, ...company }) {
  return { ...company, vacancyCount:vacancies.length, firstVacancy:vacancies[0]?.id ?? null };
}

async function companyForVacancy(job) {
  const id = job.owner_id ? 'employer-' + job.bin : companyIdByName.get(job.company);
  if (!id) return null;
  const company = await readCompanyProfile(id);
  return company && { id, name:company.name, status:company.status };
}

async function searchCompanyDirectory(url) {
  const query = clean(url.searchParams.get('q')).slice(0,120);
  const sector = clean(url.searchParams.get('sector')).slice(0,80);
  const fold = value => value.normalize('NFKC').toLocaleLowerCase('kk-KZ');
  const terms = fold(query).split(/\s+/).filter(Boolean);
  const employerJobs = Map.groupBy(await registeredCompanyJobs(), job => job.bin);
  const records = [...fixedCompanyProfiles.values(), ...Array.from(employerJobs.values(), registeredCompanyProfile)];
  const compare = new Intl.Collator('kk-KZ').compare;
  const sectors = [...new Set(records.map(company => company.sector).filter(Boolean))].sort(compare);
  const companies = records.filter(company =>
    (!sector || company.sector === sector) &&
    terms.every(term => fold([company.code,company.name,company.city,company.sector,company.aliases,company.bin].join(' ')).includes(term)),
  ).sort((a,b) => compare(a.name,b.name)).map(companySummary);
  return { query,sector,sectors,total:records.length,companies };
}

async function findJob(id, user, includeClosedApplication = false) {
  const job = await q('SELECT * FROM jobs WHERE id = ?').get(id);
  if (!job) fail(404, 'Бос орын табылмады немесе жабылған.');
  if (job.state === 'published' || job.owner_id === user?.id) return job;
  const application = includeClosedApplication && user?.role === 'candidate' &&
    await q('SELECT 1 FROM applications WHERE user_id = ? AND job_id = ?').get(user.id, id);
  if (!application) fail(404, 'Бос орын табылмады немесе жабылған.');
  return job;
}

async function readListing(id, user) {
  if (catalogOnly) {
    const job = bundledExternalJobs.find(item => item.id === id) ?? bundledJobs.find(item => item.id === id);
    if (!job) fail(404, 'Бос орын табылмады немесе жабылған.');
    return job;
  }
  const external = await q('SELECT * FROM external_vacancies WHERE id = ?').get(id);
  return external ? externalVacancy(external) : findJob(id, user, true);
}

async function ownedJob(id, user) {
  requireRole(user, 'employer');
  const job = await q('SELECT * FROM jobs WHERE id = ? AND owner_id = ?').get(id, user.id);
  if (!job) fail(404, 'Жеке кабинетіңізден бұл бос орын табылмады.');
  return job;
}

function allowedChoice(value, choices, label) {
  if (!choices.includes(value)) fail(400, `«${label}» өрісінен жарамды нұсқаны таңдаңыз.`);
  return value;
}

function jobForm(data, previousExperience = '') {
  const minimum = Number(data.minimum);
  const maximum = Number(data.maximum);
  if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 1 || maximum < minimum || maximum > 100000000) {
    fail(400, 'Жалақының төменгі және жоғарғы шегін теңгемен дұрыс көрсетіңіз.');
  }
  const experience = data.experience === undefined ? previousExperience :
    allowedChoice(data.experience, ['', ...Object.keys(experienceLabels)], 'Жұмыс тәжірибесі');
  return [field(data.title, 3, 90, 'Лауазым'), allowedChoice(data.city, cities, 'Қала'),
    allowedChoice(data.format, formats, 'Жұмыс тәртібі'), allowedChoice(data.category, categories, 'Санат'),
    minimum, maximum, field(data.skills, 2, 250, 'Дағдылар'), field(data.description, 20, 5000, 'Сипаттама'), experience];
}

function openingCount(value = 1) {
  const openings = Number(value);
  if (!Number.isInteger(openings) || openings < 1 || openings > 100) fail(400, 'Орын саны 1 мен 100 аралығында болуы керек.');
  return openings;
}

async function fills(id) {
  return await q(`SELECT COUNT(CASE WHEN state IN ('hired','paid') THEN 1 END) AS filled,
    COUNT(CASE WHEN state = 'paid' THEN 1 END) AS paid FROM applications WHERE job_id = ?`).get(id);
}

const escrowUnit = maximum => Math.max(1, Math.round(maximum * .2));
const escrowRequired = (job, progress) => Math.max(0, job.openings - progress.paid) * escrowUnit(job.maximum);
const editableJob = async job => ({
  ...publicJob(job),
  ...(job.audit === 'sandbox' && { requiredDeposit:escrowRequired(job,await fills(job.id)) }),
});

function manageJob(id,user,action,data) {
  return transaction(async () => {
    const job = await ownedJob(id,user);
    const progress = await fills(id);
    const waitingPayment = job.audit === 'sandbox' && progress.filled > progress.paid;
    let details = {};
    switch (action) {
      case 'delete': {
        if (job.state !== 'draft') fail(409,'Тек нобайды жоюға болады.');
        const used = (await q(`SELECT EXISTS(SELECT 1 FROM applications WHERE job_id = ?)
          OR EXISTS(SELECT 1 FROM invitations WHERE job_id = ?)
          OR EXISTS(SELECT 1 FROM saved WHERE job_id = ?)
          OR EXISTS(SELECT 1 FROM interviews WHERE job_id = ?) AS related`).get(id,id,id,id)).related;
        if (used) fail(409,'Бос орынға қатысты жазбалар бар. Олардың тарихын сақтау үшін нобайды жою мүмкін емес.');
        await q('DELETE FROM jobs WHERE id = ?').run(id);
        return { deleted:true };
      }
      case 'reopen':
        if (job.state !== 'closed') fail(409,'Қайта жариялауға тек жабылған бос орынды дайындауға болады.');
        if (waitingPayment) fail(409,'Алдымен жұмысқа қабылданған үміткерлердің алғашқы төлемін растаңыз.');
        await q("UPDATE jobs SET state = 'draft', audit = 'pending', checked = NULL, deposit = 0 WHERE id = ?").run(id);
        break;
      case 'edit': {
        if (job.state === 'closed') fail(409,'Алдымен бос орынды қайта жариялауға дайындаңыз.');
        const values = jobForm(data,job.experience);
        const openings = openingCount(data.openings ?? job.openings);
        if (openings < progress.filled) fail(409,'Орын саны жұмысқа қабылданған адамдар санынан аз болмауы керек.');
        const [title,,,,minimum,maximum,skills,description,experience] = values;
        const recheck = title !== job.title || minimum !== job.minimum || maximum !== job.maximum ||
          skills !== job.skills || description !== job.description || experience !== job.experience || openings !== job.openings;
        if (recheck && waitingPayment) fail(409,'Шарттарды өзгерту үшін алдымен алғашқы төлемдерді растаңыз.');
        await q(`UPDATE jobs SET title=?, city=?, format=?, category=?, minimum=?, maximum=?, skills=?, description=?, experience=?,
          openings=?, state=?, audit=?, checked=?, deposit=? WHERE id=?`).run(...values,openings,
          recheck ? 'draft' : job.state,recheck ? 'pending' : job.audit,recheck ? null : job.checked,recheck ? 0 : job.deposit,id);
        details = { recheck };
        break;
      }
      case 'audit': {
        if (!user.verified || job.state !== 'draft') fail(409,'ЭЦҚ арқылы растаудан кейін нобайды тексеруге жіберуге болады.');
        const verdict = auditResult(allowedChoice(data.scenario,scenarios,'Сынақ сценарийі'),[job.title,job.skills,job.description].join(' '));
        await q('UPDATE jobs SET audit = ?, checked = ?, deposit = 0 WHERE id = ?').run(verdict.result,Date.now(),id);
        details = verdict;
        break;
      }
      case 'deposit':
        if (job.state !== 'draft' || job.audit !== 'sandbox') fail(409,'Депозитті эскроу талап етілген нобайға ғана салуға болады.');
        if (progress.filled >= job.openings) fail(409,'Жариялау үшін орын санын көбейтіңіз.');
        await q('UPDATE jobs SET deposit = ? WHERE id = ?').run(escrowRequired(job,progress),id);
        break;
      case 'publish': {
        const confirmed = job.audit === 'verified' || job.audit === 'platinum';
        const funded = job.audit === 'sandbox' && job.deposit >= escrowRequired(job,progress);
        if (!user.verified || job.state !== 'draft' || !(confirmed || funded)) fail(409,'Жариялау үшін аудиттен өтіңіз. Эскроу талап етілсе, сынақ депозитін салыңыз.');
        if (progress.filled >= job.openings) fail(409,'Жариялау үшін орын санын көбейтіңіз.');
        await q("UPDATE jobs SET state = 'published' WHERE id = ?").run(id);
        break;
      }
      case 'close':
        if (job.state !== 'published') fail(409,'Тек жарияланған бос орынды жабуға болады.');
        await q("UPDATE jobs SET state = 'closed' WHERE id = ?").run(id);
        break;
    }
    return {job:await editableJob(await ownedJob(id,user)), ...details};
  });
}

async function addNotification(recipient, kind, { title, actor, state = null, applicationId = null, messageId = null, now = Date.now() }) {
  if (!recipient) return;
  await q(`INSERT INTO notifications (user_id, kind, title, actor, state, application_id, message_id, created)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(recipient,kind,title,actor,state,applicationId,messageId,now);
}

async function inbox(user) {
  const counts = await q('SELECT kind, COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL GROUP BY kind').all(user.id);
  return {
    unread: counts.reduce((total, item) => total + item.count, 0),
    counts: Object.fromEntries(counts.map(item => [item.kind,item.count])),
    items: await q(`SELECT id, kind, title, actor, state, application_id, created, read_at FROM notifications
      WHERE user_id = ? ORDER BY read_at IS NOT NULL, id DESC LIMIT 50`).all(user.id),
  };
}

async function markRead(user, data) {
  const now = Date.now();
  if (data.all === true) {
    await q('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(now,user.id);
  } else if (data.kind === 'invitation') {
    await q("UPDATE notifications SET read_at = ? WHERE user_id = ? AND kind = 'invitation' AND read_at IS NULL").run(now,user.id);
  } else if (typeof data.applicationId === 'string' && Number.isSafeInteger(data.through) && data.through > 0) {
    await q(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND application_id = ?
      AND kind = 'message' AND message_id <= ? AND read_at IS NULL`).run(now,user.id,data.applicationId,data.through);
  } else if (Number.isSafeInteger(data.id) && data.id > 0) {
    await q('UPDATE notifications SET read_at = ? WHERE user_id = ? AND id = ? AND read_at IS NULL').run(now,user.id,data.id);
  } else fail(400, 'Оқылған хабарландыруды көрсетіңіз.');
  return await inbox(user);
}

async function addApplication(user, job, note, now = Date.now()) {
  const id = randomUUID();
  const resume = { name:user.name, headline:user.headline, skills:user.skills, ...await readResume(user.id) };
  const inserted = await q(`INSERT INTO applications (id, user_id, job_id, note, created, resume) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, job_id) DO NOTHING`).run(id,user.id,job.id,note,now,JSON.stringify(resume));
  if (!inserted.changes) return null;
  await q("INSERT INTO application_events(application_id, state, created) VALUES (?, 'new', ?)").run(id,now);
  await addNotification(job.owner_id,'application',{title:job.title,actor:user.name,applicationId:id,now});
  return { id, state:'new', demoListing:!job.owner_id };
}

function limit(key, maximum) {
  const now = Date.now();
  for (const [id, item] of attempts) if (item.expires <= now) attempts.delete(id);
  const item = attempts.get(key) || { count: 0, expires: now + 15 * 60000 };
  if (item.count >= maximum) fail(429, 'Әрекет саны шектен асты. 15 минуттан кейін қайталап көріңіз.');
  item.count++;
  attempts.set(key, item);
}

async function body(req) {
  if (req.headers['sec-fetch-site'] === 'cross-site') fail(403, 'Басқа сайттан келген сұрауға рұқсат берілмеді.');
  if (req.headers.origin) {
    const allowedHosts = [req.headers.host, req.headers['x-forwarded-host']?.split(',')[0].trim()];
    let originHost;
    try { originHost = new URL(req.headers.origin).host; } catch { fail(403, 'Бұл дереккөзден сұрау жіберуге рұқсат жоқ.'); }
    if (!allowedHosts.includes(originHost)) fail(403, 'Бұл дереккөзден сұрау жіберуге рұқсат жоқ.');
  }
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) fail(415, 'Сұрау JSON пішімінде болуы керек.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 32768) fail(413, 'Сұрау көлемі тым үлкен.');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks));
    if (!data || Array.isArray(data) || typeof data !== 'object') throw Error();
    return data;
  } catch { fail(400, 'Сұраудағы деректер қате.'); }
}

function auditResult(scenario, draft = '') {
  const russianSignals = /сетев(ой|ого) маркетинг|вступительн\p{L}* взнос|оплат(и|ить) обучен|только в telegram|финансовая пирамида/iu;
  const kazakhSignals = /желілік\s+маркетинг|қаржы\s+пирамидасы|кіру\s+жарнасы|тек\s+telegram|оқуға\s+алдын\s+ала\s+ақы/iu;
  const fraud = russianSignals.test(draft) || kazakhSignals.test(draft);
  if (scenario === 'blocked' || fraud) return {
    result: 'blocked', reasons: fraud ? ['Компания деректері алынды', 'Қаржы деректері алынды', 'Бос орын мәтінінен күмәнді ұсыныстың белгілері табылды'] :
      ['Компанияға шектеу қойылған', 'Қаржылық тексеруден өтпеді', 'Жариялауға рұқсат берілмеді'],
  };
  if (scenario === 'sandbox') return {
    result: 'sandbox', reasons: ['Компания және басшының өкілеттігі расталды', 'Компания жаңадан құрылғандықтан, эскроу депозиті қажет', 'Бос орын мәтіні тексеруден өтті'],
  };
  return { result: scenario, reasons: ['Компания және басшының өкілеттігі расталды', 'Жалақы қоры расталды', 'Бос орын мәтіні тексеруден өтті'] };
}
const scenarios = ['verified', 'sandbox', 'blocked', 'platinum'];

async function applicationFor(id, user) {
  requireRole(user);
  const record = await q(`SELECT a.*, j.owner_id, j.title, j.company,
    COALESCE(json_extract(a.resume, '$.name'), u.name) AS candidate_name, u.verified AS candidate_verified
    FROM applications a JOIN jobs j ON j.id = a.job_id JOIN users u ON u.id = a.user_id
    WHERE a.id = ? AND (a.user_id = ? OR j.owner_id = ?)`).get(id, user.id, user.id);
  if (!record) fail(404, 'Өтінім табылмады.');
  return record;
}

async function requireChat(application, user) {
  if (!application.owner_id) fail(409, 'Бұл үлгі бос орынның жұмыс беруші кабинеті жоқ.');
  const employer = await q('SELECT verified FROM users WHERE id = ?').get(application.owner_id);
  if (!user.verified || !application.candidate_verified || !employer?.verified) {
    fail(403, 'Чат екі тарап та ЭЦҚ арқылы сынақ растауынан өткенде ашылады.');
  }
}

async function dashboard(user) {
  requireRole(user);
  if (user.role === 'candidate') {
    return {
      saved: (await q(`SELECT j.* FROM jobs j JOIN saved s ON j.id = s.job_id WHERE s.user_id = ? AND j.state = 'published' ORDER BY j.created DESC`).all(user.id)).map(publicJob),
      applications: await q(`SELECT a.id, a.job_id, a.state, a.created, j.title, j.company, j.owner_id IS NOT NULL AS chat_supported FROM applications a JOIN jobs j ON j.id = a.job_id
        WHERE a.user_id = ? ORDER BY a.created DESC`).all(user.id),
      interviews: await q(`SELECT i.*, j.title, j.company FROM interviews i JOIN jobs j ON j.id = i.job_id
        WHERE i.user_id = ? ORDER BY i.created DESC`).all(user.id),
      invitations: await q(`SELECT i.id, i.job_id, i.message, i.state, i.created, i.responded, j.title, j.company, j.state AS job_state
        FROM invitations i JOIN jobs j ON j.id = i.job_id WHERE i.candidate_id = ? ORDER BY i.created DESC`).all(user.id),
    };
  }
  return {
    company: await q('SELECT name, bin FROM companies WHERE owner_id = ?').get(user.id),
    jobs: (await q('SELECT * FROM jobs WHERE owner_id = ? ORDER BY created DESC').all(user.id)).map(publicJob),
    applications: await q(`SELECT a.id, a.user_id, a.job_id, a.state, a.note, a.created, j.title, u.verified AS candidate_verified,
      COALESCE(json_extract(a.resume, '$.name'), u.name) AS candidate_name,
      COALESCE(json_extract(a.resume, '$.headline'), u.headline) AS headline,
      COALESCE(json_extract(a.resume, '$.skills'), u.skills) AS skills, i.score AS interview_score
      FROM applications a JOIN jobs j ON j.id = a.job_id
      JOIN users u ON u.id = a.user_id LEFT JOIN interviews i ON i.user_id = a.user_id AND i.job_id = a.job_id
      WHERE j.owner_id = ? ORDER BY a.created DESC`).all(user.id),
    invitations: await q(`SELECT i.id, i.candidate_id, i.job_id, i.message, i.state, i.created, i.responded,
      j.title, j.state AS job_state, u.name AS candidate_name FROM invitations i JOIN jobs j ON j.id = i.job_id
      JOIN users u ON u.id = i.candidate_id WHERE j.owner_id = ? ORDER BY i.created DESC`).all(user.id),
  };
}

async function applicationDetail(id,user) {
  const app = await applicationFor(id,user);
  return {
    id:app.id, job_id:app.job_id, title:app.title, company:app.company, candidate:app.candidate_name,
    demoListing:!app.owner_id,
    note:app.note, state:app.state, created:app.created, resume:app.resume ? JSON.parse(app.resume) : null,
    history:await q('SELECT state, created FROM application_events WHERE application_id = ? ORDER BY id').all(id),
  };
}

function changeApplication(id, user, action, data) {
  return transaction(async () => {
    const record = await applicationFor(id,user);
    if (action === 'messages') {
      await requireChat(record,user);
      if (record.state === 'withdrawn') fail(409, 'Өтінім кері қайтарылды. Жаңа хабарлама жіберу мүмкіндігі жабық.');
      const now = Date.now();
      const message = await q('INSERT INTO messages (application_id, sender_id, body, created) VALUES (?, ?, ?, ?)')
        .run(id,user.id,field(data.message,1,1500,'Хабарлама'),now);
      const recipient = user.role === 'employer' ? record.user_id : record.owner_id;
      const actor = user.role === 'employer' ? record.company : user.name;
      await addNotification(recipient,'message',{title:record.title,actor,applicationId:id,messageId:message.lastInsertRowid,now});
      return { ok:true };
    }

    const withdrawing = action === 'withdraw';
    requireRole(user,withdrawing ? 'candidate' : 'employer');
    if (withdrawing && !withdrawable.includes(record.state)) fail(409,'Бұл кезеңде өтінімді кері қайтару мүмкін емес.');
    const state = withdrawing ? 'withdrawn' : allowedChoice(data.state,nextStates[record.state] ?? [],'Келесі кезең');
    const job = await q('SELECT * FROM jobs WHERE id = ?').get(record.job_id);
    const progress = state === 'hired' || state === 'paid' ? await fills(job.id) : null;
    if (state === 'hired' && job.state === 'draft') fail(409,'Жұмысқа қабылдау үшін бос орынды алдымен тексеруден өткізіп, жариялаңыз.');
    if (state === 'hired' && progress.filled >= job.openings) fail(409,'Бос орын бойынша барлық орын толды.');
    const now = Date.now();
    await q('UPDATE applications SET state = ? WHERE id = ?').run(state,id);
    await q('INSERT INTO application_events (application_id, state, created) VALUES (?, ?, ?)').run(id,state,now);
    if (state === 'paid' && job.audit === 'sandbox') {
      const finished = progress.paid + 1 >= job.openings;
      await q("UPDATE jobs SET deposit = MAX(0, deposit - ?), state = CASE WHEN ? THEN 'closed' ELSE state END WHERE id = ?")
        .run(finished ? job.deposit : escrowUnit(job.maximum), Number(finished),job.id);
    }
    await addNotification(withdrawing ? record.owner_id : record.user_id, 'status', {
      title:record.title,actor:withdrawing ? user.name : record.company,state,applicationId:id,now,
    });
    return { state };
  });
}

async function api(req, res, url) {
  const path = url.pathname;
  const method = req.method;
  const user = catalogOnly ? null : await signedIn(req);

  if (method === 'GET') {
    if (path === '/api/me') return { user: await publicUser(user) || null };
    if (path === '/api/jobs') return catalogOnly ? {
      jobs:bundledJobs.map(publicJob), externalJobs:bundledExternalJobs, saved:[], stats:bundledStats, catalogOnly,
    } : {
      jobs: (await q(`SELECT j.* FROM jobs j WHERE j.state = 'published'
        AND NOT EXISTS (SELECT 1 FROM external_vacancies e WHERE e.id = j.id)
        ORDER BY (j.owner_id IS NULL), j.created DESC`).all()).map(publicJob),
      externalJobs: (await q('SELECT * FROM external_vacancies ORDER BY published DESC, id').all()).map(externalVacancy),
      saved: user?.role === 'candidate' ? (await q('SELECT job_id FROM saved WHERE user_id = ?').all(user.id)).map(row => row.job_id) : [],
      stats: await q(`SELECT
        COUNT(CASE WHEN state = 'published' AND audit IN ('verified','platinum') THEN 1 END) AS verified,
        COUNT(CASE WHEN state = 'published' AND audit = 'sandbox' THEN 1 END) AS escrow,
        COUNT(CASE WHEN state = 'draft' AND audit = 'blocked' THEN 1 END) AS blocked
        FROM jobs`).get(),
    };
    if (path === '/api/dashboard') return await dashboard(user);
    if (path === '/api/notifications') {
      requireRole(user);
      return await inbox(user);
    }
    if (path === '/api/candidate-search') return await searchCandidates(url, user);
    if (path === '/api/company-directory') return await searchCompanyDirectory(url);
    const companyPath = path.match(/^\/api\/company-directory\/([a-z0-9-]+)$/);
    if (companyPath) {
      const profile = await readCompanyProfile(companyPath[1]);
      if (!profile) fail(404, 'Компания табылмады.');
      const { aliases, ...company } = profile;
      return { company };
    }
    const jobPath = path.match(/^\/api\/jobs\/([a-z0-9-]+)$/);
    if (jobPath) {
      const job = await readListing(jobPath[1], user);
      const company = await companyForVacancy(job);
      if (catalogOnly) return { job:job.external ? job : publicJob(job), company, application:null, accepting:false, catalogOnly };
      const application = user?.role === 'candidate' ?
        await q('SELECT id, state FROM applications WHERE user_id = ? AND job_id = ?').get(user.id, job.id) : null;
      if (job.external) return { job, company, application:application ?? null, accepting:true };
      return { job:job.owner_id === user?.id ? await editableJob(job) : publicJob(job), company, application,
        accepting:job.state === 'published' && (await fills(job.id)).filled < job.openings };
    }
    const application = path.match(/^\/api\/applications\/([a-z0-9-]+)$/);
    if (application) return await applicationDetail(application[1],user);
    const messages = path.match(/^\/api\/applications\/([a-z0-9-]+)\/messages$/);
    if (messages) {
      const application = await applicationFor(messages[1], user);
      await requireChat(application, user);
      return {
        title: application.title, counterpart: user.role === 'candidate' ? application.company : application.candidate_name,
        writable:application.state !== 'withdrawn',
        messages: await q(`SELECT id, sender_id = ? AS mine, body, created FROM messages WHERE application_id = ? ORDER BY id`)
          .all(user.id, application.id),
      };
    }
  }

  if (method !== 'POST') fail(404, 'Бет табылмады.');
  if (catalogOnly && ['/api/register','/api/login'].includes(path)) fail(503, catalogUnavailable);
  const data = await body(req);
  const forwardedIP = process.env.VERCEL ? req.headers['x-vercel-forwarded-for'] : undefined;
  const ip = forwardedIP || req.socket?.remoteAddress || 'unknown';
  if (path === '/api/register') {
    limit('register:' + ip, 35);
    const name = field(data.name, 2, 80, 'Аты');
    const email = clean(data.email).toLowerCase();
    const phone = normalizedPhone(data.phone);
    const role = allowedChoice(data.role, ['candidate', 'employer'], 'Аккаунт түрі');
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Электрондық пошта мекенжайын дұрыс енгізіңіз.');
    if (!phone) fail(400, 'Телефон нөмірін +7-ден бастап, одан кейін 10 цифр енгізіңіз.');
    const password = typeof data.password === 'string' ? data.password : '';
    validatePassword(password, email, phone, name);
    const passwordHashValue = await passwordHash(password);
    const id = randomUUID();
    try {
      await q('INSERT INTO users (id, name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, name, email, phone, passwordHashValue, role);
    } catch (error) {
      if (!isUniqueError(error)) throw error;
      const message = error.message.includes('users.email') ? 'Бұл электрондық пошта бұрын тіркелген. Сол аккаунтқа кіріңіз.' :
        'Бұл телефон нөмірі қолданыста.';
      fail(409, message);
    }
    await setSession(req, res, id);
    return { user: await publicUser(await q('SELECT * FROM users WHERE id = ?').get(id)) };
  }

  if (path === '/api/login') {
    const login = clean(data.login).toLowerCase().slice(0, 254);
    limit('login-ip:' + ip, 120);
    limit('login:' + ip + ':' + login, 10);
    const record = await q('SELECT * FROM users WHERE email = ? OR phone = ?').get(login, normalizedPhone(login));
    const password = typeof data.password === 'string' && data.password.length <= 128 ? data.password : '';
    if (!await checkPassword(password, record?.password_hash ?? nonexistentHash) || !record) fail(401, 'Электрондық пошта, телефон нөмірі немесе құпиясөз қате.');
    attempts.delete('login:' + ip + ':' + login);
    await setSession(req, res, record.id);
    return { user: await publicUser(record) };
  }

  if (path === '/api/logout') {
    await q('DELETE FROM sessions WHERE token = ?').run(digest(cookieToken(req)));
    res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    return { ok: true };
  }

  if (path === '/api/audit-demo') {
    return auditResult(allowedChoice(data.scenario, scenarios, 'Сынақ сценарийі'), clean(data.description).slice(0, 5000));
  }

  if (path === '/api/bin') {
    const bin = clean(data.bin);
    if (!/^\d{12}$/.test(bin)) fail(400, 'БСН-ның 12 цифрын енгізіңіз.');
    const jobs = catalogOnly ? bundledJobs.filter(job => job.bin === bin) :
      await q("SELECT * FROM jobs WHERE bin = ? AND state = 'published' ORDER BY checked DESC").all(bin);
    return { jobs: jobs.map(publicJob) };
  }

  requireRole(user);
  if (path === '/api/notifications/read') return await markRead(user,data);
  if (path === '/api/verify') {
    if (data.consent !== true) fail(400, 'Сынақ тексеруінен өтуге келісім беріңіз.');
    await q('UPDATE users SET verified = 1 WHERE id = ?').run(user.id);
    return { user: await publicUser({ ...user, verified: 1 }) };
  }

  if (path === '/api/profile') {
    requireRole(user, 'candidate');
    const name = field(data.name, 2, 80, 'Аты');
    const headline = field(data.headline, 0, 100, 'Мамандық');
    const skills = field(data.skills, 0, 320, 'Дағдылар');
    const visible = data.discoverable ?? await candidateIsListed(user.id);
    if (typeof visible !== 'boolean') fail(400, 'Профильдің көріну параметрін тексеріңіз.');
    if (visible && !headline && !skills) fail(400, 'Профильді іздеуге қосу үшін мамандығыңызды немесе дағдыларыңызды енгізіңіз.');
    await transaction(async () => {
      await q('UPDATE users SET name = ?, headline = ?, skills = ? WHERE id = ?').run(name, headline, skills, user.id);
      if (data.resume !== undefined) await saveResume(user.id,data.resume);
      if (visible) await q('INSERT OR IGNORE INTO listed_candidates (user_id) VALUES (?)').run(user.id);
      else await q('DELETE FROM listed_candidates WHERE user_id = ?').run(user.id);
    });
    return { user: await publicUser({ ...user, name, headline, skills }) };
  }

  if (path === '/api/invitations') {
    await requireRecruiter(user);
    const candidateId = clean(data.candidateId);
    const jobId = clean(data.jobId);
    const message = field(data.message, 0, 1000, 'Хабарлама');
    return transaction(async () => {
      const job = await ownedJob(jobId, user);
      if (job.state !== 'published') fail(409, 'Үміткерді тек жарияланған бос орынға шақыруға болады.');
      if ((await fills(job.id)).filled >= job.openings) fail(409,'Бос орын бойынша барлық орын толды.');
      if (!await candidateIsListed(candidateId)) fail(404, 'Үміткердің профилі іздеуде қолжетімсіз.');
      const application = await q('SELECT 1 FROM applications WHERE user_id = ? AND job_id = ?').get(candidateId, jobId);
      if (application) fail(409, 'Бұл үміткер өтінім жіберген. Оны өтінімдер тізімінен қараңыз.');
      const id = randomUUID();
      const result = await q('INSERT OR IGNORE INTO invitations (id, candidate_id, job_id, message, created) VALUES (?, ?, ?, ?, ?)')
        .run(id, candidateId, jobId, message, Date.now());
      if (!result.changes) fail(409, 'Бұл бос орынға шақыру жіберілген.');
      await addNotification(candidateId,'invitation',{title:job.title,actor:job.company});
      return { id };
    });
  }

  const invitationAction = path.match(/^\/api\/invitations\/([a-z0-9-]+)\/response$/);
  if (invitationAction) {
    requireRole(user, 'candidate');
    const choice = allowedChoice(data.state, ['accepted', 'declined'], 'Шақыруға жауап');
    return transaction(async () => {
      const invitation = await q(`SELECT i.*, j.state AS job_state, j.openings, j.title, j.owner_id FROM invitations i JOIN jobs j ON j.id = i.job_id
        WHERE i.id = ? AND i.candidate_id = ?`).get(invitationAction[1], user.id);
      if (!invitation) fail(404, 'Шақыру табылмады.');
      if (invitation.state !== 'pending') fail(409, 'Бұл шақыруға жауап берілген.');
      if (choice === 'accepted' && invitation.job_state !== 'published') fail(409, 'Бос орын жабылды.');
      const now = Date.now();
      if (choice === 'accepted') {
        const existing = await q('SELECT id FROM applications WHERE user_id = ? AND job_id = ?').get(user.id,invitation.job_id);
        if (!existing && (await fills(invitation.job_id)).filled >= invitation.openings) fail(409,'Бос орын бойынша барлық орын толды.');
        if (!existing) await addApplication(user,{...invitation,id:invitation.job_id},'',now);
      }
      await q('UPDATE invitations SET state = ?, responded = ? WHERE id = ?').run(choice, now, invitation.id);
      if (choice === 'declined') await addNotification(invitation.owner_id,'invitation-response',{title:invitation.title,actor:user.name,state:choice,now});
      return { state: choice };
    });
  }

  if (path === '/api/company') {
    requireRole(user, 'employer');
    if (!user.verified) fail(403, 'Басшының өкілеттігін сынақ нұсқасында растаңыз.');
    const name = field(data.name, 2, 100, 'Компания');
    const bin = clean(data.bin);
    if (!/^\d{12}$/.test(bin)) fail(400, 'БСН 12 цифрдан тұруы керек.');
    if (sampleJobs.some(job => job.bin === bin)) fail(409, 'Бұл БСН каталогтегі үлгіге тиесілі. Басқа сынақ БСН-ын енгізіңіз.');
    try {
      await q('INSERT INTO companies (owner_id, bin, name) VALUES (?, ?, ?) ON CONFLICT(owner_id) DO NOTHING').run(user.id, bin, name);
    } catch (error) {
      if (!isUniqueError(error)) throw error;
      fail(409, 'Бұл БСН-мен компания бұрын тіркелген.');
    }
    return { company: await readCompany(user) };
  }

  if (path === '/api/jobs') {
    requireRole(user, 'employer');
    const company = await readCompany(user);
    const job = jobForm(data);
    const id = randomUUID();
    await q(`INSERT INTO jobs (id, owner_id, company, initials, bin, title, city, format, category, minimum, maximum, skills, description, experience, color, created, openings)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'mint', ?, ?)`)
      .run(id, user.id, company.name, company.name.slice(0, 1).toUpperCase(), company.bin, ...job, Date.now(),openingCount(data.openings));
    return { job: publicJob(await ownedJob(id, user)) };
  }

  const jobAction = path.match(/^\/api\/jobs\/([a-z0-9-]+)\/(edit|audit|deposit|publish|close|delete|reopen|save|apply|interview)$/);
  if (jobAction) {
    const [, id, action] = jobAction;
    if (['edit','audit','deposit','publish','close','delete','reopen'].includes(action)) return manageJob(id,user,action,data);

    requireRole(user, 'candidate');
    if (action === 'apply') {
      const note = field(data.note, 0, 1500, 'Хабарлама');
      return transaction(async () => {
        const current = await findJob(id,user);
        if ((await fills(id)).filled >= current.openings) fail(409,'Бос орын бойынша барлық орын толды.');
        const application = await addApplication(user, current, note);
        if (!application) fail(409, 'Бұл бос орынға өтінім жіберіп қойғансыз.');
        return { application };
      });
    }
    if (externalJobDetails.has(id)) fail(404, 'Бұл әрекет осы бос орынға қолжетімсіз.');
    const job = await findJob(id, user);
    if (action === 'save') {
      if (data.saved === true) await q('INSERT OR IGNORE INTO saved (user_id, job_id) VALUES (?, ?)').run(user.id, id);
      else await q('DELETE FROM saved WHERE user_id = ? AND job_id = ?').run(user.id, id);
      return { saved: data.saved === true };
    }
    const answers = Array.isArray(data.answers) && data.answers.length === 3 ? data.answers : [];
    if (!answers.length) fail(400, 'Үш сұрақтың бәріне жауап беріңіз.');
    const complete = answers.map(answer => field(answer, 12, 1500, 'Жауап'));
    const combined = complete.join(' ').toLowerCase();
    const skills = job.skills.toLowerCase().split(',').map(skill => skill.trim()).filter(Boolean);
    const covered = skills.filter(skill => combined.includes(skill)).length;
    const score = Math.min(100, 35 + Math.min(35, Math.floor(complete.join('').length / 12)) + Math.round(30 * covered / Math.max(1, skills.length)));
    await q(`INSERT INTO interviews (user_id, job_id, score, created) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, job_id) DO UPDATE SET score=excluded.score, created=excluded.created`).run(user.id, id, score, Date.now());
    return { score, covered, total: skills.length };
  }

  const applicationAction = path.match(/^\/api\/applications\/([a-z0-9-]+)\/(state|messages|withdraw)$/);
  if (applicationAction) return changeApplication(applicationAction[1],user,applicationAction[2],data);
  fail(404, 'Бет табылмады.');
}

const staticFiles = new Map();
const staticTypes = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', jpg: 'image/jpeg', woff2: 'font/woff2', svg: 'image/svg+xml' };
for (const path of ['/index.html', '/styles.css', '/app.js', '/options.js', '/recruiting.js', '/assets/team.jpg', '/assets/manrope-latin.woff2', '/assets/manrope-cyrillic.woff2', '/assets/manrope-cyrillic-ext.woff2', '/assets/favicon.svg']) {
  try { staticFiles.set(path, readFileSync(join(root, 'public', path))); } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

const preview = process.env.SKILL2JOB_PREVIEW === '1';
const permittedFrames = preview ? "'self' https://chatgpt.com https://*.chatgpt.com" : "'self'";
const notFoundPage = '<!doctype html><html lang="kk"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Бет табылмады · Skill2Job</title><h1>Бет табылмады</h1><p><a href="/">Басты бетке оралу</a></p></html>';
const pageTitles = {
  '/catalog':'Бос орындар', '/companies':'Қазақстан компаниялары', '/audit':'БСН бойынша тексеру', '/trust':'Тексеру тәртібі', '/employers':'Жұмыс берушілерге',
  '/cabinet':'Жеке кабинет', '/cabinet/notifications':'Хабарландырулар', '/cabinet/applications':'Менің өтінімдерім',
  '/cabinet/invitations':'Шақырулар', '/cabinet/profile':'Профиль', '/cabinet/saved':'Сақталғандар',
  '/cabinet/vacancies':'Менің бос орындарым', '/cabinet/candidates':'Үміткерлердің өтінімдері', '/cabinet/search':'Үміткер іздеу',
};
const escapeTitle = value => value.replace(/[&<>]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[char]));

function sendNotFound(req,res) {
  res.writeHead(404,{'Content-Type':staticTypes.html,'Cache-Control':'no-store'});
  res.end(req.method === 'HEAD' ? undefined : notFoundPage);
}

export async function handleRequest(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Language', 'kk');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors ${permittedFrames}`);
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      const result = await api(req, res, url);
      res.end(JSON.stringify(result));
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') fail(405, 'Бұл сұрау әдісіне қолдау көрсетілмейді.');
    const path = /^\/(?:$|catalog\/?$|companies(?:\/[a-z0-9-]+)?\/?$|employers\/?$|audit\/?$|trust\/?$|cabinet(?:\/[a-z-]+)?\/?$|job\/[a-z0-9-]+\/?$)/.test(url.pathname) ? '/index.html' : url.pathname;
    let asset = staticFiles.get(path);
    if (!asset) return sendNotFound(req,res);
    if (path === '/index.html') {
      const route = url.pathname.replace(/\/$/,'');
      const jobId = route.match(/^\/job\/([a-z0-9-]+)$/)?.[1];
      const companyId = route.match(/^\/companies\/([a-z0-9-]+)$/)?.[1];
      let title = pageTitles[route];
      if (companyId) {
        const company = await readCompanyProfile(companyId);
        if (!company) return sendNotFound(req,res);
        title = company.name;
      }
      if (jobId) {
        try {
          const user = catalogOnly ? null : await signedIn(req);
          title = (await readListing(jobId, user)).title;
        } catch (error) {
          if (error.status === 404) return sendNotFound(req,res);
          throw error;
        }
      }
      if (title) asset = asset.toString().replace(/<title>[^<]*<\/title>/,() => `<title>${escapeTitle(title)} · Skill2Job</title>`);
    }
    const extension = path.split('.').pop();
    res.setHeader('Content-Type', staticTypes[extension]);
    res.setHeader('Cache-Control', ['html', 'js', 'css'].includes(extension) ? 'no-cache' : 'public, max-age=3600');
    res.end(req.method === 'HEAD' ? undefined : asset);
  } catch (error) {
    if (res.destroyed) return;
    if (!error.status) console.error(error);
    res.statusCode = error.status || 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: error.status ? error.message : 'Серверде қате шықты. Кейінірек қайталап көріңіз.' }));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await initStorage();
  const server = createServer(handleRequest);
  server.listen(Number(process.env.PORT || 3000), process.env.SKILL2JOB_HOST || '127.0.0.1', () => {
    console.log('Skill2Job is ready on port', server.address().port);
  });
}
