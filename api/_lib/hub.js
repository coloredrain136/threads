// Threads Hub connector tools (threads-42, step 1.3): registry, context, AI updates, session log.
// Any AI with the connector (Claude, Muse, Gemini if it connects) reads its context here and writes back here.
import crypto from 'node:crypto';
import { db, q } from './db.js';
import { loadAll, findProject, slugOf, docOf, sysOf } from './apply.js';
import { cleanDoc } from './clean.js';
import { normTier } from './tiers.js';
import { sectorList, findSector, sectorIdOf } from './sectors.js';

const str = (v, n) => String(v ?? '').trim().slice(0, n);
const bad = (m) => Object.assign(new Error(m), { status: 400 });
const AIS = ['claude', 'muse', 'gemini', 'chatgpt'];
export const aiWord = (v) => { const k = str(v, 30).toLowerCase().replace(/[^a-z]/g, ''); return AIS.find((a) => k.startsWith(a)) || (k === 'gpt' || k === 'openai' ? 'chatgpt' : k ? 'other' : null); };
const KINDS = ['build', 'scope', 'question', 'lookup', 'writing', 'research', 'planning', 'other'];
const kindWord = (v) => { const k = str(v, 20).toLowerCase(); return KINDS.includes(k) ? k : k ? 'other' : null; };

const projectsOf = (sections) => sections.filter((s) => !s.parent_id && !s.is_inbox && !sysOf(s));
const brief = (s) => {
  const d = docOf(s), sy = d.sync || {};
  return { name: s.name, slug: slugOf(s), tier: normTier(s.status), status: d.status || null, now: d.now || null, next: d.next || null,
    ...(d.parent ? { parent: d.parent } : {}), ...(d.aliases?.length ? { old_names: d.aliases } : {}), current_chat: sy.current_chat || null };
};
const waiting = (s) => (docOf(s).ai_updates || []).filter((u) => !u.picked);
async function docText(path) {
  if (!path) return null;
  const r = await q(db().from('threads_docs').select('content,updated_at').eq('path', path).maybeSingle());
  return r ? { path, updated_at: r.updated_at, text: r.content } : { path, missing: true, note: 'Not synced into Threads yet (say "sync docs" in a Builds chat).' };
}

export async function getRegistry() {
  const { sections, settings } = await loadAll();
  const list = sectorList(settings.sectors), ps = projectsOf(sections);
  return { sectors: list.map((x) => ({ id: x.id, name: x.name, icon: x.icon, old_names: x.aliases, claude_project: x.claude_project, claude_project_url: x.claude_project_url || null,
    context_doc: x.context_doc, rules: x.rules, instructions: x.instructions,
    projects: ps.filter((p) => sectorIdOf(docOf(p)) === x.id && normTier(p.status) !== 'archived').map((p) => ({ name: p.name, slug: slugOf(p), tier: normTier(p.status), ai_updates_waiting: waiting(p).length || undefined })) })) };
}

export async function getContext({ sector, project } = {}) {
  if (!sector && !project) throw bad('Pass a sector (Builds, Liftoff, Personal, Money) or a project.');
  const { sections, settings } = await loadAll();
  const list = sectorList(settings.sectors), ps = projectsOf(sections);
  if (project) {
    const s = findProject(ps, project);
    if (!s) return { error: `No project called "${project}". Projects: ${ps.map((x) => x.name).join(', ')}` };
    const d = docOf(s), sec = list.find((x) => x.id === sectorIdOf(d)) || list[0], slug = slugOf(s);
    const docs = await q(db().from('threads_docs').select('path,kind').eq('project', slug));
    return { project: { ...brief(s), build: d.sync?.build || null, deployed: d.sync?.deployed ?? null, plans: (d.plans || []).filter((p) => !p.queued).map((p) => p.text), queued_changes: (d.plans || []).filter((p) => p.queued).map((p) => ({ id: p.id, text: p.text })), timeline: d.timeline || [],
        links: d.links || [], docs: docs.map((x) => ({ path: x.path, kind: x.kind })) },
      ai_updates_waiting: waiting(s), sector: { id: sec.id, name: sec.name, rules: sec.rules }, sector_context: await docText(sec.context_doc),
      note: 'Read sector_context first. If ai_updates_waiting has anything, pick it up before new work. queued_changes are changes Joe queued for the next build: in a build chat, build them unless he says otherwise, then call threads_clear_queue with the ids you built. Builds projects: also read claude/builds-playbook.md and the project docs listed.' };
  }
  const sec = findSector(list, sector);
  if (!sec) return { error: `No sector called "${sector}". Sectors: ${list.map((x) => x.name).join(', ')}` };
  return { sector: { id: sec.id, name: sec.name, old_names: sec.aliases, claude_project: sec.claude_project, rules: sec.rules }, context: await docText(sec.context_doc),
    projects: ps.filter((p) => sectorIdOf(docOf(p)) === sec.id && normTier(p.status) !== 'archived').map((p) => ({ ...brief(p), ai_updates_waiting: waiting(p).length || undefined })) };
}

export async function logSession({ ai, sector, project, task, kind } = {}, source = 'connector') {
  const a = aiWord(ai), t = str(task, 200);
  if (!a || !t) throw bad('ai and task are required.');
  const { sections, settings } = await loadAll();
  const list = sectorList(settings.sectors), s = project ? findProject(projectsOf(sections), project) : null;
  const sec = sector ? findSector(list, sector) : s ? list.find((x) => x.id === sectorIdOf(docOf(s))) : null;
  const row = { id: crypto.randomUUID(), at: new Date().toISOString(), ai: a, sector: sec?.id || null, project: s ? slugOf(s) : project ? str(project, 60) : null,
    task: t, kind: kindWord(kind), source: str(source, 40) };
  await q(db().from('threads_ai_log').insert(row));
  return { ok: true, logged: { ai: a, sector: sec?.name || null, project: s?.name || row.project, task: t, kind: row.kind } };
}

export async function writeUpdate({ project, ai, done, next, notes } = {}, source = 'connector') {
  const a = aiWord(ai), dn = str(done, 600);
  if (!project || !a || !dn) throw bad('project, ai and done are required.');
  const { sections } = await loadAll();
  const ps = projectsOf(sections), s = findProject(ps, project);
  if (!s) return { error: `No project called "${project}". Projects: ${ps.map((x) => x.name).join(', ')}` };
  const d = { ...docOf(s) }, u = { id: 'u' + crypto.randomUUID().slice(0, 8), at: new Date().toISOString(), ai: a, done: dn, next: str(next, 400), notes: str(notes, 1200) };
  d.ai_updates = [u, ...(d.ai_updates || [])].slice(0, 30);
  await q(db().from('threads_sections').update({ doc: cleanDoc(d) }).eq('id', s.id));
  await logSession({ ai: a, project: slugOf(s), task: dn.split(/[.\n]/)[0], kind: 'other' }, source);
  return { ok: true, project: s.name, update: u };
}
