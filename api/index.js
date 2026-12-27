// Lambda entry points: `handler` saves changes (API Gateway has already checked the login), `site` serves the public pages.
import { createRouter } from './router.js';
import { createS3Store } from './s3-store.js';
import { createSite } from './site.js';
import { createStats } from './stats.js';

const stats = createStats(process.env.STATS_BUCKET);
const route = createRouter(createS3Store(process.env.CONTENT_BUCKET), stats);

const respond = ({ status, body }) => ({
  statusCode: status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  let body;
  if (event.body) {
    try {
      body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body);
    } catch {
      return respond({ status: 400, body: { error: 'Invalid request' } });
    }
  }
  return respond(await route({ method: event.requestContext.http.method, path: event.rawPath, body }));
};

export const site = createSite({
  siteBucket: process.env.SITE_BUCKET, contentBucket: process.env.CONTENT_BUCKET, csp: process.env.PAGE_CSP, stats,
});
