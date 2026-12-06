// Sector registry (threads-41, Threads Hub step 1.1).
// One sector per Claude project: Builds, Liftoff, Personal, Money. The id is permanent; names are labels.
// Renaming a sector keeps the old name as an alias. Stored in threads_settings row "sectors" as {list:[…]};
// until Joe saves one, Threads uses these defaults. A project with no doc.sector counts as Builds.
// Same defaults live in index.html (SECTOR_DEFAULTS): change both together.
const str = (v, n) => String(v ?? '').trim().slice(0, n);

export const DEFAULT_SECTOR = 'sec-builds';
export const SECTOR_DEFAULTS = [
  { id: 'sec-builds', name: 'Builds', icon: '🛠️', claude_project: 'Builds', context_doc: 'claude/context-builds.md',
    instructions: 'This is my Builds project (sector: Builds). Before scoping or building, read claude/builds-playbook.md and pull context with the Threads connector (threads_get_context for the project). Follow the playbook for scope chats, build chats, shipping and naming. Write decisions and status back to Threads after every build. Log each session with threads_log_session. If there\'s an AI Update waiting on the project, read it first. End every scope with a routing tag (Build in Sonnet / Opus needed / Do this in Gemini).' },
  { id: 'sec-liftoff', name: 'Liftoff', icon: '🚀', claude_project: 'Liftoff', context_doc: 'claude/context-liftoff.md',
    instructions: 'This is my Liftoff project (sector: Liftoff; the name may change, Threads tracks it). Pull context with the Threads connector (threads_get_context, sector Liftoff) before working, and write decisions back to Threads when we\'re done. Log each session with threads_log_session. Use the Liftoff skills for outreach, mocks and scouting. If a task is small (a quick lookup, a reword), tell me it\'s a Gemini job instead.' },
  { id: 'sec-personal', name: 'Personal', icon: '🏠', aliases: ['Life'], claude_project: 'Personal', context_doc: 'claude/context-personal.md',
    instructions: 'This is my Personal project (sector: Personal). Pull context with the Threads connector (threads_get_context, sector Personal) when a question is about my life, people or plans. Write anything lasting back to Threads. Log each session with threads_log_session. If a question doesn\'t need my context (a general question, a quick lookup), say it\'s a Gemini job and answer briefly.' },
  { id: 'sec-money', name: 'Money', icon: '💵', claude_project: 'Money', context_doc: 'claude/context-money.md',
    instructions: 'This is my Money project (sector: Money). Pull context with the Threads connector (threads_get_context, sector Money) before budget or purchase questions. Be realistic, show tradeoffs, and don\'t assume I want to cut everything I enjoy. Ledger changes go to its Builds chats; budget decisions get written back to Threads. Log each session with threads_log_session.' },
];

const PROJ_URL = /^https:\/\/claude\.ai\/project\/[0-9a-f-]{36}$/i;
export const cleanAliases = (v, name) => {
  const out = [], seen = new Set([String(name || '').toLowerCase()]);
  for (const a of Array.isArray(v) ? v : []) {
    const t = str(a, 80), k = t.toLowerCase();
    if (t && !seen.has(k)) { seen.add(k); out.push(t); }
  }
  return out.slice(0, 12);
};
export function cleanSector(x) {
  const id = str(x?.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, '');
  const name = str(x?.name, 60);
  if (!id || !name) return null;
  const rules = (Array.isArray(x?.rules) ? x.rules : String(x?.rules || '').split('\n')).map((r) => str(r, 300)).filter(Boolean).slice(0, 30);
  const doc = str(x?.context_doc, 120);
  return { id, name, icon: str(x?.icon, 8), aliases: cleanAliases(x?.aliases, name), claude_project: str(x?.claude_project, 80),
    claude_project_url: PROJ_URL.test(str(x?.claude_project_url, 80)) ? str(x.claude_project_url, 80) : '',
    instructions: str(x?.instructions, 4000), rules, context_doc: /^[a-z0-9/_.-]+\.md$/i.test(doc) ? doc : '' };
}
// Saved list wins; any default sector missing from it is added back (ids are permanent, nothing gets lost).
export function sectorList(saved) {
  // A saved default sector missing a field (say an empty context doc) keeps the default's value for it.
  const def = (x) => { const d = SECTOR_DEFAULTS.find((y) => y.id === x?.id); if (!d) return x; const o = { ...d, ...x }; for (const k of ['icon', 'claude_project', 'context_doc', 'instructions']) if (!str(o[k], 9)) o[k] = d[k]; return o; };
  const list = (Array.isArray(saved?.list) ? saved.list : []).map(def).map(cleanSector).filter(Boolean);
  const ids = new Set(list.map((s) => s.id));
  for (const d of SECTOR_DEFAULTS) if (!ids.has(d.id)) list.push(cleanSector(d));
  return list.slice(0, 20);
}
export const cleanSectorsSetting = (v) => ({ list: sectorList(v) });
// Sector by id, name or old name (case-insensitive). null if unknown.
export function findSector(list, word) {
  const k = String(word || '').trim().toLowerCase();
  if (!k) return null;
  return list.find((s) => s.id === k || s.id === 'sec-' + k) || list.find((s) => s.name.toLowerCase() === k) || list.find((s) => s.aliases.some((a) => a.toLowerCase() === k)) || null;
}
export const sectorIdOf = (doc) => (doc && doc.sector) || DEFAULT_SECTOR;
