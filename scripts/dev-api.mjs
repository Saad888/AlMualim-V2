// Local stand-in for AWS: the real API code on top of a folder (.local-data) instead of S3.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createRouter } from '../api/router.js';
import { addVisit, countedPage, dayOf, recentDays, STATS_DAYS } from '../api/stats.js';

const readBody = async (req) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
};

export const devApi = (dir = process.env.LOCAL_DATA ?? '.local-data') => {
  const root = resolve(dir);
  const libraryPath = join(root, 'data/library.json');
  const save = (path, data) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, data); };
  const etagOf = (raw) => createHash('md5').update(raw).digest('hex');

  const store = {
    async read() {
      const raw = readFileSync(libraryPath);
      return { library: JSON.parse(raw), etag: etagOf(raw) };
    },
    async write(library, etag) {
      if (etagOf(readFileSync(libraryPath)) !== etag) return false;
      save(libraryPath, JSON.stringify(library));
      return true;
    },
    async createUpload(key) { return { url: '/dev-upload', fields: { key } }; },
    async fileExists(key) { return existsSync(join(root, key)); },
  };
  const visits = {};
  const emptyDay = { views: 0, visitors: 0, pages: {} };
  const stats = { async recent() { return recentDays(STATS_DAYS).map(day => ({ day, ...(visits[day] ?? emptyDay) })); } };
  const route = createRouter(store, stats);

  const middleware = async (req, res, next) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const send = (status, type, data) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }); res.end(data); };

    if (pathname.startsWith('/api/')) {
      if (req.headers.authorization !== 'Bearer dev') return send(401, 'application/json', '{"message":"Unauthorized"}');
      const raw = await readBody(req);
      const { status, body } = await route({ method: req.method, path: pathname, body: raw.length ? JSON.parse(raw) : undefined });
      return send(status, 'application/json', JSON.stringify(body));
    }
    if (pathname === '/visit' && req.method === 'POST') {
      const { path, first } = JSON.parse(await readBody(req));
      const page = countedPage(path, (await store.read()).library);
      const today = dayOf(new Date());
      if (page) visits[today] = addVisit(visits[today] ?? emptyDay, page, first);
      res.writeHead(204);
      return res.end();
    }
    if (pathname === '/dev-upload' && req.method === 'POST') {
      const form = await new Response(await readBody(req), { headers: { 'content-type': req.headers['content-type'] } }).formData();
      const target = resolve(root, form.get('key'));
      if (!target.startsWith(join(root, 'files'))) return send(400, 'text/plain', 'bad key');
      save(target, Buffer.from(await form.get('file').arrayBuffer()));
      res.writeHead(204);
      return res.end();
    }
    if (pathname.startsWith('/data/') || pathname.startsWith('/files/')) {
      const target = resolve(root, `.${decodeURIComponent(pathname)}`);
      if (!target.startsWith(root) || !existsSync(target)) return send(404, 'text/plain', 'not found');
      return send(200, target.endsWith('.pdf') ? 'application/pdf' : 'application/json', readFileSync(target));
    }
    next();
  };

  return { name: 'dev-api', configureServer(server) { server.middlewares.use(middleware); } };
};
