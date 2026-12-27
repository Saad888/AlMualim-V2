import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { S3Client } from '@aws-sdk/client-s3';
import { createSite } from '../api/site.js';

const client = new S3Client({ region: 'us-east-1', credentials: { accessKeyId: 'a', secretAccessKey: 'b' } });
const asked = [];
client.send = async ({ input }) => {
  asked.push(`${input.Bucket}/${input.Key}`);
  return { ETag: '"e1"', Body: { transformToByteArray: async () => Buffer.from(`body of ${input.Key}`) } };
};
const site = createSite({ siteBucket: 'site', contentBucket: 'content', csp: "default-src 'self'", client });
const get = (rawPath, { headers = {}, domainName = 'almualim.ca', method = 'GET', rawQueryString = '' } = {}) =>
  site({ rawPath, rawQueryString, headers, requestContext: { domainName, http: { method } } });

it('serves the app for page addresses, with the security headers', async () => {
  const page = await get('/notes/620abc620abc620abc620abc');
  expect(page).toMatchObject({ statusCode: 200, body: 'body of index.html' });
  expect(page.headers['content-security-policy']).toBe("default-src 'self'");
});

it('serves the notes list compressed, and skips it when unchanged', async () => {
  const list = await get('/data/library.json', { headers: { 'accept-encoding': 'gzip, br' } });
  expect(gunzipSync(Buffer.from(list.body, 'base64')).toString()).toBe('body of data/library.json');
  expect((await get('/data/library.json', { headers: { 'if-none-match': '"e1"' } })).statusCode).toBe(304);
});

it('sends PDFs through a temporary link', async () => {
  const pdf = await get('/files/ab-12/notes.pdf');
  expect(pdf.statusCode).toBe(302);
  expect(pdf.headers.location).toMatch(/^https:\/\/content\.s3\.us-east-1\.amazonaws\.com\/files\/ab-12\/notes\.pdf\?.*X-Amz-Expires=3600/);
});

it('never exposes anything else', async () => {
  asked.length = 0;
  for (const path of ['/files/../backups/x.json', '/files/ab/../../data/library.json', '/data/other.json'])
    expect((await get(path)).statusCode).toBe(404);
  expect((await get('/', { method: 'POST' })).statusCode).toBe(405);
  await get('/backups/old-site.json');
  expect(asked).toEqual(['site/index.html']);
});

it('sends www to the main address', async () => {
  const moved = await get('/search', { domainName: 'www.almualim.ca', rawQueryString: 'q=musa' });
  expect(moved.headers.location).toBe('https://almualim.ca/search?q=musa');
});
