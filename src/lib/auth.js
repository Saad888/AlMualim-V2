// Login is handled on Amazon Cognito's own page (password and 2-step code never touch this site).
// We get back a short-lived token, kept only for this browser tab.
const domain = import.meta.env.VITE_COGNITO_DOMAIN;
const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID;
const TOKEN = 'almualim.token';
const PENDING = 'almualim.login';

const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
const redirectUri = () => `${window.location.origin}/login`;

export const getToken = () => {
  const saved = JSON.parse(sessionStorage.getItem(TOKEN) ?? 'null');
  return saved && saved.expires > Date.now() ? saved.value : null;
};

const saveToken = (value, seconds) =>
  sessionStorage.setItem(TOKEN, JSON.stringify({ value, expires: Date.now() + (seconds - 30) * 1000 }));

export const startLogin = async () => {
  if (import.meta.env.DEV) {
    saveToken('dev', 86400);
    window.location.assign('/admin');
    return;
  }
  const verifier = random();
  const state = random();
  sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state }));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  window.location.assign(`${domain}/oauth2/authorize?${new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: redirectUri(), scope: 'openid',
    state, code_challenge: challenge, code_challenge_method: 'S256',
  })}`);
};

export const finishLogin = async (params) => {
  const pending = JSON.parse(sessionStorage.getItem(PENDING) ?? 'null');
  sessionStorage.removeItem(PENDING);
  if (!pending || pending.state !== params.get('state')) throw new Error('This login link has expired. Please try again.');
  const resp = await fetch(`${domain}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', client_id: clientId, redirect_uri: redirectUri(),
      code: params.get('code'), code_verifier: pending.verifier,
    }),
  });
  if (!resp.ok) throw new Error('Login failed. Please try again.');
  const { access_token, expires_in } = await resp.json();
  saveToken(access_token, expires_in);
};

export const logout = () => {
  sessionStorage.removeItem(TOKEN);
  if (import.meta.env.DEV) return window.location.assign('/');
  window.location.assign(`${domain}/logout?${new URLSearchParams({ client_id: clientId, logout_uri: `${window.location.origin}/` })}`);
};
