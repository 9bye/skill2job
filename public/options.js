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
export const optionLabel = value => Object.hasOwn(labels, value) ? labels[value] : value;
