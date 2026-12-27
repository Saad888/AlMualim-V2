// Serves pages, the notes list and PDF links when CloudFront is off. No login: everything here is public.
// (Scripts, styles and images skip this and come straight from the site bucket through API Gateway.)
import { gzipSync } from 'node:zlib';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { FILE_PATTERN } from './library.js';
import { LIBRARY_KEY } from './s3-store.js';

const PDF_LINK_SECONDS = 3600;

export const createSite = ({ siteBucket, contentBucket, csp, client = new S3Client({}) }) => {
  const security = {
    'strict-transport-security': 'max-age=31536000',
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'content-security-policy': csp,
  };
  const reply = (statusCode, headers = {}, body = '') => ({ statusCode, headers: { ...security, ...headers }, body });

  const sendObject = async (event, Bucket, Key, type) => {
    const object = await client.send(new GetObjectCommand({ Bucket, Key }));
    const headers = { 'cache-control': 'no-cache', etag: object.ETag, 'content-type': type };
    if (event.headers?.['if-none-match'] === object.ETag) {
      object.Body.destroy?.();
      return reply(304, headers);
    }
    const bytes = Buffer.from(await object.Body.transformToByteArray());
    if (!/\bgzip\b/.test(event.headers?.['accept-encoding'] ?? '')) return reply(200, headers, bytes.toString());
    return {
      ...reply(200, { ...headers, 'content-encoding': 'gzip', vary: 'accept-encoding' }, gzipSync(bytes).toString('base64')),
      isBase64Encoded: true,
    };
  };

  return async (event) => {
    const path = event.rawPath;
    const { domainName, http: { method } } = event.requestContext;
    if (!['GET', 'HEAD'].includes(method)) return reply(405);
    if (domainName === 'www.almualim.ca')
      return reply(301, { location: `https://almualim.ca${path}${event.rawQueryString ? `?${event.rawQueryString}` : ''}` });

    try {
      if (path === `/${LIBRARY_KEY}`) return await sendObject(event, contentBucket, LIBRARY_KEY, 'application/json; charset=utf-8');
      if (path.startsWith('/files/')) {
        if (!FILE_PATTERN.test(path)) return reply(404);
        const location = await getSignedUrl(client, new GetObjectCommand({ Bucket: contentBucket, Key: path.slice(1) }), { expiresIn: PDF_LINK_SECONDS });
        return reply(302, { location, 'cache-control': 'private, max-age=600' });
      }
      if (path.startsWith('/data/') || path === '/favicon.ico') return reply(404);
      return await sendObject(event, siteBucket, 'index.html', 'text/html; charset=utf-8'); // the app handles page addresses
    } catch (err) {
      if ([403, 404].includes(err.$metadata?.httpStatusCode)) return reply(404, {}, 'Not found');
      console.error(err);
      return reply(500, {}, 'Something went wrong. Please try again.');
    }
  };
};
