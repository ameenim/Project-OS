// The Jira connection of an organization. An Admin signs in to Jira once for the whole organization and may turn off the
// Jira projects that must stay private. Every other Jira project may be linked. Project Managers only add the project link.
// The organization always comes from the project record, never from the request, and the rules are checked when a link is
// saved and again at every sync. Names of Jira projects are sent to Admins only. Tokens are encrypted and never sent out.
'use strict';

const err = (status, message, reason) => Object.assign(new Error(message), { status, expose: true, reason });
const KEY = /^[A-Z][A-Z0-9_]{1,49}$/;
const READERS = ['admin', 'pmo_director', 'program_manager', 'auditor'];
const NOT_AVAILABLE = 'This Jira project is not available. Check the link, or ask your organization admin to turn it on.';
const ASK_RECONNECT = 'Jira is not answering for your organization. Ask an organization admin to check the Jira connection.';
const hostOf = (u) => { try { return new URL(u).host.toLowerCase(); } catch (e) { return ''; } };

// The site and project key of a Jira link, or null when it is not a link to a Jira project.
function parseLink(text) {
  let u; try { u = new URL(String(text || '').trim()); } catch (e) { return null; }
  if (u.protocol !== 'https:' || u.username || u.password) return null;
  const m = /\/(?:browse|projects)\/([A-Za-z][A-Za-z0-9_]+)/.exec(u.pathname);
  const key = (m ? m[1] : u.searchParams.get('projectKey') || '').toUpperCase();
  return KEY.test(key) ? { host: u.host.toLowerCase(), key } : null;
}

class OrgJira {
  constructor({ db, store, orgs, connectors }) { this.db = db; this.store = store; this.orgs = orgs; this.connectors = connectors; }
  q(t, p) { return this.db.query(t, p); }

  // Production gets new tables only when Replit Publish runs. Until then the app works as before, without this feature.
  async lag(fn, fallback) {
    try { return await fn(); }
    catch (e) { if (e.code === '42P01' || e.code === '42703') { if (fallback !== undefined) return fallback; throw err(503, 'Organization Jira needs a database update. Publish the app again to apply it.'); } throw e; }
  }
  row(wid) { return this.lag(async () => (await this.q('SELECT * FROM org_connections WHERE workspace_id = $1 AND kind = $2', [Number(wid), 'jira'])).rows[0] || null, null); }

  // null means the organization never set Jira up (or the project is personal), so a person's own connection still applies.
  async forProject(projectId) {
    if (!(await this.orgs.enabled())) return null;
    const wid = await this.orgs.workspaceOfProject(projectId);
    return wid ? this.row(wid) : null;
  }
  // The connected Jira of an organization this person belongs to, for Settings, Connections.
  async forUser(userId) {
    if (!(await this.orgs.enabled())) return null;
    return this.lag(async () => (await this.q("SELECT c.site_url FROM org_connections c JOIN workspace_members m ON m.workspace_id = c.workspace_id WHERE m.user_id = $1 AND c.kind = 'jira' AND c.secret IS NOT NULL ORDER BY c.workspace_id LIMIT 1", [userId])).rows[0] || null, null);
  }
  async gate(userId, wid, ...roles) { await this.orgs.need(); await this.orgs.business(wid); return this.orgs.requireRole(userId, Number(wid), ...roles); }
  audit(wid, userId, action, meta, ip) { return this.orgs.audit(wid, userId, action, meta, ip); }

  // ---------- what the Integrations page shows ----------
  async view(userId, wid) {
    const admin = (await this.gate(userId, wid, ...READERS)).includes('admin');
    await this.connectors.loadConfig();
    const c = await this.row(wid);
    const out = { available: this.connectors.configured('jira'), connected: !!(c && c.secret), site: c && c.secret ? hostOf(c.site_url) : null, status: c ? c.status : 'off', checked_at: c ? c.checked_at : null, can_manage: admin };
    if (!admin) return out;
    const requests = await this.lag(async () => (await this.q("SELECT r.id, r.project_key, r.project_id, p.data->'p'->>'name' AS project_name, u.name AS asked_by, r.created_at FROM org_connection_requests r JOIN projects p ON p.id = r.project_id AND p.workspace_id = r.workspace_id LEFT JOIN users u ON u.id = r.requested_by WHERE r.workspace_id = $1 AND r.kind = 'jira' ORDER BY r.id", [Number(wid)])).rows, []);
    const history = (await this.q("SELECT a.action, a.meta, a.created_at, u.name AS actor FROM org_audit a LEFT JOIN users u ON u.id = a.actor_id WHERE a.workspace_id = $1 AND a.action LIKE 'jira.%' ORDER BY a.id DESC LIMIT 20", [Number(wid)])).rows;
    return { ...out, label: c && c.secret ? c.label : null, last_error: c && c.secret ? c.last_error : null, sites: c && c.secret ? c.sites || [] : [], site_id: c ? c.site_id : null, blocked: c ? c.blocked || [] : [],
      requests: requests.map((r) => ({ id: String(r.id), key: r.project_key, project: r.project_name || '', asked_by: r.asked_by || '', created_at: r.created_at })),
      history: history.map((h) => ({ action: h.action, key: (h.meta && h.meta.key) || null, site: (h.meta && h.meta.site) || null, actor: h.actor || '', at: h.created_at })) };
  }

  // ---------- connect ----------
  async start(userId, wid, origin) {
    await this.gate(userId, wid, 'admin');
    return this.lag(() => this.connectors.beginOrg(userId, Number(wid), 'jira', origin));
  }
  // Called by the sign in callback. The role is checked again, because it can change while the sign in window is open.
  async saveFinished(r) {
    const wid = r.workspaceId;
    await this.gate(r.userId, wid, 'admin');
    await this.store_(wid, r, r.userId);
    await this.audit(wid, r.userId, 'jira.connected', { site: this.siteOf(r) && hostOf(this.siteOf(r).url) });
  }
  siteOf(r) { return ((r.meta && r.meta.sites) || []).find((s) => s.id === r.meta.site_id) || null; }
  async store_(wid, r, userId) {
    const site = this.siteOf(r); if (!site) throw err(502, 'Jira did not say which site was connected. Try again.');
    const sealed = await this.connectors.seal(r.secret);
    await this.q(`INSERT INTO org_connections(workspace_id, kind, site_id, site_url, sites, label, secret, status, connected_by, checked_at) VALUES ($1,'jira',$2,$3,$4::jsonb,$5,$6,'ok',$7,now())
      ON CONFLICT (workspace_id, kind) DO UPDATE SET site_id = EXCLUDED.site_id, site_url = EXCLUDED.site_url, sites = EXCLUDED.sites, label = EXCLUDED.label, secret = EXCLUDED.secret, status = 'ok', last_error = NULL, connected_by = EXCLUDED.connected_by, checked_at = now(), updated_at = now()`,
    [Number(wid), site.id, site.url, JSON.stringify(r.meta.sites), r.label, sealed, userId]);
  }

  // A usable token. Jira gives a new refresh token on every renewal and the old one stops working, so the row is locked while
  // one request renews it and the others wait and then read the new one.
  async fresh(wid) {
    await this.connectors.loadConfig(); await this.connectors.key();
    if (process.env.APP_SECRET) await this.connectors.dbKey(false);
    const open = async (c) => { if (!c || !c.secret) throw err(409, 'Your organization has not connected Jira. Ask an organization admin to connect it.'); return this.connectors.open(c.secret); };
    const valid = (s) => !s.expires_at || s.expires_at - 60e3 > Date.now();
    const first = await open(await this.row(wid));
    if (valid(first)) return first;
    try {
      return await this.db.tx(async (t) => {
        const c = (await t.query("SELECT secret FROM org_connections WHERE workspace_id = $1 AND kind = 'jira' FOR UPDATE", [Number(wid)])).rows[0];
        const now = await open(c); if (valid(now)) return now;
        const next = await this.connectors.renew('jira', now).catch((x) => { throw x.expose ? x : err(502, 'Jira did not answer. Try again in a moment.'); });
        await t.query("UPDATE org_connections SET secret = $2, updated_at = now() WHERE workspace_id = $1 AND kind = 'jira'", [Number(wid), await this.connectors.seal(next)]);
        return next;
      });
    } catch (e) { if (!e.expose) throw e; await this.mark(wid, e); throw err(409, ASK_RECONNECT); }
  }
  async mark(wid, e) {
    if (e) await this.q("UPDATE org_connections SET status = 'error', last_error = $2, updated_at = now() WHERE workspace_id = $1 AND kind = 'jira' AND secret IS NOT NULL", [Number(wid), String(e.expose ? e.message : 'Jira did not answer.').slice(0, 300)]);
    else await this.q("UPDATE org_connections SET status = 'ok', last_error = NULL, checked_at = now() WHERE workspace_id = $1 AND kind = 'jira' AND secret IS NOT NULL", [Number(wid)]);
  }
  // Runs one read against Jira and keeps the status the Admin sees up to date. 409 from the connector means access was refused.
  async read(wid, fn) {
    const secret = await this.fresh(wid);
    try { const out = await fn(secret); await this.mark(wid); return out; }
    catch (e) { if (e.status === 409) { await this.mark(wid, e); throw err(409, ASK_RECONNECT); } throw e; }
  }

  async test(userId, wid) {
    await this.gate(userId, wid, 'admin');
    const secret = await this.fresh(wid), c = await this.row(wid);
    try {
      const r = await this.connectors.identify('jira', secret);
      if (!r.meta || r.meta.site_id !== c.site_id) throw err(409, 'The connected account can no longer open this Jira site. Connect again.');
      await this.mark(wid);
    }
    catch (e) { await this.mark(wid, e); throw e; }
    return this.view(userId, wid);
  }
  async chooseSite(userId, wid, siteId, ip) {
    await this.gate(userId, wid, 'admin');
    const c = await this.row(wid);
    if (!c || !(c.sites || []).some((s) => s.id === String(siteId || ''))) throw err(400, 'Choose one of the Jira sites of this connection');
    const r = await this.connectors.identify('jira', await this.fresh(wid), String(siteId));
    if (!r.meta || r.meta.site_id !== String(siteId)) throw err(409, 'This Jira site is no longer available to the connected account');
    await this.store_(wid, r, c.connected_by);
    await this.audit(wid, userId, 'jira.site_changed', { site: hostOf(this.siteOf(r).url) }, ip);
    return this.view(userId, wid);
  }
  // The row stays, so the turned off projects are remembered and nobody falls back to a personal connection by surprise.
  async disconnect(userId, wid, ip) {
    await this.gate(userId, wid, 'admin');
    const r = await this.lag(() => this.q("UPDATE org_connections SET secret = NULL, label = '', status = 'off', last_error = NULL, updated_at = now() WHERE workspace_id = $1 AND kind = 'jira' AND secret IS NOT NULL RETURNING site_url", [Number(wid)]));
    if (!r.rows.length) throw err(404, 'Jira is not connected yet');
    await this.audit(wid, userId, 'jira.disconnected', { site: hostOf(r.rows[0].site_url) }, ip);
    return this.view(userId, wid);
  }

  // ---------- which Jira projects may be linked ----------
  async projects(userId, wid) {
    await this.gate(userId, wid, 'admin');
    const list = await this.read(wid, (s) => this.connectors.jiraProjects(s));
    const c = await this.row(wid), off = new Set(c.blocked || []), host = hostOf(c.site_url), linked = {};
    for (const r of (await this.q("SELECT data->'p'->>'jira_url' AS url FROM projects WHERE workspace_id = $1 AND data->'p'->>'jira_url' IS NOT NULL", [Number(wid)])).rows) { const l = parseLink(r.url); if (l && l.host === host) linked[l.key] = (linked[l.key] || 0) + 1; }
    return { projects: list.items.map((p) => ({ key: p.key, name: p.name, allowed: !off.has(p.key), linked: linked[p.key] || 0 })), more: list.more };
  }
  async setAllowed(userId, wid, key, allowed, ip) {
    await this.gate(userId, wid, 'admin');
    key = String(key || '').toUpperCase();
    if (!KEY.test(key) || typeof allowed !== 'boolean') throw err(400, 'Choose a Jira project and turn it on or off');
    const r = await this.lag(() => this.q(`UPDATE org_connections SET blocked = CASE WHEN $3 THEN blocked - $2::text ELSE (blocked - $2::text) || to_jsonb($2::text) END, updated_at = now() WHERE workspace_id = $1 AND kind = 'jira' RETURNING workspace_id`, [Number(wid), key, allowed]));
    if (!r.rows.length) throw err(404, 'Jira is not connected yet');
    if (allowed) await this.q("DELETE FROM org_connection_requests WHERE workspace_id = $1 AND kind = 'jira' AND project_key = $2", [Number(wid), key]);
    await this.audit(wid, userId, allowed ? 'jira.project_on' : 'jira.project_off', { key }, ip);
    return { key, allowed };
  }
  async decline(userId, wid, id, ip) {
    await this.gate(userId, wid, 'admin');
    const r = await this.lag(() => this.q("DELETE FROM org_connection_requests WHERE workspace_id = $1 AND id = $2 AND kind = 'jira' RETURNING project_key", [Number(wid), Number(id)]));
    if (!r.rows.length) throw err(404, 'Request not found');
    await this.audit(wid, userId, 'jira.request_declined', { key: r.rows[0].project_key }, ip);
    return this.view(userId, wid);
  }

  // ---------- the project link ----------
  // Every reason a link can be refused, in the order the screen lists them. A turned off project and one that does not exist
  // give the same answer, so a link can never be used to find out which private projects exist.
  async check(c, url) {
    const site = hostOf(c.site_url), l = parseLink(url), out = { ok: false, link: !!l, site: false, available: false, key: l ? l.key : null, name: null, site_name: site, reason: '', message: '' };
    if (!c.secret) return { ...out, reason: 'disconnected', message: 'Your organization has not connected Jira. Ask an organization admin to connect it.' };
    if (!l) return { ...out, reason: 'link', message: 'Open the project in Jira and copy the full link from there.' };
    if (l.host !== site) return { ...out, reason: 'site', message: `This link is from another Jira site. Your organization uses ${site}.` };
    out.site = true;
    const off = (c.blocked || []).includes(l.key);
    const p = await this.read(c.workspace_id, (s) => this.connectors.jiraProject(s, l.key));
    // a renamed key still opens in Jira, so the current key is checked against the list too
    if (off || !p || (c.blocked || []).includes(p.key)) return { ...out, reason: 'unavailable', message: NOT_AVAILABLE };
    return { ...out, ok: true, available: true, key: p.key, name: p.name };
  }
  async allowLink(c, url) { const r = await this.check(c, url); if (!r.ok) throw err(400, r.message); return r; }
  // The key to sync, checked against the rules as they are now.
  syncKey(c, url) {
    if (!url) throw err(409, 'Add the Jira project link in the project settings so we know which Jira project to read.', 'none');
    const l = parseLink(url);
    if (!l || l.host !== hostOf(c.site_url)) throw err(409, 'The Jira link of this project does not belong to your organization. Change it in the project settings.', 'site');
    if ((c.blocked || []).includes(l.key)) throw err(409, 'An organization admin turned off this Jira project, so the Jira sync is paused.', 'off');
    return l.key;
  }
  async issues(c, url) {
    const key = this.syncKey(c, url);
    return this.read(c.workspace_id, async (s) => {
      const p = await this.connectors.jiraProject(s, key);
      if (!p || (c.blocked || []).includes(p.key)) throw err(404, NOT_AVAILABLE);
      return this.connectors.jiraIssues(s, p.key);
    });
  }
  // What the project settings show. It names the site, which every member may know, and never the turned off projects.
  async projectView(projectId, url) {
    const c = await this.forProject(projectId);
    if (!c) return { managed: false };
    const out = { managed: true, connected: !!c.secret, site: c.secret ? hostOf(c.site_url) : null, linked: null, reason: null, message: null };
    if (!url) return out;
    const l = parseLink(url); out.linked = l ? l.key : null;
    if (!c.secret) { out.reason = 'disconnected'; out.message = 'Your organization has not connected Jira. Ask an organization admin to connect it.'; }
    else { try { this.syncKey(c, url); if (c.status === 'error') { out.reason = 'reconnect'; out.message = ASK_RECONNECT; } } catch (e) { out.reason = e.reason || 'reconnect'; out.message = e.message; } }
    return out;
  }
  async request(userId, projectId, url, ip) {
    const c = await this.forProject(projectId);
    if (!c || !c.secret) throw err(409, 'Your organization has not connected Jira. Ask an organization admin to connect it.');
    const l = parseLink(url);
    if (!l || l.host !== hostOf(c.site_url)) throw err(400, 'Open the project in Jira and copy the full link from there.');
    const wid = Number(c.workspace_id);
    const n = Number((await this.q("SELECT count(*) AS n FROM org_connection_requests WHERE workspace_id = $1", [wid])).rows[0].n);
    if (n >= 200) throw err(429, 'Too many requests are waiting. Ask an organization admin to review them first.');
    const r = await this.q("INSERT INTO org_connection_requests(id, workspace_id, kind, project_key, project_id, requested_by) VALUES ($1,$2,'jira',$3,$4,$5) ON CONFLICT (workspace_id, kind, project_key, project_id) DO NOTHING RETURNING id", [this.store.nid(), wid, l.key, Number(projectId), userId]);
    if (r.rows.length) await this.audit(wid, userId, 'jira.project_requested', { key: l.key, project_id: Number(projectId) }, ip);
    return { ok: true, key: l.key };
  }
}

module.exports = { OrgJira, parseLink };
