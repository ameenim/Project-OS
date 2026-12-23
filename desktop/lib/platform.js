'use strict';
// Every call to the Project OS platform goes through here, never from the screen. The token rides in the
// Authorization header, so the web app's cookie and its cross site checks do not apply.
const { net } = require('electron');
const store = require('./store');

const DEFAULT_SERVER = 'https://project-os.io';
function cleanServer(s) {
  let u;
  try { u = new URL(String(s || DEFAULT_SERVER).trim()); } catch (e) { throw new Error('Enter the full address, for example https://project-os.io'); }
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) throw new Error('The address must start with https://');
  return u.origin;
}
const isOnline = () => net.isOnline() && !store.getSettings().workOffline;

async function request(server, method, p, body, token) {
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 60000);
  try {
    const r = await net.fetch(server + p, {
      method, signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Client': 'project-os-desktop', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body == null ? undefined : JSON.stringify(body),
    });
    let data = null; try { data = await r.json(); } catch (e) { data = null; }
    return { status: r.status, data };
  } catch (e) {
    return { status: 0, data: { error: e.name === 'AbortError' ? 'The platform did not answer in time' : 'Could not reach the platform. Check your internet connection.' } };
  } finally { clearTimeout(timer); }
}

async function signIn(o) {
  if (store.getSettings().workOffline) return { ok: false, error: 'You are working offline. Turn off Work Offline in File, Account first.' };
  let server; try { server = cleanServer(o && o.server); } catch (e) { return { ok: false, error: e.message }; }
  const email = String((o && o.email) || '').trim(), password = String((o && o.password) || '');
  if (!email || !password) return { ok: false, error: 'Enter your email and password' };
  const r = await request(server, 'POST', '/api/auth/login', { email, password, client: 'desktop' });
  if (r.status !== 200 || !r.data || !r.data.token) return { ok: false, error: (r.data && r.data.error) || 'Sign in failed' };
  const user = { id: r.data.user.id, name: r.data.user.name, email: r.data.user.email };
  store.setAuth({ server, token: r.data.token, user });
  store.saveSettings({ server });
  return { ok: true, server, user };
}
async function signOut() {
  const a = store.getAuth();
  if (a && isOnline()) await request(a.server, 'POST', '/api/auth/logout', {}, a.token).catch(() => null);
  store.setAuth(null);
  return { ok: true };
}
async function call(method, p, body) {
  const m = String(method || 'GET').toUpperCase();
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(m)) throw new Error('Not allowed');
  if (!/^\/api\/[\w\-/.?=&%]*$/.test(String(p))) throw new Error('Not allowed');
  const a = store.getAuth();
  if (!a || !a.token) return { status: 401, data: { error: a && a.expired ? 'Your sign in has expired. Sign in again.' : 'Sign in to Project OS first' } };
  if (!isOnline()) return { status: 0, data: { error: 'You are offline' } };
  const r = await request(a.server, m, p, body, a.token);
  if (r.status === 401) store.setAuth({ ...a, token: null, expired: true });
  return r;
}

module.exports = { signIn, signOut, call, isOnline, cleanServer, DEFAULT_SERVER };
