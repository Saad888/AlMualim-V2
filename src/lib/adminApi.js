import { getToken } from './auth';
import { clearLibrary } from './library';

const call = async (method, path, body) => {
  const token = getToken();
  if (!token) throw new Error('Your login has expired. Open the login page in a new tab, log in, then copy your changes across.');
  const resp = await fetch(`/api${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const data = await resp.json().catch(() => ({}));
  if (resp.status === 401) throw new Error('Your login has expired. Please log in again.');
  if (!resp.ok) throw new Error(data.error ?? `Request failed (${resp.status})`);
  if (method !== 'GET') clearLibrary();
  return data;
};

export const getLibrary = () => call('GET', '/library');
export const getStats = () => call('GET', '/stats');
export const createNote = (note) => call('POST', '/notes', note);
export const updateNote = (id, note) => call('PUT', `/notes/${id}`, note);
export const deleteNote = (id) => call('DELETE', `/notes/${id}`);
export const saveHistoryOrder = (order) => call('PUT', '/order/history', { order });
export const saveProphetOrder = (order) => call('PUT', '/order/prophets', { order });

// The PDF goes straight to storage using a one-time upload link.
export const uploadPdf = async (pdf) => {
  const { file, url, fields } = await call('POST', '/uploads', { name: pdf.name });
  const form = new FormData();
  Object.entries(fields).forEach(([key, value]) => form.append(key, value));
  form.append('file', pdf);
  const resp = await fetch(url, { method: 'POST', body: form });
  if (!resp.ok) throw new Error('The PDF could not be uploaded. Check that it is under 100 MB and try again.');
  return file;
};
