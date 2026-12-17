// The option values are stored in existing SQLite rows. Display them using Kazakh labels.
const labels = {
  Алматы: 'Алматы',
  Астана: 'Астана',
  Шымкент: 'Шымкент',
  Караганда: 'Қарағанды',
  Удалённо: 'Қашықтан',
  Гибрид: 'Аралас',
  Офис: 'Кеңседе',
  Разработка: 'Бағдарламалау',
  Дизайн: 'Дизайн',
  Аналитика: 'Деректерді талдау',
  Маркетинг: 'Маркетинг',
  Управление: 'Басқару',
};

export const remote = 'Удалённо';
export const cities = ['Алматы', 'Астана', 'Шымкент', 'Караганда', remote];
export const formats = ['Гибрид', remote, 'Офис'];
export const categories = ['Разработка', 'Дизайн', 'Аналитика', 'Маркетинг', 'Управление'];
export const experienceLabels = Object.freeze({
  none:'Тәжірибе қажет емес',
  '6-months-plus':'6 айдан бастап',
  '1-plus':'1 жылдан бастап',
  '1-3':'1–3 жыл',
  '2-plus':'2 жылдан бастап',
  '3-6':'3–6 жыл',
  '6-plus':'6 жылдан бастап',
});
export const optionLabel = value => Object.hasOwn(labels, value) ? labels[value] :
  Object.hasOwn(experienceLabels, value) ? experienceLabels[value] : value;
