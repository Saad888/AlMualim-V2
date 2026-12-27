// Copies all notes, the prophet order and every PDF from the old site to the new storage.
// It only ever READS from the old site.
//
//   node scripts/migrate.mjs                      check everything, change nothing
//   node scripts/migrate.mjs --out .local-data    copy to a local folder (for development)
//   node scripts/migrate.mjs --bucket NAME        copy to S3 (add --replace to overwrite an earlier copy)
import { randomUUID, createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { fileNameFor } from '../api/router.js';
import { parseNote } from '../api/library.js';
import { LIBRARY_KEY } from '../api/s3-store.js';

const splitTags = (value) => [...new Set((value ?? '').split('|').map(t => t.trim().toLowerCase()).filter(Boolean))];

export const originalName = (url) => decodeURIComponent(new URL(url).pathname.split('/').pop());

export const convertNote = (old, file) => ({
  id: old._id,
  ...parseNote({
    title: old.title,
    description: old.description ?? '',
    surah: old.surah || 0,
    ruku: old.ruku || 0,
    topics: splitTags(old.topics),
    prophets: splitTags(old.prophets),
    isHistory: old.isHistory === true,
    file,
  }),
  historyOrder: old.isHistory === true ? Number(old.historyOrder) || 0 : 0,
});

// The old site's host sleeps when idle, so the first request can be slow or fail.
const get = async (url, attempts = 5) => {
  for (let attempt = 1; ; attempt++) {
    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return resp;
    } catch (err) {
      if (attempt === attempts) throw new Error(`Could not fetch ${url}: ${err.message}`);
      await new Promise(done => setTimeout(done, attempt * 3000));
    }
  }
};

export const readOldSite = async (source) => {
  const notes = await (await get(`${source}/api/notes`)).json();
  const order = await (await get(`${source}/api/order/prophet`)).json();
  if (!Array.isArray(notes) || notes.length === 0) throw new Error('The old site returned no notes');
  if (!Array.isArray(order)) throw new Error('The old site returned no prophet order');
  return { notes, order };
};

export const migrate = async ({ source, writer, log = console.log }) => {
  const old = await readOldSite(source);
  log(`Found ${old.notes.length} notes and ${old.order.length} ordered prophets`);
  if (new Set(old.notes.map(n => n._id)).size !== old.notes.length) throw new Error('Duplicate note IDs');

  const problems = [];
  const notes = [];
  let bytes = 0;
  let next = 0;

  const worker = async () => {
    while (next < old.notes.length) {
      const index = next++;
      const note = old.notes[index];
      try {
        const pdf = Buffer.from(await (await get(note.url, 3)).arrayBuffer());
        if (!pdf.subarray(0, 1024).includes('%PDF-')) throw new Error('the file is not a PDF');
        const key = `files/${randomUUID()}/${fileNameFor(originalName(note.url))}`;
        notes[index] = convertNote(note, `/${key}`);
        await writer?.putPdf(key, pdf);
        bytes += pdf.length;
      } catch (err) {
        problems.push(`note ${note._id}: ${err.message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));

  log(`Checked ${notes.filter(Boolean).length} PDFs, ${(bytes / 1024 / 1024).toFixed(1)} MB in total`);
  if (problems.length) throw new Error(`${problems.length} problem(s), nothing was published:\n  ${problems.join('\n  ')}`);

  const library = { version: 1, notes, prophetOrder: old.order.map(p => p.trim().toLowerCase()).filter(Boolean) };
  if (writer) {
    await writer.putBackup(JSON.stringify(old, null, 1));
    await writer.publish(JSON.stringify(library)); // last, so a failed run never leaves a half-copied site
  }
  return library;
};

const folderWriter = (dir) => {
  const save = async (key, data) => { const path = join(dir, key); await mkdir(dirname(path), { recursive: true }); await writeFile(path, data); };
  return { putPdf: save, putBackup: data => save('backups/old-site.json', data), publish: data => save(LIBRARY_KEY, data) };
};

export const bucketWriter = async (bucket, replace, client) => {
  const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
  client ??= new S3Client({});
  const put = (Key, Body, ContentType, extra) => client.send(new PutObjectCommand({ Bucket: bucket, Key, Body, ContentType, ...extra }));
  return {
    putPdf: (key, pdf) => put(key, pdf, 'application/pdf', {
      CacheControl: 'public, max-age=31536000, immutable',
      ContentMD5: createHash('md5').update(pdf).digest('base64'), // S3 rejects the upload if a byte is wrong
    }),
    putBackup: data => put(`backups/old-site-${new Date().toISOString().replace(/[:.]/g, '-')}.json`, data, 'application/json'),
    publish: data => put(LIBRARY_KEY, data, 'application/json; charset=utf-8', { CacheControl: 'no-cache', ...(!replace && { IfNoneMatch: '*' }) })
      .catch(err => {
        if (err.$metadata?.httpStatusCode === 412) throw new Error('The new site already has notes. Nothing was replaced.');
        throw err;
      }),
  };
};

if (process.argv[1] === import.meta.filename) {
  const { values } = parseArgs({ options: {
    source: { type: 'string', default: 'https://tfd11-almualim.onrender.com' },
    out: { type: 'string' }, bucket: { type: 'string' }, replace: { type: 'boolean', default: false },
  } });
  const writer = values.bucket ? await bucketWriter(values.bucket, values.replace) : values.out ? folderWriter(values.out) : undefined;
  try {
    const library = await migrate({ source: values.source.replace(/\/$/, ''), writer });
    console.log(writer ? `Done: ${library.notes.length} notes copied.` : `Check passed: all ${library.notes.length} notes can be copied. Nothing was changed.`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
