// The organization logo. An organization Admin (or the platform owner) uploads one logo, and it replaces the Project OS logo in
// the side menu and on reports for everyone in the organization. With no logo, Project OS is shown as before.
//
// The browser checks the file against RULES, resizes it and, when it does not fit, offers a fix. Claude looks at the logo and
// says how to fix it (where the logo is, which background to remove), the browser does the pixel work and shows the result
// before anything is saved. The server checks every saved logo again against the same hard rules, so a logo that breaks them
// is refused whichever screen sent it.
'use strict';

const err = (status, message) => Object.assign(new Error(message), { status });

// One set of rules for the screens and the server. "hard" rules are enforced on save. The others are advice that the fix applies.
const RULES = {
  formats: ['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg'],
  max_bytes: 150 * 1024, // the saved logo, after resizing in the browser
  max_upload_mb: 10, // the file a person picks, before resizing
  min_height: 64, // pixels, so the logo stays sharp at 32 pixels on a high density screen
  max_side: 2000,
  ratio_min: 1, // width divided by height: square ...
  ratio_max: 5, // ... up to five times wider than tall
  box: { w: 800, h: 160 }, // the size every logo is resized to fit inside
  margin_max: 0.12, // empty space on any side, as a share of the logo size
  recommended: 'PNG or SVG, transparent background, about 640 x 160 pixels',
};

// ---------- reading an image ----------
function sizeOf(buf, mime) {
  try {
    if (mime === 'image/png') {
      if (buf.length < 24 || buf.toString('latin1', 1, 4) !== 'PNG') return null;
      return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    }
    if (mime === 'image/jpeg') {
      if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i++; continue; }
        const m = buf[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
        i += 2 + buf.readUInt16BE(i + 2);
      }
      return null;
    }
    if (mime === 'image/webp') {
      if (buf.length < 30 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WEBP') return null;
      const kind = buf.toString('latin1', 12, 16);
      if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
      if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
      if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
      return null;
    }
    if (mime === 'image/svg+xml') {
      const s = buf.toString('utf8', 0, Math.min(buf.length, 4000));
      const tag = (s.match(/<svg\b[^>]*>/i) || [''])[0];
      const vb = tag.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i);
      if (vb) return { w: +vb[1], h: +vb[2] };
      const w = tag.match(/\swidth\s*=\s*["']([\d.]+)(px)?["']/i), h = tag.match(/\sheight\s*=\s*["']([\d.]+)(px)?["']/i);
      if (w && h) return { w: +w[1], h: +h[1] };
      return null;
    }
  } catch (e) { /* unknown size */ }
  return null;
}

// An SVG logo is shown as a picture, where scripts never run, but it is also copied into reports, so anything active or
// anything that loads from elsewhere is refused.
function svgSafe(buf) {
  const s = buf.toString('utf8');
  if (!/<svg[\s>]/i.test(s.slice(0, 4096).replace(/^﻿/, ''))) return false;
  if (/<script|<foreignObject|<iframe|<embed|<object|\son\w+\s*=|javascript:|<!ENTITY|<\?xml-stylesheet/i.test(s)) return false;
  // links may only point inside the file
  const links = s.match(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi) || [];
  if (links.some((l) => !/=\s*["']#/.test(l))) return false;
  if (/url\(\s*["']?(?!#)/i.test(s) || /@import/i.test(s)) return false;
  return true;
}

// Checks a logo against the hard rules and answers with its clean parts. Throws with a plain message the person can act on.
function check(dataUrl) {
  const m = /^data:(image\/(?:png|svg\+xml|webp|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw err(400, 'The logo must be a PNG, SVG, WebP or JPEG image');
  const mime = m[1], buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw err(400, 'The logo file is empty');
  if (buf.length > RULES.max_bytes) throw err(413, `The logo is too large. It must be under ${Math.round(RULES.max_bytes / 1024)} KB after resizing.`);
  if (mime === 'image/svg+xml' && !svgSafe(buf)) throw err(400, 'This SVG file holds scripts, links or other active parts. Save it again as a plain SVG or a PNG.');
  const sz = sizeOf(buf, mime);
  if (!sz || !(sz.w > 0) || !(sz.h > 0)) throw err(400, 'This file is not really an image of that kind, or its size cannot be read');
  const ratio = sz.w / sz.h;
  if (ratio < RULES.ratio_min - 0.02 || ratio > RULES.ratio_max + 0.02) throw err(400, `The logo must be square or wider than tall, up to ${RULES.ratio_max} times wider than tall. This one is ${ratio.toFixed(2)} to 1.`);
  if (mime !== 'image/svg+xml') {
    if (sz.h < RULES.min_height) throw err(400, `The logo must be at least ${RULES.min_height} pixels tall. This one is ${sz.h}.`);
    if (sz.w > RULES.max_side || sz.h > RULES.max_side) throw err(400, `The logo must be at most ${RULES.max_side} pixels on each side`);
  }
  return { mime, data: m[2], bytes: buf.length, width: Math.round(sz.w), height: Math.round(sz.h) };
}

// ---------- the plan Claude returns ----------
const clamp = (v, a, b) => Math.min(b, Math.max(a, Number(v)));
function cleanPlan(j) {
  if (!j || typeof j !== 'object') return null;
  const out = { background: ['remove', 'keep'].includes(j.background) ? j.background : 'keep', trim: j.trim !== false, padding: Number.isFinite(+j.padding) ? clamp(j.padding, 0, 0.2) : 0.06, notes: String(j.notes || '').replace(/[\r\n]+/g, ' ').slice(0, 300) };
  const c = j.crop;
  if (c && [c.x, c.y, c.w, c.h].every((v) => Number.isFinite(+v))) {
    const x = clamp(c.x, 0, 1), y = clamp(c.y, 0, 1), w = clamp(c.w, 0, 1 - x), h = clamp(c.h, 0, 1 - y);
    if (w >= 0.05 && h >= 0.05 && (w < 0.98 || h < 0.98)) out.crop = { x, y, w, h };
  }
  if (/^#?[0-9a-f]{6}$/i.test(String(j.background_color || ''))) out.background_color = '#' + String(j.background_color).replace('#', '').toUpperCase();
  return out;
}

const SYSTEM = 'You prepare company logos for a software platform. You look at one image and say how to crop and clean it. You never redraw or change the logo itself. Reply with one JSON object only, with no prose and no code fences.';
function prompt(analysis) {
  const a = analysis || {};
  const problems = Array.isArray(a.failed) ? a.failed.map((x) => String(x).slice(0, 120)).slice(0, 8).join('; ') : '';
  return `The platform shows the logo in a box ${RULES.box.w} x ${RULES.box.h} pixels, on light and dark backgrounds. It must be square or wider than tall (up to ${RULES.ratio_max} to 1), with little empty space around it and, ideally, a transparent background.
The uploaded image is ${Number(a.width) || '?'} x ${Number(a.height) || '?'} pixels${a.transparent ? ', with transparency' : ', with no transparency'}. Problems found: ${problems || 'none listed'}.

Return {"crop":{"x":0,"y":0,"w":1,"h":1} or null,"background":"remove" or "keep","background_color":"#RRGGBB" or null,"trim":true,"padding":0.06,"notes":"one plain sentence for the user on what you changed"}.
crop: the smallest box, as fractions of the image width and height, that holds the whole logo (the mark and the company name together), leaving out photos, screenshots, slogans in a separate block, and unrelated text. Use null when the logo already fills the image.
background: "remove" when the logo sits on a plain solid background (white, black or one color) that is not part of the design, so it can be made transparent. "keep" when the background is part of the logo (a badge, a colored tile, a gradient or a photo).
background_color: the plain background color to remove, or null.
padding: empty space to keep around the logo as a share of its height, from 0 to 0.2.
Write the notes in US English, without dashes or semicolons.`;
}

class OrgLogos {
  constructor({ db, callClaude, recordUsage }) { this.db = db; this.callClaude = callClaude; this.recordUsage = recordUsage; }
  q(t, p) { return this.db.query(t, p); }
  static get RULES() { return RULES; }
  static check(dataUrl) { return check(dataUrl); }
  static cleanPlan(j) { return cleanPlan(j); }

  // The saved logo, or null. A missing table (the schema is not published yet) reads as no logo.
  async get(wid) {
    try {
      const r = (await this.q('SELECT mime, data, width, height, bytes, ai_fixed, updated_at FROM org_logos WHERE workspace_id = $1', [Number(wid)])).rows[0];
      if (!r) return null;
      return { data_url: `data:${r.mime};base64,${r.data}`, mime: r.mime, width: Number(r.width), height: Number(r.height), bytes: Number(r.bytes), ai_fixed: !!r.ai_fixed, updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null };
    } catch (e) { return null; }
  }
  // Only the version stamps, for lists, so a list never carries the images.
  async stamps(wids) {
    if (!wids.length) return new Map();
    try {
      const rows = (await this.q('SELECT workspace_id, updated_at FROM org_logos WHERE workspace_id = ANY($1::bigint[])', [wids.map(Number)])).rows;
      return new Map(rows.map((r) => [Number(r.workspace_id), new Date(r.updated_at).getTime()]));
    } catch (e) { return new Map(); }
  }
  async set(wid, actorId, dataUrl, aiFixed) {
    const c = check(dataUrl);
    try {
      await this.q(`INSERT INTO org_logos(workspace_id, mime, data, width, height, bytes, ai_fixed, updated_by, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())
        ON CONFLICT (workspace_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data, width = EXCLUDED.width, height = EXCLUDED.height, bytes = EXCLUDED.bytes, ai_fixed = EXCLUDED.ai_fixed, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [Number(wid), c.mime, c.data, c.width, c.height, c.bytes, !!aiFixed, actorId || null]);
    } catch (e) {
      if (/org_logos/.test(e.message) && /exist/i.test(e.message)) throw Object.assign(err(503, 'Organization logos are not ready on this server yet. Publish the app again so the database gets the new table.'), { expose: true });
      throw e;
    }
    return this.get(wid);
  }
  async remove(wid) {
    try { const r = await this.q('DELETE FROM org_logos WHERE workspace_id = $1', [Number(wid)]); return (r.rowCount || 0) > 0; }
    catch (e) { return false; }
  }

  // Claude looks at a preview of the logo and answers with a plan the browser carries out. Answers { engine, plan, reason }.
  // engine is "ai" when Claude answered, "rules" when the browser should use its own rules (no key, AI off, limit reached or
  // an error), and the reason says which, so the screen can tell the person honestly.
  async aiPlan({ preview, analysis, userId, allowed }) {
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(preview || ''));
    if (!m) throw err(400, 'Send a PNG, JPEG or WebP preview of the logo');
    if (m[2].length > 1.5 * 1024 * 1024) throw err(413, 'The preview is too large. Send one under 1 MB.');
    if (!process.env.ANTHROPIC_API_KEY || !this.callClaude) return { engine: 'rules', plan: null, reason: 'no_key' };
    if (allowed) { const stop = await allowed(); if (stop) return { engine: 'rules', plan: null, reason: stop === 'off' ? 'ai_off' : 'limit' }; }
    let r;
    try {
      r = await this.callClaude({ system: SYSTEM, max_tokens: 600, content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/' + m[1], data: m[2] } },
        { type: 'text', text: prompt(analysis) },
      ] });
    } catch (e) { console.error('logo ai', e.message); return { engine: 'rules', plan: null, reason: 'error' }; }
    if (this.recordUsage) { try { await this.recordUsage({ userId, source: 'organization logo', input: r.usage && r.usage.input_tokens, output: r.usage && r.usage.output_tokens }); } catch (e) { /* usage is best effort */ } }
    const a = r.text.indexOf('{'), z = r.text.lastIndexOf('}');
    let plan = null;
    if (a >= 0 && z > a) { try { plan = cleanPlan(JSON.parse(r.text.slice(a, z + 1))); } catch (e) { plan = null; } }
    return plan ? { engine: 'ai', plan, reason: null } : { engine: 'rules', plan: null, reason: 'error' };
  }
}

module.exports = { OrgLogos, RULES, check, sizeOf, svgSafe, cleanPlan };
