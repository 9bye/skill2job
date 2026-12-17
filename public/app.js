import { cities, formats, categories, experienceLabels, optionLabel, remote } from './options.js';
import { appStates, nextStates, withdrawable } from './recruiting.js';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
const emptyFilters = () => ({ query:'', category:'', city:'', audit:'', sector:'' });
const state = { user:null, jobs:[], saved:new Set(), stats:{}, filters:emptyFilters(), mode:'jobs', pending:null, catalogOnly:false, jobsUnavailable:false };
const catalogNotice = 'Бос орындарды тіркелмей қарай аласыз. Жеке кабинет қазір қолжетімсіз.';
const demoApplicationNotice = 'Сынақ өтінімі тек Skill2Job жүйесіндегі жеке кабинетіңізде сақталады.';
const icons = {
  home:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',
  briefcase:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18m-9 0v2"/>',
  shield:'<path d="M12 22c5-2 8-5 8-10V5c-3 0-6-1-8-3-2 2-5 3-8 3v7c0 5 3 8 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  user:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back:'<path d="M20 12H5m6 6-6-6 6-6"/>',
  external:'<path d="M6 18 18 6M8 6h10v10"/>',
  pin:'<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2.2"/>',
  wallet:'<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M4 6 16 3l2 3m3 5h-5a2 2 0 0 0 0 4h5"/>',
  spark:'<path d="M12 2c.5 6 3 8 9 10-6 1-8 4-9 10-1-6-3-9-9-10 6-2 8-4 9-10z"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3h.01"/>',
  file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  chat:'<path d="M20 11a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 14-4z"/>',
  bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/>',
  logout:'<path d="M11 4H5v16h6m-1-8h11m-4-4 4 4-4 4"/>',
};
const icon = (name, css = '') => `<svg class="icon ${css}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.check}</svg>`;
const months = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];
const dateParts = new Intl.DateTimeFormat('kk-KZ', { day:'numeric', month:'numeric', year:'numeric', timeZone:'Asia/Almaty' });
const timeOfDay = new Intl.DateTimeFormat('kk-KZ', { hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:'Asia/Almaty' });
const numbers = new Intl.NumberFormat('kk-KZ');
const tenge = amount => numbers.formatToParts(amount).map(part => part.type === 'group' ? '\u202f' : part.value).join('');
function salary(job) {
  if (job.minimum == null && job.maximum == null) return 'Жалақы көрсетілмеген';
  const currency = job.currency && job.currency !== 'KZT' ? escape(job.currency) : '₸';
  if (job.minimum == null) return `${tenge(job.maximum)} ${currency} дейін`;
  if (job.maximum == null) return `${tenge(job.minimum)} ${currency} бастап`;
  if (job.minimum === job.maximum) return `${tenge(job.minimum)} ${currency}`;
  return `${tenge(job.minimum)}–${tenge(job.maximum)} ${currency}`;
}
function date(value) {
  if (!value) return '—';
  const parts = Object.fromEntries(dateParts.formatToParts(value).map(({ type, value }) => [type, value]));
  return `${parts.year} жылғы ${Number(parts.day)} ${months[Number(parts.month) - 1]}`;
}
function timestamp(value, relative = false) {
  const exact = `${date(value)}, ${timeOfDay.format(value)}`;
  const minutes = Math.max(0, Math.floor((Date.now() - value) / 60000));
  const elapsed = minutes < 1 ? 'Жаңа ғана' : minutes < 60 ? `${minutes} минут бұрын` :
    minutes < 1440 ? `${Math.floor(minutes / 60)} сағат бұрын` : `${Math.floor(minutes / 1440)} күн бұрын`;
  return `<time datetime="${new Date(value).toISOString()}" title="${exact} (Қазақстан уақыты)">${relative ? elapsed : exact}</time>`;
}
const links = {
  '/':'Басты бет', '/catalog':'Бос орындар', '/companies':'Компаниялар', '/audit':'БСН бойынша тексеру', '/trust':'Тексеру тәртібі',
  '/employers':'Жұмыс берушілерге', '/cabinet':'Жеке кабинет', '/cabinet/saved':'Сақталғандар',
  '/cabinet/applications':'Менің өтінімдерім', '/cabinet/profile':'Профиль', '/cabinet/vacancies':'Менің бос орындарым',
  '/cabinet/candidates':'Үміткерлер', '/cabinet/search':'Үміткер іздеу', '/cabinet/invitations':'Шақырулар',
  '/cabinet/notifications':'Хабарландырулар',
};
const closedApplication = status => ['declined','withdrawn'].includes(status);
const noticeTitles = {
  application:'Жаңа өтінім', status:'Өтінім мәртебесі жаңарды', message:'Жаңа хабарлама',
  invitation:'Жұмысқа шақыру', 'invitation-response':'Үміткер шақырудан бас тартты',
};
const auditLabels = { pending:'Тексеру күтілуде', verified:'Тексерілген', platinum:'Сенім деңгейі жоғары', sandbox:'Эскроу қажет', blocked:'Тексеруден өтпеді' };
const hasDialog = () => $('#dialog').open;
let toastTimer;
let viewVersion = 0;

async function api(path, data) {
  let response;
  try {
    response = await fetch('/api' + path, data === undefined ? {} : {
      method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(data),
    });
  } catch {
    throw new Error('Сайтқа қосылу мүмкін болмады. Интернет байланысын тексеріп, қайталап көріңіз.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || 'Сұрау орындалмады. Қайталап көріңіз.');
  if (!payload) {
    throw new Error('Серверден жауап алу мүмкін болмады. Қайталап көріңіз.');
  }
  return payload;
}

async function loadJobs() {
  const payload = await api('/jobs');
  const live = payload.jobs.filter(job => !job.demoListing);
  const demo = payload.jobs.filter(job => job.demoListing);
  state.jobs = [...live, ...payload.externalJobs, ...demo];
  state.saved = new Set(payload.saved);
  state.stats = payload.stats;
  state.catalogOnly = payload.catalogOnly === true;
  state.jobsUnavailable = false;
}

function updateCounters() {
  for (const badge of document.querySelectorAll('[data-counter]')) {
    const key = badge.dataset.counter;
    const value = (key === 'total' ? state.inbox?.unread : state.inbox?.counts[key]) ?? 0;
    badge.textContent = value > 99 ? '99+' : value;
    badge.hidden = key === 'total' && value === 0;
    if (key === 'total') badge.parentElement.setAttribute('aria-label', value ? `Хабарландырулар · ${value} оқылмаған` : 'Хабарландырулар');
  }
  const readAll = $('[data-action="read-notifications"]');
  if (readAll) readAll.hidden = !state.inbox?.unread;
}

function setInbox(data) {
  state.inbox = data;
  updateCounters();
  const list = $('#notifications-list');
  if (list && !list.contains(document.activeElement)) {
    const contents = notificationRows(data);
    if (list.innerHTML !== contents) list.innerHTML = contents;
  }
}

async function refreshNotices() {
  const id = state.user?.id;
  if (!id) return;
  const inbox = await api('/notifications');
  if (state.user?.id === id) setInbox(inbox);
}

function notify(message, alert = false) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.toggle('alert', alert);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function go(href, focus = true) {
  if (href !== location.pathname + location.search + location.hash) history.pushState({}, '', href);
  document.body.classList.remove('menu-open');
  if (hasDialog()) $('#dialog').close();
  void render(focus);
}

function logo(css = '') {
  return `<a class="logo ${css}" href="/" data-nav aria-label="Skill2Job"><img class="logo-mark" src="/assets/favicon.svg" alt=""><span>Skill<span>2</span>Job</span></a>`;
}

function link(href, glyph, label = links[href]) {
  const active = location.pathname === href || (href === '/catalog' && location.pathname.startsWith('/job/')) ||
    (href === '/companies' && location.pathname.startsWith('/companies/'));
  return `<a class="nav-link${active ? ' active' : ''}" href="${href}" data-nav${active ? ' aria-current="page"' : ''}>${icon(glyph)}<span>${label}</span></a>`;
}
function btn(label, action, glyph = '', css = '', data = '') {
  return `<button type="button" class="btn ${css}" data-action="${action}" ${data}>${glyph ? icon(glyph) : ''}<span>${label}</span></button>`;
}
function navBtn(label, href, glyph = '', css = '') {
  return `<a class="btn ${css}" href="${href}" data-nav>${glyph ? icon(glyph) : ''}<span>${label}</span></a>`;
}
function textLink(href, label, glyph = 'external') {
  return `<a class="text-link" href="${href}" data-nav><span>${label}</span>${icon(glyph)}</a>`;
}

function shell() {
  const employer = state.user?.role === 'employer';
  $('#sidebar').innerHTML = `
    ${logo()}<p class="brand-caption">Қазақстандағы жұмыс іздеу платформасы</p>
    <nav aria-label="Негізгі мәзір">
      <div class="nav-section"><p class="nav-label">Жұмыс іздеушілерге</p>
        ${link('/', 'home')}${link('/catalog', 'search', 'Жұмыс іздеу')}
        ${employer ? '' : link('/cabinet/saved','bookmark') + link('/cabinet/applications','file')}
        ${state.user?.role === 'candidate' ? link('/cabinet/invitations','chat') : ''}
      </div>
      <div class="nav-section"><p class="nav-label">Платформа</p>
        ${link('/companies','briefcase')}${link('/audit','shield')}${link('/trust','help')}${link(employer ? '/cabinet/vacancies' : '/employers','briefcase',employer ? 'Менің бос орындарым' : 'Жұмыс берушілерге')}
        ${employer ? link('/cabinet/search','user') : ''}
      </div>
    </nav>
    <div class="sidebar-end">
      <div class="aside-card">${icon('shield')}<strong>Бос орындарды тексеру</strong><p>Өтінім берер алдында тексеру нәтижесі мен жалақы шарттарын қараңыз.</p>
      ${textLink('/trust','Тексеру туралы','arrow')}</div>
      <div class="aside-foot">Сынақ нұсқасы</div>
    </div>`;
  const title = links[location.pathname] || (location.pathname.startsWith('/companies/') ? 'Компаниялар' :
    location.pathname.startsWith('/job/') ? 'Бос орын' : 'Басты бет');
  $('#header').innerHTML = `<button class="icon-btn menu-btn" type="button" data-action="menu" aria-label="Мәзір" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
    ${logo('mobile-logo')}<div class="crumb">${icon(location.pathname.startsWith('/cabinet') ? 'user' : 'briefcase')}<span>${title}</span></div>
    <div class="top-actions">
      <a class="top-link top-employer" href="${employer ? '/cabinet/vacancies' : '/employers'}" data-nav>${icon('briefcase')}<span>${employer ? 'Менің бос орындарым' : 'Жұмыс берушілерге'}</span></a>
      ${state.user ? `<a class="icon-btn notification-link" href="/cabinet/notifications" data-nav aria-label="Хабарландырулар">
        ${icon('bell')}<span data-counter="total" class="notification-dot" hidden></span></a>` : ''}
      ${state.user ? navBtn('Жеке кабинет','/cabinet','user') : btn('Кіру','auth','user','','data-mode="login"')}</div>`;
  $('#footer').innerHTML = `<span>© ${new Date().getFullYear()} Skill2Job</span><span>Қазақстан · Тексеру нәтижелері көрсетілім үшін берілген</span>${textLink('/trust','Платформа туралы','arrow')}`;
  updateCounters();
}

function pageHead(title, description = '', eyebrow = '', actions = '') {
  return `<header class="page-head page-head-actions"><div>${eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : ''}
    <h1>${title}</h1>${description ? `<p>${description}</p>` : ''}</div>${actions}</header>`;
}

function empty(title, description, glyph = 'search', action = '') {
  return `<div class="empty">${icon(glyph)}<h3>${title}</h3><p>${description}</p>${action}</div>`;
}

function badge(job) {
  const text = { verified:'Жалақы қоры расталды', platinum:auditLabels.platinum, sandbox:'Эскроу', blocked:auditLabels.blocked, pending:auditLabels.pending }[job.audit] || 'Тексеріліп жатыр';
  return `<span class="badge ${escape(job.audit)}">${icon(job.audit === 'sandbox' ? 'wallet' : 'shield')}<span>${text}</span></span>`;
}

function jobSkills(job) {
  const profile = state.user?.role === 'candidate' ? new Set(state.user.skills.split(',').map(value => value.trim().toLowerCase()).filter(Boolean)) : new Set();
  const items = job.skills.split(',').map(value => value.trim()).filter(Boolean);
  const matched = items.filter(value => profile.has(value.toLowerCase())).length;
  return { items, profile, percentage: profile.size && items.length ? Math.round(matched / items.length * 100) : null };
}
function tags(job) {
  const { items, profile } = jobSkills(job);
  return `<div class="tags">${items.slice(0, 8).map(value => `<span class="tag${profile.has(value.toLowerCase()) ? ' matched' : ''}">${escape(value)}</span>`).join('')}</div>`;
}
function saveButton(job) {
  const isSaved = state.saved.has(job.id);
  return `<button class="icon-btn${isSaved ? ' saved' : ''}" type="button" data-action="save" data-id="${escape(job.id)}" aria-pressed="${isSaved}" aria-label="${isSaved ? 'Сақталғандардан алып тастау' : 'Бос орынды сақтау'}">${icon('bookmark')}</button>`;
}
function experienceChip(job) {
  const experience = experienceLabels[job.experience];
  return experience ? `<span class="experience-chip">${job.experience === 'none' ? '' : 'Тәжірибе · '}${escape(experience)}</span>` : '';
}
function card(job) {
  const href = '/job/' + encodeURIComponent(job.id);
  const score = job.external ? null : jobSkills(job).percentage;
  const kind = job.external ? badgeState('Сынақ','pending')
    : `${job.demoListing ? badgeState('Сынақ','pending') : ''}${badge(job)}`;
  return `<article class="job-card"${job.external ? ' data-external-job' : ''}><div class="job-top">
    <span class="company-icon ${job.external ? 'blue' : escape(job.color)}" aria-hidden="true">${escape(job.initials ?? job.company[0])}</span>
    <div class="company-name">${escape(job.company)}</div>${job.external || state.catalogOnly ? '' : saveButton(job)}</div>
    <h3><a href="${href}" data-nav>${escape(job.title)}</a></h3>
    <div class="salary${job.minimum == null && job.maximum == null ? ' salary-undisclosed' : ''}">${salary(job)}</div>
    <div class="job-meta">${icon('pin')}<span>${escape(optionLabel(job.city))}</span>${job.format ? `<span>·</span><span>${escape(optionLabel(job.format))}</span>` : ''}${score === null ? '' : `<span>·</span><span>${score}% сәйкестік</span>`}${experienceChip(job)}</div>
    ${job.external ? `<div class="tags"><span class="tag">${escape(job.sector)}</span></div>` : tags(job)}
    <div class="card-bottom"><div class="listing-status">${kind}</div>${textLink(href,job.external ? 'Толығырақ' : 'Сенімділік паспорты')}</div></article>`;
}

function hero() {
  const bin = state.mode === 'bin';
  return `<section class="hero" aria-labelledby="hero-title">
    <div class="hero-body">
      <h1 id="hero-title">Қазақстанда жұмыс табыңыз</h1>
      <p>Жарияланған бос орындарды іздеп, жалақысы мен талаптарын салыстырыңыз.</p>
      <div class="hero-search">
        <div class="segment-hero" role="group" aria-label="Іздеу режимі">
          <button type="button" data-action="mode" data-mode="jobs" class="${bin ? '' : 'on'}" aria-pressed="${!bin}">${icon('search')}<span>Жұмыс іздеймін</span></button>
          <button type="button" data-action="mode" data-mode="bin" class="${bin ? 'on' : ''}" aria-pressed="${bin}">${icon('shield')}<span>БСН-ды тексеру</span></button>
        </div>
        <form class="search-bar" data-form="${bin ? 'hero-bin' : 'search'}">${icon(bin ? 'shield' : 'search')}
          <input name="${bin ? 'bin' : 'query'}" aria-label="${bin ? 'Компанияның БСН-ы' : 'Бос орындарды іздеу'}" placeholder="${bin ? 'БСН-ның 12 цифры' : 'Лауазым, дағды, компания'}" value="${bin ? '' : escape(state.filters.query)}" ${bin ? 'inputmode="numeric" maxlength="12" required' : 'type="search" maxlength="120"'} autocomplete="off">
          <button class="btn" type="submit">${bin ? 'Тексеру' : 'Табу'}${icon('arrow')}</button>
        </form>
      </div>
    </div>
    <aside class="hero-note">
      <div class="passport-mark">${icon('shield')}<h2>Сенімділік паспорты</h2></div>
      <ul><li>Компанияның БСН-ы</li><li>Жалақы қоры немесе эскроу</li><li>Тексеру күні мен нәтижесі</li></ul>
      ${textLink('/job/design-01','Паспорт үлгісін көру','arrow')}
    </aside>
  </section>`;
}

function trustStrip() {
  return `<div class="trust-strip">${[
    ['shield','Компанияны тексеру','БСН және басшының өкілеттігі','/audit'],
    ['wallet','Жалақы қоры','Жалақы төлеу мүмкіндігі','/trust'],
    ['spark','Дағдылар бойынша іріктеу','Профильмен сәйкестік','/trust'],
  ].map(([glyph, heading, sub, href]) => `<a href="${href}" data-nav><span class="trust-icon">${icon(glyph)}</span>
    <span><strong>${heading}</strong><small>${sub}</small></span>${icon('external','arrow')}</a>`).join('')}</div>`;
}

function options(values, selected, first) {
  return (first ? `<option value="">${first}</option>` : '') + values.map(value =>
    `<option value="${escape(value)}"${selected === value ? ' selected' : ''}>${escape(optionLabel(value))}</option>`).join('');
}

function filteredJobs() {
  const { query, category, city, audit, sector } = state.filters;
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return state.jobs.filter(job => {
    const searchable = [
      job.title, job.original_title, job.company, job.skills, job.city, job.description,
      optionLabel(job.city), optionLabel(job.category), optionLabel(job.format), job.category, job.format, job.sector,
      experienceLabels[job.experience],
      ...Object.values(job.details ?? {}).flat(),
    ].join(' ').toLowerCase();
    const kindMatches = !audit || ({
      external:job.external,
      demo:job.demoListing,
      verified:job.audit === 'verified' || job.audit === 'platinum',
      sandbox:job.audit === 'sandbox',
    }[audit] ?? false);
    return terms.every(term => searchable.includes(term)) && (!category || job.category === category) &&
      (!city || job.city === city || (city === remote && job.format === city)) &&
      (!sector || job.sector === sector) && kindMatches;
  });
}
function jobsList() {
  if (state.jobsUnavailable) return empty('Бос орындар жүктелмеді', 'Тізімді қайта жүктеп көріңіз.', 'help', btn('Қайта жүктеу','retry-jobs','','secondary'));
  const jobs = filteredJobs();
  const limited = location.pathname === '/' ? jobs.slice(0, 6) : jobs;
  return limited.length ? `<div class="job-grid">${limited.map(card).join('')}</div>` :
    empty('Бос орындар табылмады', 'Басқа сөзбен іздеп көріңіз немесе сүзгілерді алып тастаңыз.', 'search', btn('Сүзгілерді алып тастау','reset','','secondary'));
}

function catalog(home) {
  const offeredCities = [...new Set([...cities,...state.jobs.map(job => job.city)])];
  const sectors = [...new Set(state.jobs.map(job => job.sector).filter(Boolean))].sort(new Intl.Collator('kk-KZ').compare);
  return `${home ? hero() : pageHead('Бос орындар тізімі', 'Лауазым, дағды, қала немесе сала бойынша іздеңіз.', 'Жұмыс іздеушілерге')}
    <section id="vacancies" aria-labelledby="vacancy-title">
      ${home ? `<div class="section-head"><div><h2 id="vacancy-title">Бос орындар</h2><p>Жұмыс берушілердің жарияланымдары мен оқу үлгілері</p></div>
        ${textLink('/catalog','Барлық бос орын','arrow')}</div>` :
        `<h2 id="vacancy-title" hidden>Бос орындар</h2><form class="search-bar completed" data-form="search">${icon('search')}
          <input name="query" aria-label="${'Бос орындарды іздеу'}" placeholder="${'Лауазым, дағды немесе компания'}" value="${escape(state.filters.query)}" type="search" maxlength="120">
          <button type="submit" class="btn">Табу</button></form><div class="spaced"></div>`}
      ${state.catalogOnly ? `<p class="banner-note">${catalogNotice}</p>` : ''}
      <div class="filters">
        <div class="chips" role="group" aria-label="Мамандық бағыттары">${['',...categories].map(category => `<button type="button"
           class="chip${state.filters.category === category ? ' on' : ''}" aria-pressed="${state.filters.category === category}"
           data-action="filter" data-category="${escape(category)}">${category ? optionLabel(category) : 'Барлық бос орын'}</button>`).join('')}</div>
        <div class="actions"><select class="filter-place" aria-label="Қала" data-filter="city">${options(offeredCities, state.filters.city, 'Барлық қала')}</select>
          ${home ? '' : `<select class="filter-select" aria-label="Сала" data-filter="sector">
            ${options(sectors,state.filters.sector,'Барлық сала')}</select>
          <select class="filter-select" aria-label="Жарияланым түрі" data-filter="audit">
            <option value="">Барлық жарияланым</option>
            <option value="external" ${state.filters.audit === 'external' ? 'selected' : ''}>Ашық дереккөздерден</option>
            <option value="demo" ${state.filters.audit === 'demo' ? 'selected' : ''}>Барлық сынақ бос орны</option>
            <option value="verified" ${state.filters.audit === 'verified' ? 'selected' : ''}>Тексерілген (сынақ)</option>
            <option value="sandbox" ${state.filters.audit === 'sandbox' ? 'selected' : ''}>Эскроу (сынақ)</option></select>`}</div>
      </div><div id="job-results">${jobsList()}</div>
    </section>${home ? trustStrip() : ''}`;
}

function refreshResults() {
  const node = $('#job-results');
  if (node) {
    node.innerHTML = jobsList();
  }
  document.querySelectorAll('[data-category]').forEach(button => {
    const selected = state.filters.category === button.dataset.category;
    button.classList.toggle('on', selected);
    button.setAttribute('aria-pressed', selected);
  });
}

function jobFacts(job) {
  const facts = [
    ['Жұмыс тәжірибесі', experienceLabels[job.experience]],
    ['Қала', optionLabel(job.city)],
    ['Жұмыс тәртібі', optionLabel(job.format)],
    ['Орын саны', job.openings],
  ];
  return `<dl class="job-facts" aria-label="Бос орынның негізгі деректері">${facts.filter(([, value]) => value).map(([label, value]) =>
    `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>`;
}

function jobDescription(job) {
  const sections = [
    ['responsibilities', 'Міндеттері'],
    ['requirements', 'Талаптары'],
    ['conditions', 'Жұмыс шарттары'],
  ];
  return `<h2>Бос орын туралы</h2><p class="prose">${escape(job.description)}</p>
    ${sections.filter(([key]) => job.details?.[key]?.length).map(([key, heading]) => `
      <section class="spaced">
        <h3>${heading}</h3><ul class="vacancy-details">${job.details[key].map(item => `<li>${escape(item)}</li>`).join('')}</ul>
      </section>`).join('')}`;
}

function detail({ job, company, application, accepting, catalogOnly }) {
  if (job.external) return externalJobDetail(job, company, application, accepting, catalogOnly);
  const match = jobSkills(job).percentage;
  const candidateAction = state.user?.role !== 'employer';
  const id = escape(job.id);
  return `<a class="back" href="/catalog" data-nav>${icon('back')}<span>Бос орындарға оралу</span></a>
    <div class="detail-title"><span class="company-icon big ${escape(job.color)}">${escape(job.initials)}</span>
    <div><h1>${escape(job.title)}</h1><p>${escape(job.company)}</p></div></div>
    <div class="split spaced">
      <div class="stack"><section class="panel"><div class="detail-salary">${salary(job)}</div>
        ${jobFacts(job)}${jobDescription(job)}
        <section class="spaced job-skills"><h3>Қажетті дағдылар</h3>${tags(job)}</section>
        ${match === null ? '' : `<div class="banner-note">${'Дағдылардың сәйкестігі'} · <strong>${match}%</strong></div>`}
        ${catalogOnly ? `<p class="banner-note spaced">${catalogNotice}</p>` : candidateAction && job.state === 'published' ? `<div class="actions spaced">
          ${application ? btn('Өтінім деректері','application-details','file','secondary',`data-id="${escape(application.id)}"`) :
            accepting ? btn('Өтінім беру','apply','arrow','',`data-id="${id}"`) : badgeState('Барлық орын толды','closed')}
          ${btn('ЖИ сұхбаты','interview','spark','secondary',`data-id="${id}"`)}${saveButton(job)}
        </div>` : job.state !== 'published' ? `<p class="banner-note spaced">${job.state === 'closed' ? 'Бос орын жабылды.' : 'Бос орын қайта тексеріліп жатыр.'}</p>` : ''}</section>
        ${application ? `<section class="panel"><h3>Жұмыс берушімен байланыс</h3>
          <p>Чат ашылуы үшін екі тарап та ЭЦҚ арқылы растаудан өтуі керек.</p><div class="spaced">
          ${job.demoListing ? `<span class="small muted">Бұл бос орын мысал ретінде берілген. Ол бойынша жұмыс берушіге хабарлама жіберу мүмкіндігі жоқ.</span>` :
            btn('Чатты ашу','chat','chat','secondary',`data-id="${escape(application.id)}"`)}</div></section>` : ''}
      </div><div class="stack"><section class="panel passport" aria-labelledby="passport-title">
        <div class="actions">${badge(job)}<span class="small muted">Сынақ</span></div>
        <h2 id="passport-title" class="spaced">Сенімділік паспорты</h2>
        <dl class="definition"><div><dt>Жұмыс беруші</dt><dd>${escape(job.company)}</dd></div>
        <div><dt>БСН</dt><dd>${escape(job.bin)}</dd></div>
        <div><dt>Тексеру мәртебесі</dt><dd>${escape(auditLabels[job.audit])}</dd></div>
        <div><dt>Тексеру күні</dt><dd>${date(job.checked)}</dd></div>
        ${job.audit === 'sandbox' ? `<div><dt>Сынақ депозитінің сомасы</dt><dd>${tenge(job.deposit)} ₸</dd></div>` : ''}
        </dl><p>Тексеру нәтижелері көрсетілім үшін берілген. Нақты ақша резервке қойылмайды.</p>
        <div class="spaced">${textLink('/trust','Компаниялар қалай тексеріледі','arrow')}</div>
      </section>${companyStatusPanel(company, true)}</div>
    </div>`;
}

function externalJobDetail(job, company, application, accepting, catalogOnly) {
  return `<a class="back" href="/catalog" data-nav>${icon('back')}<span>Бос орындарға оралу</span></a>
    <div class="detail-title"><span class="company-icon big blue" aria-hidden="true">${escape(job.company[0])}</span>
    <div><h1>${escape(job.title)}</h1><p>${escape(job.company)}</p></div></div>
    <div class="split spaced">
      <section class="panel">
        <div class="detail-salary${job.minimum == null && job.maximum == null ? ' salary-undisclosed' : ''}">${salary(job)}</div>
        ${job.salary_terms ? `<p class="small muted">${escape(job.salary_terms)}</p>` : ''}
        ${jobFacts(job)}${jobDescription(job)}
      </section>
      <div class="stack"><section class="panel source-panel">
        ${badgeState('Сынақ','pending')}
        <h2 class="spaced">Жарияланым деректері</h2>
        <dl class="definition">
          <div><dt>Сала</dt><dd>${escape(job.sector)}</dd></div>
          <div><dt>Жарияланған күні</dt><dd>${date(job.published)}</dd></div>
          <div><dt>Деректер алынған күн</dt><dd>${date(Date.parse(job.verified_on + 'T12:00:00Z'))}</dd></div>
        </dl>
        <p>Бұл карточка ашық жарияланым негізінде оқу жобасы үшін жасалған. Карточкадағы мәліметтер деректер алынған күнге сәйкес.</p>
        ${catalogOnly ? `<p class="banner-note spaced">${catalogNotice}</p>` : state.user?.role !== 'employer' ? `
          <p class="banner-note spaced">${demoApplicationNotice}</p>
          <div class="actions spaced">${application ?
            btn('Өтінім деректері','application-details','file','secondary',`data-id="${escape(application.id)}"`) :
            accepting ? btn('Өтінім беру','apply','arrow','',`data-id="${escape(job.id)}"`) : ''}</div>` : ''}
      </section>${companyStatusPanel(company, true)}</div>
    </div>`;
}

const auditSteps = ['Құқықтық тексеру','Жалақы қорын растау','Алаяқтық белгілерін тексеру'];
const scenarioNames = { verified:'Тексерілген компания', platinum:'Сенім деңгейі жоғары компания', sandbox:'Жаңадан құрылған компания', blocked:'Жариялауға рұқсаты жоқ компания' };
function chooser(selected = 'verified') {
  return `<label class="field"><span>Сынақ сценарийі</span><select name="scenario">${Object.entries(scenarioNames).map(([id,label]) =>
    `<option value="${id}"${id === selected ? ' selected' : ''}>${label}</option>`).join('')}</select></label>`;
}

function steps(items) {
  return `<ol class="steps">${items.map(([title, body, style], index) =>
    `<li class="step ${style || ''}"><span class="num">${index + 1}</span><div><strong>${title}</strong><p>${body}</p></div></li>`).join('')}</ol>`;
}

function auditPage() {
  return `${pageHead('БСН бойынша тексеру','Компанияның жарияланған бос орындарын қараңыз немесе тексеру қалай өтетінін сынап көріңіз.','Skill2Job қызметтері')}
    <div class="split"><section class="panel"><h2>Компанияны табу</h2>
      <form class="form spaced" data-form="bin">${input('Компанияның БСН-ы','bin','','text','required inputmode="numeric" maxlength="12" pattern="[0-9]{12}" placeholder="999900000001"')}
        <p class="form-note">БСН үлгісі <button class="text-link" data-action="example-bin" type="button">999900000001</button></p>
        <p class="form-error" role="alert" hidden></p><div><button class="btn" type="submit">${icon('search')}<span>БСН-ды тексеру</span></button></div>
      </form><div id="bin-results" class="spaced" aria-live="polite"></div></section>
      <section class="panel"><h2>Аудитті сынап көру</h2>
      <form class="form spaced" data-form="demo-audit">${chooser()}${textArea('Тексеруге арналған бос орын мәтіні','description','','maxlength="5000" placeholder="Бос қалдыруға болады"')}
        <p class="form-error" role="alert" hidden></p><div><button class="btn" type="submit">${icon('shield')}<span>Тексеруді бастау</span></button></div>
      </form><div id="sim-results" class="spaced" aria-live="polite"></div></section></div>`;
}

const companyStatuses = {
  verified: ['Өте жақсы', 'Сынақ аудитінен өтті.'],
  sandbox: ['Күмәнді', 'Сынақ аудитінде қосымша кепілдік талап етіледі.'],
  blocked: ['Нашар', 'Сынақ аудитінен өтпеді.'],
  pending: ['Бағаланбаған', 'Компания бойынша тексеру нәтижесі жарияланбаған.'],
};
const companyHref = company => '/companies/' + encodeURIComponent(company.id);
const vacancyHref = id => '/job/' + encodeURIComponent(id);

function companyStatusPanel(company, showLink = false) {
  const status = company?.status ?? 'pending';
  const [label, explanation] = companyStatuses[status];
  return `<section class="panel company-status" data-company-status="${status}" aria-labelledby="company-status-title">
    <div class="section-head"><h2 id="company-status-title">Компания мәртебесі</h2>${badgeState(label,status)}</div>
    <p>${explanation}</p>
    ${showLink && company ? `<div class="spaced">${textLink(companyHref(company),'Компания туралы','arrow')}</div>` : ''}
    ${showLink ? '' : `<ul class="status-scale" aria-label="Компания мәртебесінің шкаласы">${['verified','sandbox','blocked'].map(value =>
      `<li${value === status ? ' aria-current="true"' : ''}>${badgeState(companyStatuses[value][0],value)}</li>`).join('')}</ul>`}
  </section>`;
}

function companySourceLinks(company) {
  const website = company.website ? `<a class="text-link" href="${escape(company.website)}"
    target="_blank" rel="noopener noreferrer">Ресми сайт ${icon('external')}</a>` : '';
  const source = company.source ? `<a class="text-link" href="${escape(company.source)}"
    target="_blank" rel="noopener noreferrer">KASE дерегі ${icon('external')}</a>` : '';
  return website + source;
}

function companyDirectoryPage(data) {
  const { query, sector, sectors, total, companies } = data;
  const count = companies.length === total ? `${total} компания` : `Табылған компаниялар · ${companies.length} / ${total}`;
  const cards = companies.map(company => {
    const vacancies = company.vacancyCount === 1 ? vacancyHref(company.firstVacancy) : companyHref(company) + '#company-jobs';
    return `<article class="directory-card">
      <div class="directory-meta">${company.code ? `<span class="directory-code">KASE · ${escape(company.code)}</span>` : ''}
        ${badgeState(companyStatuses[company.status][0],company.status)}</div>
      <h2><a href="${companyHref(company)}" data-nav>${escape(company.name)}</a></h2>
      ${company.sector ? `<p class="muted">${escape(company.sector)}</p>` : ''}
      ${company.city ? `<p class="directory-location">${icon('pin')}${escape(optionLabel(company.city))}</p>` : ''}
      <div class="actions directory-links">
        ${textLink(companyHref(company),'Компания туралы','arrow')}
        ${company.vacancyCount ? navBtn('Бос орындар',vacancies,'briefcase','secondary') :
          '<span class="small muted">Бос орын жоқ</span>'}
      </div>
    </article>`;
  }).join('');
  return `${pageHead('Қазақстан компаниялары','Компаниялар туралы мәліметтерді, тексеру мәртебесін және бос орындарын қараңыз.','Анықтамалық')}
    <p class="banner-note">Түспен белгіленген бағалар Skill2Job жүйесіндегі сынақ аудитін көрсетеді.</p>
    <form class="app-filters spaced" data-form="company-directory">
      ${input('Компанияны іздеу','query',query,'search','maxlength="120" placeholder="Атауы, қаласы немесе KASE коды"')}
      <label class="field"><span>Сала</span><select name="sector" aria-label="Сала">${options(sectors,sector,'Барлық сала')}</select></label>
      <button class="btn" type="submit">${icon('search')}<span>Табу</span></button>
      ${query || sector ? textLink('/companies','Сүзгіні алып тастау','back') : ''}
    </form>
    <p class="small muted directory-result" aria-live="polite">${count}</p>
    ${cards ? `<div class="job-grid">${cards}</div>` :
      empty('Компания табылмады','Атауды, қаланы немесе KASE кодын өзгертіп көріңіз.','search')}`;
}

function companyProfilePage(company) {
  const vacancies = company.vacancies;
  const meta = [company.sector, optionLabel(company.city), company.code && 'KASE · ' + company.code,
    company.bin && 'БСН · ' + company.bin].filter(Boolean).map(escape).join(' · ');
  const action = vacancies.length === 1 ? navBtn('Бос орындар',vacancyHref(vacancies[0].id),'briefcase') :
    vacancies.length ? `<a class="btn" href="#company-jobs">${icon('briefcase')}Бос орындар</a>` : '';
  return `<a class="back" href="/companies" data-nav>${icon('back')}<span>Компанияларға оралу</span></a>
    ${pageHead(escape(company.name),meta,company.demo ? 'Сынақ компаниясы' : '',action)}
    <div class="split">
      <section class="panel">
        <h2>Компания туралы</h2><p>${escape(company.description)}</p>
        ${company.website ? `<div class="actions spaced">${companySourceLinks(company)}</div>` : ''}
      </section>
      ${companyStatusPanel(company)}
    </div>
    <section id="company-jobs" class="company-jobs" aria-labelledby="company-jobs-title">
      <div class="section-head"><h2 id="company-jobs-title">Компанияның бос орындары</h2></div>
      ${vacancies.length ? `<div class="list">${vacancies.map(job => row(
        `<a href="${vacancyHref(job.id)}" data-nav>${escape(job.title)}</a>`,
        [optionLabel(job.city),optionLabel(job.format)].filter(Boolean).map(escape).join(' · ') + ' · ' + salary(job),
        textLink(vacancyHref(job.id),'Бос орынды ашу','arrow'),
      )).join('')}</div>` : empty('Әзірге бос орын жоқ','Компания Skill2Job жүйесінде бос орын жариялаған жоқ.','briefcase')}
    </section>`;
}

function trustPage() {
  return `${pageHead('Компаниялар қалай тексеріледі','Бос орын қалай тексеріледі және өтінім берер алдында қандай ақпаратты көре аласыз?','Сенімділік')}
    <div class="split"><section class="panel"><h2>Аудиттің үш кезеңі</h2>${steps([
      ['Құқықтық тексеру','Компанияның бизнес-сәйкестендіру нөмірі (БСН), мәртебесі және басшының өкілеттігі тексеріледі.'],
      ['Жалақы қорын растау','Компанияның жалақы қоры немесе эскроу шарттары тексеріледі.'],
      ['Алаяқтық белгілерін тексеру','Мәтіндегі күмәнді шарттар мен жасырын желілік маркетингті тексеру.'],
    ])}<div class="spaced">${navBtn('Аудитті сынап көру','/audit','arrow','secondary')}</div></section>
    <section class="panel"><h2>Тексеру нәтижелері</h2>${steps([
      ['Тексерілген компаниялар','Жалақы қоры расталған соң жұмыс беруші бос орынды жариялай алады.'],
      ['Эскроу қажет','Жариялау үшін жұмыс беруші айлық жалақының жоғарғы шегінің 20%-ын қайтарымды депозитке салады.'],
      ['Тексеруден өтпеді','Бос орын жарияланбайды. Жұмыс беруші нобайды түзетіп, қайта тексеруге жібере алады.','bad'],
    ])}</section></div>
    <section class="spaced"><div class="section-head"><div><h2>Сынақ нұсқасының статистикасы</h2></div></div>${stats([
      ['Тексерілген',state.stats.verified], ['Эскроуы бар бос орындар',state.stats.escrow], ['Тексеруден өтпеген нобайлар',state.stats.blocked],
    ])}</section><p class="banner-note">ЭЦҚ, аудит, эскроу және ЖИ бағалауы осы нұсқада тек көрсетілім үшін қолданылады.</p>`;
}

function employersPage() {
  return `${pageHead('Қызметкерді ашық шартпен жұмысқа алыңыз','Тексеруден кейін бос орындарды жариялап, үміткерлерді бір кабинетте басқарыңыз.','Жұмыс берушілерге',
    state.user?.role === 'employer' ? navBtn('Кабинетті ашу','/cabinet/vacancies','briefcase') : state.user ? navBtn('Жеке кабинетке','/cabinet','user') : btn('Кабинет құру','auth','plus','','data-mode="register" data-role="employer"'))}
    <div class="split"><section class="panel"><h2>Бос орынды қалай жариялауға болады?</h2>${steps([
      ['Аккаунт жасаңыз','Жұмыс беруші ретінде тіркеліп, өкілеттігіңізді сынақ нұсқасында растаңыз.'],
      ['Компанияны және бос орынды қосыңыз','БСН, қала, жалақы, талаптар мен сипаттаманы толтырыңыз.'],
      ['Тексеруден өтіңіз','Тексеруден өтіп, қажет болса сынақ депозитін салыңыз.'],
    ])}</section><section class="panel"><h2>Өтінімдермен жұмыс</h2><p>Өтінімдер мен профильдерді қараңыз, үміткерлерді іріктеңіз және ЭЦҚ расталған соң чатта сөйлесіңіз.</p>
      <div class="spaced">${textLink('/trust','Жариялау ережелері','arrow')}</div></section></div>`;
}

function input(label, name, value = '', type = 'text', attrs = '') {
  return `<label class="field"><span>${label}</span><input type="${type}" name="${name}" value="${escape(value)}" ${attrs}></label>`;
}
function textArea(label, name, value = '', attrs = '') {
  return `<label class="field"><span>${label}</span><textarea name="${name}" ${attrs}>${escape(value)}</textarea></label>`;
}
function formError() {
  return '<p class="form-error" role="alert" hidden></p>';
}
function showFormError(form, message) {
  const error = form.querySelector('.form-error');
  if (error && error.isConnected) {
    error.textContent = message;
    error.hidden = false;
  } else notify(message, true);
}

function validationMessage(field) {
  const validity = field.validity;
  const label = field.labels?.[0]?.querySelector('span')?.textContent.trim() || field.getAttribute('aria-label');
  if (validity.valueMissing) {
    if (field.type === 'checkbox') return 'Жалғастыру үшін келісім беріңіз.';
    if (!label) return field.name === 'state' ? 'Келесі кезеңді таңдаңыз.' : 'Міндетті өрісті толтырыңыз.';
    return field.tagName === 'SELECT' ? `«${label}» өрісінен нұсқа таңдаңыз.` : `«${label}» өрісін толтырыңыз.`;
  }
  if (field.name === 'bin') return 'БСН-ның 12 цифрын енгізіңіз.';
  if (validity.typeMismatch && field.type === 'email') return 'Электрондық пошта мекенжайын дұрыс енгізіңіз.';
  if (validity.tooShort) return `«${label}» өрісіне кемінде ${field.minLength} таңба енгізіңіз.`;
  if (validity.tooLong) return `«${label}» өрісіне ${field.maxLength} таңбадан артық енгізбеңіз.`;
  if (field.type === 'number') return `«${label}» өрісіне ${field.min} мен ${field.max} аралығындағы бүтін сан енгізіңіз.`;
  return 'Өрістегі деректі тексеріңіз.';
}
function submit(label, glyph = 'check') {
  return `<div class="actions"><button class="btn" type="submit">${icon(glyph)}<span>${label}</span></button></div>`;
}
function badgeState(text, css = '') {
  return `<span class="badge ${css}"><span>${text}</span></span>`;
}
function row(title, body, actions) {
  return `<article class="row"><div><h3>${title}</h3>${body ? `<p>${body}</p>` : ''}</div><div class="actions">${actions}</div></article>`;
}

function notificationRows(data) {
  return data.items.length ? data.items.map(item => row(escape(noticeTitles[item.kind]),
    `${escape(item.actor)} · ${escape(item.title)}${item.kind === 'status' ? ' · ' + appStates[item.state] : ''}<br>${timestamp(item.created)}`,
    (item.read_at ? '' : badgeState('Жаңа')) + btn('Қарау','open-notification','arrow','secondary',`data-id="${item.id}"`))).join('') :
    empty('Әзірге хабарландыру жоқ','Жаңа өтінімдер, шақырулар және хабарламалар осында көрінеді.','bell');
}

function notificationsPage(data) {
  return `${pageHead('Хабарландырулар','Шақыруларды, өтінім мәртебесін және хабарламаларыңызды қараңыз.','Жеке кабинет',
    btn('Барлығын оқылған деп белгілеу','read-notifications','check','secondary',data.unread ? '' : 'hidden'))}
    <div class="actions notice-counts" role="status">
      <span>Оқылмаған хабарламалар · <strong data-counter="message">${data.counts.message ?? 0}</strong></span>
      <span>Жаңа шақырулар · <strong data-counter="invitation">${data.counts.invitation ?? 0}</strong></span>
    </div><div class="list" id="notifications-list">${notificationRows(data)}</div>`;
}
function stats(items) {
  return `<div class="stat-grid">${items.map(([label, value]) => `<div class="stat"><small>${label}</small><strong>${value}</strong></div>`).join('')}</div>`;
}
function tabs(items) {
  return `<nav class="tabs" aria-label="Кабинет бөлімдері">${items.map(([href, label]) =>
    `<a class="${location.pathname === href ? 'on' : ''}" href="${href}" data-nav${location.pathname === href ? ' aria-current="page"' : ''}>${label || links[href]}</a>`).join('')}</nav>`;
}

function resumeView(resume) {
  const fields = [['Мамандық',resume.headline],['Дағдылар',resume.skills],['Қала',resume.city],
    ['Қалаған айлық жалақы',resume.expectedSalary ? tenge(resume.expectedSalary) + ' ₸' : ''],
    ['Жұмыс тәжірибесі',resume.experience],['Білімі',resume.education]];
  const entries = fields.filter(([,value]) => value);
  return `<div class="resume"><h3>${escape(resume.name)}</h3>
    ${entries.length ? `<dl>${entries.map(([label,value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>` : ''}
    ${/^https?:\/\//i.test(resume.portfolio) ? `<a class="text-link" href="${escape(resume.portfolio)}" target="_blank" rel="noopener noreferrer">Портфолионы ашу${icon('external')}</a>` : ''}
  </div>`;
}

async function showApplication(id) {
  const app = await api('/applications/' + id);
  const history = `<ol class="steps">${app.history.map(event => `<li class="step">
    <div><strong>${appStates[event.state]}</strong><p>${event.created ? timestamp(event.created) : 'Бұл кезеңнің күні сақталмаған.'}</p></div>
  </li>`).join('')}</ol>`;
  const canWithdraw = state.user.role === 'candidate' && withdrawable.includes(app.state);
  dialog('Өтінім деректері',`<div class="stack"><div>${badgeState(appStates[app.state],closedApplication(app.state) ? 'declined' : '')}</div>
    ${app.demoListing ? `<p class="banner-note">${demoApplicationNotice}</p>` : ''}
    <section><h3>${app.demoListing ? 'Сақталған түйіндеме' : 'Жіберілген түйіндеме'}</h3>${app.resume ? resumeView(app.resume) :
      '<p class="muted small">Өтінім бұрын жіберілген, түйіндеме нұсқасы сақталмаған.</p>'}</section>
    ${app.note ? `<section><h3>Өтінімдегі хабарлама</h3><p class="prose">${escape(app.note)}</p></section>` : ''}
    <section><h3>Өтінім тарихы</h3>${history}</section>
    ${canWithdraw ? `<div>${btn('Өтінімді кері қайтару','withdraw','close','danger',`data-id="${escape(id)}"`)}</div>` : ''}
  </div>`,{caption:escape(app.title) + ' · ' + escape(app.company)});
}

const invitationStates = { pending:'Жауап күтілуде', accepted:'Қабылданды', declined:'Бас тартылды' };
const awaitingReply = invitation => invitation.state === 'pending' && invitation.job_state === 'published';

function invitationList(invitations, employer = false) {
  return `<div class="list">${invitations.map(invitation => {
    const href = '/job/' + encodeURIComponent(invitation.job_id);
    const title = escape(invitation.title);
    const subject = invitation.job_state === 'published' ? `<a href="${href}" data-nav>${title}</a>` : title;
    const otherParty = escape(employer ? invitation.candidate_name : invitation.company);
    const status = invitation.state === 'pending' && invitation.job_state !== 'published'
      ? 'Бос орын жабылды' : invitationStates[invitation.state];
    const body = `${otherParty} · ${timestamp(invitation.created)}${invitation.message ? `<br>${escape(invitation.message)}` : ''}
      ${!employer && awaitingReply(invitation) ? '<br>Қабылдасаңыз, түйіндемеңіз жұмыс берушіге жіберіледі.' : ''}`;
    const choices = !employer && awaitingReply(invitation) ? `<form class="actions" data-form="invitation-response" data-id="${escape(invitation.id)}">
      <button class="btn" type="submit" name="state" value="accepted">Қабылдау</button>
      <button class="btn secondary" type="submit" name="state" value="declined">Бас тарту</button>
    </form>` : '';
    return row(subject, body, badgeState(status, invitation.state === 'declined' ? 'declined' : 'pending') + choices);
  }).join('')}</div>`;
}

function directoryUrl(query, page = 1) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (page > 1) params.set('page', page);
  return '/cabinet/search' + (params.size ? '?' + params : '');
}

function availableInvitations(dashboard, candidateId) {
  const contacted = new Set([
    ...dashboard.invitations.filter(invitation => invitation.candidate_id === candidateId).map(invitation => invitation.job_id),
    ...dashboard.applications.filter(application => application.user_id === candidateId).map(application => application.job_id),
  ]);
  return dashboard.jobs.filter(job => job.state === 'published' && !contacted.has(job.id));
}

function candidateDirectory(data) {
  const { search, candidates, total, page, pages } = data.directory;
  const published = data.jobs.some(job => job.state === 'published');
  const profiles = candidates.length ? `<div class="list">${candidates.map(profile => row(escape(profile.name),
    [profile.headline, profile.skills].filter(Boolean).map(escape).join('<br>'),
    availableInvitations(data, profile.id).length ? btn('Шақыру жіберу','invite','chat','secondary',`data-id="${escape(profile.id)}"`) : ''
  )).join('')}</div>` : empty('Үміткер табылмады', search ?
    'Мамандық атауын немесе басқа дағдыны жазып көріңіз.' : 'Профилін іздеуге қосқан жұмыс іздеушілер осында көрінеді.',
    'user', search ? navBtn('Сүзгіні алып тастау','/cabinet/search','back','secondary') : '');
  return `<section aria-label="Үміткерлерді іздеу нәтижелері">
    <form class="search-bar" data-form="candidate-search">${icon('search')}
      <input name="query" type="search" maxlength="120" aria-label="Үміткерлерді іздеу" placeholder="Мысалы, дизайнер немесе SQL" value="${escape(search)}">
      <button class="btn" type="submit">Табу</button>
    </form>
    ${published ? '' : `<p class="banner-note spaced">Үміткерді шақыру үшін бос орынды жариялаңыз. ${textLink('/cabinet/vacancies','Бос орындарға өту','arrow')}</p>`}
    <p class="small muted spaced">Табылған профильдер саны · ${total}</p>
    ${profiles}
    ${pages > 1 ? `<nav class="actions spaced" aria-label="Іздеу беттері">
      ${page > 1 ? navBtn('Алдыңғы бет', escape(directoryUrl(search, page - 1)), 'back', 'secondary') : ''}
      <span>${page} / ${pages}</span>
      ${page < pages ? navBtn('Келесі бет', escape(directoryUrl(search, page + 1)), 'arrow', 'secondary') : ''}
    </nav>` : ''}
  </section>
  ${data.invitations.length ? `<details class="panel spaced"><summary>Жіберілген шақырулар (${data.invitations.length})</summary>
    ${invitationList(data.invitations, true)}</details>` : ''}`;
}

function candidateCabinet(data) {
  const section = location.pathname.split('/')[2];
  const header = pageHead('Жұмыс іздеушінің жеке кабинеті','Профиліңізді өңдеп, сақталған бос орындар мен жіберген өтінімдеріңізді қараңыз.', escape(state.user.name),
    btn('Шығу','logout','logout','secondary'));
  const pending = data.invitations.filter(awaitingReply).length;
  const nav = tabs([['/cabinet','Шолу'],['/cabinet/saved'],['/cabinet/applications'],
    ['/cabinet/invitations', pending ? `Шақырулар (${pending})` : 'Шақырулар'],['/cabinet/profile']]);
  if (section === 'saved') return header + nav + (data.saved.length ?
    `<div class="job-grid">${data.saved.map(card).join('')}</div>` :
    empty('Әзірге сақталған бос орын жоқ','Ұнаған бос орынның бетбелгісін басып, оны сақтаңыз.','bookmark',navBtn('Бос орындарды іздеу','/catalog','search')));
  if (section === 'applications') return header + nav + (data.applications.length ?
    `<div class="list">${data.applications.map(application => row(
      `<a href="/job/${escape(application.job_id)}" data-nav>${escape(application.title)}</a>`,
      escape(application.company) + ' · ' + timestamp(application.created),
      (application.chat_supported ? '' : badgeState('Сынақ','pending')) +
        badgeState(appStates[application.state], closedApplication(application.state) ? 'declined' : '') +
        btn('Тарихы','application-details','file','secondary',`data-id="${escape(application.id)}"`) +
        (application.chat_supported ? btn('Чат','chat','chat','secondary',`data-id="${escape(application.id)}"`) : ''),
    )).join('')}</div>` : empty('Әзірге өтінім жоқ','Бос орынды таңдап, өтінім жіберіңіз.','file',navBtn('Бос орындарға оралу','/catalog','search')));
  if (section === 'invitations') return header + nav + (data.invitations.length ? invitationList(data.invitations) :
    empty('Әзірге шақыру жоқ','Жұмыс берушілер сізді табуы үшін профиліңізді іздеуге қоса аласыз.','chat',
      navBtn('Профильге өту','/cabinet/profile','user')));
  if (section === 'profile') return header + nav + `<div class="split"><section class="panel"><h2>Профиль мен дағдылар</h2>
    <p>Профильдегі дағдылар каталогтағы сәйкестікті есептеу үшін қолданылады.</p>
    <form class="form spaced" data-form="profile">
      ${input('Аты','name',state.user.name,'text','required minlength="2" maxlength="80" autocomplete="name"')}
      ${input('Мамандық','headline',state.user.headline,'text','maxlength="100" placeholder="Мысалы, өнім дизайнері"')}
      ${input('Дағдылар (үтір арқылы)','skills',state.user.skills,'text','maxlength="320" placeholder="Figma, SQL, React"')}
      <fieldset class="resume-fields form"><legend>Түйіндеме</legend>
        <p class="form-note">Өтінім жіберген кезде түйіндеменің осы нұсқасы жұмыс берушіге беріледі.</p>
        <div class="form-grid">${input('Қала','resumeCity',state.user.resume.city,'text','maxlength="80"')}
          ${input('Қалаған айлық жалақы, ₸','expectedSalary',state.user.resume.expectedSalary,'number','min="1" max="100000000"')}</div>
        ${textArea('Жұмыс тәжірибесі','experience',state.user.resume.experience,'maxlength="2400"')}
        ${textArea('Білімі','education',state.user.resume.education,'maxlength="1000"')}
        ${input('Портфолио сілтемесі','portfolio',state.user.resume.portfolio,'url','maxlength="300" placeholder="https://"')}
      </fieldset>
      <div class="profile-visibility">
        <label class="check"><input type="checkbox" name="discoverable" ${state.user.discoverable ? 'checked' : ''} aria-describedby="visibility-explainer"><span>Профилімді жұмыс берушілердің іздеуіне қосу</span></label>
        <p id="visibility-explainer" class="form-note">Компаниясын тіркеген және басшының өкілеттігін растаған жұмыс берушілер атыңызды, мамандығыңызды және дағдыларыңызды көреді. Аккаунттағы телефон нөмірі мен электрондық пошта жасырын қалады. Профильді кез келген уақытта іздеуден алып тастай аласыз.</p>
      </div>
      <p class="form-note">${escape(state.user.email)} · ${escape(state.user.phone)}</p>
      ${formError()}${submit('Профильді сақтау')}
    </form></section>${candidateVerification()}</div>`;
  return header + nav + (pending ? `<p class="banner-note invitation-notice">${pending} шақыру жауап күтуде. ${textLink('/cabinet/invitations','Шақыруларды қарау','arrow')}</p>` : '') + stats([
    ['Сақталған бос орындар',data.saved.length], ['Өтінімдер',data.applications.length], ['Сұхбаттар',data.interviews.length],
  ]) + `<div class="split"><section class="panel"><h2>ЖИ сұхбатының нәтижелері</h2>
    ${data.interviews.length ? `<div class="list">${data.interviews.map(item => row(escape(item.title), escape(item.company) + ' · ' + date(item.created),
      badgeState(escape(item.score) + ' / 100'))).join('')}</div>` : `<p>Бос орынның бетінен ЖИ сұхбатын өтіп көріңіз. Нәтижесі осы бөлімге сақталады.</p>
      <div class="spaced">${navBtn('Бос орындарды қарау','/catalog','arrow','secondary')}</div>`}
    </section>${candidateVerification()}</div>`;
}

function candidateVerification() {
  return `<section class="panel"><h2>Қолжетімділік деңгейлері</h2>${steps([
    ['Аккаунт','Профиль, бос орындарды сақтау және ЖИ сұхбаты қолжетімді.','current'],
    ['ЭЦҚ арқылы тұлғаны растау',state.user.verified ? 'Сынақ нұсқасында расталды.' : 'Жеке басыңызды сынақ нұсқасында растаңыз.',state.user.verified ? 'current' : ''],
    ['Жұмыс берушімен чат',state.user.verified ? 'Тексерілген жұмыс берушілердің бос орындарына берілген өтінімдер үшін ашық.' : 'Тұлға расталғаннан кейін ашылады.',state.user.verified ? 'current' : ''],
  ])}${state.user.verified ? '' : `<div class="spaced">${btn('ЭЦҚ арқылы растау','verify','shield')}</div>`}</section>`;
}

function employerOverview({ jobs, applications }) {
  const activeJobs = jobs.filter(job => job.state === 'published');
  const stages = ['new','shortlist','interview','offer','hired'];
  const counts = Object.fromEntries(stages.map(stage => [stage, 0]));
  const jobCounts = new Map();
  for (const application of applications) {
    const stage = application.state === 'paid' ? 'hired' : application.state;
    if (stage in counts) counts[stage]++;
    jobCounts.set(application.job_id, (jobCounts.get(application.job_id) ?? 0) + 1);
  }
  const candidateList = '/cabinet/candidates';
  const forJob = jobId => `${candidateList}?job=${encodeURIComponent(jobId)}`;
  const metrics = [
    ['Белсенді бос орындар',activeJobs.length,'briefcase','/cabinet/vacancies'],
    ['Барлық өтінім',applications.length,'file',candidateList],
    ['Жаңа өтінім',counts.new,'bell',`${candidateList}?stage=new`],
    ['Сұхбат кезеңінде',counts.interview,'chat',`${candidateList}?stage=interview`],
  ];
  const maxStage = Math.max(1, ...Object.values(counts));
  return `<div class="hr-metrics">${metrics.map(([label,value,symbol,href]) => `<a class="hr-metric" href="${href}" data-nav>
    <span class="hr-metric-icon">${icon(symbol)}</span>${icon('arrow','hr-metric-arrow')}
    <strong>${tenge(value)}</strong><span>${label}</span></a>`).join('')}</div>
    <div class="hr-overview">
      <section class="panel hr-applications" aria-labelledby="hr-latest">
        <div class="hr-section-title"><h2 id="hr-latest">Соңғы өтінімдер</h2>${textLink(candidateList,'Барлық өтінім','arrow')}</div>
        ${applications.length ? `<ul class="hr-recent">${applications.slice(0,6).map(application => `<li class="hr-recent-row">
          <div class="hr-person"><span class="hr-avatar" aria-hidden="true">${escape(application.candidate_name.trim().split(/\s+/).slice(0,2).map(part => Array.from(part)[0]).join('').toLocaleUpperCase('kk-KZ'))}</span>
          <div><strong>${escape(application.candidate_name)}</strong><span>${escape(application.title)}</span></div></div>
          <div class="hr-application-stage">${badgeState(appStates[application.state],closedApplication(application.state) ? 'declined' : '')}
          <span>${timestamp(application.created,true)}</span></div>
          ${btn('Қарау','application-details','file','secondary',`data-id="${escape(application.id)}"`)}
        </li>`).join('')}</ul>` : '<p class="hr-empty">Жарияланған бос орындарға келген өтінімдер осында көрінеді.</p>'}
      </section>
      <section class="panel hr-funnel" aria-labelledby="hr-funnel-title">
        <div class="hr-section-title"><h2 id="hr-funnel-title">Іріктеу кезеңдері</h2></div>
        <ul>${stages.map(stage => `<li><div><span>${appStates[stage]}</span><strong>${tenge(counts[stage])}</strong></div>
          <meter min="0" max="${maxStage}" value="${counts[stage]}" aria-label="${appStates[stage]}"></meter></li>`).join('')}</ul>
      </section>
    </div>
    <section class="panel hr-vacancies" aria-labelledby="hr-active">
      <div class="hr-section-title"><h2 id="hr-active">Белсенді бос орындар</h2>${textLink('/cabinet/vacancies','Барлық бос орын','arrow')}</div>
      ${activeJobs.length ? `<ul>${activeJobs.slice(0,5).map(job => `<li><a href="${forJob(job.id)}" data-nav>
        <span class="hr-vacancy-icon">${icon('briefcase')}</span><span class="hr-vacancy-name"><strong>${escape(job.title)}</strong>
        <small>${escape(optionLabel(job.city))} · ${tenge(job.openings)} орын</small></span>
        <span class="hr-vacancy-count">${tenge(jobCounts.get(job.id) ?? 0)} өтінім</span>${icon('arrow')}
      </a></li>`).join('')}</ul>` : `<div class="hr-empty">Белсенді бос орын жоқ. ${textLink('/cabinet/vacancies','Нобайларды қарау','arrow')}</div>`}
    </section>`;
}

function employerCabinet(data) {
  const section = location.pathname.split('/')[2];
  const ready = Boolean(data.company) && state.user.verified;
  const views = {
    vacancies: ['Менің бос орындарым', 'Нобайларды тексеріп, бос орындарды жариялаңыз.'],
    candidates: ['Үміткерлердің өтінімдері', 'Өтінімнің қашан келгенін қарап, келесі кезеңді таңдаңыз.'],
    search: ['Үміткер іздеу', 'Іздеуге келісім берген жұмыс іздеушілерді аты, мамандығы немесе дағдылары бойынша табыңыз.'],
  };
  const [title, description] = ready && views[section] || ['Жұмыс берушінің жеке кабинеті', 'Бос орындар мен үміткерлердің өтінімдерін бір жерден басқарыңыз.'];
  const newJob = ready && (!section || section === 'vacancies') ? btn('Бос орын қосу','new-job','plus') : '';
  const header = pageHead(title, description, escape(data.company?.name || state.user.name),
    `<div class="actions">${newJob}${btn('Шығу','logout','logout','secondary')}</div>`);
  const nav = tabs([['/cabinet','Шолу'],['/cabinet/vacancies'],['/cabinet/candidates'],['/cabinet/search']]);
  if (!ready) return header + nav + `<div class="split"><section class="panel">
    <h2>Компанияны қосыңыз</h2>${steps([
      ['Басшының өкілеттігін растау','ЭЦҚ арқылы растауды сынап көріңіз.',state.user.verified ? 'current' : ''],
      ['Компания деректері','Компанияның атауы мен сынақ БСН-ын енгізіңіз.'],
      ['Алғашқы бос орын','Нобай жасаңыз, компанияны тексеріп, бос орынды жариялаңыз.'],
    ])}${state.user.verified ? '' : `<div class="spaced">${btn('ЭЦҚ арқылы растау','verify','shield')}</div>`}</section>
    ${state.user.verified ? `<section class="panel"><h2>Компания деректері</h2>
      <form class="form spaced" data-form="company">
        ${input('Компанияның атауы','name','','text','required minlength="2" maxlength="100" autocomplete="organization"')}
        ${input('Сынақ БСН-ы','bin','','text','required inputmode="numeric" maxlength="12" pattern="[0-9]{12}" placeholder="12 цифр"')}
        <p class="form-note">Ойдан шығарылған деректерді қолдануға болады.</p>${formError()}${submit('Компания деректерін сақтау')}
      </form></section>` : ''}</div>`;
  if (section === 'search') return header + nav + candidateDirectory(data);
  if (section === 'candidates') {
    const filters = new URLSearchParams(location.search);
    const jobId = filters.get('job') || '';
    const stage = filters.get('stage') || '';
    const matches = data.applications.filter(app => (!jobId || app.job_id === jobId) && (!stage || app.state === stage));
    const filterForm = `<form class="app-filters" data-form="application-filters">
      <label class="field"><span>Бос орын</span><select name="job"><option value="">Барлық бос орын</option>
      ${data.jobs.map(job => `<option value="${escape(job.id)}" ${jobId === job.id ? 'selected' : ''}>${escape(job.title)}</option>`).join('')}</select></label>
      <label class="field"><span>Кезең</span><select name="stage"><option value="">Барлық кезең</option>
      ${Object.entries(appStates).map(([key,label]) => `<option value="${key}" ${stage === key ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
      <button class="btn secondary" type="submit">Сүзу</button>
      ${jobId || stage ? textLink('/cabinet/candidates','Сүзгіні алып тастау','back') : ''}
    </form>`;
    return header + nav + filterForm + (matches.length ?
    `<div class="list">${matches.map(application => {
      const action = nextStates[application.state].length ? `<form class="actions" data-form="application-state" data-id="${escape(application.id)}">
        <select name="state" class="filter-select" aria-label="${'Келесі кезең'}" required>
          <option value="">Келесі кезең</option>${nextStates[application.state].map(value => `<option value="${value}">${appStates[value]}</option>`).join('')}
        </select><button class="btn secondary" type="submit">Жаңарту</button></form>` : '';
      const chat = btn('Чат','chat','chat','secondary',`data-id="${escape(application.id)}"`);
      const lines = [application.title, application.headline, application.skills].filter(Boolean).map(escape).join(' · ');
      const note = application.note ? `<br>${escape(application.note)}` : '';
      const score = application.interview_score == null ? '' : `<br>${'ЖИ сұхбаты'} · ${application.interview_score}/100`;
      const received = `<br><span class="application-time">Өтінім · ${timestamp(application.created, true)} · ${date(application.created)}, ${timeOfDay.format(application.created)}</span>`;
      const details = btn('Түйіндеме','application-details','file','secondary',`data-id="${escape(application.id)}"`);
      return row(escape(application.candidate_name), lines + received + note + score, badgeState(appStates[application.state],
        closedApplication(application.state) ? 'declined' : '') + action + details + chat);
    }).join('')}</div>` : (jobId || stage ? empty('Сәйкес өтінім табылмады','Басқа бос орын немесе кезең таңдап көріңіз.','file') :
      empty('Әзірге өтінім жоқ','Бос орын жарияланғаннан кейін үміткерлердің өтінімдері осында түседі.','file',navBtn('Менің бос орындарым','/cabinet/vacancies','briefcase'))));
  }
  const jobRows = data.jobs.map(job => {
    const id = escape(job.id);
    const jobState = { published:'Жарияланды', draft:'Нобай', closed:'Жабылды' }[job.state];
    const edit = btn('Өңдеу','edit-job','','secondary',`data-id="${id}"`);
    const button = job.state === 'published' ? navBtn('Ашу','/job/' + id,'external','secondary') + edit +
      btn('Жабу','close-job','','secondary',`data-id="${id}"`) :
      job.state === 'draft' ? btn('Аудит және жариялау','job-audit','shield','secondary',`data-id="${id}"`) + edit +
      btn('Нобайды жою','delete-job','','danger',`data-id="${id}"`) :
      btn('Қайта жариялауға дайындау','reopen-job','','secondary',`data-id="${id}"`);
    return row(escape(job.title), salary(job) + ' · ' + escape(optionLabel(job.city)) + ' · ' + job.openings + ' орын', badgeState(jobState) + badge(job) + button);
  }).join('');
  if (section === 'vacancies') return header + nav + (jobRows ? `<div class="list">${jobRows}</div>` :
    empty('Алғашқы бос орныңызды қосыңыз','Нобайдан бастаңыз. Бос орынды аудиттен кейін жариялауға болады.','briefcase',btn('Бос орын қосу','new-job','plus')));
  return header + nav + employerOverview(data);
}

async function view() {
  const path = location.pathname.replace(/\/$/, '') || '/';
  if (path === '/') return catalog(true);
  if (path === '/catalog') return catalog(false);
  if (path === '/companies') return companyDirectoryPage(await api('/company-directory' + location.search));
  if (path.startsWith('/companies/')) {
    const { company } = await api('/company-directory/' + encodeURIComponent(path.split('/').at(-1)));
    return companyProfilePage(company);
  }
  if (path === '/audit') return auditPage();
  if (path === '/trust') return trustPage();
  if (path === '/employers') return employersPage();
  if (path.startsWith('/job/')) return detail(await api('/jobs/' + encodeURIComponent(path.split('/').at(-1))));
  if (path === '/cabinet' || path.startsWith('/cabinet/')) {
    if (!state.user) return pageHead('Жеке кабинет','Кабинетті ашу үшін кіріңіз немесе тіркеліңіз.') +
      empty('Skill2Job жүйесіне кіріңіз','Жеке кабинетте сақтаған бос орындарыңыз бен жіберген өтінімдеріңізді қарай аласыз.','user',btn('Кіру немесе тіркелу','auth','user','','data-mode="login"'));
    if (path === '/cabinet/notifications') {
      await refreshNotices();
      return notificationsPage(state.inbox);
    }
    const allowed = state.user.role === 'candidate' ? ['saved','applications','profile','invitations'] : ['vacancies','candidates','search'];
    if (path !== '/cabinet' && !allowed.includes(path.split('/')[2])) return pageHead('Бөлім қолжетімсіз','Өз рөліңізге арналған жеке кабинетті ашыңыз.') +
      navBtn('Кабинетті ашу','/cabinet','user');
    const data = await api('/dashboard');
    if (path === '/cabinet/invitations') setInbox(await api('/notifications/read',{kind:'invitation'}));
    if (path === '/cabinet/search' && data.company && state.user.verified) {
      data.directory = await api('/candidate-search' + location.search);
    }
    state.dashboard = data;
    return state.user.role === 'candidate' ? candidateCabinet(data) : employerCabinet(data);
  }
  return pageHead('Бет табылмады') + navBtn('Басты бетке','/','home');
}

async function render(focus = false, preserve = false) {
  const version = ++viewVersion;
  shell();
  const main = $('#content');
  const asyncView = /^\/companies(?:\/|$)/.test(location.pathname) || location.pathname.startsWith('/job/') ||
    (state.user && location.pathname.startsWith('/cabinet'));
  if (asyncView && !preserve) main.innerHTML = '<p class="loading" role="status">Жүктеліп жатыр…</p>';
  try {
    const content = await view();
    if (version !== viewVersion) return;
    main.innerHTML = content;
  } catch (error) {
    if (version !== viewVersion) return;
    main.innerHTML = pageHead('Бетті ашу мүмкін болмады', escape(error.message)) + navBtn('Бос орындарға оралу','/catalog','back');
  }
  const title = main.querySelector('h1')?.textContent;
  if (title) document.title = title + ' · Skill2Job';
  updateCounters();
  if (focus) {
    window.scrollTo(0,0);
    main.focus({ preventScroll:true });
  }
  if (location.hash === '#company-jobs') $('#company-jobs')?.scrollIntoView();
}

function dialog(title, contents, { caption = '' } = {}) {
  const box = $('#dialog');
  $('#dialog-content').innerHTML = `<div class="dialog-inner"><header class="dialog-head"><div><h2 id="dialog-title">${title}</h2>
    ${caption ? `<p>${caption}</p>` : ''}</div><button class="icon-btn" type="button" data-action="close-dialog" aria-label="Жабу">${icon('close')}</button></header>${contents}</div>`;
  if (!box.open) box.showModal();
  const target = box.querySelector('input:not([type=hidden]), textarea, select');
  target?.focus();
}

function auth(mode = 'login', role = 'candidate') {
  if (state.catalogOnly) return notify(catalogNotice);
  const register = mode === 'register';
  const toggle = `<div class="login-segment" role="group" aria-label="Әрекет">
    <button type="button" class="${register ? '' : 'on'}" aria-pressed="${!register}" data-action="auth" data-mode="login" data-role="${role}">Кіру</button>
    <button type="button" class="${register ? 'on' : ''}" aria-pressed="${register}" data-action="auth" data-mode="register" data-role="${role}">Тіркелу</button></div>`;
  const password = input('Құпиясөз','password','','password', register ?
    'required autocomplete="new-password" minlength="12" maxlength="128"' : 'required autocomplete="current-password" maxlength="128"');
  dialog(register ? 'Аккаунт жасаңыз' : 'Skill2Job жүйесіне кіру', toggle + `<form class="form" data-form="${register ? 'register' : 'login'}">
    ${register ? `<label class="field"><span>Аккаунт түрі</span><select name="role">
       <option value="candidate" ${role === 'candidate' ? 'selected' : ''}>Жұмыс іздеуші</option><option value="employer" ${role === 'employer' ? 'selected' : ''}>Жұмыс беруші</option>
      </select></label>
      ${input('Аты','name','','text','required minlength="2" maxlength="80" autocomplete="name"')}
      ${input('Электрондық пошта','email','','email','required maxlength="254" autocomplete="email"')}
      ${input('Телефон','phone','','tel','required maxlength="28" autocomplete="tel" placeholder="+7 700 000 00 00"')}
      ${password}<p class="form-note">12–128 таңба енгізіңіз. Әріп, цифр және арнайы таңба қолданыңыз. Құпиясөзге жеке деректеріңізді қоспаңыз.</p>
      ${input('Құпиясөзді қайталаңыз','confirmation','','password','required autocomplete="new-password" maxlength="128"')}` :
      input('Электрондық пошта немесе телефон','login','','text','required maxlength="254" autocomplete="username"') + password}
    ${formError()}${submit(register ? 'Тіркелу' : 'Кіру', 'arrow')}</form>`);
}

function verify() {
  dialog('ЭЦҚ арқылы растау', `<form class="form" data-form="verify"><p class="banner-note">Бұл — сынақ тексеруі. ЭЦҚ кілті мен ЖСН қажет емес.</p>
    <label class="check"><input type="checkbox" name="consent" required><span>Сынақ тексеруінен өтуге келісемін.</span></label>
    ${formError()}${submit('Сынақ нұсқасында растау','shield')}</form>`);
}

function selectField(label, name, choices, value) {
  return `<label class="field"><span>${label}</span><select name="${name}" required>${options(choices,value)}</select></label>`;
}
function jobForm(job) {
  dialog(job ? 'Бос орынды өңдеу' : 'Жаңа бос орын',
    `<form data-form="job" class="form" data-id="${escape(job?.id)}">
      ${input('Лауазым','title',job?.title,'text','required minlength="3" maxlength="90" placeholder="Мысалы, фронтенд әзірлеуші"')}
      <div class="form-grid">${selectField('Қала','city',cities,job?.city)}${selectField('Жұмыс тәртібі','format',formats,job?.format)}</div>
      ${selectField('Санат','category',categories,job?.category)}
      <label class="field"><span>Жұмыс тәжірибесі</span><select name="experience">${options(Object.keys(experienceLabels),job?.experience ?? '','Көрсетілмеген')}</select></label>
      <div class="form-grid">${input('Жалақының төменгі шегі, ₸','minimum',job?.minimum,'number','required min="1" max="100000000"')}
        ${input('Жалақының жоғарғы шегі, ₸','maximum',job?.maximum,'number','required min="1" max="100000000"')}</div>
      ${input('Орын саны','openings',job?.openings ?? 1,'number','required min="1" max="100"')}
      ${input('Дағдылар (үтір арқылы)','skills',job?.skills,'text','required minlength="2" maxlength="250"')}
      ${textArea('Сипаттама','description',job?.description,'required minlength="20" maxlength="5000" placeholder="Лауазымның міндеттерін, талаптарын және жұмыс шарттарын жазыңыз."')}
      ${job?.state === 'published' ? '<p class="form-note">Жалақы, орын саны немесе негізгі талаптар өзгерсе, бос орын қайта тексеруге жіберіледі.</p>' : ''}
      ${formError()}${submit(job?.state === 'published' ? 'Өзгерістерді сақтау' : 'Нобайды сақтау')}</form>`);
}
function jobAudit(job, details) {
  const id = escape(job.id);
  const publishable = ['verified','platinum'].includes(job.audit) || (job.audit === 'sandbox' && job.deposit > 0);
  dialog('Бос орын аудиті', `<div class="stack">
    <div class="actions">${badge(job)}<span class="small muted">Сынақ</span></div>
    ${details ? steps(details.reasons.map((reason,index) => [auditSteps[index],reason,details.result === 'blocked' ? 'bad' : 'current'])) :
      steps(auditSteps.map(label => [label, job.audit === 'pending' ? 'Тексеру әлі басталған жоқ' : 'Тексеру нәтижесі сақталды.']))}
    ${job.audit === 'sandbox' ? `<p class="banner-note">Сынақ депозиті · ${tenge(job.requiredDeposit)} ₸ · ${job.deposit ? 'сынақ нұсқасында резервтелді' : 'әр орынға айлық жалақының жоғарғы шегінің 20%-ы'}</p>` : ''}
    <form class="form" data-form="job-audit" data-id="${id}">
      ${chooser(job.audit === 'pending' ? 'verified' : job.audit)}${formError()}${submit('Тексеруді бастау','shield')}
    </form>
    <div class="actions">${job.audit === 'sandbox' && !job.deposit ? btn('Сынақ депозитін салу','deposit','wallet','secondary',`data-id="${id}"`) : ''}
    ${publishable ? btn('Жариялау','publish','arrow','',`data-id="${id}"`) : ''}</div></div>`, { caption:escape(job.title) });
}
function candidateIntent(action) {
  if (!state.user) {
    state.pending = action;
    auth('login');
    return false;
  }
  if (state.user.role !== 'candidate') {
    notify('Бұл әрекет жұмыс іздеушінің аккаунтында қолжетімді.', true);
    return false;
  }
  return true;
}
function applyDialog(job) {
  dialog(job.demoListing ? 'Сынақ өтінімі' : 'Бос орынға өтінім', `<form class="form" data-form="apply" data-id="${escape(job.id)}">
    ${job.demoListing ? `<p class="banner-note">${demoApplicationNotice}</p>` : ''}
    <details class="resume-fields"><summary>Түйіндемені көру</summary>
      ${resumeView({...state.user.resume,name:state.user.name,headline:state.user.headline,skills:state.user.skills})}
      <div class="spaced">${textLink('/cabinet/profile','Профильді өңдеу','arrow')}</div>
    </details>
    ${textArea(job.demoListing ? 'Сынақ хабарламасы' : 'Жұмыс берушіге хабарлама','note','','maxlength="1500"')}
    <p class="form-note">Хабарлама жазу міндетті емес.</p>${formError()}${submit('Өтінім жіберу','arrow')}</form>`, { caption:escape(job.title) });
}
function interviewDialog(job) {
  const core = escape(job.skills.split(',')[0].trim());
  dialog('ЖИ-мен жаттығу сұхбаты', `<form class="form" data-form="interview" data-id="${escape(job.id)}">
    <p class="banner-note">Сынақ бағасы жауаптың толықтығына және қажет дағдыларды қаншалықты қамтығаныңызға қарай есептеледі.</p>
    ${textArea(`1. «${core}» дағдысын қолданған бір тапсырмаңызды сипаттаңыз.`,'answer1','','required minlength="12" maxlength="1500"')}
    ${textArea('2. Нәтиженің сапасын қалай тексерер едіңіз?','answer2','','required minlength="12" maxlength="1500"')}
    ${textArea('3. Құрал таңдауыңызды командаға қалай түсіндірер едіңіз?','answer3','','required minlength="12" maxlength="1500"')}
    ${formError()}${submit('Баға алу','spark')}</form>`, { caption:escape(job.title) });
}
function resultList(result) {
  return result.jobs.length ? `<div class="list">${result.jobs.map(job => row(escape(job.company),
    escape(job.bin) + ' · ' + escape(job.title), badge(job) + textLink('/job/' + encodeURIComponent(job.id),'Сенімділік паспорты'))).join('')}</div>` :
    empty('Сәйкестік табылмады','Бұл БСН бойынша Skill2Job жүйесінде жарияланған бос орындар жоқ.','shield');
}
function messageList(messages) {
  return messages.length ? messages.map(message => `<div class="bubble${message.mine ? ' mine' : ''}">${escape(message.body)}<small>${new Date(message.created).toLocaleTimeString('kk-KZ',{ hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:'Asia/Almaty' })}</small></div>`).join('') :
    `<p class="small muted">Хабарламалар әзірге жоқ.</p>`;
}
async function markMessagesRead(id, data) {
  const through = data.messages.at(-1)?.id;
  if (through) setInbox(await api('/notifications/read',{applicationId:id,through}));
}
async function chat(id) {
  const data = await api('/applications/' + id + '/messages');
  dialog('Чат', `<div class="chat-list" id="chat-messages" data-id="${escape(id)}" aria-live="polite">${messageList(data.messages)}</div>
    ${data.writable ? `<form class="form" data-form="message" data-id="${escape(id)}">
      ${textArea('Хабарламаңыз','message','','required maxlength="1500"')}${formError()}${submit('Жіберу','arrow')}
    </form>` : '<p class="banner-note">Өтінім кері қайтарылды. Хабарламалар тарихын көре аласыз.</p>'}`, { caption:escape(data.counterpart) + ' · ' + escape(data.title) });
  const list = $('#chat-messages');
  list.dataset.count = data.messages.length;
  list.dataset.writable = data.writable;
  list.scrollTop = list.scrollHeight;
  await markMessagesRead(id,data);
}

function inviteDialog(candidateId) {
  const dashboard = state.dashboard;
  const candidate = dashboard?.directory?.candidates.find(profile => profile.id === candidateId);
  if (!candidate) return;
  const jobs = availableInvitations(dashboard, candidateId);
  if (!jobs.length) {
    dialog('Шақыру жіберу', '<p class="muted">Осы үміткерге ұсына алатын бос орын жоқ. Бұрын жіберген шақыруларыңыз бен келген өтінімдерді кабинеттен қараңыз.</p>',
      { caption:escape(candidate.name) });
    return;
  }
  dialog('Шақыру жіберу', `<form class="form" data-form="invitation" data-id="${escape(candidate.id)}">
    <label class="field"><span>Бос орын</span><select name="jobId" required>
      <option value="">Бос орынды таңдаңыз</option>
      ${jobs.map(job => `<option value="${escape(job.id)}">${escape(job.title)}</option>`).join('')}
    </select></label>
    ${textArea('Үміткерге хабарлама','message','','maxlength="1000" placeholder="Мысалы, қандай дағдысы сізді қызықтырды?"')}
    <p class="form-note">Шақыру үміткердің жеке кабинетіне түседі.</p>
    ${formError()}${submit('Шақыру жіберу','arrow')}
  </form>`, { caption:escape(candidate.name) });
}

async function action(button) {
  const { action: name, mode, role, id } = button.dataset;
  if (name === 'menu') {
    const visible = document.body.classList.toggle('menu-open');
    button.setAttribute('aria-expanded', visible);
  } else if (name === 'mode') {
    state.mode = mode;
    await render();
    $('.hero-search input')?.focus();
  } else if (name === 'auth') {
    if (!hasDialog()) state.pending = null;
    auth(mode, role);
  } else if (name === 'close-dialog') {
    state.pending = null;
    $('#dialog').close();
  } else if (name === 'filter') {
    state.filters.category = button.dataset.category;
    refreshResults();
  } else if (name === 'reset') {
    state.filters = emptyFilters();
    await render();
  } else if (name === 'retry-jobs') {
    await loadJobs();
    await render();
  } else if (name === 'example-bin') {
    const form = button.closest('form');
    form.elements.bin.value = button.textContent.trim();
    form.requestSubmit();
  } else if (name === 'logout') {
    await api('/logout', {});
    state.user = null;
    state.pending = null;
    state.dashboard = null;
    state.inbox = null;
    await loadJobs();
    go('/');
    notify('Аккаунттан шықтыңыз.');
  } else if (name === 'verify') {
    verify();
  } else if (name === 'new-job') {
    jobForm();
  } else if (name === 'application-details') {
    await showApplication(id);
  } else if (name === 'withdraw') {
    dialog('Өтінімді кері қайтарасыз ба?',`<p class="muted">Жұмыс берушіге хабарландыру жіберіледі. Өтінім мен чат тарихы сақталады.</p>
      <div class="actions spaced">${btn('Кері қайтару','confirm-withdraw','close','danger',`data-id="${escape(id)}"`)}
      ${btn('Болдырмау','close-dialog','','secondary')}</div>`);
  } else if (name === 'confirm-withdraw') {
    await api('/applications/' + id + '/withdraw',{});
    await render(false,true);
    await showApplication(id);
  } else if (name === 'read-notifications') {
    setInbox(await api('/notifications/read',{all:true}));
    await render(false,true);
  } else if (name === 'open-notification') {
    const item = state.inbox?.items.find(notice => notice.id === Number(id));
    if (!item) return;
    setInbox(await api('/notifications/read',{id:item.id}));
    button.closest('article')?.querySelector('.badge')?.remove();
    if (item.kind === 'message') await chat(item.application_id);
    else if (item.application_id) await showApplication(item.application_id);
    else go(item.kind === 'invitation' ? '/cabinet/invitations' : '/cabinet/search');
  } else if (name === 'edit-job' || name === 'job-audit' || name === 'apply' || name === 'interview') {
    if (['apply','interview'].includes(name) && !candidateIntent(() => action(button))) return;
    const { job, application } = await api('/jobs/' + id);
    if (name === 'edit-job') jobForm(job);
    if (name === 'job-audit') jobAudit(job);
    if (name === 'apply' && !application) applyDialog(job);
    if (name === 'apply' && application) notify('Өтінім жіберілген.');
    if (name === 'interview') interviewDialog(job);
  } else if (name === 'save') {
    if (!candidateIntent(() => action(button))) return;
    const result = await api('/jobs/' + id + '/save', { saved:!state.saved.has(id) });
    if (result.saved) state.saved.add(id);
    else state.saved.delete(id);
    if (location.pathname === '/cabinet/saved') await render(false, true);
    else for (const node of document.querySelectorAll('[data-action="save"]')) {
      if (node.dataset.id !== id) continue;
      node.classList.toggle('saved', result.saved);
      node.setAttribute('aria-pressed', result.saved);
      node.setAttribute('aria-label', result.saved ? 'Сақталғандардан алып тастау' : 'Бос орынды сақтау');
    }
    notify(result.saved ? 'Бос орын сақталды.' : 'Бос орын сақталғандар тізімінен алынды.');
  } else if (name === 'deposit' || name === 'publish') {
    const { job } = await api('/jobs/' + id + '/' + name, {});
    if (name === 'deposit') {
      jobAudit(job);
      notify('Сынақ депозиті резервтелді.');
    } else {
      $('#dialog').close();
      await loadJobs();
      await render(false, true);
      notify('Бос орын жарияланды.');
    }
  } else if (name === 'close-job') {
    dialog('Бос орынды жабасыз ба?', `<p class="muted">Бос орын іздеу тізімінен алынады. Өтінімдерді жеке кабинеттен қарай аласыз.</p><div class="actions spaced">
      ${btn('Бос орынды жабу','confirm-close','close','danger',`data-id="${escape(id)}"`)}${btn('Бас тарту','close-dialog','','secondary')}</div>`);
  } else if (name === 'confirm-close') {
    await api('/jobs/' + id + '/close', {});
    $('#dialog').close();
    await loadJobs();
    await render(false, true);
    notify('Бос орын жабылды.');
  } else if (name === 'delete-job') {
    dialog('Нобайды жоясыз ба?',`<p class="muted">Жойылған нобайды кейін қалпына келтіру мүмкін болмайды.</p>
      <div class="actions spaced">${btn('Нобайды жою','confirm-delete-job','close','danger',`data-id="${escape(id)}"`)}
      ${btn('Болдырмау','close-dialog','','secondary')}</div>`);
  } else if (name === 'confirm-delete-job') {
    await api('/jobs/' + id + '/delete',{});
    $('#dialog').close();
    await render(false,true);
    notify('Нобай жойылды.');
  } else if (name === 'reopen-job') {
    const { job } = await api('/jobs/' + id + '/reopen',{});
    await render(false,true);
    jobForm(job);
  } else if (name === 'chat') {
    if (!state.user.verified) {
      verify();
      return;
    }
    await chat(id);
  } else if (name === 'invite') {
    inviteDialog(id);
  }
}

async function submitForm(form, data) {
  const { form: name, id } = form.dataset;
  if (name === 'company-directory') {
    const query = new URLSearchParams();
    if (data.query.trim()) query.set('q',data.query.trim());
    if (data.sector) query.set('sector',data.sector);
    go('/companies' + (query.size ? '?' + query : ''));
  } else if (name === 'search') {
    state.filters.query = data.query || '';
    if (location.pathname !== '/catalog') {
      state.filters.category = '';
      go('/catalog');
    } else refreshResults();
  } else if (name === 'candidate-search') {
    go(directoryUrl(data.query.trim()));
  } else if (name === 'application-filters') {
    const query = new URLSearchParams(Object.entries(data).filter(([,value]) => value));
    go('/cabinet/candidates' + (query.size ? '?' + query : ''));
  } else if (name === 'invitation') {
    await api('/invitations', { ...data, candidateId:id });
    $('#dialog').close();
    await render(false, true);
    notify('Шақыру жіберілді.');
  } else if (name === 'invitation-response') {
    await api('/invitations/' + id + '/response', { state:data.state });
    await render(false, true);
    notify(data.state === 'accepted' ? 'Шақыру қабылданды. Өтінім жеке кабинетке қосылды.' : 'Шақырудан бас тарттыңыз.');
  } else if (name === 'hero-bin' || name === 'bin') {
    const result = await api('/bin', data);
    if (name === 'hero-bin') dialog('БСН бойынша нәтиже', resultList(result), { caption:escape(data.bin) });
    else {
      $('#bin-results').innerHTML = resultList(result);
    }
  } else if (name === 'demo-audit') {
    const result = await api('/audit-demo', data);
    $('#sim-results').innerHTML = badgeState(auditLabels[result.result], result.result) +
      steps(result.reasons.map((reason, index) => [auditSteps[index], reason, result.result === 'blocked' ? 'bad' : 'current']));
  } else if (name === 'login' || name === 'register') {
    if (name === 'register' && data.password !== data.confirmation) throw new Error('Құпиясөздер сәйкес келмейді.');
    delete data.confirmation;
    const result = await api('/' + name, data);
    state.user = result.user;
    const pending = state.pending;
    state.pending = null;
    $('#dialog').close();
    await loadJobs();
    await refreshNotices();
    notify(name === 'register' ? 'Аккаунт жасалды.' : 'Аккаунтқа кірдіңіз.');
    if (pending) {
      await render(false, true);
      await pending();
    } else go('/cabinet');
  } else if (name === 'verify') {
    const result = await api('/verify', { consent: data.consent === 'on' });
    state.user = result.user;
    $('#dialog').close();
    await render(false, true);
    notify('ЭЦҚ сынақ нұсқасында расталды.');
  } else if (name === 'profile' || name === 'company') {
    if (name === 'profile') {
      data.discoverable = data.discoverable === 'on';
      data.resume = {city:data.resumeCity,expectedSalary:data.expectedSalary,experience:data.experience,education:data.education,portfolio:data.portfolio};
    }
    const result = await api('/' + name, data);
    if (result.user) state.user = result.user;
    await render(false, true);
    notify(name === 'profile' ? 'Профиль сақталды.' : 'Компания сақталды.');
  } else if (name === 'job') {
    const { job } = await api('/jobs' + (id ? '/' + id + '/edit' : ''), data);
    if (location.pathname !== '/cabinet/vacancies') history.pushState({}, '', '/cabinet/vacancies');
    await loadJobs();
    await render(false, true);
    if (job.state === 'draft') jobAudit(job);
    else $('#dialog').close();
    notify(job.state === 'draft' ? 'Нобай сақталды.' : 'Өзгерістер сақталды.');
  } else if (name === 'job-audit') {
    const result = await api('/jobs/' + id + '/audit', data);
    await loadJobs();
    await render(false, true);
    jobAudit(result.job, result);
  } else if (name === 'apply') {
    const { application } = await api('/jobs/' + id + '/apply', data);
    $('#dialog').close();
    await render(false, true);
    notify(application.demoListing ? 'Сынақ өтінімі сақталды.' : 'Өтінім жіберілді.');
  } else if (name === 'interview') {
    const result = await api('/jobs/' + id + '/interview', { answers:[data.answer1,data.answer2,data.answer3] });
    dialog('Сұхбат нәтижесі', `<div class="stack"><div class="stat"><small>Сынақ бағасы</small>
      <strong>${result.score} / 100</strong></div>
      <p>${'Жауапта аталған қажетті дағдылар'} · ${result.covered} / ${result.total}</p>
      <p class="muted">Нәтиже жұмыс іздеушінің кабинетінде сақталды.</p>
      <div>${navBtn('Жеке кабинетке','/cabinet','arrow')}</div></div>`);
  } else if (name === 'application-state') {
    await api('/applications/' + id + '/state', data);
    if (data.state === 'paid') await loadJobs();
    await render(false, true);
    notify(data.state === 'paid' ? 'Алғашқы төлем сынақ нұсқасында белгіленді.' : 'Өтінім мәртебесі жаңартылды.');
  } else if (name === 'message') {
    await api('/applications/' + id + '/messages', data);
    form.reset();
    await refreshChat();
    form.elements.message?.focus();
  }
}

async function refreshChat() {
  const list = $('#chat-messages');
  if (!list || !hasDialog()) return;
  const data = await api('/applications/' + list.dataset.id + '/messages');
  if (!list.isConnected || !hasDialog()) return;
  if (list.dataset.writable !== String(data.writable)) {
    await chat(list.dataset.id);
    return;
  }
  const content = messageList(data.messages);
  if (list.dataset.count === String(data.messages.length)) return refreshNotices();
  list.dataset.count = data.messages.length;
  list.innerHTML = content;
  list.scrollTop = list.scrollHeight;
  await markMessagesRead(list.dataset.id,data);
}

document.addEventListener('click', event => {
  const nav = event.target.closest('[data-nav]');
  if (nav && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    if (nav.getAttribute('href') === '/catalog' && location.pathname !== '/catalog') {
      state.filters = emptyFilters();
    }
    go(nav.getAttribute('href'));
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const locks = !['filter','mode','menu','auth','close-dialog'].includes(button.dataset.action);
  if (locks) button.disabled = true;
  void action(button).catch(error => notify(error.message, true)).finally(() => { button.disabled = false; });
});
document.addEventListener('change', event => {
  const filter = event.target.dataset.filter;
  if (!filter) return;
  state.filters[filter] = event.target.value;
  refreshResults();
});
document.addEventListener('invalid', event => {
  const field = event.target;
  const form = field.form;
  if (!form?.matches('[data-form]')) return;
  event.preventDefault();
  if (form.querySelector(':invalid') !== field) return;
  field.setAttribute('aria-invalid', 'true');
  showFormError(form, validationMessage(field));
  field.focus();
}, true);
document.addEventListener('input', event => {
  if (!event.target.matches('[aria-invalid]')) return;
  event.target.removeAttribute('aria-invalid');
  const error = event.target.form?.querySelector('.form-error');
  if (error) error.hidden = true;
});
document.addEventListener('submit', event => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  const button = event.submitter || form.querySelector('button[type="submit"]');
  if (button?.disabled) return;
  const data = Object.fromEntries(new FormData(form, event.submitter ?? undefined));
  const submitters = [...form.querySelectorAll('button[type="submit"]:enabled')];
  submitters.forEach(control => { control.disabled = true; });
  const errorNode = form.querySelector('.form-error');
  if (errorNode) errorNode.hidden = true;
  void submitForm(form, data)
    .catch(error => showFormError(form, error.message))
    .finally(() => { submitters.forEach(control => { control.disabled = false; }); });
});
$('#dialog').addEventListener('cancel', () => { state.pending = null; });
window.addEventListener('popstate', () => {
  if (hasDialog()) $('#dialog').close();
  void render(true);
});
setInterval(() => {
  if (!state.user || document.hidden) return;
  const refresh = $('#chat-messages') ? refreshChat : refreshNotices;
  void refresh().catch(() => {});
}, 5000);

try {
  const [account] = await Promise.all([
    api('/me').catch(() => ({ user:null })),
    loadJobs().catch(() => { state.jobsUnavailable = true; }),
  ]);
  state.user = account.user;
  await refreshNotices().catch(() => {});
  await render();
} catch (error) {
  shell();
  $('#content').innerHTML = pageHead('Skill2Job жүктелмеді', escape(error.message));
}
