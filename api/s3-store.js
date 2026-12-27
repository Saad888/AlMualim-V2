import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';

export const LIBRARY_KEY = 'data/library.json';
const MAX_PDF_BYTES = 100 * 1024 * 1024;

export const createS3Store = (bucket, client = new S3Client({})) => ({
  // A missing library is an error on purpose: treating it as empty could wipe the site on the next save.
  async read() {
    const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: LIBRARY_KEY }));
    return { library: JSON.parse(await object.Body.transformToString()), etag: object.ETag };
  },

  async write(library, etag) {
    try {
      await client.send(new PutObjectCommand({
        Bucket: bucket,
        Key: LIBRARY_KEY,
        Body: JSON.stringify(library),
        ContentType: 'application/json; charset=utf-8',
        CacheControl: 'no-cache',
        IfMatch: etag,
      }));
      return true;
    } catch (err) {
      if ([409, 412].includes(err.$metadata?.httpStatusCode)) return false;
      throw err;
    }
  },

  createUpload(key) {
    const fields = { 'Content-Type': 'application/pdf', 'Cache-Control': 'public, max-age=31536000, immutable' };
    return createPresignedPost(client, {
      Bucket: bucket,
      Key: key,
      Fields: fields,
      Conditions: [
        ['content-length-range', 1, MAX_PDF_BYTES],
        ['eq', '$Content-Type', fields['Content-Type']],
        ['eq', '$Cache-Control', fields['Cache-Control']],
      ],
      Expires: 600,
    });
  },

  async fileExists(key) {
    try {
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch (err) {
      // Without s3:ListBucket, S3 answers 403 for a missing object.
      if ([403, 404].includes(err.$metadata?.httpStatusCode)) return false;
      throw err;
    }
  },
});
