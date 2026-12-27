import surahs from './surahs.json';

export { surahs };
export const findSurah = (id) => surahs.find(s => s.id === Number(id));

let cached;

// The public site reads one JSON file and does all browsing and searching in the browser.
export const loadLibrary = () => {
  cached ??= fetch('/data/library.json').then(resp => {
    if (!resp.ok) throw new Error(`Library request failed (${resp.status})`);
    return resp.json();
  }).catch(err => { cached = undefined; throw err; });
  return cached;
};

export const clearLibrary = () => { cached = undefined; };

export const allTopics = (notes) => [...new Set(notes.flatMap(n => n.topics))].sort((a, b) => a.localeCompare(b));

// Prophets in the saved order first, then any that haven't been ordered yet.
export const orderedProphets = ({ notes, prophetOrder }) => {
  const used = new Set(notes.flatMap(n => n.prophets));
  return [...new Set([...prophetOrder.filter(p => used.has(p)), ...used])];
};

export const historyNotes = (notes) => notes.filter(n => n.isHistory).sort((a, b) => a.historyOrder - b.historyOrder);

const simplify = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’\-]/g, '').trim();

export const searchNotes = (notes, query) => {
  const wanted = simplify(query);
  if (!wanted) return [];
  return notes.filter(n => {
    const surah = findSurah(n.surah);
    return [
      n.title, n.description, ...n.topics, ...n.prophets,
      n.isHistory ? 'history' : '',
      surah ? `${surah.name} ${surah.englishName}` : '',
    ].some(field => simplify(field).includes(wanted));
  });
};
