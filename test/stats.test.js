import { expect, it } from 'vitest';
import { addVisit, countedPage, createStats, dayOf, isBot, recentDays } from '../api/stats.js';
import { createSite } from '../api/site.js';

const library = { notes: [{ id: 'a1', surah: 2, topics: ['prayer & fasting'], prophets: ['musa'] }] };
const failure = (httpStatusCode) => Object.assign(new Error('s3'), { $metadata: { httpStatusCode } });
const fakeS3 = () => {
  const files = {};
  let version = 0;
  return { files, send: async ({ input }) => {
    const file = files[input.Key];
    if (!input.Body) { if (!file) throw failure(403); return { ETag: file.etag, Body: { transformToString: async () => file.body } }; }
    if (input.IfNoneMatch ? file : file?.etag !== input.IfMatch) throw failure(412);
    files[input.Key] = { body: input.Body, etag: `v${++version}` };
  } };
};

it('counts only pages that exist', () => {
  expect(countedPage('/', library)).toBe('/');
  expect(countedPage('/notes/a1', library)).toBe('/notes/a1');
  expect(countedPage('/topics/prayer%20%26%20fasting', library)).toBe('/topics/prayer & fasting');
  for (const path of ['/notes/zz', '/surah/9', '/admin', '/x', '/topics/%', '/constructor', null, {}]) expect(countedPage(path, library)).toBeNull();
});

it('adds up views, visitors and pages', () => {
  const day = addVisit(addVisit({ views: 0, visitors: 0, pages: {} }, '/', true), '/', false);
  expect(day).toEqual({ views: 2, visitors: 1, pages: { '/': 2 } });
});

it('loses nothing when visits arrive together', async () => {
  const s3 = fakeS3();
  const stats = createStats('b', s3);
  const now = new Date('2026-12-28T03:00:00Z'); // still the 27th in Toronto
  expect(await Promise.all([1, 2, 3, 4].map(() => stats.record('/', true, now)))).toEqual([true, true, true, true]);
  expect(JSON.parse(s3.files['days/2026-12-27.json'].body).views).toBe(4);
  const recent = await stats.recent(now);
  expect(recent).toHaveLength(90);
  expect(recent.at(-1)).toMatchObject({ day: '2026-12-27', views: 4 });
});

it('uses Toronto days without gaps, even when the clocks change', () => {
  expect(dayOf(new Date('2026-07-01T03:00:00Z'))).toBe('2026-06-30');
  expect(recentDays(3, new Date('2026-03-09T12:00:00Z'))).toEqual(['2026-03-07', '2026-03-08', '2026-03-09']);
});

it('ignores bots and junk, and reports a failed save', async () => {
  const counted = [];
  const client = { send: async () => ({ Body: { transformToString: async () => JSON.stringify(library) } }) };
  const site = createSite({ client, stats: { record: async (...args) => { counted.push(args); if (args[0] === '/surah') throw new Error('down'); return true; } } });
  const visit = (body, agent = 'Mozilla/5.0 Firefox') => site({ rawPath: '/visit', body, headers: { 'user-agent': agent }, requestContext: { domainName: 'x', http: { method: 'POST' } } });
  for (const body of ['{"path":"/","first":true}', '{bad', 'null', '{"path":"/nope"}', undefined]) expect((await visit(body)).statusCode).toBe(204);
  expect((await visit('{"path":"/"}', 'Googlebot/2.1')).statusCode).toBe(204);
  expect(counted).toEqual([['/', true]]);
  expect((await visit('{"path":"/surah"}')).statusCode).toBe(500);
  expect(isBot(undefined)).toBe(true);
});
