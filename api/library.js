// Everything the site publishes lives in one JSON document ("the library"):
//   { version: 1, notes: [...], prophetOrder: [...] }
// This file holds the rules for changing it. It knows nothing about AWS.
import { randomBytes } from 'node:crypto';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const FILE_PATTERN = /^\/files\/[a-z0-9-]+\/[a-z0-9_-]+\.pdf$/;

const text = (value, field, max) => {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new ApiError(400, `${field} must be text`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new ApiError(400, `${field} is too long (max ${max} characters)`);
  return trimmed;
};

const wholeNumber = (value, field, max) => {
  const number = Number(value ?? 0);
  if (!Number.isInteger(number) || number < 0 || number > max)
    throw new ApiError(400, `${field} must be a whole number from 0 to ${max}`);
  return number;
};

const tags = (value, field) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 100) throw new ApiError(400, `${field} must be a list`);
  return [...new Set(value.map(v => text(v, field, 100).toLowerCase()).filter(Boolean))];
};

export const parseNote = (input) => {
  if (!input || typeof input !== 'object') throw new ApiError(400, 'Missing note details');
  const title = text(input.title, 'Title', 300).toLowerCase();
  if (!title) throw new ApiError(400, "Title can't be blank");
  if (typeof input.file !== 'string' || !FILE_PATTERN.test(input.file))
    throw new ApiError(400, 'A PDF is required');
  return {
    title,
    description: text(input.description, 'Description', 5000),
    surah: wholeNumber(input.surah, 'Surah', 114),
    ruku: wholeNumber(input.ruku, 'Ruku', 100),
    topics: tags(input.topics, 'Topics'),
    prophets: tags(input.prophets, 'Prophets'),
    isHistory: input.isHistory === true,
    file: input.file,
  };
};

const find = (library, id) => {
  const index = library.notes.findIndex(n => n.id === id);
  if (index === -1) throw new ApiError(404, 'Note not found');
  return index;
};

const nextHistoryOrder = (library) =>
  Math.max(-1, ...library.notes.filter(n => n.isHistory).map(n => n.historyOrder)) + 1;

export const addNote = (library, input) => {
  const note = parseNote(input);
  const saved = {
    id: randomBytes(12).toString('hex'),
    ...note,
    historyOrder: note.isHistory ? nextHistoryOrder(library) : 0,
  };
  return { library: { ...library, notes: [...library.notes, saved] }, result: saved };
};

export const updateNote = (library, id, input) => {
  const index = find(library, id);
  const existing = library.notes[index];
  const note = parseNote(input);
  let historyOrder = 0;
  if (note.isHistory) historyOrder = existing.isHistory ? existing.historyOrder : nextHistoryOrder(library);
  const saved = { id, ...note, historyOrder };
  return { library: { ...library, notes: library.notes.with(index, saved) }, result: saved };
};

export const deleteNote = (library, id) => {
  const index = find(library, id);
  return { library: { ...library, notes: library.notes.toSpliced(index, 1) }, result: { id } };
};

export const reorderHistory = (library, ids) => {
  if (!Array.isArray(ids)) throw new ApiError(400, 'Order must be a list');
  const current = library.notes.filter(n => n.isHistory).map(n => n.id);
  if (ids.length !== current.length || new Set(ids).size !== ids.length || current.some(id => !ids.includes(id)))
    throw new ApiError(409, 'The history notes have changed. Reload the page and try again.');
  const notes = library.notes.map(n => n.isHistory ? { ...n, historyOrder: ids.indexOf(n.id) } : n);
  return { library: { ...library, notes }, result: { ok: true } };
};

export const reorderProphets = (library, order) =>
  ({ library: { ...library, prophetOrder: tags(order, 'Prophets') }, result: { ok: true } });
