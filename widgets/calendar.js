// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: blue; icon-glyph: calendar-alt;

// Calendar (calendar-1) · Scriptable · Joe's Glance schedule widgets: Today, Tomorrow, This Week.
// calendar-1 (Dec 22, 2026): the calendar half of Pocket (pocket-23), kept exactly as it looked, after Pocket was retired.
//   Joe: "We deleted Pocket the other day but I need something that has the glance stuff." Money moved to Brain.js /
//   Phone Widgets; this script is only the schedule. It reads Glance through the brain (zerogee.dev/api/widget?s=calendar)
//   with BRAIN_WIDGET_KEY (keychain brain_widget_key, the same one Brain.js and Phone Widgets use).
// Kept from Pocket: Today rolls to tomorrow once today's last event ends and fills the box; paychecks are a gold pill on
//   the date line; events that overlap get ⚠️ and a red border; Glance's Appearance setting and event colors.
// One script, three modes, each at small, medium and large. Set the mode in the widget's Parameter field:
//   today · tomorrow · week        Blank: small and medium = today, large = week.
//   On the Today View add " tv" (e.g. "today tv") so it sizes for the Today View's bigger boxes.
// First run: open Calendar in Scriptable → Set Brain Key (skip it if Brain.js or Phone Widgets already has it).

const VERSION = 'calendar-1';
// pocket-21: Glance marks events that overlap another timed event (glance-15: overlap/overlaps); they get ⚠️ in front of the title, like the Glance app.
const warn = (e, s) => (e && e.overlap ? '⚠️ ' : '') + s;
// pocket-23: red border around an overlapping event's row (call after any other border so it wins). Color is set where RED is defined.
const OVERLAP_BORDER = 1.5;
function flag(stack, e) { if (e && e.overlap) { stack.borderColor = new Color('#ff453a'); stack.borderWidth = OVERLAP_BORDER; } return stack; }
const BRAIN = 'https://zerogee.dev';
const GLANCE_URL = 'https://glance.zerogee.dev'; // where the widgets open on tap
const BRAIN_KEY = 'brain_widget_key';
const REFRESH_MIN = 15;

/* ---------------- Widget box size (points) ---------------- */
// Scriptable can't read the widget's size, so it's looked up from the screen.
// iPhone Duo (folded 466x678, unfolded 890x626) measured from Joe's screenshot Nov 21, 2026:
// unfolded medium 312x146, large 312x330; folded large 333x353. Small sizes and folded medium are estimates. Everything else: 15 Pro Max sizes.
const BOX = (function () {
  let sz = { w: 0, h: 0 };
  try { sz = Device.screenSize(); } catch (e) {}
  const a = Math.min(sz.w, sz.h), b = Math.max(sz.w, sz.h);
  if (a === 626 && b === 890) return { small: { w: 146, h: 146 }, medium: { w: 312, h: 146 }, large: { w: 312, h: 330 } }; // Duo unfolded
  if (a === 466 && b === 678) return { small: { w: 156, h: 156 }, medium: { w: 333, h: 156 }, large: { w: 333, h: 353 } }; // Duo folded (large measured Nov 21; S/M estimated)
  if (a === 430 && b === 932) return { small: { w: 170, h: 170 }, medium: { w: 364, h: 170 }, large: { w: 364, h: 382 } }; // 15 Pro Max
  // pocket-10: anything else (inside a widget the screen size may not match) gets the Duo's smallest box, so nothing crops
  return { small: { w: 146, h: 146 }, medium: { w: 312, h: 146 }, large: { w: 312, h: 330 } };
})();
// pocket-16: Today View widgets are bigger than home-screen ones (Joe's Duo screenshot Nov 22: large drew ~338×359).
// Scriptable can't tell where a widget is, so add "tv" to the Parameter (e.g. "today tv") for widgets on the Today View.
// Slightly under the measured size so nothing crops; flexible gaps take the last few points.
const BOX_TV = { small: { w: 158, h: 158 }, medium: { w: 336, h: 158 }, large: { w: 336, h: 356 } };
let BOXSET = BOX;
const box = (fam) => BOXSET[fam] || BOXSET.medium;
// pocket-10: remember the screen size the widget itself sees (shown in the app menu) so the table can be fixed from real data
function noteScreen(fam) {
  try { const z = Device.screenSize(); const f = FileManager.local(); f.writeString(f.joinPath(f.documentsDirectory(), 'calendar-screen.json'), JSON.stringify({ w: z.w, h: z.h, fam, at: Date.now() })); } catch (e) {}
}
function seenScreen() {
  try { const f = FileManager.local(), p = f.joinPath(f.documentsDirectory(), 'calendar-screen.json'); if (!f.fileExists(p)) return ''; const j = JSON.parse(f.readString(p)); return ' · widget saw ' + Math.round(j.w) + '×' + Math.round(j.h); } catch (e) { return ''; }
}
// How many rows of a given height fit under a header
function fitRows(f, rowH, gap, header, extra) {
  const avail = box(f).h - 24 - header - (extra || 0);
  return Math.max(1, Math.floor((avail + gap) / (rowH + gap)));
}

/* ---------------- Look (Glance's tokens) ---------------- */
// pocket-5: iOS gray background + cards, same as Phone Widgets (was Glance's navy). Event colors still come from Glance.
const TOK = {
  dark: { bg: '#1C1C1E', card: '#2C2C2E', ink: '#ffffff', stroke: '#3A3A3C', tint: 0.2, tintHi: 0.34 },
  light: { bg: '#F2F2F7', card: '#ffffff', ink: '#111111', stroke: '#E5E5EA', tint: 0.13, tintHi: 0.24 }
};
const GREEN = '#30d158', RED = '#ff453a', AMBER = '#ff9f0a';
let MODE = 'auto', ACCENT = '#5b8cff';

function rgb(h) { h = String(h || '#888').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); }
function hex(a) { return '#' + a.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
function mix(a, b, p) { const x = rgb(a), y = rgb(b); return hex(x.map((v, i) => v * p + y[i] * (1 - p))); }
// A color that follows Glance's Appearance setting (Auto = follow the phone)
function C(fn, alpha) {
  const l = new Color(fn(TOK.light, 'light'), alpha == null ? 1 : alpha);
  const d = new Color(fn(TOK.dark, 'dark'), alpha == null ? 1 : alpha);
  return MODE === 'dark' ? d : MODE === 'light' ? l : Color.dynamic(l, d);
}
const bg = () => C((t) => t.bg);
const card = () => C((t) => t.card);
const ink = (a) => C((t) => t.ink, a == null ? 1 : a);
const stroke = () => C((t) => t.stroke);
const tint = (c, hi) => C((t) => mix(c, t.card, hi ? t.tintHi : t.tint));
const solid = (c) => new Color(c);

const F = {
  disp: (s) => Font.boldRoundedSystemFont(s),
  dispMed: (s) => Font.semiboldRoundedSystemFont(s),
  num: (s) => Font.mediumRoundedSystemFont(s),
  semi: (s) => Font.semiboldSystemFont(s),
  reg: (s) => Font.systemFont(s)
};

/* ---------------- Helpers ---------------- */
function txt(stack, s, font, color, opt) {
  const t = stack.addText(String(s));
  t.font = font; t.textColor = color; t.lineLimit = (opt && opt.lines) || 1;
  if (opt && opt.min) t.minimumScaleFactor = opt.min;
  return t;
}
function row(parent) { const s = parent.addStack(); s.layoutHorizontally(); s.centerAlignContent(); return s; }
function col(parent) { const s = parent.addStack(); s.layoutVertically(); return s; }
function dot(stack, color, size, hollow) {
  const sym = SFSymbol.named(hollow ? 'circle' : 'circle.fill');
  sym.applyFont(Font.systemFont(size));
  const i = stack.addImage(sym.image); i.tintColor = color; i.imageSize = new Size(size, size);
  return i;
}
function money(n) { if (n == null || isNaN(n)) return '—'; const r = Math.round(n); return (r < 0 ? '-$' : '$') + Math.abs(r).toLocaleString('en-US'); }
function ago(ms) { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 60 ? m + 'm' : m < 2880 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; }

/* ---------------- Feeds (cached for offline) ---------------- */
const fm = FileManager.local();
const cachePath = (name) => fm.joinPath(fm.documentsDirectory(), 'calendar-' + name + '.json');
function readCache(name) { try { const p = cachePath(name); return fm.fileExists(p) ? JSON.parse(fm.readString(p)) : null; } catch (e) { return null; } }
const brainKey = () => (Keychain.contains(BRAIN_KEY) ? Keychain.get(BRAIN_KEY) : '');

// calendar-1: Glance's feed, through the brain. The brain answers ok:false (with a message) when it can't reach Glance.
async function feed(name) {
  const key = brainKey();
  const cached = readCache(name);
  if (!key) return { nokey: true, data: cached && cached.data, at: cached && cached.at };
  try {
    const r = new Request(BRAIN + '/api/widget?s=calendar');
    r.headers = { 'x-brain-key': key };
    r.timeoutInterval = 12;
    const data = await r.loadJSON();
    const code = r.response && r.response.statusCode;
    if (code === 401) return { badkey: true, data: cached && cached.data, at: cached && cached.at };
    if (code !== 200 || !data || data.error) throw new Error((data && (data.message || data.error)) || ('HTTP ' + code));
    if (data.ok === false || !Array.isArray(data.days)) return { offline: true, why: data.message || 'The brain can\'t reach Glance.', data: cached && cached.data, at: cached && cached.at };
    const at = Date.now();
    fm.writeString(cachePath(name), JSON.stringify({ at, data }));
    return { data, at };
  } catch (e) {
    return { offline: true, error: String(e.message || e), data: cached && cached.data, at: cached && cached.at };
  }
}

function applyLook(g) {
  const ap = g && g.data && g.data.appearance;
  if (ap) { MODE = ap.mode || 'auto'; ACCENT = ap.accent || ACCENT; }
}

/* ---------------- Widget shell ---------------- */
function shell() {
  const w = new ListWidget();
  w.backgroundColor = bg();
  w.setPadding(12, 13, 12, 13);
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MIN * 60000);
  return w;
}
function message(w, title, body) {
  w.addSpacer();
  txt(w, title, F.disp(15), ink(), { lines: 2 });
  w.addSpacer(4);
  txt(w, body, F.reg(12), ink(0.66), { lines: 3 });
  w.addSpacer();
}
// Returns true if the widget can't draw from this feed (and writes why)
function blocked(w, f, which) {
  if (f.data) return false;
  if (f.nokey) message(w, 'Add Your Brain Key', 'Run Calendar in Scriptable and tap Set Brain Key.');
  else if (f.badkey) message(w, 'Brain Key Didn\'t Work', 'Run Calendar in Scriptable and tap Set Brain Key.');
  else if (f.why) message(w, 'Can\'t Reach Glance', f.why);
  else message(w, 'Can\'t Reach the Brain', 'Nothing saved yet. It tries again in about ' + REFRESH_MIN + ' min.');
  return true;
}
// The bottom status line: offline / wrong key, using the last good copy
function status(w, f) {
  if (f.offline || f.badkey || f.nokey) {
    w.addSpacer(3);
    const r = row(w);
    txt(r, (f.badkey ? 'Key Didn\'t Work' : 'Offline') + ' · from ' + (f.at ? ago(f.at) + ' ago' : 'earlier'), F.semi(10), f.badkey ? solid(AMBER) : ink(0.4));
    return 1;
  }
  return 0;
}
const hasStatus = (f) => !!(f.offline || f.badkey || f.nokey);

/* ---------------- Shared rows ---------------- */
const fam3 = (f) => (f === 'small' || f === 'large' ? f : f === 'extraLarge' ? 'large' : 'medium');
function cardRow(w, o) {
  const r = row(w);
  r.backgroundColor = o.bg || card(); r.cornerRadius = 9; r.setPadding(3, 8, 3, 8);
  if (o.border) { r.borderColor = o.border; r.borderWidth = 1; }
  if (o.url) r.url = o.url;
  dot(r, o.dot || ink(0.4), 7, !o.dot);
  r.addSpacer(7);
  txt(r, o.name, F.semi(13), ink(o.dim ? 0.66 : 1));
  r.addSpacer();
  if (o.amount != null) txt(r, money(o.amount), F.num(13), ink(o.dim ? 0.66 : 1));
  r.addSpacer(8);
  const lab = r.addStack(); lab.size = new Size(o.labelW || 78, 0); lab.layoutHorizontally(); lab.addSpacer();
  txt(lab, o.label, F.semi(11), o.labelColor || ink(0.66), { min: 0.8 });
  return r;
}
// A compact row for small widgets: dot · name ··· amount
function miniRow(w, o) {
  const r = row(w);
  dot(r, o.dot || ink(0.4), 6, !o.dot);
  r.addSpacer(5);
  txt(r, o.name, F.semi(11.5), o.nameColor || ink(o.dim ? 0.66 : 1), { min: 0.85 });
  r.addSpacer(4);
  r.addSpacer();
  txt(r, o.right, F.num(11), o.rightColor || ink(0.66));
  return r;
}
function more(w, n) { if (n > 0) { w.addSpacer(3); txt(w, '+' + n + ' More', F.semi(11), ink(0.4)); } }
function header(w, left, right, rightColor, size) {
  const h = row(w);
  txt(h, left, F.dispMed(size || 14), ink());
  h.addSpacer();
  if (right) txt(h, right, F.disp(size || 14), rightColor || solid(ACCENT));
  return h;
}
// pocket-13: "5p–8p" for every timed event in This Week (Joe). Events from the day before keep "Until 7:30a".
function clock(ms) { const d = new Date(ms); const h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? 'a' : 'p'); }
function timeRange(e) {
  if (!e.s || !e.e || e.start_label === 'All Day' || /^until/i.test(e.start_label || '')) return e.start_label || 'All Day';
  if (e.e <= e.s) return clock(e.s);
  return clock(e.s) + '–' + clock(e.e);
}
function shortDate(iso) { const d = new Date(iso + 'T12:00:00'); return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getDate(); }

/* ---------------- Bills ---------------- */
/* ---------------- Paychecks (pocket-22) ---------------- */
// Joe (Dec 2): Glance shows paychecks as a small pill by the date; the widgets drew them as full rows.
// Now an all-day item named Paycheck / Payday is a pill on the day's date line, never a row. Everything else is unchanged.
const PAY_GOLD = '#ffd60a';
const isPay = (e) => /paycheck|payday/i.test((e && e.title) || '');
const paysOf = (d) => ((d && d.all_day) || []).filter(isPay);
const payShort = (t) => String(t || '').replace(/\s*(paycheck|payday)\s*$/i, ' Pay').trim(); // "INC Paycheck" → "INC Pay"
function payPill(parent, e, size, short) {
  const p = row(parent);
  p.backgroundColor = tint(PAY_GOLD, true); p.cornerRadius = 7; p.setPadding(1.5, 6, 1.5, 7);
  dot(p, solid(PAY_GOLD), Math.max(5, size - 4)); p.addSpacer(4);
  txt(p, short ? payShort(e.title) : e.title, F.semi(size), ink(), { min: 0.7 });
  return p;
}
// Pills after the date (medium/large), or just a gold dot per paycheck (small, no room for words)
function payMarks(parent, d, size, mode) {
  paysOf(d).forEach((e) => {
    parent.addSpacer(mode === 'dot' ? 3 : 6);
    if (mode === 'dot') dot(parent, solid(PAY_GOLD), size);
    else payPill(parent, e, size, mode === 'short');
  });
}

/* ---------------- Glance chips ---------------- */
function chip(parent, e, width, rowH) {
  const c = parent.addStack(); c.layoutHorizontally();
  c.backgroundColor = tint(e.color); c.cornerRadius = 8;
  if (width) c.size = new Size(width, 0);
  flag(c, e);
  const bar = c.addStack(); bar.size = new Size(3, Math.min(26, (rowH || 46) - 14)); bar.backgroundColor = solid(e.color); bar.cornerRadius = 1.5;
  c.addSpacer(5);
  const t = c.addStack(); t.layoutVertically(); t.setPadding(3, 0, 3, 5);
  txt(t, warn(e, e.title), F.semi(11), ink());
  txt(t, e.start_label || 'All Day', F.num(9.5), ink(0.66));
  c.addSpacer();
  return c;
}
function railFree(d) {
  if (!d.free_ms) return d.free_text;
  const h = Math.round(d.free_ms / 1.8e6) / 2;
  return (h >= 1 ? h + 'h' : Math.round(d.free_ms / 60000) + 'm') + ' Free';
}
// pocket-22: paychecks aren't rows anymore (they're a pill on the date line)
const allDayRows = (d) => d.all_day.filter((x) => !isPay(x)).map((x) => Object.assign({ start_label: 'All Day' }, x));
const dayEvents = (d) => allDayRows(d).concat(d.events.filter((e) => !(d.is_today && e.past)));
const emptyText = (d) => (d.is_today && d.events.length ? 'Done For Today' : (d.none_text || 'Free All Day'));

/* ---------------- This Week ---------------- */
function drawWeek(w, gf, fam) {
  if (blocked(w, gf, 'glance')) return;
  w.url = GLANCE_URL;
  const f = fam3(fam), st = hasStatus(gf);
  const days = gf.data.days;
  if (f === 'small') { // 7 tight rows: day · color dots · free time
    const tight = box('small').h < 160;
    w.setPadding(tight ? 9 : 11, 11, tight ? 9 : 11, 11);
    days.slice(0, st ? 6 : 7).forEach((d, i) => {
      if (i) w.addSpacer(tight ? 2 : 3);
      const r = row(w);
      if (d.is_today) { r.backgroundColor = tint(ACCENT); r.cornerRadius = 6; }
      r.setPadding(1, 4, 1, 4);
      const l = r.addStack(); l.size = new Size(44, 0); l.centerAlignContent();
      txt(l, d.weekday, F.semi(10.5), d.is_today ? solid(ACCENT) : ink(0.66)); l.addSpacer(3);
      txt(l, d.day, F.disp(12), d.is_today ? solid(ACCENT) : ink());
      const evs = dayEvents(d);
      if (d.notes.length) { dot(r, solid(d.notes[0].color), 7, true); r.addSpacer(2); }
      paysOf(d).forEach(() => { dot(r, solid(PAY_GOLD), 7); r.addSpacer(2); }); // pocket-22: gold dot = payday
      evs.slice(0, 4).forEach((e) => { // pocket-23: an overlapping event's dot gets a red ring
        if (e.overlap) { const ring = r.addStack(); ring.cornerRadius = 5.5; ring.setPadding(1, 1, 1, 1); flag(ring, e); dot(ring, solid(e.color), 7); }
        else dot(r, solid(e.color), 7);
        r.addSpacer(2);
      });
      r.addSpacer();
      txt(r, d.free_ms ? railFree(d).replace(' Free', '') : (evs.length ? (d.free_text === 'Full' ? 'Full' : '') : 'Free'), F.num(10), d.free_text === 'Full' ? ink(0.4) : solid(GREEN));
    });
    w.addSpacer(); status(w, gf); return;
  }
  if (f === 'medium') { // 7 columns
    w.setPadding(10, 10, 10, 10);
    const colW = Math.min(45, Math.floor((box('medium').w - 20 - 24) / 7));
    const colH = Math.min(148, box('medium').h - 22) - (st ? 14 : 0);
    const r = row(w); r.layoutHorizontally(); r.topAlignContent();
    days.forEach((d, i) => {
      if (i) r.addSpacer(4);
      const c = col(r); c.size = new Size(colW, colH);
      c.backgroundColor = d.is_today ? tint(ACCENT) : card(); c.cornerRadius = 10; c.setPadding(5, 4, 5, 4);
      if (d.is_today) { c.borderColor = new Color(ACCENT, 0.6); c.borderWidth = 1; }
      const t = row(c); txt(t, d.weekday, F.semi(10), d.is_today ? solid(ACCENT) : ink(0.66));
      if (d.notes.length) { t.addSpacer(2); dot(t, solid(d.notes[0].color), 7, true); }
      if (paysOf(d).length) { t.addSpacer(2); dot(t, solid(PAY_GOLD), 7); } // pocket-22: payday dot by the weekday
      txt(c, d.day, F.disp(16), d.is_today ? solid(ACCENT) : ink());
      c.addSpacer(3);
      const cap = colH < 130 ? 3 : 4, evs = dayEvents(d), fit = evs.length > cap ? cap - 1 : evs.length;
      evs.slice(0, fit).forEach((e, k) => {
        if (k) c.addSpacer(3);
        const ch = row(c); ch.backgroundColor = tint(e.color); ch.cornerRadius = 4; flag(ch, e);
        const bar = ch.addStack(); bar.size = new Size(2, 14); bar.backgroundColor = solid(e.color);
        ch.addSpacer(3);
        txt(ch, warn(e, e.start_label === 'All Day' ? e.title : e.start_label), F.num(9), ink(), { min: 0.7 });
        ch.addSpacer();
      });
      if (evs.length > fit) { c.addSpacer(2); txt(c, '+' + (evs.length - fit), F.semi(9), ink(0.66)); }
      if (!evs.length) txt(c, d.is_today && d.events.length ? 'Done' : 'Free', F.semi(9), solid(GREEN));
      c.addSpacer();
      if (d.free_ms) txt(c, railFree(d).replace(' Free', ''), F.semi(9), solid(GREEN), { min: 0.7 });
    });
    if (st) { w.addSpacer(); status(w, gf); }
    return;
  }
  // Large (pocket-11): fits itself to whatever is on the calendar, and never hides an event inside a day
  // (Joe didn't like "+1"). Heights calibrated from his Duo screenshots: rail 28pt, line 16pt + 2pt gap, padding 10pt.
  // 1) all 7 days at normal size; 2) too tall → compact lines (14pt, 1pt gap, smaller text);
  // 3) still too tall → drop days from the end; 4) leftover height is shared out as the gaps between days.
  // pocket-12: no blank space (Joe's rule). The gaps between days are flexible, so iOS stretches them to fill
  // whatever the real box is; the first day sits at the top edge and the last at the bottom. A flexible gap is
  // never smaller than ~8pt (seen on the Duo), so the fit math counts 8.
  // pocket-22: a payday is a small gold "● INC Pay" line in the day's left rail (+11pt rail) instead of a full event line.
  w.setPadding(10, 12, 10, 12);
  const budget = box('large').h - 20 - (st ? 16 : 0);
  const minGap = 8, PAYLINE = 11;
  const evsOf = days.map((d) => dayEvents(d));
  const M = {
    normal: { line: 16, lgap: 2, pad: 10, rail: 28, rail0: 21, bar: 14, title: 11.5, time: 10.5, vpad: 1 },
    compact: { line: 14, lgap: 1, pad: 6, rail: 26, rail0: 20, bar: 12, title: 10.5, time: 9.5, vpad: 0 }
  };
  const railH = (m, d) => (d.free_text || d.notes.length ? m.rail : m.rail0) + paysOf(d).length * PAYLINE;
  const rowH = (m, i) => { const k = evsOf[i].length, d = days[i]; return m.pad + Math.max(railH(m, d), k ? k * m.line + (k - 1) * m.lgap : 15); };
  const total = (m, n) => { let t = 0; for (let i = 0; i < n; i++) t += rowH(m, i) + (i ? minGap : 0); return t; };
  let m = M.normal, show = Math.min(7, days.length);
  if (total(m, show) > budget) m = M.compact;
  while (show > 3 && total(m, show) > budget) show--;
  const rp = (m.pad / 2);
  days.slice(0, show).forEach((d, i) => {
    if (i) w.addSpacer();
    const r = row(w);
    r.topAlignContent();
    r.backgroundColor = d.is_today ? tint(ACCENT) : card();
    if (d.is_today) { r.borderColor = new Color(ACCENT, 0.6); r.borderWidth = 1; }
    r.cornerRadius = 10; r.setPadding(rp, 8, rp, 8);
    const rail = r.addStack(); rail.layoutVertically(); rail.size = new Size(56, 0);
    const top = row(rail);
    txt(top, d.weekday, F.semi(10.5), d.is_today ? solid(ACCENT) : ink(0.66));
    top.addSpacer(4);
    txt(top, d.day, F.disp(m === M.compact ? 15 : 16), d.is_today ? solid(ACCENT) : ink());
    if (d.free_text || d.notes.length) {
      const fr = row(rail);
      if (d.free_text) txt(fr, railFree(d), F.semi(8.5), ink(0.4), { min: 0.7 });
      if (d.notes.length) { if (d.free_text) fr.addSpacer(3); dot(fr, solid(d.notes[0].color), 7, true); }
    }
    paysOf(d).forEach((p) => {
      const pr = row(rail); pr.size = new Size(0, PAYLINE);
      dot(pr, solid(PAY_GOLD), 6); pr.addSpacer(3);
      txt(pr, payShort(p.title), F.semi(8.5), solid(PAY_GOLD), { min: 0.7 });
    });
    r.addSpacer(6);
    const list = col(r);
    const evs = evsOf[i];
    if (!evs.length) { txt(list, emptyText(d), F.semi(m.title), ink(0.4)); r.addSpacer(); return; }
    evs.forEach((e, j) => {
      if (j) list.addSpacer(m.lgap);
      const ln = row(list);
      ln.backgroundColor = tint(e.color); ln.cornerRadius = 5; ln.setPadding(m.vpad, 0, m.vpad, 6); flag(ln, e);
      const bar = ln.addStack(); bar.size = new Size(3, m.bar); bar.backgroundColor = solid(e.color); bar.cornerRadius = 1.5;
      ln.addSpacer(5);
      txt(ln, warn(e, e.title), F.semi(m.title), ink(), { min: 0.85 });
      ln.addSpacer(4);
      ln.addSpacer();
      txt(ln, timeRange(e), F.num(m.time), ink(0.66));
    });
  });
  if (st) { w.addSpacer(4); status(w, gf); }
}

/* ---------------- Today (small, medium, large) — pocket-14/15 ---------------- */
// Joe (Nov 21): didn't get the "1h 20m Free / Free Now, Until 11p" lines, and the box went empty once the day was done.
// Now: today's events that haven't ended (start–end times), then the next days fill the rest of the box.
// Once today's last timed event ends, it rolls over and tomorrow leads (a day with only all-day items rolls at 6 PM).
// No free-time lines, no "+N", no blank space.
// pocket-15 (Joe: big gaps between days on a light day; make small + medium match): picks the biggest row size that
// still shows `goal` days (large 4, medium/small 2); if none does, the size that shows the most days. Leftover room
// then makes rows taller (up to growMax) and only the rest goes to the flexible gaps between days.
const hdShort = (t) => String(t || '').replace(/^home depot shift\s*[–-]\s*/i, 'HD Shift · ');
function shortDur(ms) { const m = Math.max(1, Math.round(ms / 60000)); if (m < 60) return m + 'm'; const h = Math.floor(m / 60), r = m % 60; return h + 'h' + (r ? ' ' + r + 'm' : ''); }
function todayLeft(d, now) { // today's all-day items (not paychecks: pocket-22) + timed events that haven't ended
  const timed = d.events.filter((e) => (e.e ? e.e > now : !e.past));
  return allDayRows(d).concat(timed);
}
const ROWS_WIDE = [
  { row: 30, gap: 4, title: 13, time: 11.5, bar: 20 },
  { row: 25, gap: 3, title: 12, time: 10.5, bar: 16 },
  { row: 21, gap: 2, title: 11, time: 10, bar: 13 },
  { row: 18, gap: 2, title: 10.5, time: 9.5, bar: 11 }
];
const TODAY_CFG = {
  large: { head: 24, sec: 17, goal: 4, growMax: 12, M: ROWS_WIDE },
  medium: { head: 22, sec: 17, goal: 2, growMax: 8, M: ROWS_WIDE },
  small: { head: 21, sec: 15, goal: 2, growMax: 6, M: [ // small is narrow: title over time, then one line "3p Title"
    { row: 32, gap: 4, title: 12, time: 10.5, bar: 22, two: true },
    { row: 27, gap: 3, title: 11, time: 9.5, bar: 18, two: true },
    { row: 24, gap: 2, title: 10.5, time: 9, bar: 16, two: true },
    { row: 17, gap: 2, title: 10.5, time: 10, bar: 11, one: true }
  ] }
};
function todayPlan(days, now, budget, cfg) {
  const t0 = days[0];
  const timedLeft = t0.events.some((e) => (e.e ? e.e > now : !e.past));
  const rolled = days.length > 1 && !timedLeft && (t0.events.length > 0 || new Date(now).getHours() >= 18);
  const start = rolled ? 1 : 0;
  const list = days.slice(start).map((d, k) => (k === 0 && !rolled ? todayLeft(d, now) : dayEvents(d)));
  const MINGAP = 8; // a flexible gap never renders below ~8pt
  const secH = (m, k) => { const n = list[k].length; const rows = n ? n * m.row + (n - 1) * m.gap : (k === 0 ? m.row : 0); return (k ? cfg.sec : 0) + rows; };
  const total = (m, n) => { let t = 0; for (let k = 0; k < n; k++) t += secH(m, k) + (k ? MINGAP : 0); return t; };
  const fit = (m) => { if (total(m, 1) > budget) return 0; let n = 1; while (n < list.length && total(m, n + 1) <= budget) n++; return n; };
  const goal = Math.min(cfg.goal, list.length);
  let m = cfg.M.find((x) => fit(x) >= goal);
  if (!m) { m = cfg.M.reduce((a, b) => (fit(b) > fit(a) ? b : a)); if (!fit(m)) m = cfg.M[cfg.M.length - 1]; }
  // A day too full for the box even at the smallest rows (6+ events left on a medium, 5+ on a small) can't show
  // everything; only then the last row says how many more (the large never gets here in practice).
  let more = 0;
  if (total(m, 1) > budget && list[0].length > 1) {
    const cap = Math.max(1, Math.floor((budget + m.gap) / (m.row + m.gap)) - 1);
    more = list[0].length - cap; list[0] = list[0].slice(0, cap);
  }
  const n = Math.max(1, fit(m));
  // leftover room goes into taller rows first, so the gaps between days stay tight
  let rows = 0; for (let k = 0; k < n; k++) rows += Math.max(list[k].length, k === 0 ? 1 : 0);
  if (more) rows++;
  const grow = rows ? Math.min(m.one ? 3 : cfg.growMax, Math.floor((budget - total(m, n) - (more ? m.row + m.gap : 0)) * 0.75 / rows)) : 0;
  if (grow > 0) m = Object.assign({}, m, { row: m.row + grow, bar: m.bar + grow });
  return { rolled, start, list, m, n, more, used: total(m, n) };
}
function todayRow(p, e, m, tag) {
  const r = row(p); r.size = new Size(0, m.row);
  r.backgroundColor = tint(e.color, !!tag); r.cornerRadius = m.one ? 5 : 8; r.setPadding(0, 0, 0, m.one || m.two ? 5 : 8);
  if (tag) { r.borderColor = new Color(e.color, 0.7); r.borderWidth = 1; }
  flag(r, e); // pocket-23
  const bar = r.addStack(); bar.size = new Size(3, m.bar); bar.backgroundColor = solid(e.color); bar.cornerRadius = 1.5;
  r.addSpacer(m.one || m.two ? 5 : 7);
  if (m.one) { // small, tight: "3p HD Shift · App"
    const when = timeRange(e).split('–')[0];
    txt(r, when, F.num(m.time), tag ? solid(e.color) : ink(0.66)); r.addSpacer(4);
    txt(r, warn(e, hdShort(e.title)), F.semi(m.title), ink(), { min: 0.8 }); r.addSpacer();
    return r;
  }
  if (m.two) { // small: title, then "Now · 8a–4:30p"
    const c = col(r);
    txt(c, warn(e, hdShort(e.title)), F.semi(m.title), ink(), { min: 0.8 });
    const t = row(c);
    if (tag) txt(t, tag + ' · ', F.semi(m.time), solid(e.color));
    txt(t, timeRange(e), F.num(m.time), ink(0.66), { min: 0.8 });
    r.addSpacer();
    return r;
  }
  txt(r, warn(e, hdShort(e.title)), F.semi(m.title), ink(), { min: 0.8 });
  if (tag) { r.addSpacer(6); txt(r, tag, F.semi(m.time - 1), solid(e.color)); }
  r.addSpacer(6); r.addSpacer();
  txt(r, timeRange(e), F.num(m.time), ink(0.66));
  return r;
}
function drawToday(w, gf, fam) {
  const now = Date.now(), days = gf.data.days, st = hasStatus(gf);
  const f = fam3(fam), cfg = TODAY_CFG[f], small = f === 'small';
  w.setPadding(10, small ? 11 : 12, 10, small ? 11 : 12);
  const budget = box(f).h - 20 - cfg.head - (st ? 16 : 0);
  const P = todayPlan(days, now, budget, cfg);
  const lead = days[P.start];
  // header: date · Today/Tomorrow · what's happening now (the small one shows Now/Next on the row instead)
  let right = '', tagged = null, tag = '';
  if (P.rolled) right = 'Today Done';
  else {
    const timed = P.list[0].filter((e) => e.s && e.e);
    const cur = timed.find((e) => e.s <= now && e.e > now), nx = timed.find((e) => e.s > now);
    if (cur) { right = 'Now · Till ' + clock(cur.e); tagged = cur; tag = 'Now'; }
    else if (nx) { right = 'Next in ' + shortDur(nx.s - now); tagged = nx; tag = 'Next'; }
  }
  const h = row(w);
  if (small) {
    txt(h, lead.weekday + ' ' + lead.day, F.disp(14), ink());
    h.addSpacer(5);
    txt(h, P.rolled ? 'Tmrw' : 'Today', F.dispMed(11.5), solid(ACCENT));
    payMarks(h, lead, 8, 'dot'); // pocket-22
    h.addSpacer();
    if (lead.notes.length) dot(h, solid(lead.notes[0].color), 8, true);
    w.addSpacer(5);
  } else {
    txt(h, lead.weekday + ', ' + lead.month + ' ' + lead.day, F.disp(f === 'large' ? 15 : 14), ink());
    h.addSpacer(6);
    txt(h, P.rolled ? 'Tomorrow' : 'Today', F.dispMed(f === 'large' ? 13 : 12), solid(ACCENT));
    if (lead.notes.length) { h.addSpacer(6); dot(h, solid(lead.notes[0].color), 9, true); }
    payMarks(h, lead, 10.5, 'short'); // pocket-22: "● INC Pay" pill (short so "Next in 4m" still fits)
    h.addSpacer();
    if (right) txt(h, right, F.semi(11), ink(0.66));
    w.addSpacer(f === 'large' ? 6 : 5);
  }
  for (let k = 0; k < P.n; k++) {
    const d = days[P.start + k], evs = P.list[k];
    if (k) {
      w.addSpacer(); // flexible gap between days fills the real box
      const s = row(w);
      txt(s, small ? d.weekday + ' ' + d.day : d.weekday + ', ' + d.month + ' ' + d.day, F.semi(small ? 10.5 : 11), ink(0.66));
      if (d.notes.length) {
        s.addSpacer(5); dot(s, solid(d.notes[0].color), 8, true);
        if (!small) { s.addSpacer(3); txt(s, d.notes[0].title, F.semi(10.5), ink(0.5)); }
      }
      payMarks(s, d, small ? 7 : 10.5, small ? 'dot' : 'full'); // pocket-22: "Thu, Dec 3  ● INC Paycheck"
      s.addSpacer();
      if (!evs.length) { txt(s, small ? 'Free' : 'Free All Day', F.semi(small ? 10.5 : 11), solid(GREEN)); continue; }
      w.addSpacer(small ? 2 : 3);
    }
    if (!evs.length) { // lead day with nothing on it
      const r = row(w); r.size = new Size(0, P.m.row); r.backgroundColor = card(); r.cornerRadius = 8; r.setPadding(0, 10, 0, 10);
      txt(r, d.none_text || 'Free All Day', F.semi(P.m.title), solid(GREEN)); r.addSpacer();
      continue;
    }
    evs.forEach((e, j) => {
      if (j) w.addSpacer(P.m.gap);
      todayRow(w, e, P.m, k === 0 && e === tagged ? tag : '');
    });
    if (k === 0 && P.more) {
      w.addSpacer(P.m.gap);
      const r = row(w); r.size = new Size(0, P.m.row); r.backgroundColor = card(); r.cornerRadius = 6; r.setPadding(0, 8, 0, 8);
      txt(r, P.more + ' More Today · Tap for Glance', F.semi(P.m.title), ink(0.66), { min: 0.8 }); r.addSpacer();
    }
  }
  if (P.n === 1 && !P.more) w.addSpacer(); // nothing after the lead day: keep it under the header
  if (st) { w.addSpacer(4); status(w, gf); }
}

/* ---------------- Today / Tomorrow ---------------- */
function drawDay(w, gf, idx, fam) {
  if (blocked(w, gf, 'glance')) return;
  w.url = GLANCE_URL;
  if (idx === 0) return drawToday(w, gf, fam); // pocket-14/15: every Today size
  const d = gf.data.days[idx], f = fam3(fam), st = hasStatus(gf);
  const lines = [];
  d.all_day.forEach((e) => { if (!isPay(e)) lines.push({ kind: 'event', title: e.title, color: e.color, when: 'All Day', start_label: 'All Day' }); }); // pocket-22
  d.timeline.forEach((t) => { if (!(idx === 0 && t.past)) lines.push(t); });

  if (f === 'small') {
    const h = row(w);
    txt(h, d.weekday + ' ' + d.day, F.disp(15), ink()); h.addSpacer(5);
    txt(h, idx === 0 ? 'Today' : 'Tmrw', F.dispMed(12), solid(ACCENT));
    payMarks(h, d, 8, 'dot'); // pocket-22
    h.addSpacer();
    if (d.notes.length) dot(h, solid(d.notes[0].color), 9, true);
    if (d.free_text) txt(w, d.free_text, F.semi(11), d.free_text === 'Full' ? ink(0.4) : solid(GREEN));
    w.addSpacer(6);
    const evs = lines.filter((t) => t.kind === 'event');
    if (!evs.length) { w.addSpacer(); txt(w, emptyText(d), F.dispMed(14), ink(0.66), { lines: 2 }); w.addSpacer(); status(w, gf); return; }
    const max = st ? 2 : 3, list = evs.length > max ? evs.slice(0, max - 1) : evs;
    list.forEach((t, i) => {
      if (i) w.addSpacer(4);
      const r = row(w);
      r.backgroundColor = tint(t.color, t.next); r.cornerRadius = 8;
      if (t.next) { r.borderColor = new Color(t.color, 0.6); r.borderWidth = 1; }
      flag(r, t);
      const bar = r.addStack(); bar.size = new Size(3, 28); bar.backgroundColor = solid(t.color);
      r.addSpacer(6);
      const c = col(r); c.setPadding(2, 0, 2, 4);
      txt(c, warn(t, t.title), F.semi(11.5), ink());
      txt(c, t.when, F.num(10), ink(0.66));
      r.addSpacer();
    });
    more(w, evs.length - list.length);
    w.addSpacer(); status(w, gf); return;
  }

  const h = row(w);
  txt(h, d.weekday + ', ' + d.month + ' ' + d.day, F.disp(15), ink());
  h.addSpacer(6);
  txt(h, idx === 0 ? 'Today' : 'Tomorrow', F.dispMed(13), solid(ACCENT));
  d.notes.forEach((n) => { h.addSpacer(6); dot(h, solid(n.color), 9, true); h.addSpacer(3); txt(h, n.title, F.semi(11), ink(0.66)); });
  payMarks(h, d, 11, 'short'); // pocket-22
  h.addSpacer();
  if (d.free_text) txt(h, d.free_text, F.semi(12), d.free_text === 'Full' ? ink(0.4) : solid(GREEN));
  w.addSpacer(f === 'large' ? 10 : 6);
  if (!lines.length) { w.addSpacer(); txt(w, emptyText(d), F.dispMed(15), ink(0.66)); w.addSpacer(); status(w, gf); return; }
  const max = Math.min(f === 'large' ? 12 : 5, fitRows(f, f === 'large' ? 24 : 20, f === 'large' ? 4 : 3, f === 'large' ? 30 : 26)) - (st ? 1 : 0);
  const shown = lines.length > max ? lines.slice(0, max - 1) : lines;
  const H = f === 'large' ? 24 : 20;
  shown.forEach((t, i) => {
    if (i) w.addSpacer(f === 'large' ? 4 : 3);
    const r = row(w);
    if (t.kind === 'free') { r.setPadding(1, 10, 1, 8); txt(r, t.text, F.semi(11.5), solid(GREEN)); r.addSpacer(); return; }
    r.backgroundColor = tint(t.color, t.next); r.cornerRadius = 8; r.setPadding(0, 0, 0, 8);
    if (t.next) { r.borderColor = new Color(t.color, 0.6); r.borderWidth = 1; }
    flag(r, t);
    const bar = r.addStack(); bar.size = new Size(3, H); bar.backgroundColor = solid(t.color); bar.cornerRadius = 1.5;
    r.addSpacer(7);
    txt(r, warn(t, t.title), F.semi(f === 'large' ? 13.5 : 12.5), ink());
    r.addSpacer(6);
    if (t.next) { txt(r, 'Next', F.semi(10), solid(t.color)); r.addSpacer(6); }
    r.addSpacer();
    txt(r, t.when, F.num(11.5), ink(0.66));
  });
  more(w, lines.length - shown.length);
  // Large with room to spare: show the next day's plans underneath
  const nd = gf.data.days[idx + 1];
  const room = max - shown.length - 2;
  if (f === 'large' && nd && room >= 2) {
    const evs = dayEvents(nd);
    w.addSpacer(12);
    const nh = row(w);
    txt(nh, nd.weekday + ', ' + nd.month + ' ' + nd.day, F.dispMed(13), ink(0.66));
    payMarks(nh, nd, 10.5, 'full'); // pocket-22
    nh.addSpacer();
    if (nd.free_text) txt(nh, nd.free_text, F.semi(11), nd.free_text === 'Full' ? ink(0.4) : solid(GREEN));
    w.addSpacer(5);
    if (!evs.length) txt(w, nd.none_text || 'Free All Day', F.semi(12), ink(0.4));
    const take = evs.length > room ? evs.slice(0, room - 1) : evs;
    take.forEach((e, i) => {
      if (i) w.addSpacer(4);
      const r = row(w); r.backgroundColor = card(); r.cornerRadius = 8; r.setPadding(0, 0, 0, 8); flag(r, e);
      const bar = r.addStack(); bar.size = new Size(3, 20); bar.backgroundColor = solid(e.color); bar.cornerRadius = 1.5;
      r.addSpacer(7); txt(r, warn(e, e.title), F.semi(12.5), ink(0.66)); r.addSpacer();
      txt(r, e.when || e.start_label, F.num(11.5), ink(0.4));
    });
    more(w, evs.length - take.length);
  }
  w.addSpacer();
  status(w, gf);
}

/* ---------------- Build one widget ---------------- */
async function build(mode, family) {
  const words = String(mode || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  BOXSET = words.includes('tv') ? BOX_TV : BOX; // pocket-16
  mode = words.filter((x) => x !== 'tv')[0] || '';
  if (!mode) mode = family === 'large' || family === 'extraLarge' ? 'week' : 'today';
  const gf = await feed('glance');
  applyLook(gf);
  const w = shell();
  if (mode === 'week') drawWeek(w, gf, family);
  else if (mode === 'tomorrow') drawDay(w, gf, 1, family);
  else if (mode === 'today') drawDay(w, gf, 0, family);
  else message(w, 'Unknown Mode', 'Use today, tomorrow or week.');
  return w;
}

/* ---------------- In the app: set the key, preview ---------------- */
async function say(title, msg) { const a = new Alert(); a.title = title; a.message = msg || ''; a.addAction('OK'); await a.present(); }

async function setKey() {
  const a = new Alert();
  a.title = 'Set Brain Key';
  a.message = 'Paste BRAIN_WIDGET_KEY from 1Password. Brain.js and Phone Widgets use the same key.';
  a.addSecureTextField('Key', '');
  a.addAction('Save'); a.addCancelAction('Cancel');
  if ((await a.present()) === -1) return;
  const v = a.textFieldValue(0).trim();
  if (v) { Keychain.set(BRAIN_KEY, v); await say('Saved', 'Stored in this iPhone\'s keychain.'); }
}

async function menu() {
  const opts = [['Preview Today', 'today'], ['Preview Tomorrow', 'tomorrow'], ['Preview This Week', 'week']];
  const a = new Alert();
  a.title = 'Calendar';
  a.message = VERSION + seenScreen() + ' · Brain key ' + (brainKey() ? 'set' : 'missing');
  opts.forEach((o) => a.addAction(o[0]));
  a.addAction('Set Brain Key');
  a.addCancelAction('Done');
  const i = await a.present();
  if (i === -1) return;
  if (i === opts.length) return setKey();
  const mode = opts[i][1];
  const sz = new Alert(); sz.title = opts[i][0]; sz.message = 'Which size?';
  ['Small', 'Medium', 'Large'].forEach((x) => sz.addAction(x)); sz.addCancelAction('Cancel');
  const k = await sz.present();
  if (k === -1) return;
  const fam = ['small', 'medium', 'large'][k];
  const w = await build(mode, fam);
  BOXSET = BOX;
  if (fam === 'small') await w.presentSmall(); else if (fam === 'large') await w.presentLarge(); else await w.presentMedium();
}

/* ---------------- Run ---------------- */
if (config.runsInWidget) {
  noteScreen(config.widgetFamily);
  Script.setWidget(await build(args.widgetParameter, config.widgetFamily));
} else await menu();
Script.complete();
