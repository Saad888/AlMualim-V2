import { randomUUID } from 'node:crypto';
import { ApiError, addNote, updateNote, deleteNote, reorderHistory, reorderProphets } from './library.js';

const MAX_ATTEMPTS = 4;

export const fileNameFor = (original) => {
  const base = String(original ?? '').replace(/\.pdf$/i, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
  return `${base || 'notes'}.pdf`;
};

// `store` is S3 in production and a local folder in development:
//   read() -> { library, etag }      write(library, etag) -> false if someone else saved first
//   createUpload(key)                fileExists(key)
export const createRouter = (store, stats) => {
  const change = async (mutate) => {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const { library, etag } = await store.read();
      const { library: next, result } = mutate(library);
      if (await store.write(next, etag)) return result;
    }
    throw new ApiError(409, 'Someone else is saving right now. Please try again.');
  };

  const requireUploadedFile = async (input) => {
    if (typeof input?.file === 'string' && !(await store.fileExists(input.file.slice(1))))
      throw new ApiError(400, 'The PDF did not finish uploading. Please try again.');
  };

  return async ({ method, path, body }) => {
    try {
      const note = path.match(/^\/api\/notes\/([a-f0-9]{24})$/)?.[1];
      const route = `${method} ${note ? '/api/notes/:id' : path}`;

      switch (route) {
        case 'GET /api/library':
          return { status: 200, body: (await store.read()).library };
        case 'GET /api/stats':
          return { status: 200, body: { days: await stats.recent() } };
        case 'POST /api/uploads': {
          const key = `files/${randomUUID()}/${fileNameFor(body?.name)}`;
          return { status: 201, body: { file: `/${key}`, ...(await store.createUpload(key)) } };
        }
        case 'POST /api/notes':
          await requireUploadedFile(body);
          return { status: 201, body: await change(lib => addNote(lib, body)) };
        case 'PUT /api/notes/:id':
          await requireUploadedFile(body);
          return { status: 200, body: await change(lib => updateNote(lib, note, body)) };
        case 'DELETE /api/notes/:id':
          return { status: 200, body: await change(lib => deleteNote(lib, note)) };
        case 'PUT /api/order/history':
          return { status: 200, body: await change(lib => reorderHistory(lib, body?.order)) };
        case 'PUT /api/order/prophets':
          return { status: 200, body: await change(lib => reorderProphets(lib, body?.order)) };
        default:
          throw new ApiError(404, 'Not found');
      }
    } catch (err) {
      if (err instanceof ApiError) return { status: err.status, body: { error: err.message } };
      console.error(err);
      return { status: 500, body: { error: 'Something went wrong. Nothing was saved.' } };
    }
  };
};
