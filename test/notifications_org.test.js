'use strict';
// What the organization needs from a person is one notification in the notification center (it used to be a second count
// on the Dashboard and Structure menu entries). Its details list each item, and the inbox can clear them in place.
const test = require('node:test');
const assert = require('node:assert');
const { start } = require('./helpers');
const mailer = require('../server/mailer');

const J = (s, m, p, b, t) => s.call(m, p, b, t);

test('the organization notification matches the structure counts, lists its items and clears when they are fixed', async () => {
  const s = await start();
  try {
    await s.app.ops.setConfig({ org_features: true }, null); await s.app.ops.config(true);
    mailer.api.transport = async () => ({ sent: true });
    const [adm, pmo, pm] = [await s.user('Adm'), await s.user('Pmo'), await s.user('Pm')];
    const org = (await J(s, 'POST', '/api/orgs', { name: 'Acme' }, adm.token)).data.id;
    await J(s, 'PUT', `/api/orgs/${org}/seats`, { seats: 20 }, adm.token);
    const join = async (u, role) => {
      const em = (await s.app.db.query('SELECT email FROM users WHERE id = $1', [u.id])).rows[0].email;
      assert.equal((await J(s, 'POST', `/api/orgs/${org}/invites`, { email: em, role }, adm.token)).status, 200);
      const iv = (await J(s, 'GET', '/api/orgs', null, u.token)).data.invites[0];
      assert.equal((await J(s, 'POST', `/api/orgs/invites/${iv.id}/accept`, {}, u.token)).status, 200);
    };
    await join(pmo, 'pmo_director'); await join(pm, 'project_manager');
    const G = (await J(s, 'POST', `/api/orgs/${org}/programs`, { name: 'Digital' }, pmo.token)).data.id;
    const p = await s.project(pm.token, 'Loose');
    assert.equal((await J(s, 'POST', `/api/projects/${p.id}/move`, { organization_id: org }, pm.token)).status, 200);

    const orgNote = async (u) => (await J(s, 'GET', '/api/notifications', null, u.token)).data.items.find((x) => x.kind === 'org');
    const A = (await J(s, 'GET', `/api/orgs/${org}/structure`, null, pmo.token)).data.attention;
    assert.ok(A.total > 0);
    const n = await orgNote(pmo);
    assert.ok(n, 'the PMO Director gets an organization notification');
    assert.equal(n.n, A.total); assert.equal(n.project, 'Acme'); assert.equal(n.extra.org_id, Number(org)); assert.equal(n.extra.unplaced, A.unplaced);
    assert.equal(n.read, false);

    // the details list the project to place, with the programs it can move to and the managers who can take it
    const d = (await J(s, 'GET', `/api/notifications/${n.id}`, null, pmo.token)).data;
    assert.equal(d.kind, 'org'); assert.equal(d.org_id, Number(org));
    assert.ok(d.entries.some((e) => e.type === 'unplaced' && e.project_id === Number(p.id) && e.title === 'Loose'));
    assert.ok(d.programs.some((g) => g.id === G));
    assert.ok(d.managers.some((m) => m.user_id === pm.id));

    // a Project Manager acts on no organization, so gets no such notification
    assert.equal(await orgNote(pm), undefined);

    // placing the project from the inbox clears that item
    assert.equal((await J(s, 'PUT', `/api/orgs/${org}/projects/${p.id}/program`, { program_id: G }, pmo.token)).status, 200);
    const after = await orgNote(pmo);
    const d2 = after ? (await J(s, 'GET', `/api/notifications/${after.id}`, null, pmo.token)).data : { entries: [] };
    assert.ok(!d2.entries.some((e) => e.type === 'unplaced' && e.project_id === Number(p.id)));
  } finally { await s.close(); }
});
