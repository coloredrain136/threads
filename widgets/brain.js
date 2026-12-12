// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-purple; icon-glyph: brain;
//
// Brain (brain-2) · Scriptable · Hub Rebuild step 8
// brain-2: Duo extra large (~312x510, measured from Joe's screenshot Dec 10) fills its box. Scriptable reports it as
//   extraLarge; if it doesn't on the Duo, add "xl" to the Parameter (e.g. "balances xl"). The menu shows the last size a widget saw.
// Joe's Builds + Money widgets, read from the brain at zerogee.dev (one feed per sector, key BRAIN_WIDGET_KEY).
// Replaces Build Status (builds.js), which read the old threads-dun-two host.
// Long-press the widget → Edit Widget → Parameter:
//   Builds  current · active · health · next · live · shipped
//   Money   week (Left Till Payday) · balances · paycheck (where your next check goes)
// Every mode works at small, medium and large, and on the lock screen (rectangle, circle, inline).
// Blank: small = week, medium = current, large = active. On the Today View add " tv" (e.g. "week tv"). Extra large: " xl" if it draws small.
// First run: open Brain in Scriptable → Set Brain Key → paste BRAIN_WIDGET_KEY from 1Password.

const VERSION = 'brain-2';
const BRAIN = 'https://zerogee.dev';
const KEY = 'brain_widget_key';
const REFRESH_MIN = 15;
const THREADS = 'https://threads.zerogee.dev';
const LEDGER = 'https://ledger.zerogee.dev';

/* ---------------- Look (Build Status / Pocket dark) ---------------- */
const C = {
  bg: new Color('#1C1C1E'), tile: new Color('#2C2C2E'), text: Color.white(), dim: new Color('#8E8E93'), sub: new Color('#A1A1A6'),
  ok: new Color('#30D158'), waiting: new Color('#FF9F0A'), stuck: new Color('#FF453A'), unknown: new Color('#8E8E93'),
  you: new Color('#FFD60A'), line: new Color('#3A3A3C'), gold: new Color('#FFD60A'), amber: new Color('#FF9F0A'), red: new Color('#FF453A'),
  green: new Color('#30D158'), blue: new Color('#64D2FF'), purple: new Color('#BF5AF2'), accent: new Color('#5B8CFF')
};
const ACCT_COLOR = { spending: C.green, bills: C.blue, savings: C.purple, card: C.amber };

/* ---------------- Box sizes (duo-skill v1 §6) ---------------- */
const BOX_HOME = (function () {
  let a = 0, b = 0; try { const z = Device.screenSize(); a = Math.min(z.w, z.h); b = Math.max(z.w, z.h); } catch (e) {}
  if (a === 466 && b === 678) return { small: { w: 156, h: 156 }, medium: { w: 333, h: 156 }, large: { w: 333, h: 353 } }; // Duo closed
  if (a === 430 && b === 932) return { small: { w: 170, h: 170 }, medium: { w: 364, h: 170 }, large: { w: 364, h: 382 } };
  return { small: { w: 146, h: 146 }, medium: { w: 312, h: 146 }, large: { w: 312, h: 330 } }; // Duo open / unknown: smallest, nothing crops
})();
const BOX_TV = { small: { w: 158, h: 158 }, medium: { w: 336, h: 158 }, large: { w: 336, h: 356 } };
const XL = { w: 312, h: 510 }; // brain-2: Duo extra large, drawn with the large layouts stretched to this height
let BOX = BOX_HOME;
const fam3 = (f) => (f === 'small' || f === 'large' ? f : f === 'extraLarge' ? 'large' : 'medium');
const box = (f) => BOX[fam3(f)];

/* ---------------- Helpers ---------------- */
function txt(s, v, size, color, weight, lines, min) {
  const t = s.addText(String(v == null ? '' : v));
  t.font = weight === 'bold' ? Font.semiboldSystemFont(size) : weight === 'heavy' ? Font.boldRoundedSystemFont(size) : weight === 'round' ? Font.semiboldRoundedSystemFont(size) : weight === 'medium' ? Font.mediumSystemFont(size) : Font.systemFont(size);
  t.textColor = color || C.text; t.lineLimit = lines || 1; if (min) t.minimumScaleFactor = min;
  return t;
}
function dot(s, color, size) { const d = s.addStack(); d.size = new Size(size || 7, size || 7); d.cornerRadius = (size || 7) / 2; d.backgroundColor = color; return d; }
function bar(s, color, h) { const b = s.addStack(); b.size = new Size(4, h || 18); b.cornerRadius = 2; b.backgroundColor = color; return b; }
function sym(s, name, color, size) { const sf = SFSymbol.named(name); if (!sf) return; sf.applyFont(Font.semiboldSystemFont(size || 13)); const i = s.addImage(sf.image); i.imageSize = new Size(size || 13, size || 13); i.tintColor = color || C.text; }
function header(w, icon, title, right, color, rightColor) {
  const h = w.addStack(); h.centerAlignContent();
  sym(h, icon, color || C.text); h.addSpacer(5); txt(h, title, 13, color || C.text, 'bold');
  if (right) { h.addSpacer(); txt(h, right, 11, rightColor || C.dim, null, 1, 0.8); }
  w.addSpacer(6);
}
function divider(w) { const l = w.addStack(); l.size = new Size(0, 0.5); l.backgroundColor = C.line; l.addSpacer(); }
const money = (n) => (n == null || isNaN(n) ? '—' : '$' + Math.round(Math.abs(Number(n))).toLocaleString('en-US'));
function ago(iso) {
  const t = Date.parse(iso || ''); if (!t) return 'never';
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 1) return 'just now'; if (m < 60) return m + 'm ago';
  const h = Math.round(m / 60); return h < 24 ? h + 'h ago' : Math.round(h / 24) + 'd ago';
}
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dayWord(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00'), t = new Date(); t.setHours(12, 0, 0, 0);
  const n = Math.round((d - t) / 864e5);
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 1 && n < 7 ? WD[d.getDay()] : MO[d.getMonth()] + ' ' + d.getDate();
}
function asOf(iso) { const t = Date.parse(iso || ''); if (!t) return ''; const d = new Date(t); let h = d.getHours(); const ap = h < 12 ? 'AM' : 'PM'; h = h % 12 || 12; return 'As of ' + (d.toDateString() === new Date().toDateString() ? '' : MO[d.getMonth()] + ' ' + d.getDate() + ', ') + h + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + ap; }

/* ---------------- Feed (cached for offline) ---------------- */
const fm = FileManager.local();
const cachePath = (s) => fm.joinPath(fm.documentsDirectory(), 'brain-' + s + '.json');
async function feed(s) {
  const key = Keychain.contains(KEY) ? Keychain.get(KEY) : '';
  const cached = fm.fileExists(cachePath(s)) ? JSON.parse(fm.readString(cachePath(s))) : null;
  if (!key) return { error: 'Open Brain in Scriptable and tap Set Brain Key.' };
  try {
    const r = new Request(BRAIN + '/api/widget?s=' + s);
    r.headers = { 'x-brain-key': key }; r.timeoutInterval = 12;
    const j = await r.loadJSON();
    const code = r.response && r.response.statusCode;
    if (code === 401) return { error: 'Brain key didn\'t work. Open Brain in Scriptable → Set Brain Key.' };
    if (code !== 200 || !j || j.error) throw new Error((j && (j.message || j.error)) || 'HTTP ' + code);
    fm.writeString(cachePath(s), JSON.stringify({ at: Date.now(), j }));
    return { j };
  } catch (e) {
    if (cached) return { j: cached.j, offline: 'Offline · from ' + ago(new Date(cached.at).toISOString()) };
    return { error: 'Can\'t reach the brain right now.' };
  }
}
function footer(w, note) { if (!note) return; w.addSpacer(2); txt(w, note, 10, C.dim); }
function message(w, icon, title, msg) { header(w, icon, title); txt(w, msg, 12, C.dim, null, 3); w.addSpacer(); }

/* ================= BUILDS (Build Status look) ================= */
const HEALTH_LABEL = { ok: 'Healthy', waiting: 'Waiting on You', stuck: 'Stuck', unknown: 'Not Synced' };
const projUrl = (d, p) => (d.app_url || THREADS) + '/?p=' + encodeURIComponent(p.slug);
const whoWord = (p) => (p.next_owner === 'joe' ? 'You' : p.next_owner === 'claude' ? 'Claude' : '');
const fitN = (f, rowH, used) => Math.max(1, Math.floor((box(f).h - 26 - used) / rowH));

function currentWidget(w, d, f, off) {
  const p = d.projects[0];
  if (!p) return message(w, 'hammer.fill', 'Build Status', 'Nothing in Building. Drag a project into Building in Threads.');
  w.url = projUrl(d, p);
  if (f === 'small') {
    const h = w.addStack(); h.centerAlignContent(); sym(h, 'hammer.fill', C.text, 12); h.addSpacer(4); txt(h, p.name, 14, C.text, 'bold', 1, 0.7);
    w.addSpacer(2);
    const s = w.addStack(); s.centerAlignContent(); dot(s, C[p.health] || C.unknown); s.addSpacer(4); txt(s, p.build || p.status || '', 11, C.dim);
    w.addSpacer(6);
    txt(w, whoWord(p) ? whoWord(p) + ' Next' : 'Next', 10, p.next_owner === 'joe' ? C.you : C.dim, 'medium');
    txt(w, p.next || '—', 12, C.text, null, 4, 0.8);
    w.addSpacer(); footer(w, off); return;
  }
  const h = w.addStack(); h.centerAlignContent();
  sym(h, 'hammer.fill'); h.addSpacer(5); txt(h, p.name, 15, C.text, 'bold'); h.addSpacer(); txt(h, p.build || '', 11, C.dim);
  w.addSpacer(4);
  const s = w.addStack(); s.centerAlignContent();
  dot(s, C[p.health] || C.unknown); s.addSpacer(5);
  txt(s, [p.status || HEALTH_LABEL[p.health], 'active ' + ago(p.last_activity)].join(' · '), 11, C.dim);
  w.addSpacer(6); divider(w); w.addSpacer(5);
  const big = f === 'large';
  const n = w.addStack(); n.layoutVertically();
  txt(n, 'Now', 10, C.dim, 'medium'); txt(n, p.now || '—', big ? 14 : 12, C.text, null, big ? 3 : 1);
  w.addSpacer(big ? 8 : 4);
  const x = w.addStack(); x.layoutVertically();
  txt(x, whoWord(p) ? whoWord(p) + ' Next' : 'Next', 10, p.next_owner === 'joe' ? C.you : C.dim, 'medium');
  txt(x, p.next || '—', big ? 14 : 12, C.text, null, big ? 3 : 1);
  if (big) {
    w.addSpacer(10); divider(w); w.addSpacer(6);
    if (p.current_chat) { txt(w, 'Chat', 10, C.dim, 'medium'); txt(w, p.current_chat + (p.updates_in_chat != null ? ' · ' + p.updates_in_chat + ' of ~10 updates' : ''), 12, C.text); w.addSpacer(6); }
    const mine = d.shipped_week.filter((b) => b.slug === p.slug).slice(0, 3);
    if (mine.length) { txt(w, 'Shipped This Week', 10, C.dim, 'medium'); mine.forEach((b) => txt(w, b.build + ' · ' + (b.summary || ''), 12, C.text)); }
    if (box(f).h > 400) { // brain-2: extra large lists the other Building projects too
      const rest = d.projects.slice(1, 6);
      if (rest.length) {
        w.addSpacer(10); divider(w); w.addSpacer(6); txt(w, 'Also Building', 10, C.dim, 'medium'); w.addSpacer(3);
        rest.forEach((q, i) => { if (i) w.addSpacer(4); const r = w.addStack(); r.centerAlignContent(); r.url = projUrl(d, q); dot(r, C[q.health] || C.unknown); r.addSpacer(6); txt(r, q.name, 12, C.text, 'medium'); r.addSpacer(5); txt(r, q.build || '', 11, C.dim); r.addSpacer(); txt(r, whoWord(q), 11, q.next_owner === 'joe' ? C.you : C.dim, 'medium'); });
      }
    }
  }
  w.addSpacer(); footer(w, off);
}

function activeWidget(w, d, f, off) {
  const act = d.projects;
  w.url = d.app_url || THREADS;
  if (f === 'small') {
    header(w, 'square.stack.3d.up.fill', 'Active', String(act.length));
    act.slice(0, 4).forEach((p, i) => { if (i) w.addSpacer(3); const r = w.addStack(); r.centerAlignContent(); dot(r, C[p.health] || C.unknown, 6); r.addSpacer(5); txt(r, p.name, 12, C.text, 'medium', 1, 0.8); r.addSpacer(); txt(r, whoWord(p), 10, p.next_owner === 'joe' ? C.you : C.dim, 'medium'); });
    w.addSpacer(); footer(w, off); return;
  }
  header(w, 'square.stack.3d.up.fill', 'Active Builds', act.length + ' Building');
  if (!act.length) { txt(w, 'Nothing in Building. Drag a project into Building in Threads.', 12, C.dim, null, 2); return; }
  const rowH = f === 'large' ? 34 : 22, max = fitN(f, rowH, 26 + (off ? 14 : 0));
  const list = act.length > max ? act.slice(0, max - 1) : act;
  list.forEach((p, i) => {
    if (i) { w.addSpacer(3); divider(w); w.addSpacer(3); }
    const r = w.addStack(); r.centerAlignContent(); r.url = projUrl(d, p);
    dot(r, C[p.health] || C.unknown); r.addSpacer(6);
    const c = r.addStack(); c.layoutVertically();
    const t = c.addStack(); t.centerAlignContent(); txt(t, p.name, 12, C.text, 'medium'); t.addSpacer(5); txt(t, p.build || '', 11, C.dim);
    if (f === 'large' && p.next) txt(c, p.next, 10, C.dim, null, 1, 0.9);
    r.addSpacer();
    txt(r, whoWord(p), 11, p.next_owner === 'joe' ? C.you : C.dim, 'medium');
  });
  if (act.length > list.length) { w.addSpacer(3); txt(w, '+' + (act.length - list.length) + ' more in Threads', 10, C.dim); }
  w.addSpacer(); footer(w, off);
}

function tile(row, n, label, color) {
  const t = row.addStack(); t.layoutVertically(); t.backgroundColor = C.tile; t.cornerRadius = 12; t.setPadding(8, 9, 8, 9);
  txt(t, String(n), 22, color, 'bold'); txt(t, label, 10, C.dim, null, 2);
  t.addSpacer(); const pad = t.addStack(); pad.addSpacer();
}
function healthWidget(w, d, f, off) {
  const c = d.counts; w.url = d.app_url || THREADS;
  header(w, 'waveform.path.ecg', f === 'small' ? 'Health' : 'Builds Health', f === 'small' ? '' : c.shipped_week + ' shipped this week');
  const tiles = [[c.ok, 'Healthy', C.ok], [c.waiting, 'Waiting on You', C.waiting], [c.stuck, 'Stuck', C.stuck], [c.problems, c.problems ? 'Live Check · ' + d.live_problems[0].name : 'Live Check OK', c.problems ? C.stuck : C.ok]];
  if (f === 'small') {
    tiles.forEach(([n, l, col]) => { const r = w.addStack(); r.centerAlignContent(); txt(r, String(n), 15, col, 'bold'); r.addSpacer(6); txt(r, l, 11, C.dim, null, 1, 0.8); });
    w.addSpacer(); footer(w, off); return;
  }
  const rows = f === 'large' ? [tiles.slice(0, 2), tiles.slice(2)] : [tiles];
  rows.forEach((set, k) => { if (k) w.addSpacer(6); const row = w.addStack(); set.forEach((x, i) => { if (i) row.addSpacer(6); tile(row, x[0], x[1], x[2]); }); });
  if (f === 'large') {
    w.addSpacer(10); txt(w, 'Waiting on You', 10, C.you, 'medium'); w.addSpacer(3);
    d.projects.filter((p) => p.health === 'waiting').slice(0, 5).forEach((p) => { const r = w.addStack(); r.url = projUrl(d, p); txt(r, p.name, 12, C.text, 'medium'); r.addSpacer(6); txt(r, p.next || '', 11, C.dim, null, 1, 0.8); w.addSpacer(2); });
  }
  w.addSpacer(); footer(w, off);
}

function nextWidget(w, d, f, off) {
  const mine = d.projects.filter((p) => p.next && p.next_owner === 'joe');
  header(w, 'checklist', 'Do This Next', f === 'small' ? '' : mine.length ? String(mine.length) : '', C.text, C.you);
  if (!mine.length) { txt(w, 'Nothing waiting on you.', 12, C.dim, null, 2); w.url = d.app_url || THREADS; w.addSpacer(); return footer(w, off); }
  w.url = projUrl(d, mine[0]);
  const max = f === 'small' ? 2 : f === 'large' ? Math.max(2, fitN(f, 44, 26)) : 2;
  mine.slice(0, max).forEach((p, i) => {
    if (i) { w.addSpacer(3); divider(w); w.addSpacer(3); }
    const r = w.addStack(); r.layoutVertically(); r.url = projUrl(d, p);
    txt(r, p.name, 12, C.text, 'bold'); txt(r, p.next, 11, C.dim, null, f === 'medium' ? 1 : 2, 0.9);
  });
  w.addSpacer(); footer(w, off);
}

function liveWidget(w, d, f, off) {
  const list = d.live_problems; w.url = d.app_url || THREADS;
  header(w, 'antenna.radiowaves.left.and.right', 'Live Check', f === 'small' ? '' : 'checked ' + ago(d.last_checked), list.length ? C.stuck : C.ok);
  if (!list.length) { txt(w, 'All Apps Up', f === 'small' ? 18 : 22, C.ok, 'bold'); txt(w, 'Every live app matches its build', 12, C.dim, null, 2); w.addSpacer(); return footer(w, off); }
  const max = f === 'small' ? 3 : f === 'large' ? 9 : 4;
  list.slice(0, max).forEach((p, i) => {
    if (i) w.addSpacer(4);
    const r = w.addStack(); r.centerAlignContent(); if (p.url) r.url = p.url;
    bar(r, p.state === 'down' ? C.stuck : C.waiting, f === 'small' ? 14 : 20); r.addSpacer(7);
    const c = r.addStack(); c.layoutVertically();
    txt(c, p.name, 12, C.text, 'bold');
    if (f !== 'small') txt(c, p.state === 'down' ? 'Down' : 'Live ' + (p.version || '?') + ' · Threads says ' + (p.build || '?'), 10, C.dim, null, 1, 0.8);
    r.addSpacer();
    if (f === 'small') txt(r, p.state === 'down' ? 'Down' : 'Mismatch', 10, p.state === 'down' ? C.stuck : C.waiting, 'medium');
  });
  if (list.length > max) { w.addSpacer(3); txt(w, '+' + (list.length - max) + ' more', 10, C.dim); }
  w.addSpacer(); footer(w, off);
}

function shippedWidget(w, d, f, off) {
  const list = d.shipped_week; w.url = d.app_url || THREADS;
  header(w, 'shippingbox.fill', 'Shipped This Week', f === 'small' ? '' : list.length + ' Builds', C.ok);
  if (f === 'small') {
    txt(w, String(list.length), 30, C.ok, 'heavy'); txt(w, 'builds in 7 days', 11, C.dim);
    w.addSpacer(4);
    const by = {}; list.forEach((b) => { by[b.name] = (by[b.name] || 0) + 1; });
    Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 1).forEach(([n, k]) => txt(w, n + ' · ' + k, 11, C.text, 'medium', 1, 0.8));
    w.addSpacer(); return footer(w, off);
  }
  if (!list.length) { txt(w, 'Nothing shipped in the last 7 days.', 12, C.dim, null, 2); w.addSpacer(); return footer(w, off); }
  const max = fitN(f, f === 'large' ? 30 : 18, 22);
  list.slice(0, max).forEach((b, i) => {
    if (i) w.addSpacer(3);
    const r = w.addStack(); r.centerAlignContent(); r.url = THREADS + '/?p=' + encodeURIComponent(b.slug);
    const c = r.addStack(); c.layoutVertically();
    const t = c.addStack(); txt(t, b.build, 12, C.text, 'bold'); t.addSpacer(); txt(t, dayWord(b.date), 10, C.dim);
    if (f === 'large' && b.summary) txt(c, b.summary, 10, C.dim, null, 1, 0.85);
  });
  w.addSpacer(); footer(w, off);
}

/* ================= MONEY ================= */
function moneyBlocked(w, j, icon, title) {
  if (j.has) return false;
  message(w, icon, title, 'Waiting on Ledger. Open Ledger once (or wait for Muse\'s next post) and it fills in.');
  return true;
}
// This Week: Ledger's Left Till Payday (the $275 pot)
function weekWidget(w, j, f, off) {
  w.url = LEDGER;
  if (moneyBlocked(w, j, 'dollarsign.circle.fill', 'Left Till Payday')) return;
  const k = j.week, over = k.left < 0;
  const pay = k.guess && k.days === 0 ? 'Payday Today' : k.landed_today ? 'Paid Today · Fresh $' + k.size : 'Payday ' + dayWord(k.next);
  const big = (p, size) => { txt(p, over ? 'Over Till Payday' : 'Left Till Payday', 12, C.sub, 'round'); txt(p, money(over ? k.over : k.left), size, over ? C.amber : C.text, 'heavy', 1, 0.6); };
  const meter = (p, width) => {
    const used = Math.max(0, Math.min(1, (k.spent || 0) / (k.size || 275)));
    const b = p.addStack(); b.size = new Size(width, 5); b.cornerRadius = 2.5; b.backgroundColor = C.tile;
    const fill = b.addStack(); fill.size = new Size(Math.max(5, Math.round(width * used)), 5); fill.cornerRadius = 2.5; fill.backgroundColor = over ? C.amber : C.green; b.addSpacer();
  };
  const pill = (p) => { const s = p.addStack(); s.backgroundColor = new Color('#4a4320'); s.cornerRadius = 7; s.setPadding(3, 8, 3, 8); txt(s, pay, 11.5, C.gold, 'bold'); };
  const safeTxt = j.safe.amount == null ? '—' : j.safe.amount >= 0 ? money(j.safe.amount) : 'Short ' + money(j.safe.amount);
  const lines = (p) => {
    const L = [['Safe to Spend', safeTxt, j.safe.amount != null && j.safe.amount < 0 ? C.amber : null], ['Spending', money(j.safe.spending), j.safe.level === 'red' ? C.red : j.safe.level === 'amber' ? C.amber : null], ['Spent Since Payday', money(k.spent)], ['To Sort', String(j.asks || 0), j.asks ? C.amber : null]];
    return L;
  };
  if (f === 'small') {
    big(w, 26); w.addSpacer(3); meter(w, box('small').w - 30); w.addSpacer(5);
    const r = w.addStack(); txt(r, 'Spending', 11.5, C.sub); r.addSpacer(); txt(r, money(j.safe.spending), 12.5, C.text, 'round');
    w.addSpacer(); pill(w); footer(w, off); return;
  }
  const inner = box(f).w - 26, rightW = Math.min(172, Math.round((inner - 10) * 0.52)), leftW = inner - 10 - rightW;
  const top = w.addStack(); top.topAlignContent();
  const lc = top.addStack(); lc.layoutVertically(); lc.size = new Size(leftW, 0);
  big(lc, 30); lc.addSpacer(3); meter(lc, leftW - 6); lc.addSpacer(3);
  txt(lc, 'Of ' + money(k.size) + ' · ' + (f === 'large' ? 'resets when INC lands' : asOf(j.as_of).replace('As of ', 'as of ')), 10.5, j.stale ? C.amber : C.dim, null, 1, 0.8);
  lc.addSpacer(); pill(lc);
  top.addSpacer(10);
  const rc = top.addStack(); rc.layoutVertically(); rc.size = new Size(rightW, 0); rc.backgroundColor = C.tile; rc.cornerRadius = 12; rc.setPadding(9, 10, 9, 10);
  lines().slice(0, f === 'large' ? 4 : 3).forEach(([l, v, col], i) => { if (i) rc.addSpacer(6); const r = rc.addStack(); txt(r, l, 12, C.sub, null, 1, 0.8); r.addSpacer(4); r.addSpacer(); txt(r, v, 13, col || C.text, 'round'); });
  if (f === 'large') {
    w.addSpacer(12); txt(w, 'Where It Went', 12, C.sub, 'bold'); w.addSpacer(5);
    (k.by_cat || []).forEach((c) => { const r = w.addStack(); r.backgroundColor = C.tile; r.cornerRadius = 9; r.setPadding(5, 9, 5, 9); bar(r, c.cat === 'unsorted' ? C.amber : C.green, 14); r.addSpacer(7); txt(r, c.label, 13); r.addSpacer(); txt(r, money(c.amount), 13, C.sub, 'round'); w.addSpacer(4); });
    if (!(k.by_cat || []).length) txt(w, 'Nothing spent since payday', 12, C.dim);
    if (box(f).h > 400) { // brain-2: extra large adds what's coming out of Bills next
      const up = (j.bills || []).filter((b) => b.state !== 'paid' && b.amount).sort((a, b) => (a.due < b.due ? -1 : 1)).slice(0, 4);
      if (up.length) {
        w.addSpacer(12); txt(w, 'Coming Up', 12, C.sub, 'bold'); w.addSpacer(5);
        up.forEach((b) => { const r = w.addStack(); r.backgroundColor = C.tile; r.cornerRadius = 9; r.setPadding(5, 9, 5, 9); bar(r, b.state === 'overdue' ? C.red : C.blue, 14); r.addSpacer(7); txt(r, b.name, 13, C.text, null, 1, 0.8); r.addSpacer(); txt(r, money(b.amount) + ' · ' + dayWord(b.due), 12.5, b.state === 'overdue' ? C.red : C.sub, 'round'); w.addSpacer(4); });
      }
    } else if (j.next_bill) { w.addSpacer(6); txt(w, 'Next Bill: ' + j.next_bill.name + ' ' + money(j.next_bill.amount) + ' · ' + dayWord(j.next_bill.due), 11, C.dim, null, 1, 0.8); }
  }
  w.addSpacer(); if (f === 'large' && !off) txt(w, asOf(j.as_of), 10, j.stale ? C.amber : C.dim); footer(w, off);
}

// Balances: all 4 accounts
function acctLine(a, j) {
  if (a.id === 'bills') return (j.bills_account ? j.bills_account.label : '');
  if (a.id === 'savings') return j.emergency ? 'of ' + money(j.emergency.step) : '';
  if (a.id === 'card') return j.card ? (j.card.state === 'paid' ? 'Paid' : 'AutoPay ' + dayWord(j.card.due)) : '';
  if (a.id === 'spending') return j.safe.level === 'amber' ? 'Under $300' : j.safe.level === 'red' ? 'Low' : '';
  return '';
}
const acctAmt = (a) => (a.kind === 'credit' ? a.balance : a.available != null ? a.available : a.balance);
function balancesWidget(w, j, f, off) {
  w.url = LEDGER + '/?p=accounts';
  if (moneyBlocked(w, j, 'building.columns.fill', 'Balances')) return;
  const accts = j.accounts || [];
  if (f === 'small') {
    header(w, 'building.columns.fill', 'Balances', '', C.green);
    accts.forEach((a, i) => { if (i) w.addSpacer(4); const r = w.addStack(); r.centerAlignContent(); bar(r, ACCT_COLOR[a.id] || C.dim, 14); r.addSpacer(6); txt(r, a.name, 12, C.text, 'medium', 1, 0.8); r.addSpacer(); txt(r, money(acctAmt(a)), 12.5, C.text, 'round'); });
    w.addSpacer(); footer(w, off); return;
  }
  header(w, 'building.columns.fill', 'Balances', asOf(j.as_of), C.green, j.stale ? C.amber : C.dim);
  const large = f === 'large', H = box(f).h - 26 - 24 - (off ? 14 : 0) - (large ? 72 : 0);
  const rowH = Math.max(20, Math.min(large ? (box(f).h > 400 ? 74 : 50) : 30, Math.floor((H - 4 * (accts.length - 1)) / Math.max(1, accts.length))));
  accts.forEach((a, i) => {
    if (i) w.addSpacer(4);
    const r = w.addStack(); r.size = new Size(0, rowH); r.centerAlignContent(); r.backgroundColor = C.tile; r.cornerRadius = 9; r.setPadding(0, 9, 0, 10);
    bar(r, ACCT_COLOR[a.id] || C.dim, rowH - 10); r.addSpacer(8);
    const c = r.addStack(); c.layoutVertically();
    const nm = c.addStack(); nm.centerAlignContent(); txt(nm, a.name, large ? 15 : 13, C.text, 'bold');
    if (!large && acctLine(a, j)) { nm.addSpacer(6); txt(nm, acctLine(a, j), 10.5, a.id === 'bills' && j.bills_account && !j.bills_account.ok ? C.amber : C.dim, null, 1, 0.8); }
    if (large) txt(c, (a.kind === 'credit' ? 'Owed · ' : '') + '…' + a.last4, 10.5, C.dim);
    r.addSpacer(6); r.addSpacer();
    const rc = r.addStack(); rc.layoutVertically();
    txt(rc, money(acctAmt(a)), large ? 16 : 13.5, C.text, 'round');
    const sub = acctLine(a, j); if (sub && large) txt(rc, sub, 10, j.bills_account && a.id === 'bills' && !j.bills_account.ok ? C.amber : C.dim, null, 1, 0.8);
  });
  if (large) {
    w.addSpacer(10);
    const s = w.addStack(); s.layoutVertically(); s.backgroundColor = C.tile; s.cornerRadius = 12; s.setPadding(8, 10, 8, 10);
    const ln = (l, v, col) => { const r = s.addStack(); txt(r, l, 12, C.sub); r.addSpacer(); txt(r, v, 12.5, col || C.text, 'round'); };
    if (j.emergency) ln('Emergency Fund', money(j.emergency.current) + ' of ' + money(j.emergency.step));
    s.addSpacer(4);
    if (j.next_bill) ln('Next Bill', j.next_bill.name.replace(/ Statement$/, '') + ' ' + money(j.next_bill.amount) + ' · ' + dayWord(j.next_bill.due), j.next_bill.state === 'overdue' ? C.red : null);
  }
  footer(w, off);
}

// Next Paycheck: where the next INC (and Home Depot) check goes
function stepColor(s) { return s.kind === 'in' ? C.gold : s.kind === 'transfer' ? C.blue : s.kind === 'pot' ? C.green : C.dim; }
function stepAmt(s) { if (s.kind === 'transfer') return s.status === 'skip' ? 'Skipped' : '− ' + money(s.amount); return money(s.amount); }
function stepLabel(s) { return s.kind === 'transfer' && s.status === 'skip' ? s.label.replace(/^Home Depot Friday/, 'HD Friday') : s.label; }
function paycheckWidget(w, j, f, off) {
  w.url = LEDGER + '/?p=bills';
  if (moneyBlocked(w, j, 'arrow.triangle.branch', 'Next Paycheck')) return;
  const pc = j.paycheck || {}, inc = pc.inc, hd = pc.hd;
  if (!inc) return message(w, 'arrow.triangle.branch', 'Next Paycheck', 'No INC check in the next 3 weeks.');
  const when = dayWord(inc.date);
  if (f === 'small') {
    header(w, 'arrow.triangle.branch', 'INC · ' + when, '', C.gold);
    txt(w, money(inc.amount), 22, C.text, 'heavy');
    inc.steps.filter((s) => s.kind !== 'in').forEach((s) => { const r = w.addStack(); bar(r, stepColor(s), 12); r.addSpacer(5); txt(r, s.kind === 'pot' ? 'Pot' : 'Bills', 11, C.sub); r.addSpacer(); txt(r, stepAmt(s), 11.5, C.text, 'round'); });
    const r = w.addStack(); bar(r, C.dim, 12); r.addSpacer(5); txt(r, 'Left', 11, C.sub); r.addSpacer(); txt(r, money(inc.left), 11.5, C.text, 'round');
    w.addSpacer(); footer(w, off); return;
  }
  header(w, 'arrow.triangle.branch', 'INC Paycheck · ' + when, money(inc.amount), C.gold, C.text);
  const large = f === 'large';
  const all = (large ? inc.steps : inc.steps.filter((s) => s.kind !== 'in')).concat([{ kind: 'left', label: 'Cushion Left', amount: inc.left }]);
  const H = box(f).h - 26 - 24 - (off ? 14 : 0) - (large && hd ? 128 : 0) - (!large && hd ? 16 : 0) - (large ? 14 : 0);
  const rowH = Math.max(20, Math.min(large ? (box(f).h > 400 ? 46 : 34) : 21, Math.floor((H - 4 * (all.length - 1)) / all.length)));
  all.forEach((s, i) => {
    if (i) w.addSpacer(4);
    const r = w.addStack(); r.size = new Size(0, rowH); r.centerAlignContent(); r.backgroundColor = C.tile; r.cornerRadius = 9; r.setPadding(0, 9, 0, 10);
    bar(r, stepColor(s), rowH - 10); r.addSpacer(8); txt(r, stepLabel(s), 13, C.text, 'medium', 1, 0.8); r.addSpacer(6); r.addSpacer();
    txt(r, stepAmt(s), 13, s.kind === 'transfer' ? C.blue : C.sub, 'round');
  });
  if (hd) {
    if (!large) { w.addSpacer(4); const tr = hd.steps.find((s) => s.kind === 'transfer'); txt(w, 'Next HD check ' + dayWord(hd.date) + (tr ? ' · $' + Math.round(tr.plan) + ' transfer ' + (tr.status === 'skip' ? 'skipped' : 'planned') : ''), 10.5, C.dim, null, 1, 0.8); }
    else {
      w.addSpacer(10); txt(w, 'Home Depot · ' + dayWord(hd.date) + ' · about ' + money(hd.amount), 12, C.amber, 'bold'); w.addSpacer(4);
      hd.steps.filter((s) => s.kind !== 'in').concat([{ kind: 'left', label: 'Stays in Spending', amount: hd.left }]).forEach((s, i) => {
        if (i) w.addSpacer(4);
        const r = w.addStack(); r.size = new Size(0, 26); r.centerAlignContent(); r.backgroundColor = C.tile; r.cornerRadius = 9; r.setPadding(0, 9, 0, 10);
        bar(r, stepColor(s), 16); r.addSpacer(8); txt(r, stepLabel(s), 12.5, C.text, 'medium', 1, 0.8); r.addSpacer(); txt(r, stepAmt(s), 12.5, C.sub, 'round');
      });
    }
  }
  w.addSpacer(); if (large && !off) txt(w, 'Estimates from your Ledger plan', 10, C.dim); footer(w, off);
}

/* ================= Lock screen ================= */
function lockInfo(mode, j) {
  if (['week', 'balances', 'paycheck'].includes(mode)) {
    if (!j.has) return { title: 'Ledger', main: 'Waiting', sub: 'Open Ledger once', short: '…', inline: 'Ledger · waiting' };
    if (mode === 'week') { const k = j.week, over = k.left < 0; return { title: over ? 'Over Till Payday' : 'Left Till Payday', main: money(over ? k.over : k.left) + (over ? ' Over' : ''), sub: 'Spending ' + money(j.safe.spending), short: money(over ? k.over : k.left), top: over ? 'OVER' : null, inline: money(over ? k.over : k.left) + (over ? ' over' : ' left') + ' till payday' }; }
    if (mode === 'balances') { const a = Object.fromEntries((j.accounts || []).map((x) => [x.id, acctAmt(x)])); return { title: 'Balances', main: 'Spending ' + money(a.spending), sub: 'Bills ' + money(a.bills) + ' · Save ' + money(a.savings), short: money(a.spending), inline: 'Spending ' + money(a.spending) + ' · Bills ' + money(a.bills) }; }
    const inc = j.paycheck && j.paycheck.inc; if (!inc) return { title: 'Next Paycheck', main: 'None Soon', sub: '', short: '—', inline: 'No paycheck soon' };
    return { title: 'INC · ' + dayWord(inc.date), main: money(inc.amount) + ' → ' + money(inc.left) + ' Left', sub: 'Bills ' + money((inc.steps.find((s) => s.kind === 'transfer') || {}).amount) + ' · Pot ' + money(275), short: dayWord(inc.date).slice(0, 3), inline: 'INC ' + dayWord(inc.date) + ' · ' + money(inc.left) + ' cushion' };
  }
  const c = j.counts || {};
  if (mode === 'live') { const p = (j.live_problems || [])[0]; return { title: 'Live Check', main: p ? p.name + ' ' + (p.state === 'down' ? 'Down' : 'Mismatch') : 'All Apps Up', sub: p ? (j.live_problems.length - 1 ? '+' + (j.live_problems.length - 1) + ' more' : '') : '', short: String(c.problems || 0), inline: p ? 'Live Check · ' + p.name + ' ' + p.state : 'All apps up' }; }
  if (mode === 'shipped') { const b = (j.shipped_week || [])[0]; return { title: 'Shipped · ' + c.shipped_week, main: b ? b.build : 'Nothing yet', sub: b ? b.summary : '', short: String(c.shipped_week || 0), inline: c.shipped_week + ' builds this week' }; }
  if (mode === 'health' || mode === 'active') return { title: 'Builds', main: c.waiting + ' Waiting on You', sub: c.ok + ' healthy · ' + c.stuck + ' stuck', short: String(c.waiting || 0), inline: c.waiting + ' waiting on you · ' + c.stuck + ' stuck' };
  const mine = (j.projects || []).filter((p) => p.next_owner === 'joe');
  const p = mode === 'next' ? mine[0] : (j.projects || [])[0];
  if (!p) return { title: 'Builds', main: 'All Clear', sub: '', short: '✓', inline: 'Nothing waiting on you' };
  return { title: mode === 'next' ? 'Do This Next' : p.name + ' · ' + (p.build || ''), main: mode === 'next' ? p.name : (p.next || p.now || ''), sub: mode === 'next' ? p.next : (whoWord(p) ? whoWord(p) + ' next' : ''), short: String(mine.length), inline: (mode === 'next' ? p.name + ': ' : '') + (p.next || '') };
}
const LOCK_ICON = { current: 'hammer.fill', active: 'square.stack.3d.up.fill', health: 'waveform.path.ecg', next: 'checklist', live: 'antenna.radiowaves.left.and.right', shipped: 'shippingbox.fill', week: 'dollarsign.circle.fill', balances: 'building.columns.fill', paycheck: 'arrow.triangle.branch' };
function lockWidget(mode, fam, r) {
  const w = new ListWidget(); w.refreshAfterDate = new Date(Date.now() + REFRESH_MIN * 60000);
  const info = r.error ? { title: 'Brain', main: 'Needs Key', sub: 'Open Brain in Scriptable', short: '?', inline: 'Brain · needs key' } : lockInfo(mode, r.j);
  w.url = SECTOR[mode] === 'money' ? LEDGER : THREADS;
  if (fam === 'accessoryInline') { const t = w.addText(info.inline); t.lineLimit = 1; return w; }
  if (fam === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true; w.addSpacer();
    const top = w.addStack(); top.addSpacer();
    if (info.top) { const tp = top.addText(info.top); tp.font = Font.boldRoundedSystemFont(9); tp.textColor = Color.white(); }
    else { sym(top, LOCK_ICON[mode] || 'brain', Color.white(), 12); }
    top.addSpacer();
    const mid = w.addStack(); mid.addSpacer(); const t = mid.addText(info.short); t.font = Font.boldRoundedSystemFont(14); t.minimumScaleFactor = 0.5; t.lineLimit = 1; t.textColor = Color.white(); mid.addSpacer();
    w.addSpacer(); return w;
  }
  const h = w.addStack(); h.centerAlignContent(); sym(h, LOCK_ICON[mode] || 'brain', Color.white(), 11); h.addSpacer(4);
  const tt = h.addText(info.title); tt.font = Font.semiboldSystemFont(12); tt.textColor = Color.white(); tt.textOpacity = 0.75; tt.lineLimit = 1;
  const m = w.addText(info.main); m.font = Font.boldSystemFont(15); m.textColor = Color.white(); m.lineLimit = 1; m.minimumScaleFactor = 0.7;
  if (info.sub) { const s2 = w.addText(info.sub); s2.font = Font.systemFont(12); s2.textColor = Color.white(); s2.textOpacity = 0.75; s2.lineLimit = 1; s2.minimumScaleFactor = 0.8; }
  return w;
}

/* ================= Build one ================= */
// brain-2: remember the family each widget reported (shown in the app menu) so the Duo's sizes can be checked
function noteFamily(fam) { try { if (config.runsInWidget) fm.writeString(fm.joinPath(fm.documentsDirectory(), 'brain-family.json'), JSON.stringify({ fam: String(fam), at: Date.now() })); } catch (e) {} }
function seenFamily() { try { const p = fm.joinPath(fm.documentsDirectory(), 'brain-family.json'); if (!fm.fileExists(p)) return ''; return ' · last widget size: ' + JSON.parse(fm.readString(p)).fam; } catch (e) { return ''; } }
const SECTOR = { current: 'builds', active: 'builds', health: 'builds', next: 'builds', live: 'builds', shipped: 'builds', week: 'money', balances: 'money', paycheck: 'money' };
const DRAW = { current: currentWidget, active: activeWidget, health: healthWidget, next: nextWidget, live: liveWidget, shipped: shippedWidget, week: weekWidget, balances: balancesWidget, paycheck: paycheckWidget };
async function build(param, fam) {
  const words = String(param || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  BOX = words.includes('tv') ? BOX_TV : BOX_HOME;
  noteFamily(fam);
  if (words.includes('xl') || fam === 'extraLarge') { BOX = Object.assign({}, BOX, { large: XL }); fam = 'large'; } // brain-2
  let mode = words.filter((x) => x !== 'tv' && x !== 'xl')[0] || '';
  const lock = String(fam).indexOf('accessory') === 0;
  if (!mode) mode = lock ? 'week' : { small: 'week', medium: 'current', large: 'active' }[fam3(fam)];
  if (!DRAW[mode]) { const w = new ListWidget(); w.backgroundColor = C.bg; message(w, 'brain', 'Brain', 'Unknown mode "' + mode + '". Use current, active, health, next, live, shipped, week, balances or paycheck.'); return w; }
  const r = await feed(SECTOR[mode]);
  if (lock) return lockWidget(mode, fam, r);
  const w = new ListWidget();
  w.backgroundColor = C.bg; w.setPadding(13, 14, 12, 14);
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MIN * 60000);
  if (r.error) { message(w, 'brain', 'Brain', r.error); return w; }
  DRAW[mode](w, r.j, fam3(fam), r.offline);
  return w;
}

/* ================= Run ================= */
async function setKey() {
  const a = new Alert(); a.title = 'Brain Key'; a.message = 'Paste BRAIN_WIDGET_KEY from 1Password. It stays in this iPhone\'s keychain.';
  a.addSecureTextField('BRAIN_WIDGET_KEY', ''); a.addAction('Save'); a.addCancelAction('Cancel');
  if ((await a.present()) === -1) return;
  const v = a.textFieldValue(0).trim(); if (v) Keychain.set(KEY, v);
}
async function menu() {
  const modes = [['Current Build', 'current'], ['Active Builds', 'active'], ['Builds Health', 'health'], ['Do This Next', 'next'], ['Live Check', 'live'], ['Shipped This Week', 'shipped'], ['Left Till Payday', 'week'], ['Balances', 'balances'], ['Next Paycheck', 'paycheck']];
  const a = new Alert(); a.title = 'Brain'; a.message = VERSION + ' · key ' + (Keychain.contains(KEY) ? 'set' : 'missing') + seenFamily();
  modes.forEach((m) => a.addAction('Preview ' + m[0])); a.addAction('Set Brain Key'); a.addCancelAction('Done');
  const i = await a.present();
  if (i < 0) return;
  if (i === modes.length) return setKey();
  const s = new Alert(); s.title = modes[i][0];
  const fams = ['small', 'medium', 'large', 'extraLarge', 'accessoryRectangular', 'accessoryCircular', 'accessoryInline'];
  ['Small', 'Medium', 'Large', 'Extra Large', 'Lock Screen Rectangle', 'Lock Screen Circle', 'Lock Screen Inline'].forEach((x) => s.addAction(x)); s.addCancelAction('Cancel');
  const k = await s.present(); if (k < 0) return;
  const w = await build(modes[i][1], fams[k]);
  const pf = fams[k] === 'extraLarge' ? 'large' : fams[k]; // the phone can only preview up to large
  const fn = 'present' + pf[0].toUpperCase() + pf.slice(1);
  if (typeof w[fn] === 'function') await w[fn]();
  else { const n = new Alert(); n.title = 'Preview Not Available'; n.message = 'Add it to the lock screen to see it.'; n.addAction('OK'); await n.present(); }
}

if (config.runsInWidget) Script.setWidget(await build(args.widgetParameter, config.widgetFamily || 'medium'));
else await menu();
Script.complete();
