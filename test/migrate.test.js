import { createServer } from 'node:http';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { migrate } from '../scripts/migrate.mjs';

let server, source, notes, written;
beforeEach(async () => {
  written = { pdfs: [], published: null, backup: null };
  server = createServer((req, res) => {
    if (req.url === '/api/notes') return res.end(JSON.stringify(notes));
    if (req.url === '/api/order/prophet') return res.end('["Adam","musa"]');
    res.end(req.url.includes('bad') ? '<html>gone</html>' : '%PDF-1.4 test');
  });
  await new Promise(done => server.listen(0, done));
  source = `http://localhost:${server.address().port}`;
  notes = [{
    _id: '620abc620abc620abc620abc', title: 'the opening', description: '', surah: 1, ruku: null, topics: 'faith|prayer|',
    prophets: '', isHistory: true, prophetsOrder: {}, historyOrder: 3, url: `${source}/notes/Al%20Fatiha.pdf`,
  }];
});
afterEach(() => server.close());
const writer = {
  putPdf: async (key) => { written.pdfs.push(key); },
  putBackup: async (data) => { written.backup = data; },
  publish: async (data) => { written.published = JSON.parse(data); },
};
const run = () => migrate({ source, writer, log: () => {} });

it('converts notes and keeps their IDs, so old links still work', async () => {
  await run();
  const [note] = written.published.notes;
  expect(note).toMatchObject({ id: notes[0]._id, surah: 1, ruku: 0, topics: ['faith', 'prayer'], prophets: [], isHistory: true, historyOrder: 3 });
  expect(note.file).toMatch(/^\/files\/[\w-]+\/al-fatiha\.pdf$/);
  expect(written.pdfs).toEqual([note.file.slice(1)]);
  expect(written.published.prophetOrder).toEqual(['adam', 'musa']);
  expect(JSON.parse(written.backup).notes).toEqual(notes);
});

it('publishes nothing if any PDF is broken', async () => {
  notes.push({ ...notes[0], _id: '620abc620abc620abc620abd', url: `${source}/notes/bad.pdf` });
  await expect(run()).rejects.toThrow(/620abd: the file is not a PDF/);
  expect(written.published).toBeNull();
});
