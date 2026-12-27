// Cleans project docs before they're stored: no passwords, keys, tokens or env values.
// Shared by api/data.js (the app) and api/_lib/apply.js (the Threads connector).
// Project doc v2: status, now, next, details, tools, accounts (where logins live in
// 1Password, never the secret), env (names + where set, never values), links, notes.
// Older v1 docs (summary, string tools) are still accepted.
const str = (v, n) => String(v ?? '').trim().slice(0, n);
const URLRE = /^https?:\/\//i;
const OPRE = /^(https:\/\/(start|my)\.1password\.(com|ca|eu)\/|onepassword:\/\/)/i;
const CHATRE = /^https:\/\/claude\.ai\/chat\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// threads-75: a change's short name (one line in the app) and who added it: app | shortcut | claude.
const planExtra = (x) => ({ ...(str(x?.title, 60) ? { title: str(x.title, 60) } : {}), ...(['app', 'shortcut', 'claude'].includes(x?.by) ? { by: x.by } : {}) });
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
// Setup checks (threads-18): true = confirmed, false = missing, left out = not checked yet.
const tri = (v) => (v === true || /^(yes|true|confirmed|ok|set)$/i.test(String(v ?? '')) ? true : v === false || /^(no|false|missing)$/i.test(String(v ?? '')) ? false : null);
function checks(e, keys) {
  const o = {};
  for (const k of keys) { const t = tri(e?.[k]); if (t !== null) o[k] = t; }
  const c = str(e?.checked, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(c)) o.checked = c;
  return o;
}
// A sync that resends env/accounts without checks keeps the ones Joe already set (matched by name).
export function carryChecks(oldL, newL, keys) {
  const m = new Map((Array.isArray(oldL) ? oldL : []).map((e) => [String(e?.name || '').toLowerCase(), e]));
  return (Array.isArray(newL) ? newL : []).map((e) => {
    const o = m.get(String(e?.name || '').toLowerCase());
    if (!o || !e || typeof e !== 'object') return e;
    const x = { ...e };
    for (const k of [...keys, 'checked']) if (!(k in x) && k in o) x[k] = o[k];
    return x;
  });
}
export function cleanDoc(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return {};
  const o = {};
  if ('status' in d) o.status = str(d.status, 24);
  if ('now' in d) o.now = str(d.now, 400);
  if ('next' in d) o.next = str(d.next, 400);
  if ('summary' in d) o.summary = str(d.summary, 1500);
  if ('details' in d) o.details = list(d.details, 12).map((x) => str(x, 200)).filter(Boolean);
  if ('notes' in d) o.notes = list(d.notes, 30).map((x) => str(x, 300)).filter(Boolean);
  if ('tools' in d) o.tools = list(d.tools, 40).map((t) => (typeof t === 'string' ? { name: str(t, 60), role: '', url: '' }
    : { name: str(t?.name, 60), role: str(t?.role, 120), url: URLRE.test(str(t?.url, 500)) ? str(t.url, 500) : '' })).filter((t) => t.name);
  if ('accounts' in d) o.accounts = list(d.accounts, 40).map((a) => ({ name: str(a?.name, 80), item: str(a?.item, 120), vault: str(a?.vault, 60),
    link: OPRE.test(str(a?.link, 600)) ? str(a.link, 600) : '', ...checks(a, ['op']) })).filter((a) => a.name);
  if ('env' in d) o.env = list(d.env, 60).map((e) => ({ name: str(String(e?.name ?? '').split('=')[0], 80), where: str(e?.where, 60), ...checks(e, ['vercel', 'op']) })).filter((e) => e.name);
  if ('links' in d) o.links = list(d.links, 40).map((l) => ({ label: str(l?.label, 60), url: str(l?.url, 500) })).filter((l) => URLRE.test(l.url));
  if ('updated_at' in d) o.updated_at = str(d.updated_at, 40);
  if ('sync' in d) o.sync = cleanSync(d.sync);
  if ('nudge_snooze' in d && d.nudge_snooze && typeof d.nudge_snooze === 'object') { // Tier Nudge "Keep" (threads-26): {kind: until ISO}
    o.nudge_snooze = {};
    for (const k of ['paused', 'idle', 'plan']) if (iso(d.nudge_snooze[k])) o.nudge_snooze[k] = iso(d.nudge_snooze[k]);
  }
  if (d.tier_moved && typeof d.tier_moved === 'object') { // threads-34: last tier move made by Claude, for the app's Undo toast
    const tm = d.tier_moved, T5 = ['building', 'shipped', 'hold', 'backlog', 'archived'], at = Date.parse(tm.at);
    if (T5.includes(tm.from) && T5.includes(tm.to) && Number.isFinite(at)) o.tier_moved = { from: tm.from, to: tm.to, at: new Date(at).toISOString(), ...(tm.seen ? { seen: true } : {}) };
  }
  if ('live_ignore' in d) o.live_ignore = str(d.live_ignore, 60); // Ignore a Version Mismatch until the live version changes (threads-28)
  // Plans (threads-27): ideas saved for a project's next build chat. Text only.
  if ('plans' in d) o.plans = list(d.plans, 50).map((x) => ({ id: str(x?.id, 40), text: str(x?.text, 4000), added: iso(x?.added) || null, ...(iso(x?.sent_at) ? { sent_at: iso(x.sent_at) } : {}), ...(x?.sent_to ? { sent_to: str(x.sent_to, 80) } : {}),
    for: str(x?.for, 80), from: /^https:\/\/claude\.ai\/chat\/[0-9a-f-]{36}$/i.test(str(x?.from, 80)) ? str(x.from, 80) : '',
    ...planExtra(x), ...(x?.queued ? { queued: true } : {}) })).filter((x) => x.id && x.text); // queued (threads-58): a Change Queue item
  // threads-71: queued changes and plans a chat checked off, kept so they can be put back.
  if (Array.isArray(d.queue_done)) o.queue_done = list(d.queue_done, 30).map((x) => ({ id: str(x?.id, 40), text: str(x?.text, 4000), added: iso(x?.added) || null, at: iso(x?.at) || null, build: str(x?.build, 60), ...planExtra(x), ...(x?.queued ? { queued: true } : {}) })).filter((x) => x.id && x.text);
  if (+d.hold_rank > 0) o.hold_rank = Math.min(99, Math.round(+d.hold_rank)); // threads-75: order inside On Hold (1 = pick this up next)
  if (iso(d.queue_snooze)) o.queue_snooze = iso(d.queue_snooze); // threads-65: "Not Yet" on the Home queue check
  // Change Queue (threads-58): when a build chat last used the queue.
  if (d.queue_used && typeof d.queue_used === 'object' && iso(d.queue_used.at)) o.queue_used = { at: iso(d.queue_used.at), n: Math.max(0, Math.min(50, +d.queue_used.n || 0)), build: str(d.queue_used.build, 60), by: str(d.queue_used.by, 20) };
  // Sub-projects (threads-32): the parent project's slug ("" = top level).
  if ('parent' in d) { const p = str(d.parent, 40).toLowerCase().replace(/[^a-z0-9-]/g, ''); if (p) o.parent = p; }
  // Sector registry (threads-41): the project's sector id (none = Builds) and its old names (rename-safe lookups).
  if ('sector' in d) { const x = str(d.sector, 40).toLowerCase().replace(/[^a-z0-9-]/g, ''); if (x) o.sector = x; }
  if ('aliases' in d) { const a = list(d.aliases, 12).map((x) => str(x, 80)).filter(Boolean); if (a.length) o.aliases = [...new Set(a)]; }
  // AI Updates (threads-42): what another AI did on this project, for Claude to pick up.
  if ('ai_updates' in d) o.ai_updates = list(d.ai_updates, 30).map((u) => ({ id: str(u?.id, 40).replace(/[^a-z0-9-]/gi, ''), at: iso(u?.at) || null,
    ai: ['claude', 'muse', 'gemini', 'chatgpt', 'other'].includes(u?.ai) ? u.ai : 'other', done: str(u?.done, 600), next: str(u?.next, 400), notes: str(u?.notes, 1200),
    ...(u?.picked ? { picked: true, picked_at: iso(u?.picked_at) || null } : {}) })).filter((u) => u.id && u.done);
  // Timeline (threads-36): optional dated milestones. date YYYY-MM-DD, time HH:MM (optional), done.
  if ('timeline' in d) o.timeline = cleanTimeline(d.timeline);
  // Building Now (threads-36): pinned by Joe, or an auto entry hidden until the next build.
  if ('now_pin' in d) { if (d.now_pin === true) o.now_pin = true; }
  if ('now_hide' in d && iso(d.now_hide)) o.now_hide = iso(d.now_hide);
  if (['ideas', 'general', 'shortcuts', 'sync'].includes(d.system)) o.system = d.system; // system folders (threads-10)
  return o;
}

export function cleanTimeline(v) {
  return list(v, 30).map((x) => {
    const date = str(x?.date, 10), time = str(x?.time, 5);
    return { id: str(x?.id, 40).replace(/[^a-z0-9-]/gi, '') || ('m' + Math.random().toString(36).slice(2, 10)), text: str(x?.text, 120),
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '', ...(/^\d{2}:\d{2}$/.test(time) ? { time } : {}), ...(x?.done ? { done: true } : {}) };
  }).filter((x) => x.text);
}

// Data from `sync threads` / `sync <project>` (threads_sync v2). Text only, no secrets.
export const iso = (v) => { const t = Date.parse(v); return Number.isFinite(t) ? new Date(t).toISOString() : null; };
const int = (v, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : null; };
function cleanSync(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return {};
  const o = {};
  if ('slug' in x) o.slug = str(x.slug, 40).toLowerCase().replace(/[^a-z0-9-]/g, '');
  if ('build' in x) o.build = str(x.build, 40);
  if ('build_n' in x) o.build_n = int(x.build_n, 9999);
  if ('deployed' in x) o.deployed = x.deployed === null ? null : !!x.deployed;
  if ('next_owner' in x) o.next_owner = str(x.next_owner, 20).toLowerCase();
  if ('last_activity' in x) o.last_activity = iso(x.last_activity);
  if ('synced_at' in x) o.synced_at = iso(x.synced_at);
  if ('build_at' in x) o.build_at = iso(x.build_at); // threads-36: last update from a build chat (Building Now)
  // Your Move (threads-26): when the current next step appeared, and the step Joe checked off.
  if ('next_since' in x) o.next_since = iso(x.next_since);
  if ('next_done_at' in x) o.next_done_at = iso(x.next_done_at);
  if ('next_done_text' in x) o.next_done_text = str(x.next_done_text, 400);
  if ('current_chat' in x) o.current_chat = str(x.current_chat, 80);
  if (CHATRE.test(str(x.chat_url, 80))) o.chat_url = str(x.chat_url, 80); // threads-75: the current chat's real link
  if (+x.chat_n > 0) o.chat_n = int(x.chat_n, 999); // highest "Build N" chat so far
  if ('updates_in_chat' in x) o.updates_in_chat = int(x.updates_in_chat, 99);
  if ('is_new' in x) o.is_new = !!x.is_new;
  if ('docs' in x && x.docs && typeof x.docs === 'object') o.docs = { scope: !!x.docs.scope, log: !!x.docs.log, carryover: !!x.docs.carryover };
  if ('gaps' in x) o.gaps = list(x.gaps, 30).map((g) => ({ check: str(g?.check, 30).toLowerCase(), text: str(g?.text, 200), fix: str(g?.fix, 1500) })).filter((g) => g.text);
  if ('builds' in x) o.builds = list(x.builds, 60).map((b) => ({ n: int(b?.n, 9999), date: str(b?.date, 10), summary: str(b?.summary, 200) })).filter((b) => b.summary || b.n !== null);
  return o;
}

export const cleanDocExport = cleanDoc;
