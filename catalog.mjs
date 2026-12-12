export const sampleJobs = [
  {
    id: 'design-01', company: 'Forma Studio', initials: 'F', bin: '999900000001',
    title: 'Өнім дизайнері', city: 'Алматы', format: 'Гибрид', category: 'Дизайн',
    minimum: 650000, maximum: 900000, skills: 'Figma, UX зерттеу, Дизайн жүйелері',
    color: 'lavender', audit: 'verified',
    description: 'Бизнес пен күнделікті өмірге арналған цифрлық өнімдерді жобалаңыз. Өнім тобымен бірге пайдаланушылармен сұхбат жүргізіп, интерфейс үлгілерін дайындайсыз және оларды әзірлеушілерге тапсырасыз.',
  },
  {
    id: 'dev-02', company: 'Steppe Technologies', initials: 'S', bin: '999900000002',
    title: 'Фронтенд әзірлеуші', city: 'Астана', format: 'Удалённо', category: 'Разработка',
    minimum: 800000, maximum: 1200000, skills: 'React, TypeScript, Next.js',
    color: 'blue', audit: 'platinum',
    description: 'React пен TypeScript негізіндегі веб-платформаны дамытыңыз. Интерфейстер құрастырып, олардың жылдамдығын арттырасыз және ортақ компоненттер кітапханасын жүргізесіз.',
  },
  {
    id: 'data-03', company: 'Terek Finance', initials: 'T', bin: '999900000003',
    title: 'Деректер талдаушысы', city: 'Алматы', format: 'Офис', category: 'Аналитика',
    minimum: 600000, maximum: 850000, skills: 'SQL, Python, Power BI',
    color: 'mint', audit: 'verified',
    description: 'Өнім және қаржы бөлімдеріне дерекке сүйеніп шешім қабылдауға көмектесіңіз. Талдауға қажетті деректер жиынтығын дайындап, сынақ нәтижелерін зерттейсіз және есептер жасайсыз.',
  },
  {
    id: 'market-04', company: 'Oima Lab', initials: 'O', bin: '999900000004',
    title: 'Өсім маркетингі бойынша менеджер', city: 'Алматы', format: 'Гибрид', category: 'Маркетинг',
    minimum: 500000, maximum: 750000, skills: 'Деректерді талдау, CRM, A/B тестілеу',
    color: 'peach', audit: 'sandbox',
    description: 'Жаңа клиент тарту тәсілдерін сынап, нәтижесін өлшеңіз. Тиімді арналарды дамытып, жарнама материалдарын әзірлейтін топпен жұмысты үйлестіресіз.',
  },
  {
    id: 'pm-05', company: 'Arqa Digital', initials: 'A', bin: '999900000005',
    title: 'Өнім менеджері', city: 'Астана', format: 'Гибрид', category: 'Управление',
    minimum: 850000, maximum: 1300000, skills: 'Өнімді жоспарлау, Пайдаланушыны зерттеу, Деректерді талдау',
    color: 'lavender', audit: 'verified',
    description: 'Өнімнің даму жоспарын жасаңыз, пайдаланушылардың қажеттілігін зерттеңіз және командаға нәтижесі өлшенетін өзгерістерді іске қосуға көмектесіңіз.',
  },
  {
    id: 'dev-06', company: 'Orta Code', initials: 'O', bin: '999900000006',
    title: 'Бэкенд әзірлеуші', city: 'Шымкент', format: 'Удалённо', category: 'Разработка',
    minimum: 700000, maximum: 1000000, skills: 'Python, FastAPI, PostgreSQL',
    color: 'blue', audit: 'sandbox',
    description: 'Автоматтандыру сервисіне API әзірлеп, оны басқа жүйелермен біріктіріңіз. Команда түсінікті архитектураны, тексеруге ыңғайлы кодты және техникалық шешімдерді бірге талқылауды бағалайды.',
  },
];

export function sampleJobRows(now = Date.now()) {
  return sampleJobs.map((job, index) => {
    const created = now - index * 3600000;
    return {
      ...job, owner_id:null, state:'published', openings:1, created, checked:created,
      deposit:job.audit === 'sandbox' ? Math.round(job.maximum * .2) : 0,
    };
  });
}
