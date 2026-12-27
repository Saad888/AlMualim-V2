// Lambda entry point. API Gateway has already checked the login token before this runs.
import { createRouter } from './router.js';
import { createS3Store } from './s3-store.js';

const route = createRouter(createS3Store(process.env.CONTENT_BUCKET));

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
