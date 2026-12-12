export const appStates = {
  new: 'Жаңа өтінім',
  shortlist: 'Іріктеу тізімінде',
  interview: 'Сұхбат',
  offer: 'Жұмыс ұсынысы',
  hired: 'Жұмысқа қабылданды',
  paid: 'Алғашқы төлем расталды',
  declined: 'Өтінім қабылданбады',
  withdrawn: 'Өтінім кері қайтарылды',
};
export const nextStates = {
  new: ['shortlist','interview','declined'],
  shortlist: ['interview','offer','declined'],
  interview: ['offer','declined'],
  offer: ['hired','declined'],
  hired: ['paid'],
  paid: [],
  declined: [],
  withdrawn: [],
};
export const withdrawable = ['new','shortlist','interview','offer'];
