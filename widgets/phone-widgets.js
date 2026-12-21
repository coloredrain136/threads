// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: magic;
// Phone Widgets (phone-setup-58) · Scriptable
// One script for the new Phone Studio widgets. Set the widget's Parameter to one of:
//   inc      INC Day          (everything on your INC calendar today, on-sites as one card + time left from Glance's "Working")
//   hd       HD Shifts        (Glance: "Home Depot Shift" events, estimated breaks, next HD payday)
//   liftoff  Liftoff Schedule (Glance: events starting with "Liftoff")
//   due      Due Soon         (Ledger through the brain: bills + subscription charges in the next 14 days)
//   spend    Left to Spend    (Ledger through the brain: Safe to Spend, Spending, Left Till Payday)
//   people   Irina & Jeremiah (Irina from Nova through Glance, Jeremiah from his shared Apple Calendar)
//   jeremiah Jeremiah's Day   (his shared Apple Calendar)
//   irina    Irina's Day      (her Nova schedule, through Glance's widget feed; needs glance-10)
//   next     Up Next          (lock screen: your next Glance event, then what's after it)
//   remember Remember This    (Next Up: every open Remember This item + brain rows + today's calendar heads-up)
//   said     Said at Work     (only the Home Depot items from Remember This)
//   onsite   INC On-Sites     (your INC Outlook calendar, read on the phone only: on-sites, office time, day off)
// Works at small, medium and large. Every code also works on the lock screen (rectangle, circle, inline). Run it in the Scriptable app for previews and settings.
// phone-setup-35: on the Today View add " tv" (e.g. "due tv", "irina tv") so it sizes for the Today View's bigger boxes.
// phone-setup-58 (Joe, Dec 21: "everything should come from the brain"): every feed comes from zerogee.dev/api/widget with one
//   key, BRAIN_WIDGET_KEY (keychain brain_widget_key, the same one Brain.js uses). Calendar = s=calendar (Glance through the
//   brain), money = s=money (Ledger), Remember This = s=remember, Mark Done = POST ?do=done. Pocket isn't used anymore.
//   Only Jeremiah's calendar and the INC calendar are read on the phone (they never leave it).
// INC On-Sites: run the script → Pick INC Calendar once (saved as inc_cal). Nothing from that calendar leaves the phone.

const VERSION = 'phone-setup-58';
// phone-setup-57 (Joe, Dec 7): INC Day shows one "Morning Huddle" (his calendar has "Daily - Company Huddle" and
//   "Meeting: Morning Huddle" at the same time). On-Sites after 5 PM (and on weekends) shows the next workday's on-sites
//   (Friday night / Saturday / Sunday → Monday's), no more "Day Off" card.
// phone-setup-56: INC Day rows look like Remember This rows (max 50pt, 15pt titles); the whole day shows, done items dimmed with ✓.
// phone-setup-55: INC Day card text matches Remember This (16/12/13pt).
// phone-setup-54: INC Day items are cards that split the box height (no floating rows / blank middle).
// phone-setup-53: swapped (Joe): On-Sites = only the on-sites; INC Day = the whole INC day (on-site card + huddles, prep, tickets), no paycheck.
// phone-setup-52: INC Day shows today's tickets (Client/Title events from the INC calendar); On-Sites reads only the first line of
//   drive titles, so a To … From pair is one on-site again (it was counting each drive as its own on-site).
// phone-setup-51: INC Day large fills its box (bigger This Week rows with flexible gaps; no empty block above the buttons).
// phone-setup-49: Glance marks events that overlap another timed event (glance-15: overlap/overlaps); they get ⚠️ in front of the title, like the Glance app.
const warn = (e, s) => (e && e.overlap ? '⚠️ ' : '') + s;
// phone-setup-50: matches Glance's overlap look (glance-16): an overlapping event's row keeps its color and ⚠️ and gets a
// red border (#ff453a, 1.5pt), at every home-screen size. Lock screen widgets have no rows, so they keep just the ⚠️.
// Remember This plan cards get it too: the Remember This server's calendar has no overlap field, so the widget copies it from Glance.
const OVERLAP_RED = new Color('#ff453a');
const OVERLAP_BORDER = 1.5;
function flag(stack, e) { if (e && e.overlap) { stack.borderColor = OVERLAP_RED; stack.borderWidth = OVERLAP_BORDER; } return stack; }
// phone-setup-47: lock screen "spend" shows Left Till Payday (phone-setup-58: Ledger's own number, through the brain).
// phone-setup-58: Left Till Payday comes straight from Ledger (week.left / week.over), so there's no budget number here anymore.
const BRAIN = 'https://zerogee.dev';
const BRAIN_KEY = 'brain_widget_key'; // shared with Brain.js (Scriptable's keychain is shared between scripts)
const GLANCE_APP = 'https://glance.zerogee.dev'; // where schedule widgets open on tap
const REMEMBER_URL = 'https://north.zerogee.dev/?tab=reminders'; // Remember This's page lives in North now (remember-this-8)
const LEDGER_URL = 'https://ledger.zerogee.dev';

const MATCH = {
  inc: (t) => /^working$/i.test(t.trim()),
  hd: (t) => /^home depot shift/i.test(t.trim()),
  liftoff: (t) => /^liftoff/i.test(t.trim())
};
const ACCENT = { inc: '#0a84ff', hd: '#f96302', liftoff: '#FFC928', due: '#ff9f0a', spend: '#30d158', people: '#ff6fa8', jeremiah: '#64d2ff', irina: '#ff6fa8', next: '#5b8cff', remember: '#7d7aff', said: '#f96302', onsite: '#0a84ff' };
const TITLE = { inc: 'INC Day', hd: 'HD Shifts', liftoff: 'Liftoff', due: 'Due Soon', spend: 'Left to Spend', people: 'Irina & Jeremiah', jeremiah: 'Jeremiah', irina: 'Irina', next: 'Up Next', remember: 'Remember This', said: 'Said at Work', onsite: 'INC On-Sites' };
const SYMBOL = { inc: 'briefcase.fill', hd: 'hammer.fill', liftoff: 'paperplane.fill', due: 'calendar.badge.clock', spend: 'dollarsign.circle.fill', people: 'person.2.fill', jeremiah: 'person.fill', irina: 'heart.fill', next: 'calendar', remember: 'checklist', said: 'bubble.left.fill', onsite: 'car.fill' };

const BG = Color.dynamic(new Color('#F2F2F7'), new Color('#1C1C1E'));
const FG = Color.dynamic(new Color('#111111'), new Color('#FFFFFF'));
const SUB = Color.dynamic(new Color('#6E6E73'), new Color('#A1A1A6'));
const CARD = Color.dynamic(new Color('#FFFFFF'), new Color('#2C2C2E'));
const RED = new Color('#ff453a');
const GREEN = new Color('#30d158');
const STAR = new Color('#ffd60a');

// iPhone Duo widgets are shorter than the 15 Pro Max's (medium ~312x146, large ~312x330).
const DUO = (function () { try { const z = Device.screenSize(), a = Math.min(z.w, z.h), b = Math.max(z.w, z.h); return (a === 466 && b === 678) || (a === 626 && b === 890); } catch (e) { return false; } })();
// phone-setup-34: widget box heights (same table as Pocket). Unknown screens get the Duo's smallest box so nothing crops;
// flexible gaps stretch to fill a bigger real box.
const BOX_H_HOME = (function () {
  let a = 0, b = 0; try { const z = Device.screenSize(); a = Math.min(z.w, z.h); b = Math.max(z.w, z.h); } catch (e) {}
  if (a === 466 && b === 678) return { small: 156, medium: 156, large: 353 };
  if (a === 430 && b === 932) return { small: 170, medium: 170, large: 382 };
  return { small: 146, medium: 146, large: 330 };
})();
// phone-setup-35: Today View boxes are bigger (Joe's Duo, Nov 22: large ~338×359). "tv" in the Parameter switches to these.
const BOX_H_TV = { small: 158, medium: 158, large: 356 };
let BOX_H = BOX_H_HOME;
// phone-setup-39: box widths, used to tell whether a Remember This title fits on one line (Duo medium/large ~312 wide, Today View ~338).
const BOX_W_HOME = 312, BOX_W_TV = 338;
let BOX_W = BOX_W_HOME;

// ---------- small helpers ----------
const MIN = 60000;
function t12(ms) { const d = new Date(ms); let h = d.getHours(); const m = d.getMinutes(); const ap = h < 12 ? 'a' : 'p'; h = h % 12 || 12; return h + (m ? ':' + String(m).padStart(2, '0') : '') + ap; }
function span(s, e) { return t12(s) + '–' + t12(e); }
function dur(ms) { let m = Math.max(0, Math.round(ms / MIN)); const h = Math.floor(m / 60); m %= 60; return h ? h + 'h' + (m ? ' ' + m + 'm' : '') : m + 'm'; }
function money(n) { return '$' + Math.round(Math.abs(n)).toLocaleString('en-US'); }
function dayWord(d) { return d.is_today ? 'Today' : (d.rel === 1 ? 'Tomorrow' : d.weekday); }
function inDays(n) { return n <= 0 ? 'Today' : n === 1 ? 'Tomorrow' : 'In ' + n + 'd'; }
function cleanLift(t) { const c = t.replace(/^liftoff\s*:\s*/i, ''); return c || t; }
function hdDept(t) { const m = t.match(/[–-]\s*(.+)$/); return m ? m[1].trim() : 'Shift'; }
// How many 12pt list rows fit under a status block (big line + sub line) in this size. phone-setup-35 (fills the gray at the bottom).
// Leftover room spreads the rows apart (gap up to 10pt) so there's no gray block at the bottom.
function listPlan(size, extra) {
  const H = BOX_H[size] || BOX_H.medium;
  const avail = H - 28 - 24 - 29 - 15 - 8 - 8 - (extra || 0); // last 8 = the closing flexible spacer
  const n = Math.max(1, Math.min(10, Math.floor((avail + 3) / 19)));
  return { n, gap: Math.max(3, Math.min(10, Math.floor((avail - n * 16) / n))) };
}

// ---------- data ----------
const fm = FileManager.local();
function cachePath(name) { return fm.joinPath(fm.documentsDirectory(), 'phone-widgets-' + name + '.json'); }
const FEED_LABEL = { glance: 'Your Calendar', money: 'Ledger', remember: 'Remember This', 'remember-hd': 'Remember This' };
// phone-setup-58: one feed, the brain. The brain answers ok:false (with a message) when it can't reach an app it reads for us.
async function feed(name, query) {
  const label = FEED_LABEL[name] || name;
  const key = Keychain.contains(BRAIN_KEY) ? Keychain.get(BRAIN_KEY) : '';
  if (!key) return { error: 'Run Phone Widgets in Scriptable → Set Brain Key.' };
  try {
    const r = new Request(BRAIN + '/api/widget?' + query);
    r.headers = { 'x-brain-key': key };
    r.timeoutInterval = 12;
    const j = await r.loadJSON();
    if (r.response && r.response.statusCode === 401) return { error: 'Brain key didn\'t work. Run the script → Set Brain Key.' };
    if (!j || j.error) throw new Error((j && (j.message || j.error)) || 'bad answer');
    if (j.ok === false) { const e = new Error(j.message || 'Can\'t reach ' + label + ' right now.'); e.brain = true; throw e; }
    fm.writeString(cachePath(name), JSON.stringify({ at: Date.now(), j }));
    return { j };
  } catch (e) {
    if (fm.fileExists(cachePath(name))) {
      const c = JSON.parse(fm.readString(cachePath(name)));
      return { j: c.j, offline: 'Offline · from ' + dur(Date.now() - c.at) + ' ago' };
    }
    return { error: e.brain ? e.message : 'Can\'t reach ' + label + ' right now.' };
  }
}
const glance = () => feed('glance', 's=calendar');
const moneyFeed = () => feed('money', 's=money');
const remember = (place) => feed(place ? 'remember-' + place : 'remember', 's=remember' + (place ? '&place=' + place : ''));

// Flatten Glance days into events with a day reference.
function glanceEvents(j, test) {
  const out = [];
  (j.days || []).forEach((d, i) => {
    d.rel = i;
    (d.events || []).forEach((e) => { if (test(e.title)) out.push(Object.assign({}, e, { day: d })); });
  });
  return out;
}
function paydays(j) { // from day notes ("INC Paycheck", "HD Paycheck") in the 7-day window
  const out = [];
  (j.days || []).forEach((d, i) => (d.notes || []).concat(d.all_day || []).forEach((n) => {
    if (/paycheck|payday/i.test(n.title)) out.push({ title: n.title, rel: i, day: d });
  }));
  return out;
}

// ---------- widget building ----------
function base(code, w) {
  w.backgroundColor = BG;
  w.setPadding(14, 14, 14, 14);
  w.refreshAfterDate = new Date(Date.now() + 15 * MIN);
  return w;
}
function header(w, code, right) {
  const h = w.addStack(); h.centerAlignContent();
  const ic = h.addImage(SFSymbol.named(SYMBOL[code]).image); ic.imageSize = new Size(14, 14); ic.tintColor = new Color(ACCENT[code]);
  h.addSpacer(5);
  const t = h.addText(TITLE[code]); t.font = Font.semiboldSystemFont(13); t.textColor = new Color(ACCENT[code]); t.lineLimit = 1;
  h.addSpacer();
  if (right) { const r = h.addText(right); r.font = Font.mediumSystemFont(11); r.textColor = SUB; r.lineLimit = 1; }
  w.addSpacer(6);
}
function line(w, text, opts) {
  opts = opts || {};
  const t = w.addText(text);
  t.font = opts.font || Font.systemFont(opts.size || 13);
  t.textColor = opts.color || FG;
  t.lineLimit = opts.lines || 1;
  if (opts.min) t.minimumScaleFactor = opts.min;
  return t;
}
function row(w, left, right, color, opts) {
  opts = opts || {};
  const r = w.addStack(); r.centerAlignContent(); r.spacing = 6;
  // phone-setup-50: an overlapping event's row gets a red border (opts.ev = the Glance event)
  if (opts.ev && opts.ev.overlap) { r.cornerRadius = 6; r.setPadding(2, 4, 2, 6); flag(r, opts.ev); }
  if (color) { const dot = r.addStack(); dot.size = new Size(4, opts.tall ? 26 : 16); dot.cornerRadius = 2; dot.backgroundColor = new Color(color); }
  const col = r.addStack(); col.layoutVertically();
  const a = col.addText(left); a.font = Font.semiboldSystemFont(opts.size || 13); a.textColor = opts.dim ? SUB : FG; a.lineLimit = 1;
  if (opts.sub) { const b = col.addText(opts.sub); b.font = Font.systemFont(11); b.textColor = SUB; b.lineLimit = 1; }
  r.addSpacer();
  if (right) { const c = r.addText(right); c.font = Font.mediumSystemFont(opts.rightSize || 12); c.textColor = opts.rightColor || SUB; c.lineLimit = 1; }
  return r;
}
function button(stack, label, symbol, url, color) {
  const b = stack.addStack(); b.centerAlignContent(); b.setPadding(5, 9, 5, 9); b.cornerRadius = 10; b.backgroundColor = CARD; b.url = url;
  const i = b.addImage(SFSymbol.named(symbol).image); i.imageSize = new Size(12, 12); i.tintColor = new Color(color);
  b.addSpacer(4);
  const t = b.addText(label); t.font = Font.semiboldSystemFont(11); t.textColor = FG; t.lineLimit = 1;
}
const runShortcut = (name) => 'shortcuts://run-shortcut?name=' + encodeURIComponent(name);
function footer(w, note) { if (!note) return; w.addSpacer(4); line(w, note, { size: 10, color: SUB }); }
function errorWidget(code, msg) {
  const w = base(code, new ListWidget()); header(w, code); w.addSpacer();
  line(w, msg, { size: 12, color: SUB, lines: 4 }); w.addSpacer(); return w;
}

// ---------- INC Day ----------
// phone-setup-52 (Joe, Dec 2): INC Day = today's tickets only, from the INC Outlook calendar on the phone (nothing leaves it).
// A ticket is a "Client/Title" event (ConnectWise style), e.g. "Metro Solutions Inc/Go Live / Kickoff". Left out: To/From
// drive events, internal "INC Systems/…" blocks (huddles, onsite prep), and anything without a "Client/" (Teams huddles).
// Finished tickets drop off; the one happening now is highlighted. Top line = time left from Glance's "Working" block.
const INC_INTERNAL = /^inc systems\b/i;
function ticketOf(e) {
  if (tripName(e.title)) return null;
  const m = String(e.title || '').match(/^([^\/]+)\/(.+)$/);
  if (!m || INC_INTERNAL.test(m[1].trim())) return null;
  return { client: m[1].trim(), what: m[2].trim(), s: e.s, e: e.e };
}
// phone-setup-53: how an INC calendar item reads on a widget. "Client/Title" → Title (client under it); "INC Systems/X" → X.
// phone-setup-57: a "Meeting: " in front is dropped too.
function incLabel(x) {
  const t = ticketOf(x);
  if (t) return { main: t.what, sub: t.client };
  return { main: firstLine(x.title).replace(/^inc systems\s*\/\s*/i, '').replace(/^meeting\s*:\s*/i, '') || x.title, sub: '' };
}
// phone-setup-57 (Joe): two huddles sit on his calendar at the same time ("Daily - Company Huddle" and "Meeting: Morning Huddle").
// INC Day shows one, called "Morning Huddle" (it keeps the first one's times).
const HUDDLE_AM = /company huddle|morning huddle/i;
function oneHuddle(items) {
  let kept = false;
  return items.reduce((out, x) => {
    if (x.site || !HUDDLE_AM.test(x.main)) { out.push(x); return out; }
    if (kept) return out;
    kept = true; out.push(Object.assign({}, x, { main: 'Morning Huddle', sub: '' }));
    return out;
  }, []);
}
// An on-site card: the ticket(s) you're there for, then "On-Site · Client"
function siteLabel(st) {
  const tks = (st.inside || []).map((x) => ticketOf(x)).filter(Boolean);
  const client = tks.length ? tks[0].client : st.title;
  return { main: tks.length ? tks.map((t) => t.what).join(' · ') : client, sub: 'On-Site · ' + client, right: (st.trip ? 'Leave ' : '') + span(st.s, st.e) };
}
async function incTickets(now) {
  const cal = await incCal();
  if (!cal) return { error: 'Run Phone Widgets in Scriptable → Pick INC Calendar.' };
  const all = (await incDay(cal, new Date(now))).map(ticketOf).filter(Boolean);
  return { all, left: all.filter((t) => t.e > now) };
}
// phone-setup-56: one INC Day item, drawn like a Remember This row (gray card, color bar, 15pt title, time on the right).
// Done items stay, dimmed with a check, so the list reads as the whole day; the one happening now is tinted with a border.
function incRow(w, x, h, now) {
  const done = x.e <= now, live = !done && x.s <= now;
  const color = done ? '#8e8e93' : x.site ? ACCENT.onsite : '#8e8e93';
  const r = w.addStack(); r.size = new Size(0, h); r.centerAlignContent();
  r.backgroundColor = live ? new Color(x.site ? ACCENT.onsite : ACCENT.inc, 0.22) : CARD;
  r.cornerRadius = Math.min(9, h / 2.4); r.setPadding(0, 7, 0, 10);
  if (live) { r.borderColor = new Color(x.site ? ACCENT.onsite : ACCENT.inc, 0.7); r.borderWidth = 1; }
  const bar = r.addStack(); bar.size = new Size(4, Math.max(10, h - 12)); bar.cornerRadius = 2; bar.backgroundColor = new Color(color, done ? 0.5 : 1);
  r.addSpacer(8);
  const c = r.addStack(); c.layoutVertically();
  const fs = h >= 36 ? 15 : 14;
  const t = c.addText((done ? '✓ ' : '') + x.main); t.font = Font.semiboldSystemFont(fs); t.textColor = done ? SUB : FG; t.lineLimit = 1; t.minimumScaleFactor = 0.8;
  if (x.sub && !done && h >= 38) { const sb = c.addText(x.sub); sb.font = Font.mediumSystemFont(11); sb.textColor = x.site ? new Color(ACCENT.onsite) : SUB; sb.lineLimit = 1; sb.minimumScaleFactor = 0.8; }
  r.addSpacer(6); r.addSpacer();
  const when = live ? 'Now · till ' + t12(x.e) : span(x.s, x.e);
  const d = r.addText(when); d.font = Font.mediumSystemFont(12.5); d.textColor = live ? new Color(x.site ? ACCENT.onsite : ACCENT.inc) : SUB; d.lineLimit = 1; d.minimumScaleFactor = 0.8;
  return r;
}
async function incWidget(j, size, offline) {
  // phone-setup-53 (Joe): INC Day = everything on the INC calendar today. On-sites are one card (the To/From drives fold in),
  // then huddles, prep, tickets. Finished items drop off; the one happening now is highlighted. No paycheck line.
  const w = base('inc', new ListWidget()); w.url = 'ms-outlook://';
  const now = Date.now();
  const block = glanceEvents(j, MATCH.inc).find((e) => e.day.rel === 0);
  let status;
  if (block && now < block.s) status = 'Starts ' + t12(block.s);
  else if (block && now < block.e) status = dur(block.e - now) + ' Left · Off at ' + t12(block.e);
  else status = block ? 'Off for the day' : 'Off today';
  header(w, 'inc');
  line(w, status, { font: Font.semiboldSystemFont(size === 'small' ? 13 : 15), color: block && now >= block.s && now < block.e ? FG : SUB, min: 0.8 });
  const cal = await incCal();
  let items = [], total = 0;
  if (cal) {
    const today = new Date(now), list = await incDay(cal, today), plan = planIncDay(list, today);
    const all = plan.sites.map((st) => Object.assign({ site: true }, st, siteLabel(st)))
      .concat(plan.other.map((x) => Object.assign({ s: x.s, e: x.e }, incLabel(x), { right: span(x.s, x.e) })));
    items = oneHuddle(all.sort((a, b) => a.s - b.s)); // phone-setup-56: the whole day (done ones dimmed); 57: one Morning Huddle
    total = items.length;
  }
  const rightOf = (x) => (x.s <= now ? 'Now · till ' + t12(x.e) : x.right);
  if (size === 'small') {
    w.addSpacer();
    if (!cal) line(w, 'Run Phone Widgets → Pick INC Calendar.', { size: 11, color: SUB, lines: 3 });
    else if (!items.some((x) => x.e > now)) line(w, total ? 'Done for today' : 'Nothing today', { font: Font.boldSystemFont(16) });
    else {
      const x = items.find((y) => y.e > now);
      line(w, x.main, { font: Font.boldSystemFont(15), lines: 2, min: 0.8 });
      if (x.sub) line(w, x.sub, { size: 11, color: x.site ? new Color(ACCENT.onsite) : SUB, min: 0.8 });
      line(w, rightOf(x), { size: 12, color: x.s <= now ? new Color(ACCENT.inc) : SUB, min: 0.8 });
    }
    footer(w, offline); return w;
  }
  w.addSpacer(8);
  if (!cal) { line(w, 'Run Phone Widgets in Scriptable → Pick INC Calendar.', { size: 12, color: SUB, lines: 3 }); w.addSpacer(); }
  else if (!items.length) {
    w.addSpacer();
    line(w, 'Nothing on the INC calendar today', { font: Font.boldSystemFont(17), lines: 2 });
    w.addSpacer();
  } else {
    // phone-setup-56: rows sized like Remember This (30–50pt), stacked from the top with 6pt gaps. Too many to fit:
    // finished items drop off first (oldest first), then a "+N more" line.
    const H = BOX_H[size] || BOX_H.medium, GAP = 6, MIN = 30, MAXH = 50;
    let avail = H - 24 - 26 - 22 - 8 - (size === 'large' ? 36 : 0) - (offline ? 14 : 0);
    const fitN = (a) => Math.max(1, Math.floor((a + GAP) / (MIN + GAP)));
    let list = items.slice();
    while (list.length > fitN(avail)) { const k = list.findIndex((x) => x.e <= now); if (k < 0) break; list.splice(k, 1); } // oldest finished item goes first
    let more = 0;
    if (list.length > fitN(avail)) { avail -= 16; const k = fitN(avail); more = list.length - k; list = list.slice(0, k); }
    const h = Math.max(MIN, Math.min(MAXH, Math.floor((avail - GAP * (list.length - 1)) / list.length)));
    list.forEach((x, i) => { if (i) w.addSpacer(GAP); incRow(w, x, h, now); });
    if (more) { w.addSpacer(4); line(w, '+' + more + ' more today · Tap for Outlook', { size: 11, color: SUB }); }
    w.addSpacer();
  }
  if (size !== 'large') { footer(w, offline); return w; }
  const b = w.addStack(); b.spacing = 8;
  button(b, 'INC Note', 'square.and.pencil', runShortcut('INC Note'), ACCENT.inc);
  button(b, 'Site Photo', 'camera.fill', runShortcut('Site Photo'), ACCENT.inc);
  footer(w, offline);
  return w;
}

// ---------- HD Shifts ----------
function hdBreaks(s, e) { // estimate: 15m breaks; 30m lunch on 6h+ shifts (check your HD schedule)
  const len = (e - s) / 36e5;
  if (len >= 6) return [['Break', s + (e - s) * 0.25], ['Lunch', s + (e - s) * 0.5], ['Break', s + (e - s) * 0.78]];
  if (len >= 3.5) return [['Break', s + (e - s) * 0.5]];
  return [];
}
function hdWidget(j, size, offline) {
  const w = base('hd', new ListWidget()); w.url = GLANCE_APP;
  const now = Date.now();
  const shifts = glanceEvents(j, MATCH.hd).filter((e) => e.e > now);
  const cur = shifts[0];
  const pay = paydays(j).find((p) => /hd|home depot/i.test(p.title));
  header(w, 'hd', size === 'small' ? '' : (pay ? 'Paid ' + inDays(pay.rel) : ''));
  if (!cur) {
    line(w, 'No Shifts', { font: Font.boldSystemFont(22) });
    line(w, 'Nothing in the next 7 days', { size: 12, color: SUB });
    w.addSpacer(); footer(w, offline); return w;
  }
  const on = now >= cur.s;
  line(w, on ? dur(cur.e - now) + ' Left' : (cur.day.rel === 0 ? 'Today ' : dayWord(cur.day) + ' ') + t12(cur.s), { font: Font.boldSystemFont(size === 'small' ? 21 : 24), min: 0.6 });
  line(w, warn(cur, hdDept(cur.title)) + ' · ' + span(cur.s, cur.e), { size: 12, color: cur.overlap ? RED : SUB }); // phone-setup-50: red when it overlaps
  if (size === 'small') {
    w.addSpacer();
    const nb = hdBreaks(cur.s, cur.e).find((b) => b[1] > now);
    if (nb) line(w, nb[0] + ' ~' + t12(nb[1]), { size: 12, color: new Color(ACCENT.hd) });
    footer(w, offline); return w;
  }
  w.addSpacer(8);
  const br = hdBreaks(cur.s, cur.e);
  if (br.length) {
    const s = w.addStack(); s.spacing = 10;
    br.forEach((b) => { const t = s.addText(b[0] + ' ~' + t12(b[1])); t.font = Font.mediumSystemFont(12); t.textColor = b[1] < now ? SUB : new Color(ACCENT.hd); });
    if (!(DUO && size === 'medium')) { w.addSpacer(2); line(w, 'Break times are estimates', { size: 10, color: SUB }); }
  }
  if (size === 'large') {
    w.addSpacer(10);
    line(w, 'Coming Up', { font: Font.semiboldSystemFont(12), color: SUB });
    w.addSpacer(4);
    shifts.slice(1, 6).forEach((e) => { row(w, warn(e, dayWord(e.day) + ' · ' + hdDept(e.title)), span(e.s, e.e), ACCENT.hd, { size: 12, ev: e }); w.addSpacer(3); });
    if (shifts.length === 1) line(w, 'No more shifts this week', { size: 12, color: SUB });
    if (pay) { w.addSpacer(4); line(w, pay.title + ' · ' + inDays(pay.rel), { size: 12, color: GREEN }); }
  }
  w.addSpacer();
  const b = w.addStack(); b.spacing = 8;
  button(b, 'Lunch/Break', 'fork.knife', runShortcut('Lunch/Break'), ACCENT.hd);
  footer(w, offline);
  return w;
}

// ---------- Liftoff Schedule ----------
function liftoffWidget(j, size, offline) {
  const w = base('liftoff', new ListWidget()); w.url = GLANCE_APP;
  const now = Date.now();
  const list = glanceEvents(j, MATCH.liftoff).filter((e) => e.e > now);
  header(w, 'liftoff', size === 'small' ? '' : list.length + ' This Week');
  if (!list.length) { line(w, 'Nothing Planned', { font: Font.boldSystemFont(20) }); line(w, 'No Liftoff blocks in the next 7 days', { size: 12, color: SUB, lines: 2 }); w.addSpacer(); footer(w, offline); return w; }
  const n = list[0];
  if (size === 'small') {
    line(w, n.s <= now ? 'Now' : dayWord(n.day) + ' ' + t12(n.s), { font: Font.boldSystemFont(20), min: 0.6 });
    w.addSpacer(2);
    const box = w.addStack(); box.layoutVertically(); // phone-setup-50: red border when it overlaps
    if (n.overlap) { box.cornerRadius = 6; box.setPadding(2, 5, 2, 5); flag(box, n); }
    line(box, warn(n, cleanLift(n.title)), { size: 13, lines: 3 });
    w.addSpacer(); footer(w, offline); return w;
  }
  const rows = size === 'large' ? list.slice(0, 8) : list.filter((e) => e.day.rel <= 1).slice(0, 3);
  if (!rows.length) rows.push(n);
  let lastDay = null;
  rows.forEach((e) => {
    if (size === 'large' && e.day.rel !== lastDay) { if (lastDay !== null) w.addSpacer(4); line(w, dayWord(e.day), { font: Font.semiboldSystemFont(11), color: SUB }); w.addSpacer(2); lastDay = e.day.rel; }
    row(w, warn(e, cleanLift(e.title)), (size === 'large' ? '' : dayWord(e.day) + ' ') + t12(e.s), ACCENT.liftoff, { ev: e });
    w.addSpacer(4);
  });
  w.addSpacer(); footer(w, offline);
  return w;
}

// ---------- Due Soon ----------
// phone-setup-35 (Joe, Nov 22): show the weekday + date instead of "In 3d": "Thu (11/26)", "Overdue Yesterday (11/21)".
// One-line rows sized to fill the box; "+N more" is fine here (Joe: those are subs or far out).
function dueWhen(iso, days, overdue) {
  const d = new Date(iso + 'T12:00:00');
  const md = (d.getMonth() + 1) + '/' + d.getDate();
  const wd = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days === -1 ? 'Yesterday' : WDN[d.getDay()];
  return (overdue ? 'Overdue ' : '') + wd + ' (' + md + ')';
}
// phone-setup-58: Ledger's block from the brain (bills[] and subs[] with due/next dates). Same rules as before.
function dueItems(j) {
  const items = [];
  const today = Date.parse((j.today || new Date().toISOString().slice(0, 10)) + 'T12:00:00');
  (j.bills || []).forEach((b) => {
    if (b.state === 'paid' || !b.due) return;
    const days = Math.round((Date.parse(b.due + 'T12:00:00') - today) / 864e5);
    if (days > 14 && b.state !== 'overdue') return;
    const overdue = b.state === 'overdue';
    items.push({ name: b.name.replace(/ Statement$/, ''), amount: b.amount, days, overdue, kind: 'Bill', when: dueWhen(b.due, days, overdue) });
  });
  (j.subs || []).forEach((s) => {
    if (!s.next || s.status === 'paused') return;
    const days = Math.round((Date.parse(s.next + 'T12:00:00') - today) / 864e5);
    if (days < 0 || days > 14) return;
    items.push({ name: s.name, amount: s.amount, days, kind: 'Sub', when: dueWhen(s.next, days, false) });
  });
  return items.sort((a, b) => (b.overdue - a.overdue) || a.days - b.days);
}
function dueRow(w, i, h) {
  const r = w.addStack(); r.size = new Size(0, h); r.centerAlignContent();
  const bar = r.addStack(); bar.size = new Size(3, Math.max(10, Math.min(18, h - 4))); bar.cornerRadius = 1.5;
  bar.backgroundColor = new Color(i.overdue ? '#ff453a' : (i.kind === 'Bill' ? ACCENT.due : '#8e8e93'));
  r.addSpacer(7);
  const fs = h >= 24 ? 13.5 : 12.5;
  const a = r.addText(i.name); a.font = Font.semiboldSystemFont(fs); a.textColor = FG; a.lineLimit = 1; a.minimumScaleFactor = 0.85;
  r.addSpacer(5);
  const m = r.addText(i.amount == null ? '' : money(i.amount)); m.font = Font.systemFont(fs - 1); m.textColor = SUB; m.lineLimit = 1;
  r.addSpacer(6); r.addSpacer();
  const t = r.addText(i.when); t.font = Font.mediumSystemFont(fs - 1); t.textColor = i.overdue ? RED : SUB; t.lineLimit = 1; t.minimumScaleFactor = 0.8;
  return r;
}
function dueWidget(j, size, offline) {
  const w = base('due', new ListWidget()); w.url = LEDGER_URL + '/?p=bills';
  if (!j.has) { header(w, 'due'); line(w, 'Waiting On Ledger', { font: Font.boldSystemFont(18) }); line(w, 'Open Ledger once and it fills in', { size: 12, color: SUB, lines: 2 }); w.addSpacer(); footer(w, offline); return w; }
  const items = dueItems(j);
  const total = items.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  header(w, 'due', size === 'small' ? '' : items.length ? money(total) + ' Total' : '');
  if (!items.length) { line(w, 'All Clear', { font: Font.boldSystemFont(22) }); line(w, 'Nothing due in 2 weeks', { size: 12, color: SUB }); w.addSpacer(); footer(w, offline); return w; }
  if (size === 'small') {
    const n = items[0];
    line(w, money(n.amount), { font: Font.boldSystemFont(24), color: n.overdue ? RED : FG });
    line(w, n.name, { size: 13, lines: 2 });
    line(w, n.when, { size: 12, color: n.overdue ? RED : SUB, min: 0.8 });
    w.addSpacer();
    if (items.length > 1) line(w, '+' + (items.length - 1) + ' more', { size: 11, color: SUB });
    footer(w, offline); return w;
  }
  const H = BOX_H[size] || BOX_H.medium;
  const GAP = 6, ROWMIN = 18; // a flexible gap renders ~6–8pt at minimum
  const avail = H - 28 - 24 - (offline ? 14 : 0) - 8; // 8 = the closing flexible spacer
  const fit = Math.max(1, Math.floor((avail + GAP) / (ROWMIN + GAP)));
  const show = items.length <= fit ? items.length : Math.max(1, fit - 1); // last row says "+N more"
  const drawn = show + (items.length > show ? 1 : 0);
  const h = Math.max(ROWMIN, Math.min(30, Math.floor((avail - GAP * (drawn - 1)) / drawn)));
  // phone-setup-36: gaps between rows are flexible, so the rows spread to fill the real box (no gray block at the bottom)
  items.slice(0, show).forEach((i, k) => { if (k) w.addSpacer(); dueRow(w, i, h); });
  if (items.length > show) {
    w.addSpacer();
    const r = w.addStack(); r.size = new Size(0, h); r.centerAlignContent(); r.addSpacer(10);
    line(r, '+' + (items.length - show) + ' more', { size: 11.5, color: SUB }); r.addSpacer();
  }
  if (drawn === 1) w.addSpacer();
  footer(w, offline);
  return w;
}

// ---------- Left to Spend ----------
// phone-setup-58: Ledger's numbers through the brain. Big number = Safe to Spend (Ledger's own math: Spending minus what's
// still committed before payday). Stats: Spending, Left Till Payday ($275 pot), payday. Large adds the bills still to pay.
function spendWidget(j, size, offline) {
  const w = base('spend', new ListWidget()); w.url = LEDGER_URL;
  const safe = j.safe || {}, k = j.week || {};
  const asOf = (() => { const t = Date.parse(j.as_of || ''); return t ? t12(t) : ''; })();
  header(w, 'spend', size === 'small' ? '' : (asOf ? 'As of ' + asOf : ''));
  if (!j.has || safe.amount == null) { line(w, 'Waiting On Ledger', { font: Font.boldSystemFont(18) }); line(w, 'Open Ledger once and it fills in', { size: 12, color: SUB, lines: 2 }); w.addSpacer(); footer(w, offline); return w; }
  const left = safe.amount;
  line(w, (left < 0 ? 'Short ' : '') + money(left), { font: Font.boldSystemFont(size === 'small' ? 28 : 32), color: left < 0 ? RED : GREEN, min: 0.5 });
  line(w, 'Safe to spend', { size: 12, color: SUB });
  const payIn = k.next ? Math.round((Date.parse(k.next + 'T12:00:00') - Date.parse((j.today || k.next) + 'T12:00:00')) / 864e5) : null;
  const stale = j.stale ? 'Balance over a day old' : offline;
  if (size === 'small') {
    w.addSpacer();
    if (payIn != null) line(w, 'Payday ' + inDays(payIn), { size: 12 });
    footer(w, stale); return w;
  }
  w.addSpacer(8);
  const s = w.addStack(); s.spacing = 14;
  function stat(label, value, color) { const c = s.addStack(); c.layoutVertically(); const a = c.addText(value); a.font = Font.semiboldSystemFont(15); a.textColor = color || FG; const b = c.addText(label); b.font = Font.systemFont(11); b.textColor = SUB; }
  stat('Spending', money(safe.spending), safe.level === 'red' ? RED : safe.level === 'amber' ? new Color('#ff9f0a') : null);
  if (k.left != null) stat(k.left < 0 ? 'Over Till Payday' : 'Left Till Payday', money(k.left < 0 ? k.over : k.left), k.left < 0 ? new Color('#ff9f0a') : null);
  if (payIn != null) stat('Payday', inDays(payIn), GREEN);
  if (size === 'large') {
    w.addSpacer(12);
    line(w, 'Still to Pay', { font: Font.semiboldSystemFont(12), color: SUB });
    w.addSpacer(4);
    const rows = (j.bills || []).filter((b) => b.state !== 'paid' && b.amount).sort((a, b) => (a.due < b.due ? -1 : 1)).slice(0, 6);
    if (!rows.length) line(w, 'Every bill is paid', { size: 12, color: GREEN });
    rows.forEach((b) => { row(w, b.name.replace(/ Statement$/, ''), money(b.amount), b.state === 'overdue' ? '#ff453a' : ACCENT.due, { size: 12, rightColor: b.state === 'overdue' ? RED : SUB }); w.addSpacer(3); });
  }
  w.addSpacer(); footer(w, stale);
  return w;
}

// ---------- Irina & Jeremiah ----------
async function jeremiahEvents() {
  const name = Keychain.contains('jeremiah_cal') ? Keychain.get('jeremiah_cal') : '';
  const cals = await Calendar.forEvents();
  const cal = cals.find((c) => name ? c.title === name : /jeremiah/i.test(c.title));
  if (!cal) return { error: 'Run Phone Widgets → Pick Jeremiah\'s Calendar.' };
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime() + 7 * 864e5); // phone-setup-35: 7 days so the list can fill the widget
  const evs = await CalendarEvent.between(start, end, [cal]);
  return { list: evs.filter((e) => !e.isAllDay).map((e) => ({ title: e.title, s: e.startDate.getTime(), e: e.endDate.getTime() })).sort((a, b) => a.s - b.s) };
}
function personLine(w, name, list, now, color, size) {
  const todays = list.filter((e) => new Date(e.s).toDateString() === new Date(now).toDateString());
  const live = todays.find((e) => e.s <= now && e.e > now);
  const next = todays.find((e) => e.s > now);
  let text;
  if (live) text = 'Working till ' + t12(live.e);
  else if (next) text = 'Working ' + span(next.s, next.e);
  else text = todays.length ? 'Done for today' : 'Free today';
  row(w, name, size === 'small' ? '' : text, color, { sub: size === 'small' ? text : null, tall: size === 'small' });
}
async function peopleWidget(size) {
  const w = base('people', new ListWidget());
  const now = Date.now();
  const [jr, ir] = await Promise.all([jeremiahEvents(), irinaData()]);
  header(w, 'people');
  if (ir.error) row(w, 'Irina', size === 'small' ? '' : ir.error, ACCENT.people, { dim: true, sub: size === 'small' ? ir.error : null, tall: size === 'small' });
  else { const st = irinaStatus(ir.list, now); const txt = st.live ? 'Working till ' + st.short : st.big; row(w, 'Irina', size === 'small' ? '' : txt, ACCENT.people, { sub: size === 'small' ? txt : null, tall: size === 'small' }); }
  w.addSpacer(6);
  if (jr.error) line(w, jr.error, { size: 11, color: SUB, lines: 2 });
  else personLine(w, 'Jeremiah', jr.list, now, '#64d2ff', size);
  if (size === 'large' && !jr.error) {
    w.addSpacer(12);
    line(w, 'Next 3 Days · Jeremiah', { font: Font.semiboldSystemFont(12), color: SUB });
    w.addSpacer(4);
    const up = jr.list.filter((e) => e.e > now && e.s < now + 3 * 864e5).slice(0, 6);
    if (!up.length) line(w, 'Nothing on his calendar', { size: 12, color: SUB });
    up.forEach((e) => { const d = new Date(e.s); const wd = d.toDateString() === new Date().toDateString() ? 'Today' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]; row(w, e.title, wd + ' ' + span(e.s, e.e), '#64d2ff', { size: 12 }); w.addSpacer(3); });
  }
  w.addSpacer();
  return w;
}

// ---------- Jeremiah / Irina (one person each) ----------
function personStatus(list, now) {
  const todays = list.filter((e) => new Date(e.s).toDateString() === new Date(now).toDateString());
  const live = todays.find((e) => e.s <= now && e.e > now);
  const next = todays.find((e) => e.s > now);
  if (live) return { big: 'Working', sub: 'Till ' + t12(live.e), short: t12(live.e), live: true };
  if (next) return { big: 'Later', sub: span(next.s, next.e), short: t12(next.s) };
  const ahead = list.find((e) => e.s > now);
  if (ahead) { const d = new Date(ahead.s); return { big: todays.length ? 'Done' : 'Free Today', sub: 'Next: ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + t12(ahead.s), short: todays.length ? 'Done' : 'Free' }; }
  return { big: todays.length ? 'Done' : 'Free Today', sub: 'Nothing else in 3 days', short: todays.length ? 'Done' : 'Free' };
}
async function jeremiahWidget(size) {
  const w = base('jeremiah', new ListWidget());
  const now = Date.now();
  const jr = await jeremiahEvents();
  header(w, 'jeremiah');
  if (jr.error) { line(w, jr.error, { size: 12, color: SUB, lines: 3 }); w.addSpacer(); return w; }
  const st = personStatus(jr.list, now);
  line(w, st.big, { font: Font.boldSystemFont(size === 'small' ? 22 : 24), min: 0.6, color: st.live ? new Color(ACCENT.jeremiah) : FG });
  line(w, st.sub, { size: 12, color: SUB });
  if (size !== 'small') {
    w.addSpacer(8);
    const LP = listPlan(size);
    const up = jr.list.filter((e) => e.e > now).slice(0, LP.n); // phone-setup-35: as many as fit
    if (!up.length) line(w, 'Nothing on his calendar', { size: 12, color: SUB });
    up.forEach((e) => { const d = new Date(e.s); const wd = d.toDateString() === new Date().toDateString() ? 'Today' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]; row(w, e.title, wd + ' ' + span(e.s, e.e), ACCENT.jeremiah, { size: 12 }); w.addSpacer(LP.gap); });
  }
  w.addSpacer();
  return w;
}
const WDN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
function dayLabel(ms) { return sameDay(ms, Date.now()) ? 'Today' : sameDay(ms, Date.now() + 864e5) ? 'Tomorrow' : WDN[new Date(ms).getDay()]; }
const PARTNER_MSG = {
  not_setup: 'Glance isn\'t linked to Nova', key_mismatch: 'Nova turned down Glance\'s key', sharing_off: 'Sharing is off in Nova',
  not_ready: 'Nova isn\'t ready', unreachable: 'Can\'t reach Nova right now', bad_answer: 'Nova sent a bad answer'
};
// Irina's items from Glance's feed (glance-10+): { list } or { error }
async function irinaData() {
  const g = await glance();
  if (g.error) return { error: g.error };
  const p = g.j.partner;
  if (!p) return { error: 'Glance needs its glance-10 update' };
  if (!p.ok) {
    if (g.offline) return { error: g.offline };
    return { error: PARTNER_MSG[p.state] || 'Nova isn\'t answering' };
  }
  return { list: p.items.filter((x) => x.kind !== 'note'), offline: g.offline };
}
function irinaStatus(list, now) {
  const work = list.filter((x) => x.kind === 'work' && !x.all_day);
  const live = work.find((x) => x.s <= now && x.e > now);
  if (live) return { big: 'Working', sub: 'Till ' + t12(live.e) + (sameDay(live.e, now) ? '' : ' ' + dayLabel(live.e)), short: t12(live.e), live: true };
  const later = work.find((x) => x.s > now && sameDay(x.s, now));
  if (later) return { big: 'Works ' + t12(later.s), sub: later.title + ' · till ' + t12(later.e), short: t12(later.s) };
  const next = work.find((x) => x.s > now);
  const doneToday = work.some((x) => x.e <= now && sameDay(x.e, now));
  return { big: doneToday ? 'Off Work' : 'Off Today', sub: next ? 'Next: ' + dayLabel(next.s) + ' ' + t12(next.s) : 'No shifts in 3 days', short: doneToday ? 'Off' : 'Off' };
}
function irinaRows(w, list, now, max, gap) {
  const up = list.filter((x) => x.e > now).slice(0, max);
  if (!up.length) { line(w, 'Nothing coming up', { size: 12, color: SUB }); return; }
  up.forEach((x) => {
    const when = x.all_day ? dayLabel(x.s) : dayLabel(x.s) + ' ' + (x.kind === 'work' ? span(x.s, x.e) : t12(x.s));
    row(w, x.title, when, x.kind === 'work' ? ACCENT.irina : '#bf5af2', { size: 12 }); w.addSpacer(gap || 3);
  });
}
async function irinaWidget(size) {
  const w = base('irina', new ListWidget());
  const now = Date.now();
  const d = await irinaData();
  header(w, 'irina');
  if (d.error) { line(w, d.error, { size: 12, color: SUB, lines: 3 }); w.addSpacer(); return w; }
  const st = irinaStatus(d.list, now);
  line(w, st.big, { font: Font.boldSystemFont(size === 'small' ? 22 : 24), min: 0.6, color: st.live ? new Color(ACCENT.irina) : FG });
  line(w, st.sub, { size: 12, color: SUB, lines: size === 'small' ? 2 : 1 });
  if (size !== 'small') { w.addSpacer(8); const LP = listPlan(size, d.offline ? 14 : 0); irinaRows(w, d.list, now, LP.n, LP.gap); } // phone-setup-35: as many as fit
  w.addSpacer(); footer(w, d.offline);
  return w;
}

// ---------- Remember This (remember = Next Up, said = Said at Work) — phone-setup-34 ----------
// Feed: remember-this.zerogee.dev/api/items (sorted + labeled by the server). No "+N": rows shrink first,
// then Anytime items drop from the bottom. No blank space: rows stretch, flexible gaps fill the real box.
// phone-setup-39 (remember-this-2): soft items whose day passed come back from the server as "Today" (never red);
// only firm items show Overdue. Titles are never cut: a long title gets 2 lines when its row has room,
// otherwise it shrinks a little (to 80%) to fit on one line.
// phone-setup-44 (remember-this-3):
//  - Calendar heads-up: on the medium, the header line becomes "Today: Liftoff 6:30p · Dinner w/ Jacob 7p" (rest of today,
//    or tomorrow's once today's are over); the large gets an "On Your Calendar" block on top. Skips "Working" and paychecks.
//    Comes from the server (via Glance); if the server's Glance link isn't set up, the widget reads Glance itself.
//  - phone-setup-45 (Joe, Nov 30): the plans are NOT squeezed into the header anymore. They show as reminder cards in the list
//    (purple tint + calendar icon, start–end time, can't be checked off; tap opens Glance), above the to-dos. Medium: up to 2
//    plan cards while there are to-dos (at least 1 to-do row stays), up to 3 when the list is empty. No "All Clear" box
//    when there are plans, and no "＋ Tap to Add" on Next Up.
//  - ★ Important this week: on the medium Next Up, the last row is the starred item (★) when one is open,
//    unless a real deadline that's due today/overdue needs that row. Stars clear on their own after their week.
const PLACE_COLOR = { hd: '#f96302', home: '#64d2ff', errands: '#ff9f0a', onsite: '#0a84ff' };
const RT_SECTIONS = [['now', 'Overdue + Today'], ['onsite', 'Onsites This Week'], ['upcoming', 'Upcoming'], ['anytime', 'Anytime']];
const RT_GAP = 8;   // a flexible spacer never renders below ~8pt (calibrated on the Duo)
const RT_SEC = 18;  // section label (~14) + 3pt, rounded up
const RT_MIN = 26, RT_MAX = { medium: 50, large: 56 }; // phone-setup-46: medium 44→50 so 2 rows fill the box // phone-setup-38: rows ≥26pt so the text is readable (Joe: too small)
const RT_CAL = 20;  // phone-setup-44: one calendar line in the large widget
const PLACE_LONG = { hd: 'Home Depot', home: 'Home', errands: 'Errands', onsite: 'Onsite' };
const doneUrl = (it) => 'scriptable:///run/' + encodeURIComponent(Script.name()) + '?done=' + it.id + '&title=' + encodeURIComponent(it.title) + '&label=' + encodeURIComponent(rtWhen(it)) + '&notes=' + encodeURIComponent((it.notes || '').slice(0, 300));
const ADD_URL = runShortcut('Remember This');
const itemColor = (it) => it.state === 'overdue' ? '#ff453a' : (PLACE_COLOR[it.place] || '#8e8e93');
function rtWhen(it) { return it.when_long || it.label || ''; } // "Plan For Today", "Due Thu · 10a" (remember-this-2+)
function itemRight(it, code) { // the day word on the right
  if (it.state === 'overdue') return it.day_word === 'Yesterday' ? 'Overdue' : 'Overdue · ' + it.day_word;
  if (code === 'said') return it.day_word + (it.time_word ? ' ' + it.time_word : ''); // every row is HD already
  return String(it.label || '').replace(/^Anytime\s*·\s*/i, ''); // phone-setup-42: "Anytime · Home" → "Home" (room for the title)
}
const rtLabelW = (txt, font) => Math.ceil(txt.length * (font - 1.5) * 0.62) + 10;
// Does this title fit on one line in its row? (SF semibold averages ~0.5 × font size per character.)
function rtFits(it, code, font) {
  const textW = BOX_W - 26 - 16 - 4 - 7 - 12 - rtLabelW(itemRight(it, code), font) - (it.star ? font : 0);
  return it.title.length * font * 0.5 <= textW;
}
// Which items fit, and how tall each row is. sections=true for large.
function rtPlan(items, avail, sections, extraRows, max) {
  let list = items.slice();
  const cost = (l) => {
    const n = l.length + extraRows;
    const secs = sections ? new Set(l.map((i) => i.section)).size : 0;
    return n ? (avail - secs * RT_SEC - RT_GAP * (n - 1)) / n : max;
  };
  // drop Anytime from the bottom first, then anything from the bottom (the header count still shows every open item)
  while (list.length && cost(list) < RT_MIN) {
    let k = -1;
    for (let i = list.length - 1; i >= 0; i--) if (list[i].state === 'anytime') { k = i; break; }
    list.splice(k >= 0 ? k : list.length - 1, 1);
  }
  const h = Math.max(RT_MIN, Math.min(max, Math.floor(cost(list))));
  return { list, h, font: h >= 34 ? 16 : 15 }; // phone-setup-42: max 16 (17 was too big with 2 items and cut titles)
}
// phone-setup-44: medium Next Up shows n rows: the first n-1 in order, and the last row goes to (1) a real deadline
// due today/overdue that would otherwise be hidden, else (2) the top starred item, else (3) the next item in order.
function rtSlots(items, n) {
  if (n < 2 || items.length <= n) return items.slice(0, n);
  const head = items.slice(0, n - 1), rest = items.slice(n - 1);
  const urgent = rest.find((x) => x.firm && (x.state === 'overdue' || x.state === 'today'));
  const star = head.some((x) => x.star) ? null : rest.find((x) => x.star);
  return head.concat([urgent || star || rest[0]]);
}
// Calendar heads-up for Remember This: { today:[…], tomorrow:[…] } with title/short/all_day/s/e/time_word.
// Same rules as the server (remember-this-3): rest of today + tomorrow, no "Working", no paychecks.
const CAL_SKIP = /^\s*working\s*$|paycheck|payday/i;
function calShort(t) { t = String(t || '').trim(); if (/^home depot shift/i.test(t)) return 'HD Shift'; if (/^liftoff/i.test(t)) return 'Liftoff'; return t; }
// phone-setup-46: short card titles, like the to-do titles (the full title is in Glance / the web app). Rules only, no AI.
//   "Hanging Out With Jacob Moore" → "Jacob" · "Dinner with Jacob Moore" → "Dinner · Jacob" · "Liftoff: Review everything…" → "Liftoff"
//   "Home Depot Shift - Flooring" → "HD Shift" · otherwise the part before " - " / ":" / "(", max 3 words
function calTitle(t) {
  t = String(t || '').trim();
  if (/^home depot shift/i.test(t)) return 'HD Shift';
  if (/^liftoff\b/i.test(t)) return 'Liftoff';
  const first = (n) => n.trim().split(/\s+/)[0];
  let m = t.match(/^(?:hanging out|hang out|hangout|hang|time|see|seeing|visit|visiting)\s+with\s+(.+)$/i);
  if (m) return first(m[1]);
  m = t.match(/^(dinner|lunch|breakfast|drinks|coffee|date|call|movie|gym|lift|pickleball|game night)\s+(?:with|w\/)\s+(.+)$/i);
  if (m) return m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' · ' + first(m[2]);
  let c = t.split(/\s[-–—]\s|:|\(/)[0].trim() || t;
  const words = c.split(/\s+/);
  if (words.length > 3) c = words.slice(0, 3).join(' ');
  return c;
}
function calFromGlance(gj) {
  const now = Date.now(), days = (gj && gj.days) || [];
  const pick = (d, isToday) => {
    if (!d) return [];
    const out = [];
    (d.all_day || []).forEach((e) => { if (!CAL_SKIP.test(e.title)) out.push({ title: e.title, short: calShort(e.title), all_day: true, color: e.color || null }); });
    (d.events || []).forEach((e) => {
      if (CAL_SKIP.test(e.title) || (isToday && e.e <= now)) return;
      out.push({ title: e.title, short: calShort(e.title), all_day: false, s: e.s, e: e.e, time_word: t12(e.s), end_word: t12(e.e), now: isToday && e.s <= now, color: e.color || null, overlap: !!e.overlap });
    });
    return out;
  };
  return { ok: true, today: pick(days[0], true), tomorrow: pick(days[1], false) };
}
// phone-setup-50: the Remember This server's calendar has no overlap field, so copy it from Glance's feed
// (same event = same title and start time). Display only; nothing is sent anywhere.
function addOverlap(cal, gj) {
  if (!cal || !gj) return cal;
  const hit = new Set();
  (gj.days || []).forEach((d) => (d.events || []).forEach((e) => { if (e.overlap) hit.add(String(e.title).trim().toLowerCase() + '|' + e.s); }));
  if (!hit.size) return cal;
  const mark = (list) => (list || []).map((e) => (e.all_day ? e : Object.assign({}, e, { overlap: !!e.overlap || hit.has(String(e.title).trim().toLowerCase() + '|' + e.s) })));
  return Object.assign({}, cal, { today: mark(cal.today), tomorrow: mark(cal.tomorrow) });
}
// "Today: Liftoff 6:30p · Dinner with Jacob 7p" (or tomorrow's once today has nothing left)
function calHeadsUp(cal) {
  if (!cal || !cal.ok) return null;
  const part = (list) => list.slice(0, 3).map((e) => e.short + (e.all_day ? '' : e.now ? ' now' : ' ' + e.time_word)).join(' · ');
  if (cal.today && cal.today.length) return { word: 'Today', text: part(cal.today) };
  if (cal.tomorrow && cal.tomorrow.length) return { word: 'Tomorrow', text: part(cal.tomorrow) };
  return null;
}
function calHeader(w, hu) { // replaces the "Remember This" header on the medium when there's something on the calendar
  const h = w.addStack(); h.centerAlignContent();
  const ic = h.addImage(SFSymbol.named('calendar').image); ic.imageSize = new Size(13, 13); ic.tintColor = new Color(ACCENT.remember);
  h.addSpacer(5);
  const a = h.addText(hu.word + ': '); a.font = Font.boldSystemFont(12.5); a.textColor = new Color(ACCENT.remember); a.lineLimit = 1;
  const b = h.addText(hu.text); b.font = Font.semiboldSystemFont(12.5); b.textColor = FG; b.lineLimit = 1; b.minimumScaleFactor = 0.7;
  h.addSpacer();
  w.addSpacer(6);
}
// phone-setup-45: a calendar plan as a reminder card (not a to-do: no check-off, tap opens Glance)
const CAL_TINT = Color.dynamic(new Color('#5e5ce6', 0.14), new Color('#5e5ce6', 0.26));
function calRows(cal, max) {
  if (!cal || !cal.ok || max <= 0) return [];
  const today = (cal.today || []).map((e) => Object.assign({ word: 'Today' }, e));
  const list = today.length ? today : (cal.tomorrow || []).map((e) => Object.assign({ word: 'Tomorrow' }, e));
  return list.slice(0, max).map((e) => Object.assign({ cal: true, section: 'cal', state: 'today' }, e));
}
function calWhen(e) {
  const pre = e.word === 'Tomorrow' ? 'Tmrw ' : '';
  if (e.all_day) return pre + 'All Day';
  if (e.now) return 'Now · till ' + (e.end_word || t12(e.e));
  return pre + (e.s && e.e ? span(e.s, e.e) : e.time_word);
}
function calRow(parent, e, h, font) {
  const r = parent.addStack(); r.centerAlignContent();
  r.size = new Size(0, h); r.backgroundColor = CAL_TINT; r.cornerRadius = Math.min(9, h / 2.4); r.setPadding(0, 8, 0, 9);
  flag(r, e); // phone-setup-50: red border on an overlapping plan
  r.url = GLANCE_APP;
  const ic = r.addImage(SFSymbol.named(e.all_day ? 'calendar' : 'clock.fill').image); ic.imageSize = new Size(font - 3, font - 3); ic.tintColor = new Color(ACCENT.remember);
  r.addSpacer(7);
  const t = r.addText(warn(e, calTitle(e.title))); t.font = Font.semiboldSystemFont(font); t.textColor = FG; t.lineLimit = 1; t.minimumScaleFactor = 0.8;
  r.addSpacer(6); r.addSpacer();
  const txt = calWhen(e);
  const d = r.addText(txt); d.font = Font.mediumSystemFont(font - 2); d.textColor = e.now ? GREEN : new Color(ACCENT.remember); d.lineLimit = 1; d.minimumScaleFactor = 0.8;
  return r;
}
function rtRow(parent, it, code, h, font) {
  if (it.cal) return calRow(parent, it, h, font);
  const r = parent.addStack(); r.centerAlignContent();
  r.size = new Size(0, h); r.backgroundColor = CARD; r.cornerRadius = Math.min(9, h / 2.4); r.setPadding(0, 7, 0, 9);
  r.url = doneUrl(it);
  const bar = r.addStack(); bar.size = new Size(4, Math.max(10, h - 10)); bar.cornerRadius = 2; bar.backgroundColor = new Color(itemColor(it));
  r.addSpacer(7);
  const col = r.addStack(); col.layoutVertically();
  // phone-setup-39: a title that doesn't fit gets 2 lines when the row is tall enough, otherwise it shrinks (never cut)
  const fits = rtFits(it, code, font), twoLines = h >= Math.ceil(font * 2.45) + 4;
  const tl = col.addStack(); tl.centerAlignContent();
  if (it.star) { const st = tl.addText('★ '); st.font = Font.semiboldSystemFont(font - 1); st.textColor = STAR; } // phone-setup-44
  const t = tl.addText(it.title); t.font = Font.semiboldSystemFont(font); t.textColor = FG;
  if (fits) t.lineLimit = 1;
  else if (twoLines) { t.lineLimit = 2; t.minimumScaleFactor = 0.85; }
  else { t.lineLimit = 1; t.minimumScaleFactor = 0.8; }
  // tall rows (few items) with a one-line title get a second line: the place
  const tall = h >= 38;
  if (tall && fits && it.place && code !== 'said' && !itemRight(it, code).includes(PLACE_LONG[it.place])) { const p = col.addText(PLACE_LONG[it.place]); p.font = Font.mediumSystemFont(11); p.textColor = new Color(PLACE_COLOR[it.place]); p.lineLimit = 1; }
  r.addSpacer(6); r.addSpacer();
  const red = it.state === 'overdue';
  // the day word gets its own fixed-width box so a long title shrinks instead of the day
  const txt = itemRight(it, code), lab = r.addStack(); lab.size = new Size(rtLabelW(txt, font), 0); lab.addSpacer(); // phone-setup-37: wider so "Today" isn't cut
  const d = lab.addText(txt); d.font = Font.mediumSystemFont(font - 1.5); d.textColor = red ? RED : SUB; d.lineLimit = 1; d.minimumScaleFactor = 0.8;
  return r;
}
function rtAddRow(parent, h, font, code) {
  const r = parent.addStack(); r.centerAlignContent();
  r.size = new Size(0, h); r.cornerRadius = Math.min(9, h / 2.4); r.setPadding(0, 9, 0, 9);
  r.borderColor = new Color(ACCENT[code], 0.5); r.borderWidth = 1; r.url = ADD_URL;
  r.addSpacer();
  const t = r.addText('＋ Tap to Add'); t.font = Font.semiboldSystemFont(font); t.textColor = new Color(ACCENT[code]);
  r.addSpacer();
  return r;
}
// Large: "On Your Calendar" block (today + tomorrow), returns the height it used
function calBlock(w, cal, maxRows) {
  if (!cal || !cal.ok) return 0;
  const rows = (cal.today || []).map((e) => ['Today', e]).concat((cal.tomorrow || []).map((e) => ['Tomorrow', e])).slice(0, maxRows);
  if (!rows.length) return 0;
  const s = w.addText('On Your Calendar'); s.font = Font.semiboldSystemFont(11); s.textColor = SUB; s.lineLimit = 1;
  w.addSpacer(3);
  rows.forEach(([word, e], i) => {
    if (i) w.addSpacer(3);
    const r = w.addStack(); r.centerAlignContent(); r.size = new Size(0, RT_CAL - 3); r.url = GLANCE_APP;
    if (e.overlap) { r.cornerRadius = 5; r.setPadding(0, 4, 0, 5); flag(r, e); } // phone-setup-50
    const bar = r.addStack(); bar.size = new Size(4, 13); bar.cornerRadius = 2; bar.backgroundColor = new Color(e.color || ACCENT.remember);
    r.addSpacer(7);
    const t = r.addText(warn(e, calTitle(e.title))); t.font = Font.semiboldSystemFont(13); t.textColor = FG; t.lineLimit = 1; t.minimumScaleFactor = 0.8;
    r.addSpacer(6); r.addSpacer();
    const when = (word === 'Today' ? '' : 'Tmrw ') + (e.all_day ? 'All Day' : e.now ? 'Now' : e.time_word);
    const d = r.addText(when); d.font = Font.mediumSystemFont(12); d.textColor = e.now ? GREEN : SUB; d.lineLimit = 1;
  });
  w.addSpacer(8);
  return RT_SEC + rows.length * RT_CAL + 8;
}
function rememberWidget(code, j, size, offline, cal) {
  const w = base(code, new ListWidget());
  w.url = REMEMBER_URL;
  w.setPadding(12, 13, 12, 13);
  const large = size === 'large';
  const SEC_I = { now: 0, onsite: 1, upcoming: 2, anytime: 3 };
  // large groups by section (the server's order is kept inside each section)
  const items = large ? (j.items || []).map((x, i) => [x, i]).sort((p, q) => (SEC_I[p[0].section] - SEC_I[q[0].section]) || p[1] - q[1]).map((x) => x[0]) : (j.items || []);
  const over = items.filter((i) => i.state === 'overdue').length;
  const H = BOX_H[size] || BOX_H.medium;
  const foot = offline ? 14 : 0;
  if (size === 'small') {
    header(w, code);
    line(w, items.length + ' Open', { font: Font.boldSystemFont(22), min: 0.7 });
    line(w, over ? over + ' Overdue' : (items.length ? 'Nothing Overdue' : 'All Clear'), { font: Font.semiboldSystemFont(12), color: over ? RED : SUB });
    const top = items.slice(0, 2);
    if (!top.length) { w.addSpacer(); if (code === 'said') line(w, '＋ Tap to Add', { font: Font.semiboldSystemFont(12), color: new Color(ACCENT.said) }); footer(w, offline); if (code === 'said') w.url = ADD_URL; return w; }
    top.forEach((it) => {
      w.addSpacer();
      const r = w.addStack(); r.centerAlignContent();
      const bar = r.addStack(); bar.size = new Size(3, 14); bar.cornerRadius = 1.5; bar.backgroundColor = new Color(itemColor(it));
      r.addSpacer(5);
      const t = r.addText(it.title); t.font = Font.semiboldSystemFont(12); t.textColor = FG; t.lineLimit = 1; t.minimumScaleFactor = 0.8; // phone-setup-39: shrink, don't cut
    });
    footer(w, offline);
    return w;
  }
  // phone-setup-44: medium Next Up swaps its header for today's calendar heads-up (same height, so the 3 rows stay)
  header(w, code, (items.length ? items.length + ' Open' : 'All Clear') + (over && size === 'large' ? ' · ' + over + ' Overdue' : ''));
  // phone-setup-45: medium Next Up puts today's plans (or tomorrow's) on top as reminder cards
  const calList = code === 'remember' && !large ? calRows(cal, items.length ? 2 : 3) : [];
  let avail = H - 24 - 22 - foot - 4; // 4pt safety
  if (large && code === 'remember') avail -= calBlock(w, cal, items.length ? 4 : 8);
  if (!items.length && !calList.length) {
    w.addSpacer();
    line(w, 'All Clear', { font: Font.boldSystemFont(22) });
    line(w, code === 'said' ? 'Nothing from work to remember' : 'Nothing to remember right now', { size: 12, color: SUB });
    w.addSpacer();
    if (code === 'said') rtAddRow(w, 26, 13, code); // phone-setup-45: Next Up never shows "＋ Tap to Add"
    footer(w, offline);
    return w;
  }
  // Said at Work: a "＋ Tap to Add" row when every item fits with room for one more
  const max = RT_MAX[size] || RT_MAX.medium;
  let plan = rtPlan(calList.concat(items), avail, large, 0, max);
  // keep at least one to-do row when there are to-dos (plans give up their spot first)
  while (items.length && calList.length && !plan.list.some((x) => !x.cal)) { calList.pop(); plan = rtPlan(calList.concat(items), avail, large, 0, max); }
  // "＋ Tap to Add" fills spare room on Said at Work only. phone-setup-41: Next Up shows just your items (Joe adds from the app/shortcut)
  if (plan.list.length === items.length && code === 'said') {
    const withAdd = rtPlan(items, avail, large, 1, max);
    if (withAdd.list.length === items.length) plan = Object.assign(withAdd, { add: true });
  }
  // phone-setup-44: medium Next Up gives its last row to a hidden deadline or the ★ item
  if (code === 'remember' && !large) {
    const calShown = plan.list.filter((x) => x.cal);
    plan.list = calShown.concat(rtSlots(items, plan.list.length - calShown.length));
  }
  let first = true, sec = null;
  const gap = () => { if (!first) w.addSpacer(); first = false; };
  plan.list.forEach((it) => {
    if (large && it.section !== sec) {
      sec = it.section;
      gap();
      const g = w.addStack(); g.layoutVertically();
      const s = g.addText(RT_SECTIONS.find((x) => x[0] === sec)[1]); s.font = Font.semiboldSystemFont(11); s.textColor = sec === 'now' && over ? RED : SUB; s.lineLimit = 1;
      g.addSpacer(3);
      rtRow(g, it, code, plan.h, plan.font);
      return;
    }
    gap();
    rtRow(w, it, code, plan.h, plan.font);
  });
  if (plan.add) { gap(); rtAddRow(w, plan.h, plan.font, code); }
  if (plan.list.length === 1 && !plan.add) w.addSpacer(); // one row: keep it under the header
  footer(w, offline);
  return w;
}
async function tapDone(q) {
  const title = q.title || 'This';
  const a = new Alert();
  a.title = 'Mark ' + title + ' Done?';
  a.message = [q.label || '', (q.notes || '').split('\n').filter(Boolean).map((x) => '• ' + x).join('\n')].filter(Boolean).join('\n\n'); // phone-setup-39: notes too
  a.addAction('Mark Done'); a.addCancelAction('Cancel');
  if ((await a.present()) === -1) return;
  const key = Keychain.contains(BRAIN_KEY) ? Keychain.get(BRAIN_KEY) : ''; // phone-setup-58: Mark Done goes through the brain
  try {
    const r = new Request(BRAIN + '/api/widget?do=done');
    r.method = 'POST'; r.timeoutInterval = 15;
    r.headers = { 'x-brain-key': key, 'Content-Type': 'application/json' };
    r.body = JSON.stringify({ id: q.done });
    const j = await r.loadJSON();
    if (!r.response || r.response.statusCode !== 200) throw new Error((j && (j.message || j.error)) || 'Server error');
    await say('Done', 'The widget updates on its next refresh.');
  } catch (e) { await say('Didn\'t Save', String(e.message || e)); }
}
async function say(title, msg) { const a = new Alert(); a.title = title; a.message = msg || ''; a.addAction('OK'); await a.present(); }

// ---------- INC On-Sites (phone-setup-40) ----------
// Reads Joe's INC Outlook calendar straight from the iPhone's Calendar. Nothing is sent anywhere and no AI touches it.
// Rules (no guessing): an event is an on-site when its title starts with "To " or "From ", or its title/notes/location
// say on-site / onsite, or it has a location that isn't the office. A "To X" … "From X" pair becomes one card
// (leave → back) and anything on-site in between joins it. The rest of the workday (8:30a–5p) shows as office time.
// Which day (phone-setup-57): Mon–Fri shows today until 5 PM, then the next workday (Friday night, Saturday and Sunday → Monday).
const OFFICE = { start: [8, 30], end: [17, 0], words: /9400|saginaw|inc systems|in[\s-]?office/i };
// phone-setup-43: Joe's daily "INC Systems/Daily Onsite Preparation" block is office work, never an on-site
const NOT_ONSITE = /onsite prep|on-site prep|onsite preparation|on-site preparation/i;
const FLIP_HOUR = 17;
async function incCal() {
  const name = Keychain.contains('inc_cal') ? Keychain.get('inc_cal') : '';
  if (!name) return null;
  const cals = await Calendar.forEvents();
  return cals.find((c) => c.title === name) || null;
}
const atTime = (d, hm) => { const x = new Date(d); x.setHours(hm[0], hm[1], 0, 0); return x.getTime(); };
const isWorkday = (d) => { const g = new Date(d).getDay(); return g >= 1 && g <= 5; };
// phone-setup-52: drive events put minutes/miles/geocode on extra lines of the title, so only the first line counts
const firstLine = (t) => String(t || '').split(/\r?\n/)[0].trim();
function tripName(t) { t = firstLine(t); const m = String(t || '').match(/^\s*(to|from)\s+(.+)$/i); return m ? { dir: m[1].toLowerCase(), name: m[2].trim() } : null; }
const normName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
// phone-setup-42: a location only counts when it's a street address (starts with a number) that isn't the office;
// Teams/Zoom/phone "locations" never count. Joe's real on-sites use To/From blocks or an on-site tag.
const VIRTUAL = /teams|zoom|meet\.|google meet|webex|http|call|phone|virtual|remote|online/i;
function onsiteWhy(e) {
  const t = tripName(e.title);
  if (t) return 'title starts with ' + (t.dir === 'to' ? 'To' : 'From');
  if (NOT_ONSITE.test(e.title)) return '';
  if (OFFICE.words.test(e.location || '')) return ''; // location says In-Office or the office address
  if (/on[\s-]?site/i.test([e.title, e.notes, e.location].join(' '))) return 'says on-site';
  const loc = (e.location || '').trim();
  if (loc && /^\d+\s+\S+/.test(loc) && !OFFICE.words.test(loc) && !VIRTUAL.test(loc)) return 'has a street address';
  return '';
}
const isOnsite = (e) => !!onsiteWhy(e);
async function incDay(cal, day) {
  const s = new Date(day); s.setHours(0, 0, 0, 0);
  const evs = await CalendarEvent.between(s, new Date(s.getTime() + 864e5), [cal]);
  return evs.filter((x) => !x.isAllDay)
    .map((x) => ({ title: firstLine(x.title) || 'Busy', notes: [String(x.title || '').split(/\r?\n/).slice(1).join('\n'), x.notes || ''].filter(Boolean).join('\n'), location: x.location || '', s: x.startDate.getTime(), e: x.endDate.getTime() }))
    .sort((a, b) => a.s - b.s);
}
// One day's events → on-site cards, other events, office time
function planIncDay(list, day) {
  const sites = [], used = new Set();
  list.forEach((ev, i) => {
    const t = tripName(ev.title);
    if (!t || t.dir !== 'to' || used.has(i)) return;
    used.add(i);
    let back = -1;
    for (let k = i + 1; k < list.length; k++) {
      const u = tripName(list[k].title);
      if (!used.has(k) && u && u.dir === 'from' && normName(u.name) === normName(t.name)) { back = k; break; }
    }
    const end = back >= 0 ? list[back].e : ev.e;
    if (back >= 0) used.add(back);
    const inside = [];
    list.forEach((x, k) => { if (!used.has(k) && x.s >= ev.s && x.e <= end && isOnsite(x)) { used.add(k); inside.push(x); } });
    sites.push({ title: t.name, s: ev.s, e: end, leave: ev.s, trip: back >= 0, inside });
  });
  list.forEach((x, k) => {
    if (used.has(k) || !isOnsite(x)) return;
    used.add(k);
    const t = tripName(x.title);
    sites.push({ title: t ? t.name : x.title.replace(/\s*[-–·:]?\s*on[\s-]?site\s*/i, ' ').trim() || x.title, s: x.s, e: x.e, leave: t && t.dir === 'to' ? x.s : null, inside: t ? [] : [x] });
  });
  sites.sort((a, b) => a.s - b.s);
  const other = list.filter((x, k) => !used.has(k));
  let office = [];
  if (isWorkday(day)) {
    let cur = atTime(day, OFFICE.start); const end = atTime(day, OFFICE.end);
    sites.forEach((x) => { if (x.s > cur) office.push([cur, Math.min(x.s, end)]); cur = Math.max(cur, x.e); });
    if (cur < end) office.push([cur, end]);
    office = office.filter((r) => r[1] - r[0] >= 15 * MIN);
  }
  return { sites, other, office };
}
// phone-setup-57 (Joe): after 5 PM it shows the next workday, so Friday night and the weekend show Monday's on-sites.
function pickIncDay(now) {
  const d = new Date(now);
  if (isWorkday(d) && d.getHours() < FLIP_HOUR) return { day: d, word: 'Today', rel: 0 };
  const noon = new Date(d); noon.setHours(12, 0, 0, 0);
  const t = new Date(noon);
  do { t.setDate(t.getDate() + 1); } while (!isWorkday(t));
  const rel = Math.round((t - noon) / 864e5);
  return { day: t, word: rel === 1 ? 'Tomorrow' : WDN[t.getDay()], rel };
}
async function onsiteData(nowArg) {
  const cal = await incCal();
  if (!cal) return { error: 'Run Phone Widgets in Scriptable → Pick INC Calendar.' };
  const now = nowArg || Date.now();
  const pick = pickIncDay(now);
  const list = await incDay(cal, pick.day);
  const plan = planIncDay(list, pick.day); // whole day first, so a trip that already started stays one card
  if (pick.rel === 0) {
    plan.sites = plan.sites.filter((x) => x.e > now);
    plan.other = plan.other.filter((x) => x.e > now);
    plan.office = plan.office.map((r) => [Math.max(r[0], now), r[1]]).filter((r) => r[1] - r[0] >= 15 * MIN);
  }
  // phone-setup-57: the picked day is always a workday now, so there's no "Day Off" card anymore
  return { pick, plan, off: false, offToday: false, next: null };
}
const sitesWord = (n) => n + (n === 1 ? ' On-Site' : ' On-Sites');
function onsiteSummary(d) {
  const p = d.plan, n = p.sites.length;
  if (d.off) {
    const nx = d.next ? 'Next: ' + d.next.word + ' · ' + (d.next.sites ? sitesWord(d.next.sites) : 'In Office') : '';
    return { big: d.offToday ? 'Day Off Today' : 'Day Off Tomorrow', sub: nx, short: 'Off', live: false };
  }
  if (n) {
    const f = p.sites[0];
    return { big: sitesWord(n), sub: (f.leave ? 'Leave ' + t12(f.leave) : t12(f.s)) + ' · ' + siteLabel(f).sub.replace(/^On-Site · /, ''), short: String(n), live: true }; // phone-setup-53: the ticket's client name (drive titles drop the spaces)
  }
  if (p.office.length) return { big: 'In Office', sub: span(p.office[0][0], p.office[p.office.length - 1][1]) + ' · No On-Sites', short: '0', live: false };
  return { big: d.pick.rel === 0 ? 'Done For Today' : 'Nothing Scheduled', sub: 'Nothing on the INC calendar', short: '0', live: false };
}
function onsiteRows(p) {
  const rows = [];
  p.sites.forEach((x) => rows.push({ s: x.s, title: x.title, right: (x.trip ? 'Leave ' : '') + span(x.s, x.e), color: ACCENT.onsite, kind: 'site' }));
  p.other.forEach((x) => rows.push({ s: x.s, title: x.title, right: span(x.s, x.e), color: '#8e8e93', kind: 'other' }));
  p.office.forEach((r) => rows.push({ s: r[0], title: 'In Office', right: span(r[0], r[1]), color: '#5e5ce6', kind: 'office' }));
  return rows.sort((a, b) => a.s - b.s);
}
async function onsiteWidget(size) {
  const w = base('onsite', new ListWidget()); w.url = 'ms-outlook://';
  const d = await onsiteData();
  if (d.error) { header(w, 'onsite'); line(w, d.error, { size: 12, color: SUB, lines: 3 }); w.addSpacer(); return w; }
  const day = d.offToday ? new Date() : d.pick.day;
  const md = (day.getMonth() + 1) + '/' + day.getDate();
  // phone-setup-57: "Tomorrow · Tue 12/8"; further out just "Mon 12/14" (no "Mon · Mon")
  const dayTxt = d.pick.rel <= 1 ? d.pick.word + ' · ' + WDN[day.getDay()] + ' ' + md : WDN[day.getDay()] + ' ' + md;
  const sm = onsiteSummary(d);
  header(w, 'onsite', size === 'small' ? '' : dayTxt);
  line(w, sm.big, { font: Font.boldSystemFont(size === 'small' ? 22 : 24), min: 0.6, color: sm.live ? new Color(ACCENT.onsite) : FG });
  line(w, size === 'small' ? dayTxt : sm.sub, { size: 12, color: SUB, min: 0.8 });
  if (size === 'small') {
    w.addSpacer();
    if (d.off) line(w, sm.sub, { size: 12, color: SUB, lines: 2 });
    else d.plan.sites.slice(0, 2).forEach((x, i) => { if (i) w.addSpacer(4); row(w, x.title, t12(x.leave || x.s), ACCENT.onsite, { size: 12 }); });
    if (!d.off && !d.plan.sites.length && d.plan.office.length) line(w, span(d.plan.office[0][0], d.plan.office[d.plan.office.length - 1][1]), { size: 12, color: SUB });
    return w;
  }
  if (d.off) { w.addSpacer(); return w; }
  // phone-setup-53 (Joe): On-Sites shows only the on-sites. Everything else on the INC calendar is on INC Day.
  const sites = d.plan.sites;
  if (!sites.length) { w.addSpacer(); return w; }
  w.addSpacer(8);
  const big = sites.length <= (size === 'large' ? 3 : 1);
  sites.slice(0, size === 'large' ? 5 : 2).forEach((st, i) => {
    if (i) w.addSpacer();
    const L = siteLabel(st);
    row(w, L.main, L.right, ACCENT.onsite, { size: big ? 16 : 13, rightSize: big ? 13 : 12, sub: L.sub, tall: true });
  });
  w.addSpacer();
  return w;
}
// phone-setup-42: in the app, show how the rules read the next workday (stays on the phone)
async function checkInc() {
  const cal = await incCal();
  if (!cal) return say('No INC Calendar', 'Tap Pick INC Calendar first.');
  const n = new Date(); n.setHours(12, 0, 0, 0); do { n.setDate(n.getDate() + 1); } while (!isWorkday(n));
  const list = await incDay(cal, n), p = planIncDay(list, n);
  const lines = list.map((e) => (onsiteWhy(e) ? '✓ ' : '· ') + t12(e.s) + ' ' + e.title + (onsiteWhy(e) ? ' (' + onsiteWhy(e) + ')' : '') + (e.location ? ' @ ' + e.location : ''));
  await say(WDN[n.getDay()] + ' ' + (n.getMonth() + 1) + '/' + n.getDate() + ': ' + sitesWord(p.sites.length) + ' · Calendar: ' + cal.title, lines.join('\n') || 'Nothing on this calendar that day.');
}
async function pickInc() {
  const cals = await Calendar.forEvents();
  const a = new Alert(); a.title = 'INC Calendar'; a.message = 'Pick your INC Systems (Outlook) calendar. It stays on this iPhone.';
  cals.forEach((c) => a.addAction(c.title)); a.addCancelAction('Cancel');
  const i = await a.present(); if (i >= 0) Keychain.set('inc_cal', cals[i].title);
}

// ---------- lock screen (rectangle, circle, inline) ----------
function nextGlance(j, now) {
  const out = [];
  (j.days || []).forEach((d, i) => { d.rel = i; (d.events || []).forEach((e) => { if (e.e > now) out.push(Object.assign({}, e, { day: d })); }); });
  out.sort((a, b) => a.s - b.s);
  return out;
}
function whenWord(e, now) {
  if (e.s <= now) return 'Now · till ' + t12(e.e);
  return (e.day.rel === 0 ? '' : dayWord(e.day) + ' ') + t12(e.s);
}
async function lockInfo(code) {
  const now = Date.now();
  if (code === 'remember' || code === 'said') {
    const r = await remember(code === 'said' ? 'hd' : null);
    if (r.error) return { title: TITLE[code], main: 'Needs Key', sub: 'Run Phone Widgets', short: '?', inline: TITLE[code] + ' · needs key' };
    const it = (r.j.items || [])[0], n = (r.j.items || []).length;
    if (!it) return { title: TITLE[code], main: 'All Clear', sub: 'Nothing open', short: '0', inline: TITLE[code] + ' · all clear', url: REMEMBER_URL };
    return { title: TITLE[code] + ' · ' + n, main: it.title, sub: itemRight(it, code), short: String(n), inline: n + ' to remember · ' + it.title, url: REMEMBER_URL };
  }
  if (code === 'onsite') {
    const d = await onsiteData();
    if (d.error) return { title: 'INC On-Sites', main: 'Pick Calendar', sub: 'Run Phone Widgets', short: '?', inline: 'INC · pick your calendar' };
    const sm = onsiteSummary(d);
    return { title: 'INC · ' + d.pick.word, main: sm.big, sub: sm.sub, short: sm.short, inline: d.pick.word + ' · ' + sm.big, url: 'ms-outlook://' };
  }
  if (code === 'irina') {
    const d = await irinaData();
    if (d.error) return { title: 'Irina', main: 'Not Linked', sub: d.error, short: '?', inline: 'Irina · ' + d.error };
    const st = irinaStatus(d.list, now);
    return { title: 'Irina', main: st.big, sub: st.sub, short: st.short, inline: 'Irina · ' + (st.live ? 'working till ' + st.short : st.big.toLowerCase()) };
  }
  if (code === 'people') {
    const [jr, ir] = await Promise.all([jeremiahEvents(), irinaData()]);
    const i = ir.error ? null : irinaStatus(ir.list, now), j = jr.error ? null : personStatus(jr.list, now);
    const it = i ? (i.live ? 'till ' + i.short : i.big.replace(' Today', '')) : '?', jt = j ? (j.live ? 'till ' + j.short : j.big.replace(' Today', '')) : '?';
    return { title: 'Irina & Jeremiah', main: 'Irina ' + it, sub: 'Jeremiah ' + jt, short: i && i.live ? i.short : '—', inline: 'Irina ' + it + ' · J ' + jt };
  }
  if (code === 'jeremiah') {
    const jr = await jeremiahEvents();
    if (jr.error) return { title: 'Jeremiah', main: 'Pick His Calendar', sub: 'Run Phone Widgets', short: '?', inline: 'Jeremiah · pick his calendar' };
    const st = personStatus(jr.list, now);
    return { title: 'Jeremiah', main: st.big, sub: st.sub, short: st.short, inline: 'J · ' + st.big + (st.live ? ' till ' + st.short : '') };
  }
  if (code === 'due' || code === 'spend') {
    const p = await moneyFeed();
    if (p.error) return { title: TITLE[code], main: 'Needs Key', sub: 'Run Phone Widgets', short: '?', inline: TITLE[code] + ' · needs key', url: LEDGER_URL };
    if (!p.j.has) return { title: TITLE[code], main: 'Waiting', sub: 'Open Ledger once', short: '…', inline: 'Waiting on Ledger', url: LEDGER_URL };
    if (code === 'spend') {
      const k = p.j.week || {};
      if (k.left == null) return { title: 'Left Till Payday', main: 'Waiting', sub: 'Open Ledger once', short: '…', inline: 'Waiting on Ledger', url: LEDGER_URL };
      const over = k.left < 0, v = money(over ? k.over : k.left); // phone-setup-58: Ledger's own number; no minus sign, the circle says OVER
      return { title: over ? 'Over Till Payday' : 'Left Till Payday', main: over ? v + ' Over' : v, sub: 'Spending ' + money((p.j.safe || {}).spending), short: v, top: over ? 'OVER' : null, inline: v + (over ? ' over' : ' left') + ' till payday', url: LEDGER_URL };
    }
    const it = dueItems(p.j)[0];
    if (!it) return { title: 'Due Soon', main: 'All Clear', sub: '2 weeks', short: '✓', inline: 'Nothing due soon', url: LEDGER_URL + '/?p=bills' };
    return { title: 'Due Soon', main: it.name, sub: money(it.amount) + ' · ' + it.when, short: money(it.amount), inline: it.name + ' ' + money(it.amount) + ' · ' + it.when.toLowerCase(), url: LEDGER_URL + '/?p=bills' };
  }
  const g = await glance();
  if (g.error) return { title: TITLE[code] || 'Up Next', main: 'Needs Key', sub: 'Run Phone Widgets', short: '?', inline: 'Glance · needs key' };
  let list = nextGlance(g.j, now);
  if (MATCH[code]) list = list.filter((e) => MATCH[code](e.title));
  // phone-setup-48: Up Next skips the all-day "Working" block and paychecks (Joe: "Working" told him nothing)
  if (code === 'next') list = list.filter((e) => !CAL_SKIP.test(e.title));
  const a = list[0], b = list[1];
  const label = code === 'next' ? 'Up Next' : TITLE[code];
  if (!a) return { title: label, main: 'Nothing Planned', sub: 'Next 7 days', short: '—', inline: label + ' · nothing planned' };
  const name = warn(a, code === 'liftoff' ? cleanLift(a.title) : a.title);
  if (code === 'next') { // phone-setup-48: short title big, time in the header, next one under it
    const when = a.s <= now ? 'Now · till ' + t12(a.e) : (a.day.rel === 0 ? '' : dayWord(a.day) + ' ') + span(a.s, a.e);
    return { title: 'Up Next · ' + when, main: warn(a, calTitle(a.title)), sub: b ? 'Then ' + warn(b, calTitle(b.title)) + ' ' + (b.day.rel === a.day.rel ? '' : dayWord(b.day) + ' ') + t12(b.s) : '', short: a.s <= now ? 'Now' : t12(a.s), inline: t12(a.s) + ' ' + warn(a, calTitle(a.title)), url: GLANCE_APP, big: true };
  }
  return { title: label, main: name, sub: whenWord(a, now) + (b && code === 'next' ? ' · then ' + warn(b, b.title) : ''), short: a.s <= now ? 'Now' : t12(a.s), inline: t12(a.s) + ' ' + name, url: GLANCE_APP };
}
async function lockWidget(code, fam) {
  const info = await lockInfo(code);
  const w = new ListWidget();
  w.refreshAfterDate = new Date(Date.now() + 15 * MIN);
  if (info.url) w.url = info.url;
  if (fam === 'accessoryInline') {
    const t = w.addText(info.inline); t.lineLimit = 1;
    return w;
  }
  if (fam === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    w.addSpacer();
    const top = w.addStack(); top.addSpacer();
    if (info.top) { const tp = top.addText(info.top); tp.font = Font.boldRoundedSystemFont(9); tp.textColor = Color.white(); }
    else { const ic = top.addImage(SFSymbol.named(SYMBOL[code] || 'calendar').image); ic.imageSize = new Size(12, 12); ic.tintColor = Color.white(); }
    top.addSpacer();
    const mid = w.addStack(); mid.addSpacer();
    const t = mid.addText(info.short); t.font = Font.boldRoundedSystemFont(14); t.minimumScaleFactor = 0.5; t.lineLimit = 1; t.textColor = Color.white();
    mid.addSpacer();
    w.addSpacer();
    return w;
  }
  // rectangle
  const h = w.addStack(); h.centerAlignContent();
  const ic = h.addImage(SFSymbol.named(SYMBOL[code] || 'calendar').image); ic.imageSize = new Size(11, 11); ic.tintColor = Color.white();
  h.addSpacer(4);
  const tt = h.addText(info.title); tt.font = Font.semiboldSystemFont(12); tt.textColor = Color.white(); tt.textOpacity = 0.75; tt.lineLimit = 1;
  const m = w.addText(info.main); m.font = Font.boldSystemFont(info.big ? 19 : 15); m.textColor = Color.white(); m.lineLimit = 1; m.minimumScaleFactor = 0.7;
  if (info.sub) { const s2 = w.addText(info.sub); s2.font = Font.systemFont(info.big ? 13 : 12); s2.textColor = Color.white(); s2.textOpacity = 0.75; s2.lineLimit = 1; s2.minimumScaleFactor = 0.8; }
  return w;
}

// ---------- build one ----------
async function build(code, size) {
  if (String(size).indexOf('accessory') === 0) return lockWidget(code || 'next', size);
  if (code === 'remember' || code === 'said') {
    const r = await remember(code === 'said' ? 'hd' : null);
    if (r.error) { const w = errorWidget(code, r.error); w.url = REMEMBER_URL; return w; }
    // phone-setup-44: calendar heads-up from the server (remember-this-3); if its Glance link isn't set up, read Glance here
    let cal = null;
    if (code === 'remember' && size !== 'small') {
      cal = r.j.calendar && r.j.calendar.ok ? r.j.calendar : null;
      const g = await glance(); // phone-setup-50: also used to copy Glance's overlap flags onto the server's plans
      if (!cal) { if (!g.error) cal = calFromGlance(g.j); }
      else if (!g.error) cal = addOverlap(cal, g.j);
    }
    return rememberWidget(code, r.j, size, r.offline, cal);
  }
  if (code === 'people') return peopleWidget(size);
  if (code === 'jeremiah') return jeremiahWidget(size);
  if (code === 'irina') return irinaWidget(size);
  if (code === 'onsite') return onsiteWidget(size);
  if (code === 'next') { // phone-setup-37: Up Next on the home screen (Duo front page small): next event big, then what's after it
    const g = await glance();
    if (g.error) return errorWidget('next', g.error);
    const now = Date.now(), list = nextGlance(g.j, now);
    const w = base('next', new ListWidget()); w.url = GLANCE_APP;
    if (size === 'small') w.setPadding(13, 13, 13, 13);
    header(w, 'next');
    if (!list.length) { line(w, 'Nothing Planned', { font: Font.boldSystemFont(18) }); line(w, 'Next 7 days', { size: 12, color: SUB }); w.addSpacer(); footer(w, g.offline); return w; }
    const a = list[0], small = size === 'small';
    const top = w.addStack(); top.layoutVertically(); // phone-setup-50: red border when it overlaps
    if (a.overlap) { top.cornerRadius = 7; top.setPadding(3, 6, 3, 6); flag(top, a); }
    line(top, warn(a, a.title), { font: Font.boldSystemFont(small ? 16 : 20), lines: 2, min: 0.75 });
    line(top, whenWord(a, now), { size: 12, color: a.s <= now ? new Color(ACCENT.next) : SUB });
    w.addSpacer();
    const rest = list.slice(1, small ? 2 : size === 'large' ? 8 : 3);
    rest.forEach((e, i) => {
      if (i) w.addSpacer(5);
      if (small) {
        const r = w.addStack(); r.centerAlignContent();
        if (e.overlap) { r.cornerRadius = 6; r.setPadding(2, 4, 2, 4); flag(r, e); }
        const bar = r.addStack(); bar.size = new Size(3, 26); bar.cornerRadius = 1.5; bar.backgroundColor = new Color(e.color || '#8e8e93');
        r.addSpacer(6);
        const c = r.addStack(); c.layoutVertically();
        const t = c.addText(warn(e, e.title)); t.font = Font.semiboldSystemFont(12); t.textColor = FG; t.lineLimit = 1;
        const s2 = c.addText('Then · ' + whenWord(e, now)); s2.font = Font.systemFont(11); s2.textColor = SUB; s2.lineLimit = 1;
        r.addSpacer();
      } else row(w, warn(e, e.title), whenWord(e, now), e.color || '#8e8e93', { size: 12, ev: e });
    });
    footer(w, g.offline);
    return w;
  }
  if (code === 'due' || code === 'spend') {
    const p = await moneyFeed();
    if (p.error) { const w = errorWidget(code, p.error); w.url = LEDGER_URL; return w; }
    if (code === 'due') return dueWidget(p.j, size, p.offline);
    return spendWidget(p.j, size, p.offline);
  }
  if (!MATCH[code]) return errorWidget('inc', 'Unknown parameter "' + code + '". Use inc, hd, liftoff, due, spend, people, jeremiah, irina, next, remember, said or onsite.');
  const g = await glance();
  if (g.error) return errorWidget(code, g.error);
  if (code === 'inc') return await incWidget(g.j, size, g.offline);
  if (code === 'hd') return hdWidget(g.j, size, g.offline);
  return liftoffWidget(g.j, size, g.offline);
}

async function askKey(name, label) {
  const a = new Alert(); a.title = label; a.message = 'Paste it from 1Password. It stays in the iPhone keychain.';
  a.addSecureTextField('Key', ''); a.addAction('Save'); a.addCancelAction('Cancel');
  if (await a.present() === 0) { const v = a.textFieldValue(0).trim(); if (v) Keychain.set(name, v); }
}
async function pickJeremiah() {
  const cals = await Calendar.forEvents();
  const a = new Alert(); a.title = 'Jeremiah\'s Calendar';
  cals.forEach((c) => a.addAction(c.title)); a.addCancelAction('Cancel');
  const i = await a.present(); if (i >= 0) Keychain.set('jeremiah_cal', cals[i].title);
}

async function main() {
  // phone-setup-35: the Parameter can carry "tv" (Today View box sizes), e.g. "due tv"
  const words = String(args.widgetParameter || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.includes('tv')) { BOX_H = BOX_H_TV; BOX_W = BOX_W_TV; }
  const param = words.filter((x) => x !== 'tv')[0] || '';
  if (config.runsInWidget) {
    const fam = config.widgetFamily === 'extraLarge' ? 'large' : (config.widgetFamily || 'medium');
    const lock = String(fam).indexOf('accessory') === 0;
    Script.setWidget(await build(param || (lock ? 'next' : 'inc'), fam));
    return Script.complete();
  }
  // Tapped a Remember This row in a widget
  const q = args.queryParameters || {};
  if (q.done) { await tapDone(q); return Script.complete(); }
  // In the app: previews + settings.
  const codes = ['inc', 'hd', 'liftoff', 'due', 'spend', 'people', 'jeremiah', 'irina', 'next', 'remember', 'said', 'onsite'];
  const a = new Alert(); a.title = 'Phone Widgets'; a.message = VERSION + ' · Brain key ' + (Keychain.contains(BRAIN_KEY) ? 'set' : 'missing');
  codes.forEach((c) => a.addAction('Preview ' + TITLE[c]));
  a.addAction('Set Brain Key'); a.addAction('Pick Jeremiah\'s Calendar'); a.addAction('Pick INC Calendar'); a.addAction('Check INC Rules');
  a.addCancelAction('Done');
  const i = await a.present();
  if (i < 0) return Script.complete();
  if (i < codes.length) {
    const s = new Alert(); s.title = 'Size';
    const fams = ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryCircular', 'accessoryInline'];
    ['Small', 'Medium', 'Large', 'Lock Screen Rectangle', 'Lock Screen Circle', 'Lock Screen Inline'].forEach((x) => s.addAction(x)); s.addCancelAction('Cancel');
    const k = await s.present(); if (k < 0) return Script.complete();
    const fam = fams[k];
    const w = await build(codes[i], fam);
    const fn = 'present' + fam[0].toUpperCase() + fam.slice(1);
    if (typeof w[fn] === 'function') await w[fn]();
    else { const a2 = new Alert(); a2.title = 'Preview not available'; a2.message = 'Add it to the lock screen to see it.'; a2.addAction('OK'); await a2.present(); }
  } else if (i === codes.length) await askKey(BRAIN_KEY, 'Brain Key (BRAIN_WIDGET_KEY)');
  else if (i === codes.length + 1) await pickJeremiah();
  else if (i === codes.length + 2) await pickInc();
  else await checkInc();
  Script.complete();
}

await main();
