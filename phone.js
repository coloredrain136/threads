// Threads · Phone section (threads-51; threads-66: Pocket retired, Phone Widgets reads everything from the brain; threads-67: newer script wins)
// Two tabs: Home Screens (every Focus drawn as Duo pages + lock screen) and Widgets (every Scriptable widget, every size).
// The widgets aren't redrawn by hand: the real scripts (Brain.js, Phone Widgets.js) run against a small
// Scriptable stand-in (ListWidget, stacks, text, spacers, SF Symbols) fed with sample data, and the result is drawn here.
// Scripts load from Threads Docs (claude/<file>.js, synced by any chat that changes them), else the copy bundled with Threads.
(function () {
'use strict';
const PH = (window.PHONE = window.PHONE || {});
const RealDate = Date;

/* =====================================================================
   1. Scriptable stand-in
   ===================================================================== */
const NAMED = { white: '#ffffff', black: '#000000', red: '#ff3b30', green: '#34c759', blue: '#007aff', orange: '#ff9500', yellow: '#ffcc00', purple: '#af52de', gray: '#8e8e93', lightGray: '#d1d1d6', darkGray: '#3a3a3c', brown: '#a2845e', cyan: '#32ade6', magenta: '#ff2d55' };
class Color {
  constructor(hex, alpha) { this.hex = String(hex == null ? '#000' : hex); this.alpha = alpha == null ? 1 : alpha; }
  static dynamic(light, dark) { const c = new Color('#000'); c.dyn = [light, dark]; return c; }
  static clear() { return new Color('#000000', 0); }
}
Object.keys(NAMED).forEach((k) => { Color[k] = () => new Color(NAMED[k]); });
function cssColor(c, dark) {
  if (!c) return '';
  if (c.dyn) return cssColor(dark ? c.dyn[1] : c.dyn[0], dark);
  let h = String(c.hex).replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  let a = c.alpha;
  if (h.length === 8) { a *= parseInt(h.slice(6, 8), 16) / 255; h = h.slice(0, 6); }
  const n = (i) => parseInt(h.slice(i, i + 2), 16) || 0;
  return `rgba(${n(0)},${n(2)},${n(4)},${Math.round(a * 1000) / 1000})`;
}
const WEIGHTS = { ultraLight: 200, thin: 250, light: 300, regular: 400, medium: 500, semibold: 600, bold: 700, heavy: 800, black: 900 };
function mkFont(size, weight, design, italic) { return { size: Number(size) || 17, weight: weight || 400, design: design || 'default', italic: !!italic }; }
const TEXT_STYLES = { largeTitle: [34, 400], title1: [28, 400], title2: [22, 400], title3: [20, 400], headline: [17, 600], subheadline: [15, 400], body: [17, 400], callout: [16, 400], footnote: [13, 400], caption1: [12, 400], caption2: [11, 400] };
const Font = new Proxy({}, {
  get(_, name) {
    if (typeof name !== 'string') return undefined;
    if (TEXT_STYLES[name]) return () => mkFont(TEXT_STYLES[name][0], TEXT_STYLES[name][1]);
    return (size) => {
      const n = name.toLowerCase();
      const w = Object.keys(WEIGHTS).find((k) => n.startsWith(k.toLowerCase())) || 'regular';
      const design = n.includes('rounded') ? 'rounded' : n.includes('monospaced') ? 'mono' : 'default';
      return mkFont(size, WEIGHTS[w], design, n.includes('italic'));
    };
  }
});
class Size { constructor(w, h) { this.width = Number(w) || 0; this.height = Number(h) || 0; } }
class Point { constructor(x, y) { this.x = x; this.y = y; } }
class Rect { constructor(x, y, w, h) { this.x = x; this.y = y; this.width = w; this.height = h; } }
const SFSymbol = { named: (name) => ({ name, image: { sf: name }, applyFont() {}, applyUltraLightWeight() {}, applyThinWeight() {}, applyLightWeight() {}, applyRegularWeight() {}, applyMediumWeight() {}, applySemiboldWeight() {}, applyBoldWeight() {}, applyHeavyWeight() {}, applyBlackWeight() {} }) };
class Node {
  constructor(kind) { this.kind = kind; this.items = []; this.padding = null; this.spacing = 0; this.backgroundColor = null; this.url = null; }
  addText(t) { const n = new WText(t); this.items.push(n); return n; }
  addDate(d) { const n = new WText(new RealDate(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })); this.items.push(n); n.applyTimeStyle = n.applyDateStyle = n.applyRelativeStyle = n.applyOffsetStyle = n.applyTimerStyle = () => {}; return n; }
  addStack() { const n = new WStack(); this.items.push(n); return n; }
  addSpacer(len) { const n = { kind: 'spacer', length: len == null ? null : Number(len) }; this.items.push(n); return n; }
  addImage(img) { const n = new WImage(img); this.items.push(n); return n; }
  setPadding(t, l, b, r) { this.padding = [t, l, b, r]; }
  useDefaultPadding() { this.padding = null; }
}
class ListWidget extends Node {
  constructor() { super('widget'); this.refreshAfterDate = null; this.addAccessoryWidgetBackground = false; }
  async presentSmall() {} async presentMedium() {} async presentLarge() {} async presentExtraLarge() {} async presentAccessoryCircular() {} async presentAccessoryRectangular() {} async presentAccessoryInline() {}
}
class WStack extends Node {
  constructor() { super('stack'); this.layout = 'h'; this.align = 'top'; this.size = null; this.cornerRadius = 0; this.borderWidth = 0; this.borderColor = null; }
  layoutHorizontally() { this.layout = 'h'; } layoutVertically() { this.layout = 'v'; }
  topAlignContent() { this.align = 'top'; } centerAlignContent() { this.align = 'center'; } bottomAlignContent() { this.align = 'bottom'; }
}
class WText {
  constructor(t) { this.kind = 'text'; this.text = String(t == null ? '' : t); this.font = null; this.textColor = null; this.lineLimit = 0; this.minimumScaleFactor = 1; this.textOpacity = 1; this.align = 'left'; this.url = null; }
  leftAlignText() { this.align = 'left'; } centerAlignText() { this.align = 'center'; } rightAlignText() { this.align = 'right'; }
}
class WImage {
  constructor(img) { this.kind = 'image'; this.image = img; this.imageSize = null; this.tintColor = null; this.cornerRadius = 0; this.imageOpacity = 1; this.url = null; }
  applyFittingContentMode() {} applyFillingContentMode() {} leftAlignImage() {} centerAlignImage() {} rightAlignImage() {}
}

// Fake time: "now" can be moved (Now / 9 AM / 6 PM) so the previews show different parts of the day.
function makeDate(offset) {
  class D extends RealDate {
    constructor(...a) { if (!a.length) super(RealDate.now() + offset); else super(...a); }
    static now() { return RealDate.now() + offset; }
  }
  return D;
}

// One run of a script = fresh globals (the scripts keep module-level state, like BOX).
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const GLOBALS = ['ListWidget', 'Color', 'Font', 'Size', 'Point', 'Rect', 'SFSymbol', 'Keychain', 'FileManager', 'Request', 'Device', 'config', 'args', 'Script', 'Calendar', 'CalendarEvent', 'Alert', 'Notification', 'Safari', 'Image', 'Data', 'DrawContext', 'LinearGradient', 'Timer', 'Date', 'console', 'importModule', 'Pasteboard', 'QuickLook', 'Location', 'DateFormatter', 'RelativeDateTimeFormatter', 'module'];
const compiled = new Map();
function compile(src) {
  if (!compiled.has(src)) compiled.set(src, new AsyncFunction(...GLOBALS, src));
  return compiled.get(src);
}
async function runScript(src, opt) {
  const D = makeDate(opt.offset || 0);
  const feeds = sampleFeeds(D.now(), D, opt.dark);
  const files = new Map();
  let out = null;
  const keys = { inc_cal: 'INC Systems', jeremiah_cal: 'Jeremiah' };
  const env = {
    ListWidget, Color, Font, Size, Point, Rect, SFSymbol,
    Keychain: { contains: () => true, get: (k) => keys[k] || 'sample-key', set() {}, remove() {} },
    FileManager: { local: () => fm, iCloud: () => fm },
    Request: class {
      constructor(url) { this.url = url; this.headers = {}; this.method = 'GET'; this.response = null; }
      async loadJSON() { const j = routeFeed(this.url, feeds); this.response = { statusCode: j ? 200 : 404 }; return j || { error: 'Not in the sample data' }; }
      async loadString() { return JSON.stringify(await this.loadJSON()); }
    },
    Device: { screenSize: () => new Size(opt.screen[0], opt.screen[1]), isUsingDarkAppearance: () => !!opt.dark, model: () => 'iPhone', isPhone: () => true, isPad: () => false, locale: () => 'en_US', language: () => 'en' },
    config: { runsInWidget: true, runsInApp: false, runsWithSiri: false, widgetFamily: opt.family },
    args: { widgetParameter: opt.param || null, queryParameters: {}, shortcutParameter: null },
    Script: { setWidget: (w) => { out = w; }, complete() {}, name: () => opt.scriptName || 'Script' },
    Calendar: { forEvents: async () => [{ title: 'INC Systems', identifier: 'inc' }, { title: 'Jeremiah', identifier: 'jeremiah' }] },
    CalendarEvent: { between: async (s, e, cals) => calEvents(feeds, s, e, cals) },
    Alert: class { addAction() {} addCancelAction() {} addDestructiveAction() {} addTextField() {} addSecureTextField() {} textFieldValue() { return ''; } async present() { return -1; } async presentAlert() { return -1; } async presentSheet() { return -1; } },
    Notification: class { schedule() {} }, Safari: { open() {} }, Image: { fromData: () => ({}), fromFile: () => ({}) }, Data: {}, DrawContext: class {}, LinearGradient: class {},
    Timer: { schedule: () => ({ invalidate() {} }) }, Date: D, console: { log() {}, warn() {}, error() {} }, importModule: () => ({}), Pasteboard: { copy() {} }, QuickLook: {}, Location: {}, DateFormatter: class {}, RelativeDateTimeFormatter: class {}, module: {}
  };
  const fm = {
    documentsDirectory: () => '/docs', cacheDirectory: () => '/cache', temporaryDirectory: () => '/tmp', libraryDirectory: () => '/lib',
    joinPath: (a, b) => a + '/' + b, fileExists: (p) => files.has(p), readString: (p) => files.get(p), writeString: (p, s) => files.set(p, s),
    remove: (p) => files.delete(p), isFileStoredIniCloud: () => false, downloadFileFromiCloud: async () => {}, createDirectory() {}, listContents: () => []
  };
  const fn = compile(src);
  await Promise.race([fn(...GLOBALS.map((g) => env[g])), new Promise((_, rej) => setTimeout(() => rej(new Error('The script took too long')), 4000))]);
  if (!out) throw new Error('The script didn\'t call Script.setWidget');
  return out;
}

/* =====================================================================
   2. Draw a ListWidget tree as HTML
   ===================================================================== */
const SYM = {
  'circle.fill': '<circle cx="12" cy="12" r="10" fill="currentColor"/>',
  circle: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  'hammer.fill': '<path fill="currentColor" d="M14.5 3.2 20.8 9.5l-2.1 2.1-1.4-1.4-1.6 1.6-2.8-2.8 1.6-1.6-1.6-1.6zM11.5 9.6l2.9 2.9-8.6 8.6a2 2 0 0 1-2.9-2.9z"/>',
  'square.stack.3d.up.fill': '<path fill="currentColor" d="M12 2 22 7l-10 5L2 7z"/><path fill="currentColor" opacity=".7" d="m4.3 11 7.7 3.9 7.7-3.9L22 12l-10 5-10-5z"/><path fill="currentColor" opacity=".45" d="m4.3 16 7.7 3.9 7.7-3.9L22 17l-10 5-10-5z"/>',
  'waveform.path.ecg': '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M2 12h4l2.5-6 4 13 3-9 1.5 2H22"/>',
  checklist: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="m3 6 2 2 3-3M3 13l2 2 3-3M11 7h10M11 14h10M11 20h10M4 20h1"/>',
  'antenna.radiowaves.left.and.right': '<circle cx="12" cy="10" r="2" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 12v10M7.8 5.8a6 6 0 0 0 0 8.4M16.2 5.8a6 6 0 0 1 0 8.4M4.9 2.9a10 10 0 0 0 0 14.2M19.1 2.9a10 10 0 0 1 0 14.2"/>',
  'shippingbox.fill': '<path fill="currentColor" d="M12 2 21 6.5v11L12 22l-9-4.5v-11zm0 2.2L6.1 7.1 12 10l5.9-2.9z"/>',
  'dollarsign.circle.fill': '<circle cx="12" cy="12" r="10" fill="currentColor"/><path fill="none" stroke="#000" stroke-opacity=".75" stroke-width="1.8" stroke-linecap="round" d="M15 8.5c-.6-.9-1.7-1.4-3-1.4-1.8 0-3 .9-3 2.3 0 3.2 6.2 1.6 6.2 4.9 0 1.4-1.3 2.4-3.2 2.4-1.4 0-2.6-.6-3.2-1.6M12 5.5v13"/>',
  'building.columns.fill': '<path fill="currentColor" d="M12 2 22 7v2H2V7zM4 10h3v8H4zm6.5 0h3v8h-3zM17 10h3v8h-3zM2 19h20v3H2z"/>',
  'arrow.triangle.branch': '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M6 21V11a4 4 0 0 1 4-4h8M15 4l3 3-3 3M6 13a4 4 0 0 0 4 4h8M15 14l3 3-3 3"/>',
  brain: '<path fill="currentColor" d="M9 3a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 1 5 3 3 0 0 0 4 4 2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm6 0a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2 3 3 0 0 0 4-4 3 3 0 0 0 1-5 3 3 0 0 0-2-5 3 3 0 0 0-3-3z"/>',
  'briefcase.fill': '<path fill="currentColor" d="M9 3h6a2 2 0 0 1 2 2v1h3a2 2 0 0 1 2 2v4H2V8a2 2 0 0 1 2-2h3V5a2 2 0 0 1 2-2zm0 3h6V5H9zM2 13.5h8V15h4v-1.5h8V19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>',
  'paperplane.fill': '<path fill="currentColor" d="M22 2 2 10.5l7.5 3L12 21z"/>',
  'calendar.badge.clock': '<rect x="2" y="4" width="15" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" d="M2 9h15M6 2v4M13 2v4"/><circle cx="17.5" cy="17.5" r="5" fill="currentColor"/><path stroke="#000" stroke-opacity=".7" stroke-width="1.5" fill="none" d="M17.5 15v2.7l1.6 1"/>',
  'person.2.fill': '<circle cx="9" cy="7" r="4" fill="currentColor"/><path fill="currentColor" d="M1 21a8 8 0 0 1 16 0z"/><circle cx="17" cy="8" r="3" fill="currentColor" opacity=".7"/><path fill="currentColor" opacity=".7" d="M18 13a6 6 0 0 1 5 8h-4.5a9.6 9.6 0 0 0-3-7.6z"/>',
  'person.fill': '<circle cx="12" cy="7" r="5" fill="currentColor"/><path fill="currentColor" d="M3 22a9 9 0 0 1 18 0z"/>',
  'heart.fill': '<path fill="currentColor" d="M12 21s-9-5.6-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.4-9 12-9 12z"/>',
  calendar: '<rect x="3" y="4" width="18" height="17" rx="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path stroke="currentColor" stroke-width="2" d="M3 9.5h18M8 2v4M16 2v4"/>',
  'bubble.left.fill': '<path fill="currentColor" d="M12 3c5.5 0 10 3.6 10 8s-4.5 8-10 8a12 12 0 0 1-3-.4L4 21l1.2-3.6C3.2 16 2 13.6 2 11c0-4.4 4.5-8 10-8z"/>',
  'car.fill': '<path fill="currentColor" d="M6.5 5h11l2.5 6 1 1v6h-2.5v2h-3v-2h-7v2h-3v-2H3v-6l1-1zm1.3 2-1.6 4h11.6l-1.6-4zM6.5 13a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm11 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"/>',
  'square.and.pencil': '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M11 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-5M18.5 2.5l3 3L12 15l-4 1 1-4z"/>',
  'camera.fill': '<path fill="currentColor" d="M9 4h6l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.5zm3 4.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"/>',
  'fork.knife': '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 2v7a2 2 0 0 0 2 2v11M10 2v7a2 2 0 0 1-2 2M8 2v6M17 22V2c-2.5 1.5-3 4-3 7v4h3"/>',
  'clock.fill': '<circle cx="12" cy="12" r="10" fill="currentColor"/><path fill="none" stroke="#000" stroke-opacity=".7" stroke-width="2" stroke-linecap="round" d="M12 6.5V12l3.5 2"/>'
};
const symSvg = (name) => `<svg viewBox="0 0 24 24" width="100%" height="100%">${SYM[name] || '<circle cx="12" cy="12" r="7" fill="currentColor" opacity=".55"/>'}</svg>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function memo(n, k, f) { if (!(k in n)) n[k] = f(); return n[k]; }
function wantsW(n) {
  if (n.kind === 'spacer') return false;
  if (n.kind !== 'stack' && n.kind !== 'widget') return false;
  return memo(n, '_ww', () => {
    if (n.size && n.size.width > 0) return false;
    if (n.layout === 'h' && n.items.some((c) => c.kind === 'spacer' && c.length == null)) return true;
    return n.items.some((c) => wantsW(c));
  });
}
function wantsH(n) {
  if (n.kind !== 'stack' && n.kind !== 'widget') return false;
  return memo(n, '_wh', () => {
    if (n.size && n.size.height > 0) return false;
    if (n.layout === 'v' && n.items.some((c) => c.kind === 'spacer' && c.length == null)) return true;
    return n.items.some((c) => wantsH(c));
  });
}
function fontCss(f) {
  const fam = f.design === 'rounded' ? 'ui-rounded,"SF Pro Rounded",-apple-system,system-ui,sans-serif' : f.design === 'mono' ? 'ui-monospace,"SF Mono",Menlo,monospace' : '-apple-system,system-ui,"SF Pro Text","Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  return `font:${f.italic ? 'italic ' : ''}${f.weight} ${f.size}px/${Math.round(f.size * 1.2 * 10) / 10}px ${fam};`;
}
// vertical = the parent lays children out top to bottom
function drawNode(n, vertical, ctx) {
  const dark = ctx.dark;
  if (n.kind === 'spacer') {
    const el = document.createElement('div');
    if (n.length == null) el.style.cssText = 'flex:1 1 0;min-width:0;min-height:0';
    else el.style.cssText = `flex:none;${vertical ? 'height' : 'width'}:${n.length}px`;
    return el;
  }
  if (n.kind === 'text') {
    const el = document.createElement('div');
    const f = n.font || mkFont(ctx.defaultFont || 17, 400);
    const col = n.textColor ? cssColor(n.textColor, dark) : ctx.ink;
    let css = fontCss(f) + `color:${col};opacity:${n.textOpacity};text-align:${n.align};flex:0 1 auto;min-width:0;overflow:hidden;`;
    if (n.lineLimit === 1) css += 'white-space:nowrap;text-overflow:ellipsis;';
    else if (n.lineLimit > 1) css += `display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${n.lineLimit};white-space:normal;word-break:break-word;`;
    else css += 'white-space:normal;word-break:break-word;';
    if (vertical) css += 'max-width:100%;';
    el.style.cssText = css;
    el.textContent = n.text;
    if (n.minimumScaleFactor < 1) { el.dataset.min = n.minimumScaleFactor; el.dataset.fs = f.size; el.dataset.lh = f.size * 1.2; }
    if (n.url) el.dataset.url = n.url;
    return el;
  }
  if (n.kind === 'image') {
    const el = document.createElement('div');
    const s = n.imageSize || { width: 17, height: 17 };
    el.style.cssText = `flex:none;width:${s.width}px;height:${s.height}px;color:${n.tintColor ? cssColor(n.tintColor, dark) : ctx.ink};opacity:${n.imageOpacity};display:flex`;
    el.innerHTML = n.image && n.image.sf ? symSvg(n.image.sf) : '<div style="width:100%;height:100%;border-radius:4px;background:currentColor;opacity:.3"></div>';
    return el;
  }
  // stack
  const el = document.createElement('div');
  const v = n.layout === 'v';
  const fixedW = n.size && n.size.width > 0, fixedH = n.size && n.size.height > 0;
  const cross = n.align === 'center' ? 'center' : n.align === 'bottom' ? 'flex-end' : 'flex-start';
  let css = `display:flex;flex-direction:${v ? 'column' : 'row'};align-items:${cross};gap:${n.spacing || 0}px;box-sizing:border-box;min-width:0;min-height:0;`;
  const mainFixed = v ? fixedH : fixedW;
  css += `justify-content:${mainFixed ? 'center' : 'flex-start'};`;
  if (fixedW) css += `width:${n.size.width}px;`;
  if (fixedH) css += `height:${n.size.height}px;`;
  if (n.padding) css += `padding:${n.padding[0]}px ${n.padding[3]}px ${n.padding[2]}px ${n.padding[1]}px;`;
  if (n.backgroundColor) css += `background:${cssColor(n.backgroundColor, dark)};`;
  if (n.cornerRadius) css += `border-radius:${n.cornerRadius}px;`;
  if (n.borderWidth && n.borderColor) css += `box-shadow:inset 0 0 0 ${n.borderWidth}px ${cssColor(n.borderColor, dark)};`;
  // how this stack sits in its parent
  if (vertical) {
    if (wantsW(n) && !fixedW) css += 'align-self:stretch;';
    else if (!fixedW) css += 'max-width:100%;';
    css += fixedH ? 'flex:none;' : wantsH(n) ? 'flex:1 1 0;' : 'flex:0 1 auto;';
  } else {
    if (wantsH(n) && !fixedH) css += 'align-self:stretch;';
    css += fixedW ? 'flex:none;' : wantsW(n) ? 'flex:1 1 0;' : 'flex:0 1 auto;';
  }
  el.style.cssText = css;
  if (n.url) el.dataset.url = n.url;
  n.items.forEach((c) => el.appendChild(drawNode(c, v, ctx)));
  return el;
}
const LOCK = (fam) => String(fam).indexOf('accessory') === 0;
function drawWidget(w, box, family, dark) {
  const lock = LOCK(family);
  const root = document.createElement('div');
  root.className = 'phw' + (lock ? ' phw-lock phw-' + family : '');
  const pad = w.padding || (lock ? [0, 0, 0, 0] : [16, 16, 16, 16]);
  const bg = lock ? (w.addAccessoryWidgetBackground ? 'rgba(255,255,255,.18)' : 'transparent') : (w.backgroundColor ? cssColor(w.backgroundColor, dark) : (dark ? '#1c1c1e' : '#ffffff'));
  const radius = lock ? (family === 'accessoryCircular' ? '50%' : family === 'accessoryInline' ? '0' : '12px') : (box[0] < 170 ? '22px' : '24px');
  root.style.cssText = `width:${box[0]}px;height:${box[1]}px;padding:${pad[0]}px ${pad[3]}px ${pad[2]}px ${pad[1]}px;background:${bg};border-radius:${radius};display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:${w.spacing || 0}px;box-sizing:border-box;overflow:hidden;`;
  const ctx = { dark, ink: lock ? '#fff' : (dark ? '#fff' : '#000'), defaultFont: lock ? (family === 'accessoryInline' ? 15 : 13) : 17 };
  w.items.forEach((c) => root.appendChild(drawNode(c, true, ctx)));
  if (w.url) root.dataset.url = w.url;
  return root;
}
// minimumScaleFactor: shrink text that doesn't fit, down to its limit (run once the widget is on the page)
function fitText(root) {
  root.querySelectorAll('[data-min]').forEach((el) => {
    const min = Number(el.dataset.min), fs = Number(el.dataset.fs);
    const over = () => el.scrollWidth > el.clientWidth + 0.5 || el.scrollHeight > el.clientHeight + 1;
    let s = 1;
    while (over() && s > min) { s = Math.max(min, s - 0.04); el.style.fontSize = fs * s + 'px'; el.style.lineHeight = fs * s * 1.2 + 'px'; }
  });
}

/* =====================================================================
   3. Sample data (shaped like each real feed; nothing real)
   ===================================================================== */
const WDN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function t12(ms) { const d = new RealDate(ms); let h = d.getHours(); const m = d.getMinutes(); const ap = h < 12 ? 'a' : 'p'; h = h % 12 || 12; return h + (m ? ':' + String(m).padStart(2, '0') : '') + ap; }
function sampleFeeds(now, D) {
  const t0 = new RealDate(now); t0.setHours(0, 0, 0, 0);
  const day = (i) => { const d = new RealDate(t0); d.setDate(d.getDate() + i); return d; };
  const at = (i, h, m) => { const d = day(i); d.setHours(h, m || 0, 0, 0); return d.getTime(); };
  const iso = (i) => { const d = day(i); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dowIn = (dow) => { for (let i = 0; i < 7; i++) if (day(i).getDay() === dow) return i; return 0; };
  const C = { work: '#8e8e93', hd: '#f96302', lift: '#FFC928', pb: '#30d158', fun: '#bf5af2', irina: '#ff6fa8', inc: '#0a84ff' };
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = day(i), dow = d.getDay(), ev = [], all = [], notes = [];
    if (dow >= 1 && dow <= 5) ev.push(['Working', C.work, 8, 30, 17, 0]);
    if (dow === 2 || dow === 3) ev.push(['Home Depot Shift - Flooring', C.hd, 17, 30, 21, 30]);
    if (dow === 0) ev.push(['Home Depot Shift - Flooring', C.hd, 9, 0, 17, 30]);
    if (dow === 1) ev.push(['Pickleball - Open Play', C.pb, 18, 0, 20, 0]);
    if (dow === 4) { ev.push(['Liftoff: Review leads', C.lift, 19, 0, 20, 0], ['Dinner with Jacob Moore', C.fun, 19, 30, 21, 0]); all.push({ title: 'INC Paycheck', color: '#ffd60a' }); }
    if (dow === 5) { ev.push(['Hanging Out With Irina', C.irina, 18, 30, 22, 0]); all.push({ title: 'HD Paycheck', color: '#ffd60a' }); }
    if (dow === 6) { ev.push(['Pickleball - League Night', C.pb, 10, 0, 12, 0], ['Liftoff: Build mock site', C.lift, 14, 0, 16, 0]); notes.push({ title: 'Irina Off', color: C.irina }); }
    if (i === 0) ev.push(['Grocery run', C.fun, 17, 15, 17, 45]);
    const events = ev.map(([title, color, h1, m1, h2, m2]) => { const s = at(i, h1, m1), e = at(i, h2, m2); return { title, color, s, e, start_label: t12(s), past: e <= now }; });
    events.forEach((a) => events.forEach((b) => { if (a !== b && !/^working$/i.test(a.title) && !/^working$/i.test(b.title) && a.s < b.e && b.s < a.e) a.overlap = true; }));
    events.sort((a, b) => a.s - b.s);
    const busy = events.filter((e) => e.s >= at(i, 17, 0)).reduce((s, e) => s + (e.e - e.s), 0);
    const free_ms = Math.max(0, 6 * 36e5 - busy);
    const timeline = events.map((e, k) => ({ kind: 'event', title: e.title, color: e.color, s: e.s, e: e.e, when: t12(e.s) + '–' + t12(e.e), start_label: e.start_label, next: i === 0 && e.s > now && !events.slice(0, k).some((x) => x.s > now), past: e.past, overlap: e.overlap }));
    days.push({ date: iso(i), weekday: WDN[dow], day: d.getDate(), month: MON[d.getMonth()], is_today: i === 0, notes, all_day: all, events, timeline, free_ms: free_ms >= 36e5 ? free_ms : 0, free_text: free_ms >= 36e5 ? '' : 'Full', none_text: 'Free All Day' });
  }
  const irina = [];
  for (let i = 0; i < 7; i++) { const dow = day(i).getDay(); if (dow !== 0 && dow !== 6) irina.push({ kind: 'work', title: 'Shift', s: at(i, i % 2 ? 12 : 9, 0), e: at(i, i % 2 ? 20 : 17, 0), all_day: false }); }
  irina.push({ kind: 'plan', title: 'Movie night', s: at(dowIn(6), 19, 0), e: at(dowIn(6), 21, 30), all_day: false });
  irina.sort((a, b) => a.s - b.s);
  const glance = { days, next_payday: null, appearance: { mode: 'auto', accent: '#5b8cff' }, partner: { ok: true, items: irina } };
  const thu = dowIn(4), fri = dowIn(5);
  const bills = [
    { id: 'b1', cycle: 'c', name: 'Phone', state: 'overdue', show_amount: 45, due: iso(-1), due_label: 'Yesterday', label: 'Overdue' },
    { id: 'b2', cycle: 'c', name: 'Car Insurance', state: 'due', show_amount: 128, due: iso(2), due_label: WDN[day(2).getDay()], label: WDN[day(2).getDay()] },
    { id: 'b3', cycle: 'c', name: 'Renters', state: 'due', show_amount: 17, due: iso(5), due_label: WDN[day(5).getDay()], label: WDN[day(5).getDay()] },
    { id: 'b4', cycle: 'c', name: 'Student Loan', state: 'due', show_amount: 337, due: iso(12), due_label: 'In 12d', label: MON[day(12).getMonth()] + ' ' + day(12).getDate() },
    { id: 'b5', cycle: 'c', name: 'Electric', state: 'paid', paid_by: 'Muse', show_amount: 64, due: iso(-3), due_label: 'Paid', label: 'Paid' }
  ];
  const pocket = {
    today: iso(0),
    bills: { header: 'Bills · 4 Due', left: 527, rows: bills, empty: 'All Paid', next_pay_on: iso(thu) },
    subs: { total: 86, count: 6, next: [{ name: 'Crunchyroll', show_amount: 8, when: 'Tomorrow', in_days: 1, date: iso(1) }, { name: 'Claude', show_amount: 20, when: WDN[day(3).getDay()], in_days: 3, date: iso(3) }, { name: 'Apple Music', show_amount: 11, when: WDN[day(6).getDay()], in_days: 6, date: iso(6) }, { name: 'iCloud+', show_amount: 3, when: 'In 9d', in_days: 9, date: iso(9) }], varies: [{ name: 'Audible', show_amount: 15 }] },
    money: { has: true, checking: 412, spent_week: 168, as_of: 'As of 8:02 AM', stale: false, after_bills: 212 }
  };
  const remember = {
    items: [
      { id: 'r1', title: 'Call the dentist back', state: 'overdue', section: 'now', place: 'home', label: 'Overdue', day_word: 'Yesterday', firm: true },
      { id: 'r2', title: 'Return flooring samples to the desk', state: 'today', section: 'now', place: 'hd', label: 'Today', day_word: 'Today', when_long: 'Plan For Today' },
      { id: 'r3', title: 'Bring a spare charger to Metro', state: 'upcoming', section: 'onsite', place: 'onsite', label: WDN[day(thu).getDay()], day_word: WDN[day(thu).getDay()] },
      { id: 'r4', title: 'Look at Christmas gifts', state: 'upcoming', section: 'upcoming', place: 'errands', label: WDN[day(dowIn(6)).getDay()], day_word: WDN[day(dowIn(6)).getDay()], star: true },
      { id: 'r5', title: 'Ask about holiday hours', state: 'anytime', section: 'anytime', place: 'hd', label: 'Anytime · Home Depot', day_word: '' },
      { id: 'r6', title: 'Clean out the car', state: 'anytime', section: 'anytime', place: 'home', label: 'Anytime · Home', day_word: '' }
    ]
  };
  const projects = [
    { slug: 'threads', name: 'Threads', health: 'waiting', build: 'threads-51', status: 'Live', now: 'Phone section: home screens and every widget, previewed', next: 'You check the Phone section on the Duo', next_owner: 'joe', last_activity: new RealDate(now - 20 * 6e4).toISOString(), current_chat: 'Threads - Build 6', updates_in_chat: 1 },
    { slug: 'north', name: 'North', health: 'ok', build: 'north-4', status: 'Live', now: 'Personal app on the brain', next: 'Habits page polish', next_owner: 'claude', last_activity: new RealDate(now - 26 * 36e5).toISOString(), current_chat: 'North - Build 2', updates_in_chat: 4 },
    { slug: 'ledger', name: 'Ledger', health: 'waiting', build: 'ledger-6', status: 'Live', now: 'Money app fed by Muse', next: 'You confirm the paycheck split', next_owner: 'joe', last_activity: new RealDate(now - 2 * 864e5).toISOString() },
    { slug: 'orbit', name: 'Orbit', health: 'ok', build: 'orbit-3', status: 'Building', now: 'Side panel with synced spaces', next: 'Build 2: drag tabs between spaces', next_owner: 'claude', last_activity: new RealDate(now - 4 * 864e5).toISOString() },
    { slug: 'third-shot', name: 'Third Shot', health: 'stuck', build: 'third-shot-2', status: 'Building', now: '3D court and serve', next: 'Fix the AI partner positioning', next_owner: 'claude', last_activity: new RealDate(now - 12 * 864e5).toISOString() }
  ];
  const builds = {
    app_url: 'https://threads.zerogee.dev', projects,
    shipped_week: [{ slug: 'threads', name: 'Threads', build: 'threads-51', summary: 'Phone section', date: iso(0) }, { slug: 'north', name: 'North', build: 'north-4', summary: 'Habits check-ins', date: iso(-1) }, { slug: 'ledger', name: 'Ledger', build: 'ledger-6', summary: 'Muse posts', date: iso(-2) }],
    counts: { ok: 2, waiting: 2, stuck: 1, problems: 1, shipped_week: 3 },
    live_problems: [{ name: 'Glance', state: 'mismatch', version: 'glance-19', build: 'glance-20', url: 'https://glance.zerogee.dev' }],
    last_checked: new RealDate(now - 40 * 6e4).toISOString()
  };
  const money = {
    has: true, today: iso(0), as_of: new RealDate(now - 2 * 36e5).toISOString(), stale: false, asks: 2,
    subs: [{ name: 'Spotify', amount: 12, next: iso(3), in_days: 3, status: 'active' }, { name: 'iCloud+', amount: 3, next: iso(8), in_days: 8, status: 'active' }, { name: 'Claude', amount: 20, next: iso(20), in_days: 20, status: 'active' }],
    week: { left: 107, over: 0, spent: 168, size: 275, days: thu, next: iso(thu), guess: false, landed_today: false, by_cat: [{ cat: 'food', label: 'Food', amount: 96 }, { cat: 'fun', label: 'Fun', amount: 44 }, { cat: 'unsorted', label: 'To Sort', amount: 28 }] },
    safe: { amount: 212, spending: 412, level: 'ok' },
    accounts: [{ id: 'spending', name: 'Spending', kind: 'depository', available: 412, balance: 412, last4: '0932' }, { id: 'bills', name: 'Bills', kind: 'depository', available: 684, balance: 684, last4: '1140' }, { id: 'savings', name: 'Savings', kind: 'depository', available: 850, balance: 850, last4: '2218' }, { id: 'card', name: 'Card', kind: 'credit', balance: 236, last4: '4417' }],
    bills_account: { label: 'Covered', ok: true }, emergency: { current: 850, step: 1000 }, card: { state: 'due', due: iso(9) },
    next_bill: { name: 'Car Insurance', amount: 128, due: iso(2), state: 'due' },
    bills: [{ name: 'Car Insurance', amount: 128, due: iso(2), state: 'due' }, { name: 'Renters', amount: 17, due: iso(5), state: 'due' }, { name: 'Student Loan', amount: 337, due: iso(12), state: 'due' }, { name: 'Phone', amount: 45, due: iso(-1), state: 'overdue' }],
    paycheck: { inc: { date: iso(thu), amount: 742, left: 132, steps: [{ kind: 'in', label: 'INC Paycheck', amount: 742 }, { kind: 'transfer', label: 'To Bills', amount: 335, status: 'plan' }, { kind: 'pot', label: 'Food + Fun Pot', amount: 275 }] }, hd: { date: iso(fri), amount: 310, left: 160, steps: [{ kind: 'in', label: 'HD Paycheck', amount: 310 }, { kind: 'transfer', label: 'Home Depot Friday → Savings', amount: 150, plan: 150, status: 'plan' }] } }
  };
  // INC Outlook calendar (read on the phone by Phone Widgets): drives fold into one on-site card
  const inc = [];
  for (let i = -1; i < 10; i++) {
    const dow = day(i).getDay(); if (dow === 0 || dow === 6) continue;
    const ev = (title, h1, m1, h2, m2, location) => inc.push({ title, notes: '', location: location || '', startDate: new RealDate(at(i, h1, m1)), endDate: new RealDate(at(i, h2, m2)), isAllDay: false });
    ev('Daily - Company Huddle', 8, 30, 8, 45); ev('Meeting: Morning Huddle', 8, 30, 8, 45, 'Microsoft Teams Meeting');
    ev('INC Systems/Daily Onsite Preparation', 8, 45, 9, 15);
    if (dow === 2 || dow === 4) {
      ev('To Metro Solutions Inc\nFrom Office\n49 Minutes\n53 Miles', 9, 30, 10, 20);
      ev('Metro Solutions Inc/Go Live / Kickoff', 10, 30, 14, 0, '1200 S Saginaw Rd, Midland');
      ev('From MetroSolutionsInc\nTo Office\n49 Minutes', 14, 0, 14, 50);
    } else ev('Acme Dental/New hire laptop setup', 10, 0, 11, 30);
    ev('Riverside Clinic/Printer won\'t scan to email', 15, 30, 16, 0);
  }
  const jeremiah = [];
  for (let i = -1; i < 9; i++) {
    const dow = day(i).getDay();
    if (dow === 1 || dow === 4) jeremiah.push({ title: 'Work', notes: '', location: '', startDate: new RealDate(at(i, 16, 0)), endDate: new RealDate(at(i, 21, 0)), isAllDay: false });
    if (dow === 6) jeremiah.push({ title: 'Work', notes: '', location: '', startDate: new RealDate(at(i, 8, 0)), endDate: new RealDate(at(i, 16, 30)), isAllDay: false });
    if (dow === 3) jeremiah.push({ title: 'Portfolio review', notes: '', location: '', startDate: new RealDate(at(i, 11, 0)), endDate: new RealDate(at(i, 12, 0)), isAllDay: false });
  }
  return { glance, pocket, remember, builds, money, inc, jeremiah };
}
function routeFeed(url, f) {
  const u = String(url);
  if (/zerogee\.dev\/api\/widget\?s=builds/.test(u)) return f.builds;
  if (/zerogee\.dev\/api\/widget\?s=money/.test(u)) return f.money;
  if (/zerogee\.dev\/api\/widget\?s=calendar/.test(u)) return Object.assign({ ok: true }, f.glance); // threads-66: Glance through the brain
  if (/zerogee\.dev\/api\/widget\?s=remember/.test(u)) { // threads-66: Remember This through the brain
    const place = (u.match(/[?&]place=([a-z]+)/) || [])[1];
    return { ok: true, items: place ? f.remember.items.filter((x) => x.place === place) : f.remember.items };
  }
  return null;
}
function calEvents(f, s, e, cals) {
  const out = [];
  (cals || []).forEach((c) => (/inc/i.test(c.title) ? f.inc : f.jeremiah).forEach((x) => { if (x.startDate < e && x.endDate > s) out.push(x); }));
  return out;
}

/* =====================================================================
   4. Catalog: scripts, modes, sizes, layouts
   ===================================================================== */
const SCRIPTS = {
  brain: { name: 'Brain', file: 'brain.js', doc: 'claude/brain.js', phone: 'Brain', lock: true, xl: true },
  phone: { name: 'Phone Widgets', file: 'phone-widgets.js', doc: 'claude/phone-widgets.js', phone: 'Phone Widgets', lock: true, xl: true }
};
const MODES = [
  ['brain', 'current', 'Current Build'], ['brain', 'active', 'Active Builds'], ['brain', 'health', 'Builds Health'], ['brain', 'next', 'Do This Next'], ['brain', 'live', 'Live Check'], ['brain', 'shipped', 'Shipped This Week'], ['brain', 'week', 'Left Till Payday'], ['brain', 'balances', 'Balances'], ['brain', 'paycheck', 'Next Paycheck'],
  ['phone', 'remember', 'Remember This'], ['phone', 'said', 'Said at Work'], ['phone', 'inc', 'INC Day'], ['phone', 'onsite', 'INC On-Sites'], ['phone', 'hd', 'HD Shifts'], ['phone', 'liftoff', 'Liftoff Schedule'], ['phone', 'due', 'Due Soon'], ['phone', 'spend', 'Left to Spend'], ['phone', 'next', 'Up Next'], ['phone', 'irina', 'Irina'], ['phone', 'jeremiah', 'Jeremiah'], ['phone', 'people', 'Irina & Jeremiah']
];
// Box sizes in points (duo-skill v1 §6; measured on Joe's Duo where noted). What Scriptable reports as the screen: Size{width,height}.
const WHERE = {
  closed: { name: 'Outside (Closed)', screen: [466, 678], tv: false, box: { small: [156, 156], medium: [333, 156], large: [333, 353], extraLarge: [312, 510] } },
  open: { name: 'Inside (Open)', screen: [626, 890], tv: false, box: { small: [146, 146], medium: [312, 146], large: [312, 330], extraLarge: [312, 510] } },
  today: { name: 'Today View', screen: [466, 678], tv: true, box: { small: [159, 159], medium: [338, 159], large: [338, 359] } },
  lock: { name: 'Lock Screen', screen: [466, 678], tv: false, box: { accessoryRectangular: [143, 60], accessoryCircular: [60, 60], accessoryInline: [310, 22] } }
};
const FAM_NAME = { small: 'Small', medium: 'Medium', large: 'Large', extraLarge: 'Extra Large', accessoryRectangular: 'Rectangle', accessoryCircular: 'Circle', accessoryInline: 'Inline' };
const paramFor = (mode, where) => mode + (WHERE[where] && WHERE[where].tv ? ' tv' : '');

// App icons: color + glyph (look-alikes, not Apple's art)
const APPS = {
  Claude: ['#d97757', '✳'], Chrome: ['#ffffff', '◉', '#1a73e8'], Phone: ['#34c759', '✆'], Messages: ['#34c759', '💬'], Crunchyroll: ['#f47521', '◐'], Spark: ['#1f6fff', '✉'], '1Password': ['#0572ec', '①'], 'Call Her': ['#ff6fa8', '♥'], Oura: ['#111111', '○'], TikTok: ['#111111', '♪'], Music: ['#fa2d48', '♫'], Glance: ['#2c3e66', '▦'], Photos: ['#ffffff', '✿', '#ff9500'], 'App Store': ['#0d84ff', 'A'], Settings: ['#8e8e93', '⚙'], Remember: ['#7d7aff', '✓'], Shortcuts: ['#5e5ce6', '◆'], BofA: ['#e31837', '▤'], Muse: ['#bf5af2', '✦'], Audible: ['#f7991c', '))'],
  Volley: ['#30d158', '●'], ChatGPT: ['#10a37f', '◎'], 'Capital One': ['#004977', 'C1'], Rally: ['#30d158', 'R'], Files: ['#1e90ff', '▢'], Cour: ['#f47521', 'C'], Threads: ['#0f1012', '🧵'], Ladder: ['#5b8cff', '☰'],
  Authenticator: ['#0078d4', '⛨'], Maps: ['#30d158', '➤'], Passportal: ['#2d6cdf', 'P'], Copilot: ['#7f5af0', '✧'], 'Back to INC': ['#0a84ff', '⌂'], '3CX': ['#0f7cbd', '3'], Teams: ['#5b5fc7', 'T'], 'Duo Mobile': ['#6cc04a', 'D'], Nilear: ['#1b2a4a', 'N'], Notes: ['#ffd60a', '✎', '#111'], LastPass: ['#d32d27', '•••'], AutoElevate: ['#00a3e0', '↑'], CAddress: ['#ff9f0a', '⌖'], Goodnotes: ['#3c7bf6', 'G'], Outlook: ['#0078d4', 'O'],
  'Home Depot': ['#f96302', 'HD'], Workforce: ['#f96302', 'W'], Measure: ['#1c1c1e', '📏'], Dusk: ['#1d2440', '☾'], 'Liftoff CC': ['#0b1426', '🚀'], Huddle: ['#ff9f0a', '👨‍👩‍👧'], 'Phone Studio': ['#0b1426', '📲'], Supabase: ['#1c1c1c', '⚡', '#3ecf8e'], Vercel: ['#000000', '▲'], GitHub: ['#24292f', '◕'], 'Google Voice': ['#34a853', '✆'], 'Court Reserve': ['#00a86b', 'CR'], Fitness: ['#111111', '◎', '#a3f700'], Clock: ['#111111', '◷'], 'Google Maps': ['#ffffff', '📍'], Calculator: ['#333333', '±'], Weather: ['#3b8ff5', '☁'], Home: ['#ff9f0a', '⌂'], 'Where To?': ['#30d158', '➤']
};
const app = (n) => ({ app: n });
const W = (script, mode, size, extra) => Object.assign({ w: { script, mode }, size }, extra || {});
const DOCK = ['Claude', 'Chrome', 'Phone', 'Messages'];
const FOCUS = [
  { id: 'personal', name: 'Personal', note: 'No Focus (default)', color: '#5b8cff', checked: 'Checked on your Duo (home Nov 30, lock Dec 2)', turnOn: 'Default: whenever no Focus is on.', wall: ['#61717f', '#05070c'], lockWall: ['#9aa6b0', '#10161c'],
    front: [W('phone', 'remember', 'medium'), ...['Crunchyroll', 'Spark', '1Password', 'Call Her', 'Oura', 'TikTok', 'Music', 'Glance', 'Photos', 'App Store', 'Settings', 'Remember', 'Shortcuts', 'BofA', 'Muse', 'Audible'].map(app)],
    inside: [{ sys: 'Pocket (retired)', size: 'large', label: 'Pocket was deleted Dec 21. Tell Claude what is here now.' }, ...['Volley', 'ChatGPT', 'Capital One', 'Rally', 'Files', 'Cour', 'Threads', 'Ladder'].map(app)],
    lock: { items: [W('phone', 'next', 'accessoryRectangular'), { sys: 'Next Alarm', shape: 'circle', glyph: '⏰', text: '7:00' }, W('phone', 'spend', 'accessoryCircular')], controls: ['Flashlight', 'Action Menu'], dateOnly: true } },
  { id: 'inc', name: 'INC Systems', color: '#0a84ff', checked: 'Home screen checked on your Duo (Dec 7). Lock screen is next.', turnOn: 'Schedule ~8:20 AM weekdays + Control Center toggle.', wall: ['#1a2440', '#05070d'], lockWall: ['#161d30', '#05070d'],
    front: [{ sys: 'Shortcuts', size: 'medium', label: 'INC Systems', list: ['Site Photos', 'Site Photo', 'INC Notes', 'INC Note'] }, ...['Authenticator', 'Maps', 'Passportal', 'Copilot', '1Password', 'Files', 'Back to INC', '3CX', 'Teams', 'Duo Mobile', 'Nilear', 'Glance', 'Notes', 'LastPass', 'AutoElevate', 'CAddress'].map(app)],
    inside: [W('phone', 'inc', 'large'), app('Goodnotes'), { folder: 'Entertainment', apps: ['Audible', 'Crunchyroll', 'Music'] }, ...['Outlook', 'Photos', 'Settings', 'App Store'].map(app)],
    lock: { items: [{ sys: 'No Events Today', shape: 'rect', glyph: '📅', text: 'Placeholder · not decided' }, { sys: 'Shortcut', shape: 'circle', glyph: '·', text: '' }, { sys: 'Shortcut', shape: 'circle', glyph: '·', text: '' }], controls: ['Focus', 'Copied Address', 'Where To?'], note: 'Next up: replace the placeholders; Back to INC replaces Where To?.' } },
  { id: 'home-depot', name: 'Home Depot', color: '#f96302', checked: 'Planned in Phone Studio (Nov 20). Said at Work moved onto page 2 (Nov 22). Not checked on the phone.', planned: true, turnOn: 'Location: arriving at The Home Depot Fenton.', wall: ['#dc8a48', '#8c2e1a'], lockWall: ['#e28746', '#962c18'],
    front: [{ sys: 'Pocket (retired)', size: 'medium', label: 'Pocket was deleted Dec 21. Tell Claude what is here now.' }, ...['Spark', 'Notes', 'Maps', 'Glance', 'Measure', 'Photos', 'Workforce', 'Home Depot'].map(app), { sys: 'Shortcuts', size: 'medium', label: 'Home Depot', list: ['Lunch/Break', 'Site Photo', 'Remember This', 'Measure'] }],
    inside: [{ sys: 'Pocket (retired)', size: 'large', label: 'Pocket was deleted Dec 21. Tell Claude what is here now.' }, W('phone', 'said', 'medium')],
    lock: { items: [W('phone', 'said', 'accessoryRectangular'), { sys: 'Next Alarm', shape: 'circle', glyph: '⏰', text: '7:00' }, { sys: 'Battery', shape: 'circle', glyph: '▮', text: '82%' }], controls: ['Flashlight', 'Lunch/Break'] } },
  { id: 'dev', name: 'Dev', color: '#ff6b5e', checked: 'Planned in Phone Studio (Nov 20). Not checked on the phone. Build widgets now come from Brain.js.', planned: true, turnOn: 'By hand.', wall: ['#1a2236', '#05070c'], lockWall: ['#1a2236', '#05070c'],
    front: [...['Dusk', 'Liftoff CC', 'Volley', 'Cour', 'Rally', 'Huddle', 'Duo Mobile', 'Files', 'ChatGPT', 'Shortcuts', 'Threads', '1Password', 'Supabase', 'Vercel', 'GitHub', 'Ladder'].map(app), { sys: 'Shortcuts', size: 'medium', label: 'Dev', list: ['Sync Threads', 'Park This', 'Remember This', 'Copy Handoff'] }],
    inside: [W('brain', 'active', 'large'), W('brain', 'next', 'small'), W('brain', 'health', 'small')],
    lock: { items: [W('brain', 'next', 'accessoryRectangular'), { sys: 'Next Alarm', shape: 'circle', glyph: '⏰', text: '7:00' }, { sys: 'Battery', shape: 'circle', glyph: '▮', text: '82%' }], controls: ['Remember This', 'Action Menu'] } },
  { id: 'liftoff', name: 'Liftoff', color: '#FFC928', checked: 'Planned in Phone Studio (Nov 20). Not checked on the phone. Liftoff is paused.', planned: true, turnOn: 'By hand: Liftoff toggle in Control Center.', wall: ['#16244a', '#0B1426'], lockWall: ['#16244a', '#0B1426'],
    front: [W('phone', 'remember', 'medium'), W('phone', 'liftoff', 'medium'), ...['Phone Studio', '1Password', 'Files', 'Photos', 'Notes', 'Google Voice', 'Spark', 'Liftoff CC'].map(app)],
    inside: [{ sys: 'Liftoff Command Center', size: 'large', label: 'Not built: its data lives in a claude.ai artifact' }, { sys: 'Pocket (retired)', size: 'medium', label: 'Pocket was deleted Dec 21. Tell Claude what is here now.' }],
    lock: { items: [W('phone', 'liftoff', 'accessoryRectangular'), { sys: 'Liftoff', shape: 'circle', glyph: '🚀', text: '' }, { sys: 'Battery', shape: 'circle', glyph: '▮', text: '82%' }], controls: ['Remember This', 'Action Menu'] } },
  { id: 'pickleball', name: 'Pickleball', color: '#30d158', checked: 'Planned in Phone Studio (Nov 20). Not checked on the phone.', planned: true, turnOn: 'Location: Brighton Pickleball Club + Control Center toggle.', wall: ['#2f6b3a', '#0d1f12'], lockWall: ['#2f6b3a', '#0d1f12'],
    front: [{ sys: 'Pocket (retired)', size: 'medium', label: 'Pocket was deleted Dec 21. Tell Claude what is here now.' }, ...['Settings', 'Audible', 'Photos', 'Maps', 'Music', 'Oura', 'Rally', 'Court Reserve'].map(app), { sys: 'Shortcuts', size: 'medium', label: 'Pickleball', list: ['Check-In Pass', 'Open Oura', 'Rally', 'Court Reserve'] }],
    inside: [{ sys: 'Pocket (retired)', size: 'large', label: 'Pocket was deleted Dec 21. Tell Claude what is here now.' }, W('phone', 'remember', 'medium')],
    lock: { items: [{ sys: 'Open Play', shape: 'rect', glyph: '🏓', text: 'Open Play 6–8p' }, { sys: 'Next Alarm', shape: 'circle', glyph: '⏰', text: '7:00' }, { sys: 'Battery', shape: 'circle', glyph: '▮', text: '82%' }], controls: ['Check-In Pass', 'Open Oura'] } },
  { id: 'guest', name: 'Guest', color: '#8e8e93', checked: 'Planned in Phone Studio (Nov 20). Not built yet (after INC).', planned: true, turnOn: 'Guest (30 min) button on Control Center page 1; turns itself off.', wall: ['#8a8f98', '#3a3d44'], lockWall: ['#8a8f98', '#3a3d44'],
    front: [{ sys: 'Clock', size: 'large', label: 'Apple Clock' }, ...['Audible', 'Fitness', 'Measure', 'Clock', 'Google Maps', 'Calculator', 'Weather', 'Music'].map(app)],
    inside: [{ sys: 'Batteries', size: 'medium', label: 'Apple Batteries' }, ...['Home Depot', 'Settings', 'App Store', 'Maps'].map(app)],
    lock: { items: [{ sys: 'Next Alarm', shape: 'circle', glyph: '⏰', text: '7:00' }, { sys: 'Battery', shape: 'circle', glyph: '▮', text: '82%' }], controls: ['Flashlight', 'Action Menu'] } }
];
const TODAY_VIEW = { checked: 'Checked on your Duo (Nov 30). Sizes for Irina, Jeremiah and On-Sites come from the plan.', items: [W('phone', 'due', 'medium'), W('phone', 'irina', 'small'), W('phone', 'jeremiah', 'small'), W('phone', 'onsite', 'medium'), { sys: 'Pocket (retired)', size: 'medium', label: 'Pocket was deleted Dec 21. Tell Claude what is here now.' }, W('phone', 'remember', 'large', { todo: true })] };

/* =====================================================================
   5. Loading the scripts (Threads Docs first, then the bundled copy)
   ===================================================================== */
const SRC = {};
async function loadScripts(opts) {
  await Promise.all(Object.keys(SCRIPTS).map(async (k) => {
    if (SRC[k]) return;
    const s = SCRIPTS[k];
    // threads-67: load both and keep the newer script (a big script can be too long to sync into Threads Docs,
    // so the copy bundled with Threads may be ahead of the doc).
    const verOf = (t) => (t.match(/const VERSION = '([^']+)'/) || [])[1] || '';
    const num = (v) => +((v.match(/-(\d+)$/) || [])[1] || 0);
    let doc = '', bundled = '';
    try { doc = opts.docText ? (await opts.docText(s.doc)) || '' : ''; } catch (e) { doc = ''; }
    try { const r = await fetch('/widgets/' + s.file + '?v=' + encodeURIComponent(opts.version || '')); if (r.ok) bundled = await r.text(); } catch (e) {}
    const useDoc = doc && (!bundled || num(verOf(doc)) >= num(verOf(bundled)));
    const text = useDoc ? doc : bundled, from = !text ? '' : useDoc ? 'Threads Docs' : 'bundled with ' + (opts.version || 'Threads');
    const ver = verOf(text) || '?';
    SRC[k] = { text, from, ver };
  }));
}

/* =====================================================================
   6. UI
   ===================================================================== */
const st = { page: 'widgets', sec: null, fx: null, view: 0, wsize: 'medium', wwhere: 'closed', wopen: null, time: 'now', dark: true };
try { const o = JSON.parse(localStorage.getItem('threads.phone') || '{}'); if (o.page) Object.assign(st, o); } catch (e) {} // threads-53: older saved state (tabs + chips) is dropped
const save = () => { try { localStorage.setItem('threads.phone', JSON.stringify(st)); } catch (e) {} };
const OFFSET = () => { if (st.time === 'now') return 0; const d = new RealDate(); const h = st.time === 'am' ? 9 : 18; const t = new RealDate(d); t.setHours(h, st.time === 'am' ? 40 : 20, 0, 0); return t - d; };
let root = null, opts = {}, renderToken = 0;

const CSS = `
.px{--phc:var(--card,rgba(255,255,255,.06));padding-bottom:40px}
.px h2{font-size:22px;margin:4px 0 2px;letter-spacing:-.01em}
@media (max-width:899px){.px>h2{display:none}}
.px .px-sub{color:var(--ink-2,#aab);font-size:13px;margin:0 0 14px;line-height:1.4}
.px-tabs{display:inline-flex;gap:4px;padding:4px;border-radius:12px;background:var(--phc);border:1px solid var(--line,rgba(255,255,255,.1));margin:4px 0 14px}
.px-tabs button{border:0;background:transparent;color:inherit;font:600 14px system-ui;padding:8px 14px;border-radius:9px;cursor:pointer}
.px-tabs button.on{background:var(--dawn,#f2c46d);color:var(--dawn-ink,#111)}
.px-row{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px;align-items:center}
.px-row .lab{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--ink-3,#889);width:100%;margin-bottom:-2px}
.px-chip{border:1px solid var(--line,rgba(255,255,255,.12));background:var(--phc);color:inherit;font:500 13px system-ui;padding:6px 11px;border-radius:999px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.px-chip.on{background:var(--ink,#fff);color:var(--night,#111);border-color:transparent}
.px-chip i{width:8px;height:8px;border-radius:50%;display:inline-block}
.px-note{font-size:12.5px;color:var(--ink-2,#aab);background:var(--phc);border:1px solid var(--line,rgba(255,255,255,.1));border-radius:12px;padding:9px 12px;margin:0 0 14px;line-height:1.45}
.px-note b{color:var(--ink,#fff)}
.px-badge{display:inline-block;font:600 11px system-ui;padding:3px 8px;border-radius:999px;background:rgba(48,209,88,.18);color:#30d158;margin-right:6px}
.px-badge.plan{background:rgba(255,159,10,.18);color:#ff9f0a}
.px-grid{display:flex;flex-wrap:wrap;gap:22px 18px;align-items:flex-start}
.px-card{display:flex;flex-direction:column;gap:8px;min-width:0}
.px-card .px-t{font:600 14px system-ui;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.px-card .px-t small{font:500 11px system-ui;color:var(--ink-3,#889);padding:2px 7px;border-radius:6px;background:var(--phc)}
.px-param{display:inline-flex;align-items:center;gap:6px;font:500 12px system-ui;color:var(--ink-2,#aab);cursor:pointer;border:1px dashed var(--line2,rgba(255,255,255,.2));border-radius:8px;padding:4px 8px;background:transparent;align-self:flex-start}
.px-param code{font:600 12.5px ui-monospace,Menlo,monospace;color:var(--ink,#fff)}
.px-err{width:100%;height:100%;display:flex;align-items:center;justify-content:center;text-align:center;font:12px system-ui;color:#ff6b61;background:rgba(255,69,58,.08);border-radius:22px;padding:12px;box-sizing:border-box}
.px-lockbg{border-radius:20px;padding:14px;background:linear-gradient(160deg,#4b5563,#0b0f17);display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.px-lockcol{display:flex;flex-direction:column;gap:12px}
.px-scale{position:relative;overflow:hidden;border-radius:30px}
.px-scale>.px-inner{position:absolute;left:0;top:0;transform-origin:0 0}
.px-dev{position:relative;border-radius:40px;overflow:hidden;box-shadow:0 0 0 2px rgba(255,255,255,.12),0 20px 50px rgba(0,0,0,.45);color:#fff}
.px-dev .clock{position:absolute;right:20px;top:20px;width:56px;height:148px;border-radius:28px;background:rgba(0,0,0,.55);display:flex;flex-direction:column;align-items:center;padding-top:14px;gap:6px;font:600 15px system-ui}
.px-dev .clock small{font:600 10px system-ui;opacity:.8}
.px-dev .dock{position:absolute;right:13px;width:62px;border-radius:31px;background:rgba(255,255,255,.18);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);display:flex;flex-direction:column;align-items:center;gap:12px;padding:12px 0}
.px-dev .fold{position:absolute;top:0;bottom:0;width:2px;background:rgba(255,255,255,.08)}
.px-page{position:absolute;display:grid}
.px-app{display:flex;flex-direction:column;align-items:center;gap:5px;font:500 11px system-ui;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.5);min-width:0}
.px-app span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.px-ic{border-radius:22%;display:flex;align-items:center;justify-content:center;font:700 22px system-ui;box-shadow:0 2px 6px rgba(0,0,0,.25);overflow:hidden}
.px-folder{display:grid;grid-template-columns:repeat(3,1fr);align-content:start;gap:3px;padding:7px;background:rgba(255,255,255,.25);backdrop-filter:blur(10px)}
.px-folder i{border-radius:4px;display:block;aspect-ratio:1}
.px-sysw{border-radius:22px;background:rgba(28,28,30,.9);padding:14px;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;font:13px system-ui;color:#fff}
.px-sysw b{font:600 13px system-ui;opacity:.8}
.px-sysw .sc{display:grid;grid-template-columns:1fr 1fr;gap:6px;flex:1}
.px-sysw .sc div{border-radius:12px;background:#5e5ce6;display:flex;align-items:flex-end;padding:8px;font:600 12px system-ui}
.px-wslot{cursor:pointer;position:relative}
.px-wslot .tag{position:absolute;left:8px;bottom:-18px;font:600 10px system-ui;color:#fff;opacity:.85;white-space:nowrap;text-shadow:0 1px 2px #000}
.px-lockscreen .date{position:absolute;left:0;right:85px;top:70px;text-align:center;font:600 20px system-ui;opacity:.9}
.px-lockscreen .time{position:absolute;left:0;right:85px;top:96px;text-align:center;font:700 92px/1 ui-rounded,system-ui;letter-spacing:-2px}
.px-lockscreen .row{position:absolute;left:24px;right:109px;top:214px;display:flex;gap:10px;justify-content:center;align-items:center}
.px-lockscreen .ctl{position:absolute;right:18px;display:flex;flex-direction:column;gap:14px;align-items:center}
.px-lockscreen .ctl div{width:50px;height:50px;border-radius:50%;background:rgba(0,0,0,.35);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;font:600 9px system-ui;text-align:center;line-height:1.1;padding:4px;box-sizing:border-box}
.px-sys-lock{background:rgba(255,255,255,.18);border-radius:12px;display:flex;flex-direction:column;align-items:center;justify-content:center;font:600 12px system-ui;color:#fff;text-align:center;gap:2px;padding:4px;box-sizing:border-box}
.px-views{display:flex;flex-direction:column;gap:26px}
.px-vt{font:600 13px system-ui;color:var(--ink-2,#aab);margin:0 0 8px}
.px-pop{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#1c1c1e;color:#fff;border:1px solid rgba(255,255,255,.15);border-radius:14px;padding:10px 14px;font:13px system-ui;box-shadow:0 10px 30px rgba(0,0,0,.5);z-index:9999;max-width:min(90vw,420px)}
.px-pop code{font:600 13px ui-monospace,Menlo,monospace;background:rgba(255,255,255,.1);padding:2px 6px;border-radius:6px}
.px-today{display:grid;grid-template-columns:repeat(2,auto);gap:16px 12px;justify-content:start}
.px-today .wide{grid-column:1/-1}
/* threads-53: Widgets sections + Home Screens cards */
.px{--ease:cubic-bezier(.2,.9,.2,1);min-width:0;max-width:100%}
.px-pane{min-width:0}
.px-switch{position:relative;display:flex;background:var(--phc);border:1px solid var(--line,rgba(255,255,255,.1));border-radius:22px;padding:4px;margin:2px 0 14px;max-width:420px}
.px-switch button{position:relative;flex:1;height:38px;border:0;background:none;color:inherit;font:600 14px system-ui;cursor:pointer;z-index:1}
.px-pill{position:absolute;top:4px;bottom:4px;width:calc((100% - 8px) / 2);border-radius:18px;background:var(--ink,#fff);transition:left .4s cubic-bezier(.3,1.3,.5,1)}
.px-switch button[aria-selected="true"]{color:var(--night,#111)}
.px-pane.px-in-r{animation:px-inr .45s var(--ease)}.px-pane.px-in-l{animation:px-inl .45s var(--ease)}
@keyframes px-inr{from{opacity:0;transform:translateX(48px)}to{opacity:1;transform:none}}
@keyframes px-inl{from{opacity:0;transform:translateX(-48px)}to{opacity:1;transform:none}}
@keyframes px-pop{from{opacity:0;transform:translateY(12px) scale(.96)}to{opacity:1;transform:none}}
.px-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;max-width:760px}
.px-tile{position:relative;height:230px;border-radius:24px;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);background:color-mix(in srgb,var(--c) 13%,transparent);color:inherit;font:inherit;text-align:left;padding:14px;display:flex;flex-direction:column;gap:2px;overflow:hidden;cursor:pointer;animation:px-pop .45s cubic-bezier(.2,1.3,.4,1) both;transition:transform .18s}
.px-tile:active,.px-fcard:active{transform:scale(.96)}
.px-ico{width:36px;height:36px;border-radius:18px;background:var(--c);display:flex;align-items:center;justify-content:center;margin-bottom:8px}
.px-tn{font:700 18px system-ui}.px-tc{font:600 13px system-ui;color:var(--c)}
.px-peek{position:absolute;left:14px;bottom:12px;width:130px;height:96px}
.px-peek>*{position:absolute;border-radius:16px;box-shadow:0 10px 20px rgba(0,0,0,.5)}
.px-peek>:first-child{left:34px;top:0;transform:rotate(8deg);opacity:.7}.px-peek>:last-child{left:0;top:8px;transform:rotate(-4deg)}
.px-thumb{border-radius:12px}
.px-dhead{display:flex;align-items:center;gap:10px;margin:0 0 12px}
.px-back{width:44px;height:44px;flex:none;border-radius:22px;border:0;background:var(--phc);color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer}
.px-dt{flex:1;min-width:0;display:flex;flex-direction:column}.px-dt b{font:700 22px system-ui;color:var(--c)}.px-dt small{font:12px system-ui;color:var(--ink-2,#aab)}
.px-dt em,.px-fn em{font:600 10.5px system-ui;font-style:normal;color:#ff9f0a;background:rgba(255,159,10,.16);border-radius:6px;padding:1px 6px;margin-left:6px}
.px-dt small em{margin:0 4px 0 0}
.px-dots{display:flex;gap:5px}.px-dots i{width:6px;height:6px;border-radius:3px;background:rgba(255,255,255,.25);transition:width .35s}
.px-seg{position:relative;display:flex;background:var(--phc);border-radius:20px;padding:3px;margin:0 0 6px;max-width:560px}
.px-seg button{position:relative;flex:1;height:36px;border:0;background:none;color:inherit;font:600 13px system-ui;cursor:pointer;z-index:1;transition:color .3s}
.px-seg .px-pill{top:3px;bottom:3px;width:calc((100% - 6px) / var(--n));background:var(--c,#fff)}
.px-seg button[aria-pressed="true"]{color:#0b0b10}
.px-rows{max-width:560px}
.px-wrow{border-bottom:1px solid var(--line,rgba(255,255,255,.08));animation:px-pop .4s cubic-bezier(.2,1.3,.4,1) both}
.px-rbtn{width:100%;border:0;background:none;color:inherit;font:inherit;text-align:left;display:flex;align-items:center;gap:12px;padding:10px 0;cursor:pointer}
.px-rbtn>svg{transition:transform .35s}.px-wrow.open .px-rbtn>svg{transform:rotate(90deg)}
.px-th,.px-sth{width:52px;height:52px;flex:none;border-radius:12px;background:var(--phc);overflow:hidden}
.px-rt{flex:1;min-width:0;display:flex;flex-direction:column}.px-rt b{font:600 15px system-ui}.px-rt small{font:12px system-ui;color:var(--ink-2,#aab)}
.px-rt code{font:600 12px ui-monospace,Menlo,monospace;color:var(--c)}
.px-exp{max-height:0;overflow:hidden;transition:max-height .5s var(--ease)}
.px-ein{display:flex;flex-direction:column;gap:10px;padding:4px 0 16px}
.px-ein .px-seg{margin:0}.px-ew{margin-top:4px}
.px-wrow{scroll-margin-top:12px}
.px-ew{align-self:center;display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:center;max-width:100%}
.px-on{margin:0;font:12.5px system-ui;color:var(--ink-2,#aab)}
.px-cbtn{height:48px;border-radius:24px;border:0;background:var(--c);color:#0b0b10;font:700 15px system-ui;cursor:pointer}
.px-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px 12px;max-width:820px}
.px-fcard{border:0;padding:0;background:none;color:inherit;font:inherit;text-align:left;display:flex;flex-direction:column;gap:6px;cursor:pointer;animation:px-pop .45s cubic-bezier(.2,1.3,.4,1) both;transition:transform .18s;min-width:0}
.px-shot{display:block;width:100%;aspect-ratio:466/678;border-radius:20px;overflow:hidden;box-shadow:0 0 0 1px color-mix(in srgb,var(--c) 45%,transparent),0 10px 24px rgba(0,0,0,.45);background:var(--phc)}
.px-shot .px-scale{border-radius:20px}
.px-fn{display:flex;align-items:center;gap:7px;font:600 15px system-ui}.px-fn i{width:8px;height:8px;border-radius:4px;background:var(--c);flex:none}
.px-ft{font:12px system-ui;color:var(--ink-2,#aab);line-height:1.35}
.px-segs{display:flex;gap:6px;margin:0 0 10px;max-width:560px}
.px-segs button{flex:1;border:0;background:none;color:var(--ink-3,#889);padding:0;font:600 12px system-ui;text-align:left;display:flex;flex-direction:column;gap:6px;min-height:44px;cursor:pointer}
.px-segs span{display:block;height:4px;border-radius:2px;background:rgba(255,255,255,.14);overflow:hidden}
.px-segs i{display:block;height:4px;background:var(--c);transition:width .45s}
.px-segs em{font-style:normal}
.px-trackbox{overflow:hidden;max-width:560px;contain:inline-size}
.px-track{display:flex;align-items:flex-start;transition:transform .5s var(--ease)}
.px-slide{flex:none;display:flex;justify-content:center}
.px-spot{border-radius:24px;outline:2px solid var(--c);outline-offset:3px;animation:px-glow 1.8s ease-in-out infinite}
.px-spot.sel{outline-width:4px}
@keyframes px-glow{0%,100%{box-shadow:0 0 0 0 color-mix(in srgb,var(--c) 70%,transparent)}50%{box-shadow:0 0 0 12px transparent}}
.px-num{position:absolute;left:-10px;top:-10px;width:26px;height:26px;border-radius:13px;background:var(--c);color:#0b0b10;font:700 14px/26px system-ui;text-align:center;z-index:2}
.px-hint{margin:10px 0 0;font:13px system-ui;color:var(--ink-2,#aab)}
.px-sheet{position:fixed;left:max(10px,env(safe-area-inset-left));right:max(10px,calc(env(safe-area-inset-right) + 10px));bottom:calc(env(safe-area-inset-bottom) + 12px);max-width:520px;margin:0 auto;background:#1c1c26;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:24px;padding:14px;box-shadow:0 -10px 40px rgba(0,0,0,.6);display:flex;flex-direction:column;gap:12px;z-index:9998;transform:translateY(140%);transition:transform .45s cubic-bezier(.2,1.1,.3,1)}
.px-sheet.up{transform:none}
html[data-duo] .px-sheet{right:calc(max(var(--sar,0px),var(--duo-rail,68px) + 14px) + 10px)}
.px-sh{display:flex;align-items:center;gap:12px}
.px-x{width:44px;height:44px;border-radius:22px;border:0;background:#2a2a35;color:#fff;font-size:16px;cursor:pointer}
@media (prefers-reduced-motion:reduce){.px *{animation:none!important;transition:none!important}}
`;

function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
function pop(html) {
  document.querySelectorAll('.px-pop').forEach((x) => x.remove());
  const p = el(`<div class="px-pop">${html}</div>`); document.body.appendChild(p);
  setTimeout(() => p.remove(), 4200);
}
async function copyParam(text) {
  try { await navigator.clipboard.writeText(text); pop(`Copied <code>${esc(text)}</code>. Long-press the widget → Edit Widget → Parameter.`); }
  catch (e) { pop(`Parameter: <code>${esc(text)}</code>`); }
}

// One rendered widget (or an error card) at a box size
async function widgetEl(script, mode, family, where, box) {
  const wrap = document.createElement('div');
  wrap.style.cssText = `width:${box[0]}px;height:${box[1]}px;flex:none`;
  const s = SRC[script];
  try {
    if (!s || !s.text) throw new Error('Couldn\'t load ' + SCRIPTS[script].phone + '.js');
    const w = await runScript(s.text, { family, param: paramFor(mode, where), screen: WHERE[where].screen, dark: st.dark, offset: OFFSET(), scriptName: SCRIPTS[script].phone });
    const node = drawWidget(w, box, family, st.dark);
    wrap.appendChild(node);
  } catch (e) {
    wrap.innerHTML = `<div class="px-err">${esc(SCRIPTS[script].phone)} · ${esc(mode)}<br>${esc(e.message || e)}</div>`;
  }
  return wrap;
}
const afterPaint = (node) => requestAnimationFrame(() => fitText(node));

/* ---------- Drawing a home screen (threads-51) ---------- */
// Duo geometry (points). Closed: one page left of the 85pt strip. Open (sideways): two pages with the fold between.
const GEO = {
  closed: { W: 466, H: 678, col: 67.5, cg: 21, row: 57.5, rg: 41, icon: 58, pages: [{ x: 24, y: 64 }] },
  open: { W: 951, H: 669, col: 63, cg: 20, row: 54, rg: 38, icon: 54, pages: [{ x: 81, y: 70 }, { x: 514, y: 70 }] }
};
const SPAN = { small: [2, 2], medium: [4, 2], large: [4, 4], extraLarge: [4, 6] };
function place(items) { // iOS-style fill: row by row, each item takes the first spot it fits
  const occ = Array.from({ length: 6 }, () => Array(4).fill(false)), out = [];
  items.forEach((it) => {
    const [w, h] = it.size ? SPAN[it.size] : [1, 1];
    for (let r = 0; r <= 6 - h; r++) for (let c = 0; c <= 4 - w; c++) {
      let ok = true; for (let y = r; y < r + h && ok; y++) for (let x = c; x < c + w; x++) if (occ[y][x]) { ok = false; break; }
      if (ok) { for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) occ[y][x] = true; out.push([it, r, c, w, h]); return; }
    }
  });
  return out;
}
function iconHtml(name, size) {
  const a = APPS[name] || ['hsl(' + ([...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 360) + ',45%,42%)', name[0]];
  const fs = a[1].length > 2 ? size * 0.28 : a[1].length > 1 ? size * 0.34 : size * 0.44;
  return `<div class="px-ic" style="width:${size}px;height:${size}px;background:${a[0]};color:${a[2] || (a[0] === '#ffffff' || a[0] === '#ffd60a' ? '#111' : '#fff')};font-size:${fs}px">${esc(a[1])}</div>`;
}
async function pageEl(items, g, pg, pose) {
  const page = el(`<div class="px-page" style="left:${pg.x}px;top:${pg.y}px;grid-template-columns:repeat(4,${g.col}px);grid-template-rows:repeat(6,${g.row}px);column-gap:${g.cg}px;row-gap:${g.rg}px"></div>`);
  for (const [it, r, c, w, h] of place(items)) {
    const cell = document.createElement('div');
    cell.style.cssText = `grid-row:${r + 1}/span ${h};grid-column:${c + 1}/span ${w};display:flex;justify-content:center;align-items:flex-start;min-width:0`;
    if (it.app) cell.innerHTML = `<div class="px-app" style="width:${g.col + g.cg - 4}px">${iconHtml(it.app, g.icon)}<span>${esc(it.app)}</span></div>`;
    else if (it.folder) cell.innerHTML = `<div class="px-app" style="width:${g.col + g.cg - 4}px"><div class="px-ic px-folder" style="width:${g.icon}px;height:${g.icon}px">${it.apps.map((n) => `<i style="background:${(APPS[n] || ['#888'])[0]}"></i>`).join('')}</div><span>${esc(it.folder)}</span></div>`;
    else {
      const bw = g.col * w + g.cg * (w - 1), bh = g.row * h + g.rg * (h - 1);
      if (it.w) {
        const slot = el(`<div class="px-wslot" data-ph="slot" data-s="${it.w.script}" data-m="${it.w.mode}" data-tv="0" data-size="${it.size}"></div>`);
        slot.appendChild(await widgetEl(it.w.script, it.w.mode, it.size, pose, [bw, bh]));
        cell.appendChild(slot);
      } else cell.innerHTML = sysWidget(it, bw, bh);
    }
    page.appendChild(cell);
  }
  return page;
}
function sysWidget(it, bw, bh) {
  if (it.sys === 'Shortcuts') return `<div class="px-sysw" style="width:${bw}px;height:${bh}px;background:rgba(40,40,60,.85)"><b>◆ ${esc(it.label)}</b><div class="sc">${it.list.map((x) => `<div>${esc(x)}</div>`).join('')}</div></div>`;
  return `<div class="px-sysw" style="width:${bw}px;height:${bh}px;align-items:center;justify-content:center;text-align:center"><b>${esc(it.sys)}</b><span style="opacity:.6;font-size:12px">${esc(it.label || '')}</span></div>`;
}
function dockEl(g, pose) {
  const top = pose === 'closed' ? 250 : 250;
  return el(`<div class="dock" style="top:${top}px">${DOCK.map((n) => iconHtml(n, 44)).join('')}</div>`);
}
function frame(g, wall) {
  const now = new RealDate(RealDate.now() + OFFSET());
  const tm = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/, '');
  return el(`<div class="px-dev" style="width:${g.W}px;height:${g.H}px;background:linear-gradient(165deg,${wall[0]},${wall[1]})"><div class="clock">${tm}<small>●●●</small><small>5G</small></div></div>`);
}
function scaled(node, w, h, maxW) {
  const s = Math.min(1, maxW / w);
  const box = el(`<div class="px-scale" style="width:${w * s}px;height:${h * s}px"><div class="px-inner" style="width:${w}px;height:${h}px;transform:scale(${s})"></div></div>`);
  box.firstChild.appendChild(node);
  return box;
}
async function lockEl(f) {
  const g = GEO.closed, dev = frame(g, f.lockWall || f.wall);
  dev.classList.add('px-lockscreen');
  const now = new RealDate(RealDate.now() + OFFSET());
  dev.appendChild(el(`<div class="date">${now.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</div>`));
  dev.appendChild(el(`<div class="time">${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/, '')}</div>`));
  const row = el('<div class="row"></div>');
  for (const it of f.lock.items) {
    if (it.w) { const slot = el(`<div class="px-wslot" data-ph="slot" data-s="${it.w.script}" data-m="${it.w.mode}" data-tv="0" data-size="${it.size}"></div>`); slot.appendChild(await widgetEl(it.w.script, it.w.mode, it.size, 'lock', WHERE.lock.box[it.size])); row.appendChild(slot); }
    else { const [w, h] = it.shape === 'rect' ? WHERE.lock.box.accessoryRectangular : WHERE.lock.box.accessoryCircular; row.appendChild(el(`<div class="px-sys-lock" style="width:${w}px;height:${h}px;border-radius:${it.shape === 'circle' ? '50%' : '12px'}"><span>${esc(it.glyph)}</span>${it.text ? `<span style="font-size:10px;opacity:.8">${esc(it.text)}</span>` : ''}</div>`)); }
  }
  dev.appendChild(row);
  dev.appendChild(el(`<div class="ctl" style="top:${g.H - 70 - f.lock.controls.length * 64}px">${f.lock.controls.map((c) => `<div>${esc(c)}</div>`).join('')}</div>`));
  return dev;
}
/* ---------- threads-53: two pages. Widgets = 4 sections you tap into; Home Screens = Focus cards you tap into ---------- */
const SEC_ICON = { money: 'M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6', personal: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21a8 8 0 0 1 16 0', builds: 'M12 2l9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5', inc: 'M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2', other: 'M5 12h14M12 5v14' };
// Grouped by what the widget is about, not which script draws it (Joe, Dec 13). Said at Work lives on the Home Depot screen, so Personal.
const SECTIONS = [
  { id: 'money', name: 'Money', color: '#30d158', items: [['brain', 'week'], ['brain', 'balances'], ['brain', 'paycheck'], ['phone', 'spend'], ['phone', 'due']] },
  { id: 'personal', name: 'Personal', color: '#0a84ff', items: [['phone', 'remember'], ['phone', 'next'], ['phone', 'hd'], ['phone', 'said'], ['phone', 'liftoff'], ['phone', 'irina'], ['phone', 'jeremiah'], ['phone', 'people']] },
  { id: 'builds', name: 'Builds', color: '#9d7bff', items: [['brain', 'current'], ['brain', 'next'], ['brain', 'active'], ['brain', 'health'], ['brain', 'live'], ['brain', 'shipped']] },
  { id: 'inc', name: 'INC Systems', color: '#ff9f0a', items: [['phone', 'inc'], ['phone', 'onsite']] }
];
function allSections() { // a mode added to a script later still shows up, under Other
  const seen = new Set(); SECTIONS.forEach((x) => x.items.forEach(([s, m]) => seen.add(s + '/' + m)));
  const extra = MODES.filter(([s, m]) => !seen.has(s + '/' + m)).map(([s, m]) => [s, m]);
  return extra.length ? [...SECTIONS, { id: 'other', name: 'Other', color: '#8e8e93', items: extra }] : SECTIONS;
}
const modeName = (s, m) => (MODES.find((x) => x[0] === s && x[1] === m) || [])[2] || m;
const hasW = (list, s, m) => (list || []).some((i) => i.w && i.w.script === s && i.w.mode === m);
function placesOf(s, m) {
  const out = [];
  FOCUS.forEach((f) => { const v = []; if (hasW(f.front, s, m)) v.push('Outside'); if (hasW(f.inside, s, m)) v.push('Inside'); if (hasW(f.lock.items, s, m)) v.push('Lock'); if (v.length) out.push(f.name + ' (' + v.join(', ') + ')'); });
  if (hasW(TODAY_VIEW.items, s, m)) out.push('Today View');
  return out;
}
const svgPath = (d, size, stroke, w) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="${w || 2.2}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const BACK = (label) => `<button class="px-back" data-ph="back" aria-label="${esc(label)}">${svgPath('M15 5l-7 7 7 7', 20, 'currentColor', 2.4)}</button>`;
let lastPage = null;
function switchHtml() {
  const i = st.page === 'screens' ? 1 : 0, from = lastPage === null ? i : (lastPage === 'screens' ? 1 : 0);
  lastPage = st.page;
  return `<div class="px-switch" role="tablist"><span class="px-pill" style="left:calc(4px + ${from} * (100% - 8px) / 2)" data-to="${i}"></span><button role="tab" aria-selected="${!i}" data-ph="page" data-v="widgets">Widgets</button><button role="tab" aria-selected="${!!i}" data-ph="page" data-v="screens">Home Screens</button></div>`;
}
const thumb = async (s, m, px) => { const w = await widgetEl(s, m, 'small', 'closed', WHERE.closed.box.small); const b = scaled(w, 156, 156, px); b.classList.add('px-thumb'); afterPaint(w); return b; };

/* ----- Widgets page ----- */
async function widgetsHome(body, token) {
  const S = allSections(), total = S.reduce((a, x) => a + x.items.length, 0);
  body.innerHTML = `<p class="px-sub">${total} widgets in ${S.length} sections · tap one</p><div class="px-tiles"></div>`;
  const grid = body.querySelector('.px-tiles');
  S.forEach((x, i) => grid.appendChild(el(`<button class="px-tile" data-ph="sec" data-v="${i}" style="--c:${x.color};animation-delay:${i * 70}ms">
    <span class="px-ico">${svgPath(SEC_ICON[x.id] || SEC_ICON.other, 19, '#0b0b10')}</span>
    <span class="px-tn">${esc(x.name)}</span><span class="px-tc">${x.items.length} widgets</span><span class="px-peek"></span></button>`)));
  for (let i = 0; i < S.length; i++) {
    const peek = grid.children[i].querySelector('.px-peek'), it = S[i].items;
    for (const [s, m] of [it[1] || it[0], it[0]]) { if (token !== renderToken) return; peek.appendChild(await thumb(s, m, 84)); }
  }
}
const SIZES = [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'], ['extraLarge', 'XL']]; // threads-54: XL back, picked on each widget
const sizesFor = (w) => SIZES.filter(([k]) => WHERE[w] && WHERE[w].box[k]);
const WHERES = [['closed', 'Outside'], ['open', 'Inside'], ['today', 'Today View'], ['lock', 'Lock']];
const segHtml = (k, opts, cur) => { const i = Math.max(0, opts.findIndex((o) => o[0] === cur)); return `<div class="px-seg" style="--n:${opts.length}"><span class="px-pill" style="left:calc(3px + ${i} * (100% - 6px) / ${opts.length})"></span>${opts.map(([v, l]) => `<button data-ph="${k}" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`; };
function moveSeg(seg, v) {
  const bs = [...seg.querySelectorAll('button')], i = Math.max(0, bs.findIndex((b) => b.dataset.v === v));
  bs.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)));
  seg.querySelector('.px-pill').style.left = `calc(3px + ${i} * (100% - 6px) / ${bs.length})`;
}
async function sectionView(body, token) {
  const S = allSections(); st.sec = Math.min(S.length - 1, Math.max(0, +st.sec || 0));
  const x = S[st.sec];
  body.style.setProperty('--c', x.color);
  body.innerHTML = `<div class="px-dhead">${BACK('Back to sections')}<div class="px-dt"><b>${esc(x.name)}</b><small>${x.items.length} widgets · tap one · swipe for the next section</small></div>
      <div class="px-dots">${S.map((y, i) => `<i style="${i === st.sec ? `width:18px;background:${y.color}` : ''}"></i>`).join('')}</div></div>
    <div class="px-rows"></div>`;
  const rows = body.querySelector('.px-rows');
  x.items.forEach(([s, m], j) => rows.appendChild(el(`<div class="px-wrow" data-s="${s}" data-m="${m}" style="animation-delay:${j * 35}ms">
      <button class="px-rbtn" data-ph="row"><span class="px-th"></span><span class="px-rt"><b>${esc(modeName(s, m))}</b><small>${esc(SCRIPTS[s].phone)}.js · <code>${esc(m)}</code></small></span>${svgPath('M9 5l7 7-7 7', 18, '#8a8a96', 2.4)}</button></div>`)));
  swipeOn(body, (d) => { st.sec = (st.sec + d + S.length) % S.length; st.wopen = null; save(); render(d > 0 ? 'r' : 'l'); });
  if (st.wopen) { const r = [...rows.children].find((n) => n.dataset.s + '/' + n.dataset.m === st.wopen); if (r) expandRow(r, false); }
  for (const r of rows.children) { if (token !== renderToken) return; r.querySelector('.px-th').appendChild(await thumb(r.dataset.s, r.dataset.m, 52)); }
}
async function fillExp(exp, s, m) {
  const w = st.wwhere === 'lock' && !SCRIPTS[s].lock ? 'closed' : st.wwhere;
  const box = exp.querySelector('.px-ew'); box.innerHTML = '';
  if (w === 'lock') { box.classList.add('px-lockbg'); for (const fam of ['accessoryRectangular', 'accessoryCircular', 'accessoryInline']) box.appendChild(await widgetEl(s, m, fam, 'lock', WHERE.lock.box[fam])); }
  else {
    box.classList.remove('px-lockbg');
    const opts = sizesFor(w); if (!opts.some(([k]) => k === st.wsize)) st.wsize = opts.some(([k]) => k === 'large') && st.wsize === 'extraLarge' ? 'large' : 'medium';
    const size = st.wsize, b = WHERE[w].box[size], maxW = Math.max(200, exp.clientWidth || 300);
    const node = await widgetEl(s, m, size, w, b); box.appendChild(b[0] > maxW ? scaled(node, b[0], b[1], maxW) : node);
  }
  afterPaint(box);
  const sz = exp.querySelector('.px-szwrap');
  const key = w === 'lock' ? 'lock' : sizesFor(w).map(([k]) => k).join();
  if (sz.dataset.k !== key) { sz.dataset.k = key; sz.innerHTML = w === 'lock' ? '<p class="px-on">Lock: rectangle, circle and inline</p>' : segHtml('wsize', sizesFor(w), st.wsize); }
  else if (w !== 'lock') moveSeg(sz.querySelector('.px-seg'), st.wsize);
  const p = paramFor(m, w);
  exp.querySelector('[data-ph="copy"]').dataset.v = p;
  exp.querySelector('.px-cp').textContent = 'Copy Parameter: ' + p;
}
function expandRow(r, animate) {
  const s = r.dataset.s, m = r.dataset.m, open = r.classList.contains('open');
  r.parentNode.querySelectorAll('.px-wrow.open').forEach((o) => { o.classList.remove('open'); const e = o.querySelector('.px-exp'); if (e) { e.style.maxHeight = '0px'; setTimeout(() => e.remove(), 400); } });
  if (open && animate !== false) { st.wopen = null; save(); return; }
  st.wopen = s + '/' + m; save();
  r.classList.add('open');
  const places = placesOf(s, m), wheres = WHERES.filter(([v]) => v !== 'lock' || SCRIPTS[s].lock);
  if (!wheres.some(([v]) => v === st.wwhere)) st.wwhere = 'closed';
  // threads-55: every control sits above the preview, so a bigger size grows downward and nothing you tap moves
  const exp = el(`<div class="px-exp"><div class="px-ein">
    <button class="px-cbtn" data-ph="copy" data-v=""><span class="px-cp"></span></button>
    <div class="px-szwrap"></div>
    ${segHtml('wwhere', wheres, st.wwhere)}
    <div class="px-ew"></div>
    <p class="px-on">${places.length ? 'On your screens: ' + places.map(esc).join(' · ') : 'Not on a home screen yet'}</p></div></div>`);
  r.appendChild(exp);
  fillExp(exp, s, m).then(() => {
    exp.style.maxHeight = (exp.firstChild.scrollHeight + 20) + 'px';
    if (animate !== false) setTimeout(() => { const t = r.getBoundingClientRect().top; if (t < 0 || t > innerHeight * 0.45) r.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 120); // bring the opened widget up so its controls are on screen
  });
  if (animate === false) exp.style.transition = 'none';
}

/* ----- Home Screens page ----- */
const FOCUS_CARDS = () => [...FOCUS, { id: 'today', name: 'Today View', color: '#8e8e93', turnOn: 'Swipe right from the first page; same on every Focus.', checked: TODAY_VIEW.checked, today: true }];
const turnShort = (t) => String(t || '').replace(/\.$/, '');
async function closedScreen(f) { const gc = GEO.closed, d = frame(gc, f.wall); d.appendChild(await pageEl(f.front, gc, gc.pages[0], 'closed')); d.appendChild(dockEl(gc, 'closed')); return d; }
async function openScreen(f) { const go = GEO.open, d = frame(go, f.wall); d.appendChild(el(`<div class="fold" style="left:${go.W / 2 - 1}px"></div>`)); d.appendChild(await pageEl(f.inside, go, go.pages[0], 'open')); d.appendChild(await pageEl(f.front, go, go.pages[1], 'open')); d.appendChild(dockEl(go, 'open')); return d; }
async function todayScreen() {
  const gc = GEO.closed, d = frame(gc, ['#3b4350', '#0b0e14']);
  const pg = await pageEl(TODAY_VIEW.items, gc, gc.pages[0], 'today');
  pg.querySelectorAll('.px-wslot').forEach((s) => { s.dataset.tv = '1'; });
  d.appendChild(pg); return d;
}
async function screensHome(body, token) {
  const F = FOCUS_CARDS();
  body.innerHTML = `<p class="px-sub">${F.length - 1} Focus screens and your Today View · tap one</p><div class="px-cards"></div>`;
  const grid = body.querySelector('.px-cards');
  F.forEach((f, i) => grid.appendChild(el(`<button class="px-fcard" data-ph="focus" data-v="${f.id}" style="--c:${f.color};animation-delay:${i * 60}ms"><span class="px-shot"></span>
    <span class="px-fn"><i></i>${esc(f.name)}${f.planned ? '<em>Planned</em>' : ''}</span><span class="px-ft">${esc(turnShort(f.turnOn))}</span></button>`)));
  for (let i = 0; i < F.length; i++) {
    if (token !== renderToken) return;
    const shot = grid.children[i].querySelector('.px-shot'), w = shot.clientWidth || 150;
    const dev = F[i].today ? await todayScreen() : await closedScreen(F[i]);
    dev.querySelectorAll('[data-ph]').forEach((n) => n.removeAttribute('data-ph')); // the card opens; widgets get tapped inside
    shot.appendChild(scaled(dev, GEO.closed.W, GEO.closed.H, w)); afterPaint(dev);
  }
}
let sheetEl = null;
const closeSheet = () => { if (sheetEl) { const s = sheetEl; sheetEl = null; s.classList.remove('up'); setTimeout(() => s.remove(), 400); } root && root.querySelectorAll('.px-spot.sel').forEach((n) => n.classList.remove('sel')); };
function openSheet(slot) {
  closeSheet();
  slot.classList.add('sel');
  const s = slot.dataset.s, m = slot.dataset.m, view = slot.closest('.px-slide')?.dataset.label || '', p = slot.dataset.tv === '1' ? paramFor(m, 'today') : m;
  const c = getComputedStyle(slot).getPropertyValue('--c') || '#fff';
  sheetEl = el(`<div class="px-sheet" style="--c:${c}"><div class="px-sh"><span class="px-sth"></span><span class="px-rt"><b>${esc(modeName(s, m))}</b><small>${esc(FAM_NAME[slot.dataset.size] || '')} · ${esc(view)} · ${esc(SCRIPTS[s].phone)}.js</small></span><button class="px-x" aria-label="Close">✕</button></div>
    <button class="px-cbtn">Copy Parameter: ${esc(p)}</button></div>`);
  sheetEl.querySelector('.px-x').onclick = closeSheet;
  sheetEl.querySelector('.px-cbtn').onclick = () => copyParam(p);
  document.body.appendChild(sheetEl); // body: the page wrapper animates with a transform, which would pin a fixed sheet to it. Threads removes it when you leave Phone
  const tb = document.querySelector('#tabbar'), tr = tb && !document.documentElement.hasAttribute('data-duo') ? tb.getBoundingClientRect() : null;
  if (tr && tr.height > 0 && tr.top < innerHeight) sheetEl.style.bottom = (innerHeight - tr.top + 10) + 'px'; // sit above the phone tab bar
  thumb(s, m, 52).then((t) => sheetEl && sheetEl.querySelector('.px-sth').appendChild(t));
  requestAnimationFrame(() => requestAnimationFrame(() => sheetEl && sheetEl.classList.add('up')));
}
async function focusView(body, token) {
  const f = FOCUS_CARDS().find((x) => x.id === st.fx);
  if (!f) { st.fx = null; return screensHome(body, token); }
  const views = f.today ? [['Today View', todayScreen]] : [['Outside', () => closedScreen(f)], ['Inside', () => openScreen(f)], ['Lock Screen', () => lockEl(f)]];
  st.view = Math.min(views.length - 1, Math.max(0, +st.view || 0));
  body.style.setProperty('--c', f.color);
  body.innerHTML = `<div class="px-dhead">${BACK('Back to all screens')}<div class="px-dt"><b>${esc(f.name)}</b><small>${f.planned ? '<em>Planned</em> ' : ''}${esc(turnShort(f.turnOn))}</small></div></div>
    <div class="px-segs">${views.map(([l], i) => `<button data-ph="view" data-v="${i}"><span><i style="width:${i <= st.view ? 100 : 0}%"></i></span><em>${l}</em></button>`).join('')}</div>
    <div class="px-trackbox"><div class="px-track"></div></div>
    <p class="px-hint"></p>`;
  const W = body.querySelector('.px-trackbox').clientWidth || 340, track = body.querySelector('.px-track');
  track.style.transform = `translateX(${-W * st.view}px)`;
  swipeOn(body.querySelector('.px-trackbox'), (d) => setView(body, st.view + d));
  for (let i = 0; i < views.length; i++) {
    if (token !== renderToken) return;
    const [label, build] = views[i], slide = el(`<div class="px-slide" data-label="${label}" style="width:${W}px"></div>`);
    track.appendChild(slide);
    const dev = await build(), g = label === 'Inside' ? GEO.open : GEO.closed;
    const box = scaled(dev, g.W, g.H, label === 'Inside' ? W : Math.min(W, 360)); slide.appendChild(box); afterPaint(dev);
    const spots = [...dev.querySelectorAll('.px-wslot')];
    spots.forEach((n, k) => { n.classList.add('px-spot'); n.style.setProperty('--c', f.color); n.appendChild(el(`<b class="px-num">${k + 1}</b>`)); });
    slide.dataset.n = spots.length;
    const seg = body.querySelectorAll('.px-segs em')[i]; if (seg && spots.length) seg.textContent = label + ' · ' + spots.length;
    hint(body);
  }
}
function hint(body) {
  const sl = body.querySelectorAll('.px-slide'), cur = sl[st.view], n = cur ? +cur.dataset.n : 0, next = sl[st.view + 1] || sl[st.view - 1];
  const h = body.querySelector('.px-hint'); if (!h) return;
  h.textContent = (n ? 'Tap a glowing widget for its Parameter' : 'No Scriptable widgets on this one') + (next ? ' · swipe for ' + next.dataset.label : '');
}
function setView(body, v) {
  const n = body.querySelectorAll('.px-segs button').length; v = Math.max(0, Math.min(n - 1, v));
  if (v === st.view) return; st.view = v; save(); closeSheet();
  const sl = body.querySelector('.px-slide'), W = sl ? sl.offsetWidth : body.querySelector('.px-trackbox').clientWidth;
  body.querySelector('.px-track').style.transform = `translateX(${-W * v}px)`;
  body.querySelectorAll('.px-segs i').forEach((i, j) => { i.style.width = j <= v ? '100%' : '0%'; });
  hint(body);
}
function swipeOn(node, go) {
  let x0 = null, y0 = 0;
  node.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  node.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1); }, { passive: true });
}

async function render(dir) {
  if (!root) return;
  const token = ++renderToken;
  closeSheet();
  root.innerHTML = switchHtml() + `<div class="px-pane${dir ? ' px-in-' + dir : ''}" id="px-body"></div>`;
  requestAnimationFrame(() => { const p = root.querySelector('.px-switch .px-pill'); if (p) p.style.left = `calc(4px + ${p.dataset.to} * (100% - 8px) / 2)`; });
  const body = root.querySelector('#px-body');
  if (st.page === 'screens') await (st.fx ? focusView(body, token) : screensHome(body, token));
  else await (st.sec !== null && st.sec !== undefined ? sectionView(body, token) : widgetsHome(body, token));
}
function onClick(e) {
  const b = e.target.closest('[data-ph]');
  if (!b || !root || !root.contains(b)) return;
  const k = b.dataset.ph, v = b.dataset.v;
  if (k === 'copy') return copyParam(v);
  if (k === 'slot') return openSheet(b);
  if (k === 'row') return expandRow(b.closest('.px-wrow'));
  if (k === 'view') return setView(root.querySelector('#px-body'), +v);
  if (k === 'wsize' || k === 'wwhere') {
    st[k] = v; save(); moveSeg(b.closest('.px-seg'), v);
    const r = root.querySelector('.px-wrow.open'); if (r) { const exp = r.querySelector('.px-exp'); fillExp(exp, r.dataset.s, r.dataset.m).then(() => { exp.style.maxHeight = (exp.firstChild.scrollHeight + 20) + 'px'; }); }
    return;
  }
  if (k === 'page') { if (st.page === v) { st.sec = null; st.fx = null; } st.page = v; save(); return render(); }
  if (k === 'sec') { st.sec = +v; st.wopen = null; save(); return render('r'); }
  if (k === 'focus') { st.fx = v; st.view = 0; save(); return render('r'); }
  if (k === 'back') { if (st.page === 'screens') st.fx = null; else st.sec = null; save(); return render('l'); }
}
let resizeT = null;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (root && root.isConnected && st.page === 'screens' && st.fx) render(); }, 300); });

PH.attach = async function (container, o) {
  opts = o || {};
  if (!document.getElementById('ph-css')) { const s = document.createElement('style'); s.id = 'ph-css'; s.textContent = CSS; document.head.appendChild(s); }
  if (!root) { root = document.createElement('div'); root.className = 'px'; root.addEventListener('click', onClick); }
  container.innerHTML = ''; container.appendChild(root);
  if (root.dataset.ready === '1') { closeSheet(); return; }
  root.innerHTML = '<h2>Phone</h2><p class="px-sub">Loading your widget scripts…</p>';
  await loadScripts(opts);
  root.dataset.ready = '1';
  await render();
};
PH.rerender = render;
// Exposed for tests
PH._run = runScript; PH._draw = drawWidget; PH._src = SRC; PH._state = st;
})();
