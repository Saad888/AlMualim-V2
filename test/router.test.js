import { beforeEach, describe, expect, it } from 'vitest';
import { createRouter, fileNameFor } from '../api/router.js';

const file = '/files/0b1c-22/tafseer.pdf';
const input = { title: ' Tafseer Notes ', description: 'Intro', surah: 2, ruku: 1, topics: ['Faith', 'faith '], prophets: [], isHistory: false, file };
let saved, conflicts, route;

beforeEach(() => {
  saved = { version: 1, notes: [], prophetOrder: [] };
  conflicts = 0;
  route = createRouter({
    read: async () => ({ library: structuredClone(saved), etag: 'x' }),
    write: async (library) => { if (conflicts-- > 0) return false; saved = library; return true; },
    fileExists: async (key) => key === file.slice(1),
    createUpload: async (key) => ({ url: 'https://upload', fields: { key } }),
  });
});
const send = (method, path, body) => route({ method, path: `/api${path}`, body });
const add = async (extra) => (await send('POST', '/notes', { ...input, ...extra })).body;

describe('admin API', () => {
  it('adds, edits and deletes notes', async () => {
    const note = await add();
    expect(note).toMatchObject({ title: 'tafseer notes', topics: ['faith'], surah: 2, historyOrder: 0 });
    expect((await send('PUT', `/notes/${note.id}`, { ...input, title: 'New' })).status).toBe(200);
    expect(saved.notes).toHaveLength(1);
    expect(saved.notes[0]).toMatchObject({ id: note.id, title: 'new' });
    expect((await send('DELETE', `/notes/${note.id}`)).status).toBe(200);
    expect(saved.notes).toEqual([]);
  });

  it('keeps the history position when a note is edited', async () => {
    const [a, b] = [await add({ isHistory: true }), await add({ isHistory: true })];
    expect([a.historyOrder, b.historyOrder]).toEqual([0, 1]);
    expect((await send('PUT', '/order/history', { order: [b.id, a.id] })).status).toBe(200);
    const edited = await send('PUT', `/notes/${a.id}`, { ...input, isHistory: true, title: 'edited' });
    expect(edited.body.historyOrder).toBe(1);
  });

  it('refuses an out-of-date history order', async () => {
    const a = await add({ isHistory: true });
    await add({ isHistory: true });
    expect((await send('PUT', '/order/history', { order: [a.id] })).status).toBe(409);
  });

  it.each([
    [{ title: ' ' }], [{ surah: 115 }], [{ ruku: 1.5 }], [{ topics: 'x' }], [{ file: undefined }],
    [{ file: 'https://evil.example/x.pdf' }], [{ file: '/files/../data/library.json' }], [{ file: '/files/aa-11/missing.pdf' }],
  ])('rejects bad input %o', async (extra) => {
    expect((await send('POST', '/notes', { ...input, ...extra })).status).toBe(400);
    expect(saved.notes).toEqual([]);
  });

  it('retries when someone else saves first, then gives up without losing data', async () => {
    conflicts = 2;
    expect((await send('POST', '/notes', input)).status).toBe(201);
    conflicts = 99;
    expect((await send('POST', '/notes', input)).status).toBe(409);
    expect(saved.notes).toHaveLength(1);
  });

  it('reports storage failures instead of hiding them', async () => {
    route = createRouter({ read: async () => { throw new Error('down'); } });
    expect((await send('GET', '/library')).status).toBe(500);
  });

  it('gives uploads safe, unique names', async () => {
    expect(fileNameFor('../../Sūrah Al-Baqarah (1).PDF')).toBe('surah-al-baqarah-1.pdf');
    expect(fileNameFor('سورة.pdf')).toBe('notes.pdf');
    const [a, b] = [await send('POST', '/uploads', { name: 'x.pdf' }), await send('POST', '/uploads', { name: 'x.pdf' })];
    expect(a.body.file).not.toBe(b.body.file);
  });

  it('answers 404 for anything else', async () => {
    expect((await send('GET', '/nope')).status).toBe(404);
    expect((await send('DELETE', '/notes/ffffffffffffffffffffffff')).status).toBe(404);
  });
});
