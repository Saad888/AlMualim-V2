import { getToken } from './auth';

const LAST_VISIT = 'almualim.lastVisit';

// Counts a page view on our own site. The browser remembers only the date of its last visit,
// which is how we count daily visitors without identifying anyone.
export const countVisit = (path) => {
  if (/^\/(admin|login)/.test(path) || getToken()) return; // don't count the admins' own browsing
  let first = false;
  try {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', dateStyle: 'short' }).format(new Date());
    first = localStorage.getItem(LAST_VISIT) !== today;
    localStorage.setItem(LAST_VISIT, today);
  } catch { /* storage is blocked: count the view only */ }
  fetch('/visit', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, first }) }).catch(() => {});
};
