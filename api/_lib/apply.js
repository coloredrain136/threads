// Applies a threads_sync v2 payload straight to the database (used by the Threads connector).
// Same rules as the in-app Import: chats by link (Claude title wins), projects by slug/name,
// tiers never change in a sync (threads-34: moveTier moves one when Joe asks), new projects Building if touched in 7 days else On Hold, folder chats filed,
// builds merged, secrets stripped (by api/data.js cleanDoc on the way in).
import crypto from 'node:crypto';
import { db, q } from './db.js';
import { cleanDocExport as cleanDoc, carryChecks, cleanTimeline } from './clean.js';
import { normTier } from './tiers.js';
import { sectorList, findSector, sectorIdOf } from './sectors.js';

const T = { sections: 'threads_sections', chats: 'threads_chats', settings: 'threads_settings' };
const COLORS = ['gold', 'coral', 'rose', 'violet', 'blue', 'teal', 'green', 'slate'];
const SYSTEM = {
  ideas: { name: 'Ideas', icon: '💡', color: 'gold' },
  general: { name: 'General', icon: '💬', color: 'blue' },
  shortcuts: { name: 'Apple Shortcuts', icon: '⚡', color: 'violet' },
  sync: { name: 'Sync Chats', icon: '🔄', color: 'slate' },
};
const SYS_KEYS = Object.keys(SYSTEM);
const SYNC_RE = /^(sync threads|threads\s*[-–]\s*sync)\b/i;
const SHORTCUT_RE = /^(\[shortcut\]|shortcut\s*[-–:]|apple shortcut)/i;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ARC = [['live', 'Live app'], ['github', 'GitHub'], ['vercel', 'Vercel'], ['supabase', 'Supabase']];
const URL_OK = (u) => /^https?:\/\//i.test(u || '');
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const nowISO = () => new Date().toISOString();
const isoOr = (v) => { const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
const uid = () => crypto.randomUUID();
const bad = (m) => Object.assign(new Error(m), { status: 400 });

const chatIdFrom = (link) => {
  const t = String(link || '').trim();
  const m = t.match(new RegExp(`claude\\.ai/chat/(${UUID})`, 'i')) || t.match(new RegExp(`^(${UUID})$`, 'i'));
  return m ? m[1].toLowerCase() : null;
};
function linkKind(l) {
  const u = String(l.url || '').toLowerCase(), t = String(l.label || '').toLowerCase();
  if (u.includes('github.com')) return 'github';
  if (u.includes('vercel.com')) return 'vercel';
  if (u.includes('supabase.')) return 'supabase';
  if (/^old\b/.test(t)) return 'other'; // "Old Address" (threads-37): kept for reference, never the live link
  if (/^(live|app|site|website|prod)/.test(t) || /\.vercel\.app|netlify\.app|pages\.dev|zerogee\.dev/.test(u)) return 'live';
  return 'other';
}
function mergeLinks(cur, map) {
  const out = (Array.isArray(cur) ? cur : []).map((l) => ({ ...l }));
  for (const [k, label] of ARC) {
    const u = String(map[k] || '').trim();
    if (!URL_OK(u)) continue;
    const l = { label, url: u.slice(0, 500) }, i = out.findIndex((x) => linkKind(x) === k);
    // threads-37: a sync never puts an old .vercel.app address back over a zerogee.dev one
    if (k === 'live' && i >= 0 && /zerogee\.dev/i.test(out[i].url) && /\.vercel\.app/i.test(u)) continue;
    if (i >= 0) out[i] = l; else out.push(l);
  }
  for (const [k, v] of Object.entries(map)) {
    if (ARC.some((a) => a[0] === k) || !URL_OK(v) || out.some((l) => l.url === v)) continue;
    out.push({ label: String(k).replace(/[_-]+/g, ' ').replace(/^./, (x) => x.toUpperCase()).slice(0, 60), url: String(v).slice(0, 500) });
  }
  const rank = (l) => { const i = ARC.findIndex((a) => a[0] === linkKind(l)); return i < 0 ? 9 : i; };
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, 40);
}
function mergeBuilds(old, add) {
  const m = new Map();
  for (const b of [...(Array.isArray(old) ? old : []), ...add]) m.set(b.n != null ? 'n' + b.n : 's' + b.summary, b);
  return [...m.values()].sort((a, b) => (b.n ?? 0) - (a.n ?? 0) || String(b.date).localeCompare(String(a.date))).slice(0, 60);
}
function syncPatch(p, kind, at) {
  const patch = {};
  if ('status' in p) patch.status = str(p.status, 24);
  if ('now' in p) patch.now = str(p.now, 400);
  if ('next' in p) patch.next = str(p.next, 400);
  if ('sector' in p && p.sector) patch.sector_in = str(p.sector, 60); // resolved to a sector id in applySync (threads-41)
  if ('parent' in p) patch.parent = p.parent == null ? '' : str(p.parent, 80); // resolved to a slug in applySync (threads-32)
  if (Array.isArray(p.details)) patch.details = p.details.map((x) => str(x, 200)).filter(Boolean).slice(0, 3);
  if (p.setup && typeof p.setup === 'object') for (const k of ['tools', 'accounts', 'env', 'notes']) if (Array.isArray(p.setup[k])) patch[k] = p.setup[k];
  const sy = { synced_at: at };
  for (const k of ['slug', 'build', 'current_chat', 'next_owner']) if (p[k] != null && p[k] !== '') sy[k] = str(p[k], k === 'current_chat' ? 80 : 40);
  if (sy.slug) sy.slug = sy.slug.toLowerCase();
  if (sy.next_owner) sy.next_owner = sy.next_owner.toLowerCase();
  if ('build_n' in p) sy.build_n = Number.isFinite(+p.build_n) ? Math.round(+p.build_n) : null;
  if ('deployed' in p) sy.deployed = p.deployed === null ? null : !!p.deployed;
  if ('last_activity' in p) sy.last_activity = isoOr(p.last_activity);
  if ('build_at' in p) sy.build_at = isoOr(p.build_at); // threads-36: only the connector's update_project sends it
  if (p.chat_link && chatIdFrom(p.chat_link)) sy.chat_url = `https://claude.ai/chat/${chatIdFrom(p.chat_link)}`; // threads-75: only a real link the chat read, never a guess
  if (Array.isArray(p.timeline)) patch.timeline_in = p.timeline.slice(0, 30); // merged in applySync (threads-36)
  if ('updates_in_chat' in p) sy.updates_in_chat = Number.isFinite(+p.updates_in_chat) ? Math.max(0, Math.round(+p.updates_in_chat)) : null;
  if (p.docs && typeof p.docs === 'object') sy.docs = { scope: !!p.docs.scope, log: !!p.docs.log, carryover: !!p.docs.carryover };
  if (Array.isArray(p.gaps)) sy.gaps = p.gaps.slice(0, 30).map((g) => ({ check: str(g?.check, 30).toLowerCase(), text: str(g?.text, 200), fix: str(g?.fix, 1500) })).filter((g) => g.text);
  if (Array.isArray(p.builds)) sy.builds = p.builds.slice(0, kind === 'project' ? 60 : 12).map((b) => ({ n: Number.isFinite(+b?.n) && b?.n !== null && b?.n !== '' ? Math.round(+b.n) : null, date: str(b?.date, 10), summary: str(b?.summary, 200) })).filter((b) => b.summary || b.n != null);
  return { patch, sy };
}

// Timeline (threads-36): milestones from a chat merge into Joe's by id or text; {remove: true} drops one. Nothing else is touched.
export function mergeTimeline(old, add) {
  const out = cleanTimeline(old), key = (x) => String(x.text || '').trim().toLowerCase();
  for (const raw of add) {
    if (!raw || typeof raw !== 'object') continue;
    const i = out.findIndex((x) => (raw.id && x.id === raw.id) || (raw.text && key(x) === key(raw)));
    if (raw.remove) { if (i >= 0) out.splice(i, 1); continue; }
    const [c] = cleanTimeline([{ ...(i >= 0 ? out[i] : {}), ...raw, id: i >= 0 ? out[i].id : raw.id }]);
    if (!c) continue;
    if (i >= 0) out[i] = c; else out.push(c);
  }
  return out.slice(0, 30);
}

// Your Move (threads-26): stamp when the next step changed, and keep a step Joe checked off on Claude's side
// when a sync resends the same text as Joe's. A new next step goes back to whoever the sync says.
export function keepDone(sy, old, oldNext, patch, at) {
  const next = 'next' in patch ? patch.next : oldNext;
  if ('next' in patch && String(patch.next || '') !== String(oldNext || '')) sy.next_since = at;
  if (sy.next_owner === 'joe' && old.next_owner === 'claude' && old.next_done_text && String(next || '') === old.next_done_text) sy.next_owner = 'claude';
  return sy;
}

// threads-75: a new current chat drops the old chat's link (never open the wrong chat), and the highest "Build N" is
// remembered, so a chat with another name ("Section 4 - Threads") doesn't restart the count.
const buildNo = (t) => { const m = String(t || '').match(/build\s*(\d+)\s*$/i); return m ? +m[1] : 0; };
export function chatRules(sy, old, sent) {
  if (sent.current_chat && String(sent.current_chat) !== String(old.current_chat || '') && !sent.chat_url) delete sy.chat_url;
  const n = Math.max(+old.chat_n || 0, buildNo(old.current_chat), buildNo(sy.current_chat));
  if (n) sy.chat_n = n;
  return sy;
}

export async function loadAll() {
  const [sections, chats, settings] = await Promise.all([
    q(db().from(T.sections).select('*').order('position')),
    q(db().from(T.chats).select('*')),
    q(db().from(T.settings).select('id,value')),
  ]);
  return { sections, chats, settings: Object.fromEntries(settings.map((r) => [r.id, r.value])) };
}
export const docOf = (s) => (s?.doc && typeof s.doc === 'object' ? s.doc : {});
export const sysOf = (s) => docOf(s).system || null;
export const slugOf = (s) => docOf(s).sync?.slug || String(s.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export async function applySync(j, source = 'connector') {
  if (!j || typeof j !== 'object') throw bad('Expected a threads_sync object.');
  if (Number(j.threads_sync) !== 2) throw bad('threads_sync must be 2.');
  if (j.kind === 'docs') throw bad('Docs syncs are not supported yet.');
  const kind = j.kind === 'project' ? 'project' : 'all';
  const at = isoOr(j.synced_at) || nowISO();
  const { sections, chats, settings } = await loadAll();
  const byId = new Map(sections.map((s) => [s.id, s]));
  const topOf = (s) => { let x = s; for (let i = 0; i < 20 && x?.parent_id && byId.get(x.parent_id); i++) x = byId.get(x.parent_id); return x; };
  const inbox = sections.find((s) => s.is_inbox);
  const projects = sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s)).sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const sysSec = (k) => sections.find((s) => !s.parent_id && sysOf(s) === k);

  const reg = new Map();
  const add = (k, s) => { k = String(k || '').trim().toLowerCase(); if (k && !reg.has(k)) reg.set(k, s); };
  for (const s of projects) { add(docOf(s).sync?.slug, s); add(s.name, s); }
  for (const s of projects) add(slugOf(s), s);
  for (const s of projects) for (const a of docOf(s).aliases || []) add(a, s); // threads-41: old names still find the project
  const sectors = sectorList(settings.sectors);
  const find = (name, slug) => reg.get(String(slug || '').trim().toLowerCase()) || reg.get(String(name || '').trim().toLowerCase())
    || reg.get(String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));

  const newSecs = [], projUps = [], newChats = [], chatUps = [], sysNew = {};
  let colorIdx = projects.length, renamed = 0, moved = 0, badLinks = 0;
  let pos = Math.max(0, ...projects.map((s) => s.position || 0)) + 1;
  const create = (name, p, act) => {
    const recent = act && Date.now() - Date.parse(act) < 7 * 864e5;
    const row = { id: uid(), name: str(name, 80), parent_id: null, position: pos++, is_inbox: false, status: recent ? 'building' : 'hold',
      icon: p?.icon ? str(p.icon, 16) : null, color: COLORS.includes(p?.color) ? p.color : COLORS[colorIdx++ % COLORS.length],
      project_uuid: null, archived_at: null, home_chat_id: null, activated_at: recent ? nowISO() : null, doc: { sync: { is_new: true } }, created_at: nowISO() };
    newSecs.push(row); add(row.name, row); add(p?.slug, row);
    return row;
  };
  const ensureSys = (k) => sysSec(k) || sysNew[k] || (sysNew[k] = (() => {
    const r = { id: uid(), name: SYSTEM[k].name, icon: SYSTEM[k].icon, color: SYSTEM[k].color, parent_id: null, position: 9000, is_inbox: false, status: 'hold',
      project_uuid: null, archived_at: null, home_chat_id: null, activated_at: null, doc: { system: k }, created_at: nowISO() };
    newSecs.push(r); return r;
  })());

  for (const p of (Array.isArray(j.projects) ? j.projects : []).slice(0, 80)) {
    const name = str(p?.name, 80);
    if (!name) continue;
    let s = find(name, p.slug);
    const isNew = !s;
    if (isNew) s = create(name, p, p.last_activity);
    if (projUps.some((u) => u.s === s)) continue;
    const { patch, sy } = syncPatch(p, kind, at);
    // Two levels (threads-36): Phone Setup › Build Screen › Pocket. A parent may itself have a parent, but not a grandparent,
    // and a project with sub-projects can't go under a sub-project.
    function okParent(child, par) {
      if (par === child) return false;
      const pp = docOf(par).parent ? find(docOf(par).parent, docOf(par).parent) : null;
      if (!pp) return true;
      if (pp === child || docOf(pp).parent) return false;
      return !projects.some((x) => docOf(x).parent === slugOf(child));
    }
    if ('parent' in patch) { // sub-projects (threads-32): name or slug → the parent's slug; "" clears; never itself, one level only
      const ps = patch.parent ? find(patch.parent, patch.parent) : null;
      if (!patch.parent) patch.parent = '';
      else if (ps && okParent(s, ps)) patch.parent = slugOf(ps);
      else delete patch.parent; // unknown parent, itself, a loop or a third level: leave it as it was
    }
    if (patch.sector_in) { const sec = findSector(sectors, patch.sector_in); if (sec) patch.sector = sec.id; } // unknown sector: left as it was
    delete patch.sector_in;
    const look = {};
    if (p.icon && !s.icon) look.icon = str(p.icon, 16);
    if (COLORS.includes(p.color) && !s.color) look.color = p.color;
    if (p.links && typeof p.links === 'object' && !Array.isArray(p.links)) patch.links = mergeLinks(docOf(s).links, p.links);
    projUps.push({ s, isNew, patch, sy, look });
  }

  // Inbox suggestions (threads-32): settings.triage.chats = {chat row id: {to: project slug | folder key, why}}.
  const tri = { ...(settings.triage?.chats || {}) };
  let triChanged = false;
  const homeOf = (h) => { const k = String(h || '').trim().toLowerCase(); if (!k) return null; if (SYS_KEYS.includes(k)) return k;
    const sk = SYS_KEYS.find((x) => SYSTEM[x].name.toLowerCase() === k); if (sk) return sk; const ps = find(h, h); return ps ? slugOf(ps) : null; };
  const seen = new Set();
  const minPos = (sid) => Math.min(0, ...chats.filter((c) => c.section_id === sid).map((c) => c.position ?? 0), ...newChats.filter((c) => c.section_id === sid).map((c) => c.position ?? 0));
  for (const c of (Array.isArray(j.chats) ? j.chats : []).slice(0, 500)) {
    const id = chatIdFrom(c?.link);
    if (!id) { badLinks++; continue; }
    if (seen.has(id)) continue;
    seen.add(id);
    const title = str(c.title || c.name, 80) || 'Untitled';
    const upd = isoOr(c.updated_at);
    const isSync = SYNC_RE.test(title);
    let target = c.project ? (find(c.project) || create(c.project, null, upd)) : null;
    const fk = isSync ? 'sync' : !target && SYS_KEYS.includes(c.folder) ? c.folder : !target && SHORTCUT_RE.test(title) ? 'shortcuts' : null;
    if (fk) target = ensureSys(fk);
    const sug = isSync || fk ? null : 'proper' in c ? (c.proper === false ? (str(c.suggest, 80) || null) : null) : undefined;
    const ex = chats.find((x) => x.chat_uuid === id);
    if (ex) {
      const up = { id: ex.id };
      if (title !== ex.name) { up.name = title; renamed++; }
      if (upd && upd !== (ex.claude_updated_at && new Date(ex.claude_updated_at).toISOString())) up.claude_updated_at = upd;
      if (sug !== undefined && (sug || null) !== (ex.suggest || null)) up.suggest = sug;
      const cur = byId.get(ex.section_id) || inbox, curTop = topOf(cur);
      if (!ex.archived_at && target && curTop?.id !== target.id && (cur?.is_inbox || c.proper === true || isSync)) { up.section_id = target.id; up.position = minPos(target.id) - 1; moved++; }
      if (fk && sug === null && ex.suggest) up.suggest = null;
      if (Object.keys(up).length > 1) chatUps.push(up);
      const home = !up.section_id && cur?.is_inbox ? homeOf(c.home) : null;
      if (home) { tri[ex.id] = { to: home, why: str(c.home_why, 140) }; triChanged = true; }
      else if (up.section_id && tri[ex.id]) { delete tri[ex.id]; triChanged = true; }
    } else {
      const sec = target || inbox;
      if (!sec) continue;
      const nid = uid(), home = !target ? homeOf(c.home) : null;
      if (home) { tri[nid] = { to: home, why: str(c.home_why, 140) }; triChanged = true; }
      newChats.push({ id: nid, section_id: sec.id, name: title, chat_uuid: id, kind: 'chat', url: null, notes: str(c.notes, 2000), todos: [],
        position: minPos(sec.id) - 1, pinned: false, pin_position: null, archived_at: null, last_opened_at: null, created_at: nowISO(), claude_updated_at: upd, suggest: sug || null });
    }
  }

  // Build the project docs (merged), cleaned the same way the app's API cleans them.
  const secPatches = [];
  for (const u of projUps) {
    const d = { ...docOf(u.s) };
    for (const k of Object.keys(u.patch)) if (k !== 'timeline_in') d[k] = u.patch[k];
    if (u.patch.timeline_in) d.timeline = mergeTimeline(docOf(u.s).timeline, u.patch.timeline_in);
    if (u.patch.env) d.env = carryChecks(docOf(u.s).env, u.patch.env, ['vercel', 'op']); // keep Joe's setup checks (threads-18)
    if (u.patch.accounts) d.accounts = carryChecks(docOf(u.s).accounts, u.patch.accounts, ['op']);
    if ('now' in u.patch) delete d.summary;
    const old = d.sync && typeof d.sync === 'object' ? d.sync : {};
    const sy = { ...old, ...u.sy };
    if (u.sy.builds) sy.builds = mergeBuilds(old.builds, u.sy.builds);
    if (u.isNew) sy.is_new = true;
    chatRules(sy, old, u.sy); // same rule in index.html applySync
    keepDone(sy, old, docOf(u.s).next, u.patch, at); // Your Move (threads-26); same rule in index.html applySync
    d.sync = sy; d.updated_at = nowISO();
    const clean = cleanDoc(d);
    if (u.isNew) { u.s.doc = clean; Object.assign(u.s, u.look); }
    else secPatches.push({ id: u.s.id, doc: clean, ...u.look });
  }

  // Write: new sections first (chats reference them), then patches, then chats, then settings.
  if (newSecs.length) await q(db().from(T.sections).upsert(newSecs.map((r) => ({ ...r, doc: cleanDoc(r.doc) }))));
  for (const r of secPatches) { const { id, ...rest } = r; await q(db().from(T.sections).update(rest).eq('id', id)); }
  for (let i = 0; i < newChats.length; i += 150) await q(db().from(T.chats).upsert(newChats.slice(i, i + 150)));
  for (const r of chatUps) { const { id, ...rest } = r; await q(db().from(T.chats).update(rest).eq('id', id)); }
  if (triChanged) {
    const live = new Set([...chats.map((c) => c.id), ...newChats.map((c) => c.id)]);
    for (const k of Object.keys(tri)) if (!live.has(k)) delete tri[k];
    await q(db().from(T.settings).upsert({ id: 'triage', value: { ...(settings.triage || {}), chats: tri } }));
  }
  const syncSet = { ...(settings.sync || {}), last_synced: at, last_source: source };
  await q(db().from(T.settings).upsert({ id: 'sync', value: syncSet }));

  return {
    kind, synced_at: at,
    projects_updated: projUps.filter((u) => !u.isNew).map((u) => u.s.name),
    projects_new: projUps.filter((u) => u.isNew).map((u) => `${u.s.name} (${u.s.status})`).concat(newSecs.filter((r) => !sysOf(r) && !projUps.some((u) => u.s === r)).map((r) => `${r.name} (${r.status})`)),
    chats_new: newChats.length, chats_renamed: renamed, chats_moved: moved, chats_with_bad_links: badLinks,
    inbox_suggestions: Object.keys(tri).length,
  };
}

// Project by slug, name or old name (threads-41: aliases), for the one-project tools.
export function findProject(projects, project) {
  const key = String(project || '').trim().toLowerCase(), dash = key.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!key) return null;
  return projects.find((x) => slugOf(x) === key || x.name.toLowerCase() === key || slugOf(x) === dash)
    || projects.find((x) => (docOf(x).aliases || []).some((a) => String(a).toLowerCase() === key));
}

// Plans (threads-27): save an idea to a project's Plans list for its next build chat.
// "for" defaults to the next session chat after the project's current one (e.g. "Rally - Build 4").
export function nextChatName(s, chats = []) {
  const sy = docOf(s).sync || {}, mine = chats.filter((c) => c.section_id === s.id).map((c) => buildNo(c.name));
  return `${s.name} - Build ${Math.max(0, +sy.chat_n || 0, buildNo(sy.current_chat), ...mine) + 1}`;
}
export async function savePlan({ project, title, text, for_chat, chat_link } = {}) {
  const t = str(text, 500), short = str(title, 60);
  if (!project || !t) throw bad('project and text are required.');
  const { sections, chats } = await loadAll();
  const projects = sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s));
  const s = findProject(projects, project);
  if (!s) return { error: `No project called "${project}". Projects: ${projects.map((x) => x.name).join(', ')}` };
  const d = { ...docOf(s) }, plans = Array.isArray(d.plans) ? [...d.plans] : [];
  if (plans.some((p) => String(p.text).toLowerCase() === t.toLowerCase())) return { ok: true, project: s.name, duplicate: true, plans: plans.length };
  const id = chatIdFrom(chat_link);
  const plan = { id: uid(), ...(short ? { title: short } : {}), text: t, by: 'claude', added: nowISO(), for: str(for_chat, 80) || nextChatName(s, chats), from: id ? `https://claude.ai/chat/${id}` : '' };
  plans.push(plan);
  d.plans = plans; d.updated_at = nowISO();
  await q(db().from(T.sections).update({ doc: cleanDoc(d) }).eq('id', s.id));
  return { ok: true, project: s.name, saved: plan.title || plan.text, for: plan.for, plans: plans.length };
}

// Change Queue (threads-61): the "Build Change" shortcut adds one queued change (no AI).
// threads-64: the project name comes from dictation now, so match it loosely ("high roll" → Highroll, "thread" → Threads).
const normName = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
function editDist(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return d[b.length];
}
export function matchSpoken(projects, said) {
  const w = normName(said); if (!w) return null;
  const names = (s) => [s.name, slugOf(s), ...(docOf(s).aliases || [])].map(normName).filter(Boolean);
  const live = projects.filter((s) => normTier(s.status) !== 'archived');
  const building = (s) => normTier(s.status) === 'building' ? 0 : 1;
  let best = null;
  for (const s of live) for (const n of names(s)) {
    let score = n === w ? 0 : (w.length >= 4 && (n.startsWith(w) || w.startsWith(n)) ? 1 : null);
    if (score === null) { const d = editDist(n, w); if (d <= Math.max(1, Math.floor(Math.max(n.length, w.length) / 4))) score = 1 + d; }
    if (score === null) continue;
    const rank = score * 2 + building(s);
    if (!best || rank < best.rank) best = { s, rank };
  }
  return best ? best.s : null;
}
export async function queueChange({ project, text } = {}) {
  const t = str(text, 4000); // threads-65: long voice memos fit
  if (!project || !t) throw bad('project and text are required.');
  const { sections, chats } = await loadAll();
  const projects = sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s));
  const s = findProject(projects, project) || matchSpoken(projects, project);
  if (!s) return { error: `No project called "${project}".` };
  const d = { ...docOf(s) }, plans = Array.isArray(d.plans) ? [...d.plans] : [];
  plans.push({ id: uid(), text: t, by: 'shortcut', added: nowISO(), for: nextChatName(s, chats), from: '', queued: true });
  d.plans = plans; d.updated_at = nowISO();
  await q(db().from(T.sections).update({ doc: cleanDoc(d) }).eq('id', s.id));
  return { ok: true, project: s.name, queued: plans.filter((p) => p.queued).length };
}
// Building projects, most recently built first (the shortcut's project list).
export async function buildingNames() {
  const { sections } = await loadAll();
  return sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s) && normTier(s.status) === 'building')
    .sort((a, b) => String(docOf(b).sync?.build_at || docOf(b).updated_at || '').localeCompare(String(docOf(a).sync?.build_at || docOf(a).updated_at || ''))).map((s) => s.name);
}

// Change Queue (threads-58): a chat that built the queued changes clears them (all, or the ids it built).
// threads-71: saved plans can be checked off the same way, but only by id. Everything cleared is kept in queue_done.
export async function clearQueue({ project, ids, build } = {}) {
  if (!project) throw bad('project is required.');
  const { sections } = await loadAll();
  const projects = sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s));
  const s = findProject(projects, project);
  if (!s) return { error: `No project called "${project}". Projects: ${projects.map((x) => x.name).join(', ')}` };
  const d = { ...docOf(s) }, plans = Array.isArray(d.plans) ? d.plans : [];
  const want = Array.isArray(ids) ? new Set(ids.map(String)) : null; // an empty list clears nothing
  const gone = plans.filter((p) => (want ? want.has(String(p.id)) : p.queued));
  const left = (l) => ({ left_queued: l.filter((p) => p.queued).length, left_plans: l.filter((p) => !p.queued).length });
  if (!gone.length) return { ok: true, project: s.name, cleared: 0, ...left(plans) };
  const at = nowISO(), used = gone.filter((p) => p.queued).length;
  d.plans = plans.filter((p) => !gone.includes(p));
  d.queue_done = [...gone.map((p) => ({ id: p.id, ...(p.title ? { title: p.title } : {}), text: p.text, added: p.added, at, build: str(build, 60), ...(p.title ? { title: p.title } : {}), ...(p.by ? { by: p.by } : {}), ...(p.queued ? { queued: true } : {}) })), ...(Array.isArray(d.queue_done) ? d.queue_done : [])].slice(0, 30);
  if (used) d.queue_used = { at, n: used, build: str(build, 60), by: 'claude' };
  d.updated_at = at;
  await q(db().from(T.sections).update({ doc: cleanDoc(d) }).eq('id', s.id));
  return { ok: true, project: s.name, cleared: gone.length, items: gone.map((p) => p.text), ...left(d.plans) };
}

// threads-71: what's waiting on a project, handed to every chat that touches it so nothing sits there unseen.
export const waitingOf = (d) => ({
  queued_changes: (d.plans || []).filter((p) => p.queued).map((p) => ({ id: p.id, ...(p.title ? { title: p.title } : {}), text: p.text, added: p.added, ...(p.sent_to ? { picked_up_by: p.sent_to } : {}) })),
  plans: (d.plans || []).filter((p) => !p.queued).map((p) => ({ id: p.id, ...(p.title ? { title: p.title } : {}), text: p.text, for: p.for, added: p.added })),
});
export const WAITING_NOTE = 'CHECK THIS BEFORE NEW WORK. queued_changes: tell Joe what is queued in one short line, then add them to this chat\'s scope (scope chat) or to the current build (build chat) unless he says otherwise; if one is garbled or unclear, ask him about that one. plans: ideas for later; name the ones that fit what he is asking for and offer to include them. When an item has shipped (or, in a scope chat, is written into the scope doc), or Joe drops it, call threads_clear_queue with its id so it never sits here twice.';
// A chat started on this project: mark its queue as picked up by that chat, and return what's waiting.
export async function pickUp(project, chat) {
  const { sections } = await loadAll();
  const s = findProject(sections.filter((x) => !x.parent_id && !x.is_inbox && !sysOf(x)), project);
  if (!s) return null;
  const d = { ...docOf(s) }, name = str(chat, 80);
  if (name && (d.plans || []).some((p) => p.queued && p.sent_to !== name)) {
    const at = nowISO();
    d.plans = d.plans.map((p) => (p.queued && p.sent_to !== name ? { ...p, sent_at: at, sent_to: name } : p));
    await q(db().from(T.sections).update({ doc: cleanDoc(d) }).eq('id', s.id));
  }
  const w = waitingOf(d);
  return w.queued_changes.length || w.plans.length ? w : null;
}

// Move a project to another tier (threads-34). Only when Joe asked or confirmed in the chat (the connector says so).
// Leaves doc.tier_moved so the app can show "Moved by Claude" with Undo.
const TIER_WORDS = { building: 'building', active: 'building', shipped: 'shipped', ship: 'shipped', live: 'shipped', done: 'shipped',
  hold: 'hold', 'on hold': 'hold', onhold: 'hold', paused: 'hold', parked: 'hold', backlog: 'backlog', archived: 'archived', archive: 'archived' };
export const tierWord = (v) => TIER_WORDS[String(v || '').trim().toLowerCase().replace(/[_-]+/g, ' ')] || null;
export async function moveTier({ project, tier } = {}) {
  const t = tierWord(tier);
  if (!t) return { error: 'tier must be Building, Shipped, On Hold, Backlog or Archived.' };
  const { sections } = await loadAll();
  const projects = sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s));
  const s = findProject(projects, project);
  if (!s) return { error: `No project called "${project}".` };
  const from = normTier(s.status);
  if (from === t) return { project: s.name, tier: t, unchanged: true };
  const at = nowISO(), d = { ...docOf(s), tier_moved: { from, to: t, at } };
  delete d.hold_rank; // the On Hold order only counts while it's On Hold
  await q(db().from(T.sections).update({ status: t, position: Math.max(0, ...projects.map((x) => x.position || 0)) + 1, activated_at: at, archived_at: null, doc: cleanDoc(d) }).eq('id', s.id));
  return { project: s.name, from, to: t };
}

// threads-75: On Hold order. rank 1 = Pick This Up Next; the others shift down. 0 takes it out of the order.
export async function rankHold({ project, rank } = {}) {
  const { sections } = await loadAll();
  const projects = sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s)), s = findProject(projects, project);
  if (!s) return { error: `No project called "${project}".` };
  if (normTier(s.status) !== 'hold') return { error: `${s.name} isn't On Hold, so it has no place in that order.` };
  const list = projects.filter((x) => x !== s && normTier(x.status) === 'hold' && +docOf(x).hold_rank > 0).sort((a, b) => docOf(a).hold_rank - docOf(b).hold_rank);
  const r = Math.round(+rank) || 0;
  if (r > 0) list.splice(Math.min(r, list.length + 1) - 1, 0, s);
  const save = async (x, n) => { const d = { ...docOf(x) }; if ((+d.hold_rank || 0) === n) return; if (n) d.hold_rank = n; else delete d.hold_rank; await q(db().from(T.sections).update({ doc: cleanDoc(d) }).eq('id', x.id)); };
  if (r <= 0) await save(s, 0);
  for (let i = 0; i < list.length; i++) await save(list[i], i + 1);
  return { on_hold_order: list.map((x, i) => `${i + 1}. ${x.name}`) };
}
// threads-75: does this project's current chat have its real link yet?
export async function chatLinkMissing(project) {
  const { sections, chats } = await loadAll();
  const s = findProject(sections.filter((x) => !x.parent_id && !x.is_inbox && !sysOf(x)), project), sy = docOf(s).sync || {};
  if (!s || !sy.current_chat || sy.chat_url) return false;
  return !chats.some((c) => c.section_id === s.id && c.chat_uuid && String(c.name).toLowerCase() === String(sy.current_chat).toLowerCase());
}

// Short read-only view for Claude: where every project stands (no secrets live in Threads anyway).
export async function status(projectName) {
  const { sections, chats, settings } = await loadAll();
  const projects = sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s));
  const one = projectName ? findProject(projects, projectName) : null;
  const sectors = sectorList(settings.sectors), secName = (s) => (sectors.find((x) => x.id === sectorIdOf(docOf(s))) || { name: sectorIdOf(docOf(s)) }).name;
  const brief = (s) => {
    const d = docOf(s), sy = d.sync || {};
    return { name: s.name, slug: slugOf(s), tier: normTier(s.status), status: d.status || null, build: sy.build || null, deployed: sy.deployed ?? null,
      now: d.now || null, next: d.next || null, next_owner: sy.next_owner || null, current_chat: sy.current_chat || null, ...(sy.chat_url ? { chat_link: sy.chat_url } : {}), ...(d.hold_rank ? { on_hold_order: d.hold_rank } : {}), updates_in_chat: sy.updates_in_chat ?? null,
      synced_at: sy.synced_at || null, sector: secName(s), ...((docOf(s).ai_updates || []).some((u) => !u.picked) ? { ai_updates_waiting: (docOf(s).ai_updates || []).filter((u) => !u.picked).length } : {}), ...(docOf(s).aliases?.length ? { aliases: docOf(s).aliases } : {}), gaps: (sy.gaps || []).map((g) => g.text), plans: (d.plans || []).filter((p) => !p.queued).length, ...((d.plans || []).some((p) => p.queued) ? { queued_changes: (d.plans || []).filter((p) => p.queued).length } : {}),
      ...(d.parent ? { parent: d.parent } : {}), ...(projects.some((x) => docOf(x).parent === slugOf(s)) ? { sub_projects: projects.filter((x) => docOf(x).parent === slugOf(s)).map((x) => x.name) } : {}) };
  };
  if (projectName && !one) return { error: `No project called "${projectName}". Projects: ${projects.map((s) => s.name).join(', ')}` };
  if (one) {
    const d = docOf(one), ids = new Set([one.id, ...sections.filter((s) => s.parent_id === one.id).map((s) => s.id)]);
    return { ...brief(one), ...waitingOf(d), ...((d.plans || []).length ? { waiting_note: WAITING_NOTE } : {}), ...(d.timeline?.length ? { timeline: d.timeline } : {}), ...(d.now_pin ? { building_now: 'pinned' } : {}), links: d.links || [], recent_builds: (d.sync?.builds || []).slice(0, 10),
      chats: chats.filter((c) => ids.has(c.section_id) && !c.archived_at).map((c) => ({ title: c.name, link: c.chat_uuid ? `https://claude.ai/chat/${c.chat_uuid}` : c.url })),
      stack: (d.tools || []).map((t) => t.name), env_names: (d.env || []).map((e) => e.name) };
  }
  const inboxSec = sections.find((s) => s.is_inbox), triMap = settings.triage?.chats || {};
  const inboxChats = inboxSec ? chats.filter((c) => c.section_id === inboxSec.id && !c.archived_at).map((c) => ({ title: c.name, link: c.chat_uuid ? `https://claude.ai/chat/${c.chat_uuid}` : c.url, suggested_home: triMap[c.id]?.to || null })) : [];
  return { last_synced: settings.sync?.last_synced || null, inbox: inboxChats, projects: projects.sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map(brief) };
}
