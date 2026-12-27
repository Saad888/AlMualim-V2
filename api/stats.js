// Visit counts: one small file per day, {"views": 12, "visitors": 5, "pages": {"/": 4, "/notes/<id>": 8}}.
// Only totals are kept. No cookies, IP addresses, or anything else that identifies a visitor.
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export const STATS_DAYS = 90;
const MAX_ATTEMPTS = 6;
const SECTIONS = ['/', '/surah', '/prophets', '/topics', '/history', '/search', '/about'];
const BOTS = /bot|crawl|spider|slurp|preview|headless|monitor|lighthouse/i;

export const dayOf = (date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', dateStyle: 'short' }).format(date);

export const recentDays = (count, now = new Date()) => {
  const today = Date.parse(`${dayOf(now)}T12:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(today - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10));
};

// Only real pages are counted, so made-up addresses can't fill the files with junk.
export const countedPage = (path, library) => {
  if (typeof path !== 'string') return null;
  if (SECTIONS.includes(path)) return path;
  const [, section, value] = path.match(/^\/(notes|surah|prophets|topics)\/([^/]+)$/) ?? [];
  if (!section) return null;
  let name;
  try { name = decodeURIComponent(value); } catch { return null; }
  const exists = {
    notes: () => library.notes.some(n => n.id === name),
    surah: () => library.notes.some(n => String(n.surah) === name),
    prophets: () => library.notes.some(n => n.prophets.includes(name)),
    topics: () => library.notes.some(n => n.topics.includes(name)),
  }[section]();
  return exists ? `/${section}/${name}` : null;
};

export const addVisit = (day, page, firstToday) => ({
  views: day.views + 1,
  visitors: day.visitors + (firstToday ? 1 : 0),
  pages: { ...day.pages, [page]: (Object.hasOwn(day.pages, page) ? day.pages[page] : 0) + 1 },
});

export const isBot = (userAgent) => !userAgent || BOTS.test(userAgent);

const keyFor = (day) => `days/${day}.json`;

export const createStats = (bucket, client = new S3Client({})) => {
  const read = async (day) => {
    try {
      const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: keyFor(day) }));
      return { data: JSON.parse(await object.Body.transformToString()), etag: object.ETag };
    } catch (err) {
      // No file yet for that day. (Without s3:ListBucket, S3 answers 403 instead of 404.)
      if ([403, 404].includes(err.$metadata?.httpStatusCode)) return { data: { views: 0, visitors: 0, pages: {} } };
      throw err;
    }
  };

  return {
    async record(page, firstToday, now = new Date()) {
      const day = dayOf(now);
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const { data, etag } = await read(day);
        try {
          await client.send(new PutObjectCommand({
            Bucket: bucket, Key: keyFor(day), Body: JSON.stringify(addVisit(data, page, firstToday)), ContentType: 'application/json',
            ...(etag ? { IfMatch: etag } : { IfNoneMatch: '*' }),
          }));
          return true;
        } catch (err) { // someone else was counted at the same moment: read again and retry
          if (![409, 412].includes(err.$metadata?.httpStatusCode)) throw err;
          await new Promise(done => setTimeout(done, Math.random() * 60 * (attempt + 1)));
        }
      }
      return false;
    },
    async recent(now = new Date()) {
      return Promise.all(recentDays(STATS_DAYS, now).map(async day => ({ day, ...(await read(day)).data })));
    },
  };
};
