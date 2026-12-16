// Voice Inbox (threads-44, Threads Hub 1.5): the "Threads Idea" Siri shortcut posts here.
//   POST /api/idea  header x-threads-idea-key: <THREADS_IDEA_KEY>  body {text}
//   → a new card (kind "voice") in the Ideas folder; answers {ok, title, say} so Siri can read it back.
// The key can only add ideas. Wrong or missing key → 404, like the connector.
import crypto from 'node:crypto';
import { send, body, safeEqual } from './_lib/auth.js';
import { db, q } from './_lib/db.js';
import { ideaTitle } from './_lib/idea.js';
import { queueChange, buildingNames } from './_lib/apply.js';
// threads-61: the "Queue a Change" shortcut uses the same key:
//   GET  /api/idea?projects=1 → {projects: [Building project names, newest build first]}
//   POST /api/idea {text, project} → a queued change on that project (Change Queue), answers {ok, say}

export default async function handler(req, res) {
  try {
    const key = process.env.THREADS_IDEA_KEY || '', got = String(req.headers['x-threads-idea-key'] || '');
    if (key.length < 20 || !got || !safeEqual(got, key)) return send(res, 404, { error: 'Not found.' });
    if (req.method === 'GET' && (req.query?.projects || /[?&]projects=/.test(req.url || ''))) return send(res, 200, { projects: await buildingNames() });
    if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
    const b0 = body(req);
    if (b0.project) {
      const t = String(b0.text ?? '').replace(/\s+\n/g, '\n').trim();
      if (!t) return send(res, 400, { error: 'Say the change first.', say: "I didn't catch a change. Nothing was queued." });
      const r = await queueChange({ project: b0.project, text: t });
      // threads-64: a miss answers 200 with ok:false and the project list, so the shortcut can show Choose from List and send again.
      if (r.error) return send(res, 200, { ok: false, error: r.error, projects: await buildingNames(), say: `I couldn't match "${String(b0.project).slice(0, 40)}" to a project. Pick it from the list.` });
      return send(res, 200, { ok: true, project: r.project, queued: r.queued, say: `Queued for ${r.project}. ${r.queued} in the queue.` });
    }
    const b = b0, text = String(b.text ?? b.idea ?? '').replace(/\s+\n/g, '\n').trim().slice(0, 4000);
    if (!text) return send(res, 400, { error: 'Say the idea first.', say: "I didn't catch an idea. Nothing was saved." });
    const secs = await q(db().from('threads_sections').select('id,doc,is_inbox,parent_id'));
    const ideas = secs.find((s) => s.doc?.system === 'ideas') || secs.find((s) => s.is_inbox);
    if (!ideas) return send(res, 500, { error: 'No Ideas folder.', say: "Threads couldn't find its Ideas folder. Nothing was saved." });
    const mine = await q(db().from('threads_chats').select('position').eq('section_id', ideas.id).order('position', { ascending: true }).limit(1));
    const title = ideaTitle(text), now = new Date().toISOString();
    await q(db().from('threads_chats').insert({ id: crypto.randomUUID(), section_id: ideas.id, name: title, chat_uuid: null, kind: 'voice', url: null, notes: text, todos: [],
      position: (mine[0]?.position ?? 1) - 1, pinned: false, pin_position: null, archived_at: null, last_opened_at: null, created_at: now }));
    send(res, 200, { ok: true, title, say: `Saved ${title} to your Threads Inbox.` });
  } catch (err) {
    console.error(err);
    send(res, 500, { error: err.message || 'Something went wrong.', say: "Threads didn't save that. Try again in a minute." });
  }
}
