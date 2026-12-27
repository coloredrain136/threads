// Threads connector: a tiny remote MCP server (Streamable HTTP, JSON responses) for Claude.
// Added in Claude → Customize → Connectors → Add custom connector, URL: https://<threads>/mcp/<THREADS_MCP_KEY>
// The key in the URL is the password. Wrong or missing key → 404, so the endpoint stays hidden.
// It only touches Threads' own tables, and every write goes through the same secret stripping as the app.
import { safeEqual, body } from './_lib/auth.js';
import { applySync, status, savePlan, moveTier, clearQueue, pickUp, rankHold, chatLinkMissing, WAITING_NOTE } from './_lib/apply.js';
import { syncDocs } from './_lib/docs.js';
import { getRegistry, getContext, writeUpdate, logSession } from './_lib/hub.js';
import { APP_VERSION } from './_lib/version.js';

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const INSTRUCTIONS = `Threads is Joe's dashboard for his Builds projects. Keep it current so he never has to copy-paste syncs:
- After every build in a Builds project chat (once the build log is updated), call threads_update_project with that project's status.
- When Joe says "sync threads", "sync <project>" or "deep sync <project>", build the threads_sync v2 payload as the threads-sync skill describes and send it with threads_apply_sync instead of replying with a JSON block.
- Use threads_status to see where projects stand before suggesting what to work on.
- When Joe says "sync docs", read every doc in the Builds project and send them with threads_sync_docs (full text; Threads files each under its project). After a build changes a project's docs, send just those docs.
- Tiers (Building, Shipped, On Hold, Backlog, Archived): move a project with threads_update_project's "tier" when it's obvious from what Joe said ("I'm done with this", "let's work on Cour", "move Bars to Shipped"), then tell him in one line; Threads shows him an Undo. If it's a guess, ask first. Never in a sync.
- On Hold has an order: threads_update_project's "hold_order" (1 = Pick This Up Next). Change it when Joe says what he wants to pick up next.
- CHAT LINKS (threads-75): Threads' Continue Build Chat button opens the project's current chat, so it needs that chat's real link. Whenever you send current_chat, send chat_link too. Read it with the past-chats tool read_conversation, conversation_id "current", max_turns 1: the url it returns is this chat's own link and it works from the first message. Never build or guess a link, and never ask Joe to paste one. If that tool isn't there, leave chat_link out.
- Sub-projects: a project can sit under a parent project (two levels at most: Build Screen is under Phone Setup; Pocket and Remember This are under Build Screen). If a sync finds a project or chat that looks like it belongs under another project, ask Joe which project is the parent and recommend one; only after he confirms, send "parent" (the parent's slug) on that project.
- Inbox: in a sync, a chat you're sure about gets "project" (or "folder": general / ideas / shortcuts) and is filed automatically. A chat you're unsure about gets "home" (a project name or folder) plus a short "home_why", so Joe can file it with one tap in Threads → Inbox. Only the naming is left to Joe.
- When Joe brings up an idea for a project outside that project's current build chat, ask whether he's working on it now or saving it for later. For later, save it with threads_save_plan, with a short title of a few words (it lands in the project's Plans and goes into the next build chat's handoff).
- QUEUE FIRST (threads-71): whenever Joe starts or continues work on any of his apps (North, Drift, Ladder, any project; scope chat, build chat or a quick "I want to change X"), in any Claude project, look at what's waiting on it BEFORE anything else: threads_get_context with the project, which returns queued_changes and plans with ids. Tell him in one short line what's queued, then add the queued changes to the scope or the current build unless he says otherwise. Ask only about ones that are garbled or unclear. Mention saved plans that fit. Then claim the chat with threads_update_project (current_chat); its reply repeats what's waiting.
- Clear what's handled, every time: once an item has shipped (in a scope chat: once it's in the scope doc), or Joe drops it, call threads_clear_queue with its id (works for queued changes and plans). Never clear something that wasn't handled. Before you say a build is done, check nothing you built is still listed.
- Threads Hub (threads-42): Threads is Joe's one brain across sectors (Builds, Liftoff, Personal, Money). Before working, pull context with threads_get_context (a project, or a sector). If a project has AI updates waiting, pick them up first. When another AI's work (or yours outside a Builds build chat) finishes something on a project, save it with threads_write_update. Log each working session once with threads_log_session (write_update already logs one, so don't do both for the same work). threads_get_registry lists the sectors, their Claude project instructions and their projects.
Never send passwords, API keys, tokens or env var values. Env vars are names only.`;

const s = (description, extra = {}) => ({ type: 'string', description, ...extra });
const TOOLS = [
  {
    name: 'threads_update_project',
    title: 'Update a Project in Threads',
    description: 'Push one Builds project\'s current status into Threads. Call this at the end of every build (after the build log is updated) and whenever the project\'s status, next step or deploy state changes. Only include fields you know; anything left out stays as it was. Never include secret values.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: s('Project display name, Title Case (e.g. "Bracket").'),
        slug: s('Project slug, lowercase with dashes (e.g. "bracket").'),
        status: s('One word: Idea, Scoping, Building, Testing, Live, Paused or Blocked.'),
        build: s('Latest delivered build, e.g. "bracket-17".'),
        build_n: { type: 'integer', description: 'Latest build number, e.g. 17.' },
        deployed: { type: ['boolean', 'null'], description: 'true if Joe confirmed the latest build is deployed, false if delivered but not confirmed, null if unknown.' },
        now: s('One short line (under 90 characters): where the project stands. Threads talks to Joe, so say "you", not "Joe".'),
        next: s('One short line (under 90 characters): the single next step. Say "you", not "Joe" (e.g. "You test it on the Duo").'),
        next_owner: s('"joe" if the next step is Joe\'s (deploy, test, answer), "claude" if it\'s building.', { enum: ['joe', 'claude'] }),
        tier: s('Optional: move the project to this tier: Building, Shipped, On Hold, Backlog or Archived. Move it when it\'s obvious from what Joe said; ask first if it\'s a guess. Tell him what moved.'),
        hold_order: { type: 'integer', description: 'Optional, On Hold projects only: its place in the order Joe wants to pick them up. 1 = Pick This Up Next (the others shift down), 0 = no place.' },
        sector: s('Optional: the project\'s sector (Builds, Liftoff, Personal or Money; old names work too). Leave it out unless Joe said which sector it belongs to. Projects with none count as Builds.'),
        parent: s('Optional: the parent project\'s name or slug when this is a sub-project (e.g. "build-screen" for Pocket). Two levels at most. "" makes it top level again. Only set it after Joe confirmed which project is the parent.'),
        timeline: { type: 'array', description: 'Optional: dated milestones for this project (Threads shows them in its Timeline tile). Merged with what Threads has by text: send only new or changed ones; {text, remove: true} drops one. Only dates Joe gave you.', items: { type: 'object', properties: { text: s('Short milestone, e.g. "Phone fully set up"'), date: s('YYYY-MM-DD'), time: s('Optional HH:MM (24h)'), done: { type: 'boolean' }, remove: { type: 'boolean' } }, required: ['text'] } },
        current_chat: s('Title of the current session chat, e.g. "Bracket - Build 2".'),
        chat_link: s('This chat\'s real link (https://claude.ai/chat/<id>). Send it whenever you send current_chat. Read it with read_conversation, conversation_id "current", max_turns 1. Never build or guess it.'),
        updates_in_chat: { type: 'integer', description: 'How many updates this build chat has had (about 10 means time for the next session chat).' },
        links: { type: 'object', description: 'Only URLs actually in the docs.', properties: { live: s('Live app URL'), github: s('GitHub repo URL'), vercel: s('Vercel project URL'), supabase: s('Supabase dashboard URL') } },
        docs: { type: 'object', properties: { scope: { type: 'boolean' }, log: { type: 'boolean' }, carryover: { type: 'boolean' } } },
        gaps: { type: 'array', description: 'Playbook audit misses. Send the full current list (an empty list clears them).', items: { type: 'object', properties: { check: s('names, docs, icloud, supabase, env, version or links'), text: s('One short line'), fix: s('Copyable prompt Joe pastes in the project\'s current chat') }, required: ['text'] } },
        builds: { type: 'array', description: 'New or changed builds, newest first. Merged by build number with what Threads has.', items: { type: 'object', properties: { n: { type: 'integer' }, date: s('YYYY-MM-DD'), summary: s('One line') } } },
        setup: { type: 'object', description: 'Optional: stack, accounts (1Password item + vault only; every item is tagged "Projects - <Project Name>"), env var names, deploy notes. Env items: {name, where, vercel, op}; account items: {name, item, vault, op}. vercel / op = true only when Joe confirmed it is set in Vercel / saved in 1Password, false when he said it is missing; leave them out otherwise (Threads keeps the checks it already has).', properties: { tools: { type: 'array', items: { type: 'object' } }, accounts: { type: 'array', items: { type: 'object' } }, env: { type: 'array', items: { type: 'object' } }, notes: { type: 'array', items: { type: 'string' } } } },
      },
    },
    annotations: { title: 'Update a Project in Threads', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'threads_apply_sync',
    title: 'Apply a Threads Sync',
    description: 'Apply a full threads_sync v2 payload (from "sync threads", "sync <project>" or "deep sync <project>", built exactly as the threads-sync skill describes) directly to Threads, instead of giving Joe a JSON block to paste. Chats are matched by link, projects by slug/name; tiers never change.',
    inputSchema: {
      type: 'object',
      required: ['sync'],
      properties: { sync: { type: 'object', description: 'The threads_sync v2 object: {"threads_sync":2,"kind":"all"|"project","synced_at":"ISO","chats":[…],"projects":[…]}. Chats you\'re unsure where to file can carry "home" (suggested project or folder) and "home_why"; projects can carry "parent" (parent project slug) once Joe confirmed it.' } },
    },
    annotations: { title: 'Apply a Threads Sync', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'threads_save_plan',
    title: 'Save a Plan to a Project',
    description: 'Save an idea Joe wants to do later to a project\'s Plans list in Threads. Use it when Joe mentions an idea for a project and says it\'s for later (ask him first: working on it now, or saving it for later?). Plans show on the project page and go into the next build chat\'s handoff. One plan per call. Always send a title of a few words: it\'s the only part Joe sees until he taps the plan.',
    inputSchema: {
      type: 'object',
      required: ['project', 'title', 'text'],
      properties: {
        project: s('Project name or slug, e.g. "Rally".'),
        title: s('A few words, under 45 characters, starting with a verb, e.g. "Switch INC Pay Dates". No detail: that goes in text.'),
        text: s('The detail, one or two sentences (under 500 characters).'),
        for_chat: s('Optional: which build chat it\'s for, e.g. "Rally - Build 4". Leave out to use the chat after the project\'s current one.'),
        chat_link: s('Optional: https://claude.ai/chat/<id> of the chat the idea came from.'),
      },
    },
    annotations: { title: 'Save a Plan to a Project', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'threads_clear_queue',
    title: 'Check Off Queued Changes and Plans',
    description: 'Check off queued changes and saved plans once they are handled: shipped in a build, written into the scope doc in a scope chat, or dropped by Joe. Pass the ids from queued_changes and plans (threads_get_context / threads_status). Leaving ids out clears every queued change and no plans. Joe can put any of them back in Threads.',
    inputSchema: { type: 'object', required: ['project'], properties: {
      project: s('Project name or slug.'), ids: { type: 'array', items: { type: 'string' }, description: 'Ids of the queued changes and plans that were handled. Leave out to clear every queued change (never plans).' },
      build: s('Optional: what used them, e.g. "threads-58" or "North - Scope".') } },
    annotations: { title: 'Check Off Queued Changes and Plans', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'threads_sync_docs',
    title: 'Sync Builds Docs into Threads',
    description: 'Copy Builds project docs (claude/<slug>-scope.md, -build-log.md, -carryover.md, the playbook, templates, scripts) into Threads so Joe can read them on any device, filed under their project by file name. Send the full text of each doc. Use it for "sync docs" (all docs, prune: true) and after a build changes docs (just those). Never include secret values; anything that looks like a key is redacted.',
    inputSchema: {
      type: 'object',
      required: ['docs'],
      properties: {
        docs: { type: 'array', description: 'Up to 120 docs per call; split bigger syncs into several calls.', items: { type: 'object', required: ['path', 'content'], properties: { path: s('Doc path in the Builds project, e.g. "claude/rally-build-log.md".'), content: s('The full text of the doc.'), title: s('Optional display title.'), project: s('Optional project slug if the file name does not start with it.'), updated_at: s('Optional ISO time the doc last changed.') } } },
        prune: { type: 'boolean', description: 'true only on a full "sync docs" (the last call of it): removes docs that weren\'t sent in this sync (anything synced in the last 30 minutes is kept).' },
      },
    },
    annotations: { title: 'Sync Builds Docs into Threads', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'threads_get_registry',
    title: 'Read the Threads Hub Registry',
    description: 'List Joe\'s sectors (Builds, Liftoff, Personal, Money; old names included), each with its Claude project, instructions, rules, context doc path and its projects (archived left out). Read-only.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: 'Read the Threads Hub Registry', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'threads_get_context',
    title: 'Get Context from Threads',
    description: 'Get the context to work with before helping Joe: pass a sector (Builds, Liftoff, Personal, Money, or an old name) for its context doc, rules and projects; or a project (name, slug or old name) for its status, queued changes, plans, doc paths, waiting AI updates and its sector\'s context doc. Read-only. Call it with the project before starting any work on one of Joe\'s apps: queued changes come first.',
    inputSchema: { type: 'object', properties: { sector: s('Sector name or id, e.g. "Money".'), project: s('Project name or slug, e.g. "Ledger". Takes priority over sector.') } },
    annotations: { title: 'Get Context from Threads', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'threads_write_update',
    title: 'Write an AI Update to a Project',
    description: 'Save what an AI got done on a project so Claude (or Joe) can pick it up: shows on the project page in Threads as an AI Update. Use it when work happened outside the project\'s build chat (Gemini, ChatGPT pasted back, Muse, or a Claude chat in another project). Also logs the session, so don\'t call threads_log_session for the same work. Not needed after a normal build (threads_update_project covers that).',
    inputSchema: { type: 'object', required: ['project', 'ai', 'done'], properties: {
      project: s('Project name or slug.'), ai: s('Which AI did the work: Claude, Muse, Gemini or ChatGPT.'),
      done: s('What got done, one or two plain sentences.'), next: s('Optional: what\'s left.'), notes: s('Optional: anything Claude needs to know to pick it up.') } },
    annotations: { title: 'Write an AI Update to a Project', readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'threads_log_session',
    title: 'Log an AI Session',
    description: 'Log one AI working session for Joe\'s AI Usage tab: which AI, which sector and/or project, and a one-line task. Call it once per session (not per message). Skip it when threads_write_update already logged the same work.',
    inputSchema: { type: 'object', required: ['ai', 'task'], properties: {
      ai: s('Claude, Muse, Gemini or ChatGPT.'), sector: s('Optional: Builds, Liftoff, Personal or Money (worked out from the project when left out).'),
      project: s('Optional: project name or slug.'), task: s('One line: what the session was for (under 120 characters).'),
      kind: s('Optional kind of task.', { enum: ['build', 'scope', 'question', 'lookup', 'writing', 'research', 'planning', 'other'] }) } },
    annotations: { title: 'Log an AI Session', readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
  {
    name: 'threads_status',
    title: 'Read Threads Status',
    description: 'Read where Joe\'s Builds projects stand in Threads: tier (Building, Shipped, On Hold, Backlog, Archived; with the On Hold order), status, latest build, deployed, now/next, current chat, gaps. Pass a project name for its details, saved plans, links, recent builds and chat links.',
    inputSchema: { type: 'object', properties: { project: s('Optional project name or slug.') } },
    annotations: { title: 'Read Threads Status', readOnlyHint: true, openWorldHint: false },
  },
];

const text = (obj, isError) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 1) }], ...(isError ? { isError: true } : {}) });

async function callTool(name, args = {}, host = '') {
  if (name === 'threads_status') return text({ ...(await status(args.project)), connector: { version: APP_VERSION, host } });
  if (name === 'threads_get_registry') return text(await getRegistry());
  if (name === 'threads_get_context') { const r = await getContext(args); return text(r.error || r, !!r.error); }
  if (name === 'threads_write_update') { const r = await writeUpdate(args); return text(r.error ? r.error : { ...r, note: `Saved as an AI Update on ${r.project} in Threads. Tell Joe in one line.` }, !!r.error); }
  if (name === 'threads_log_session') return text(await logSession(args));
  if (name === 'threads_sync_docs') return text({ ...(await syncDocs(args)), note: 'Docs are in Threads (More → Docs, and each project page). Tell Joe in one line.' });
  if (name === 'threads_clear_queue') {
    const r = await clearQueue(args);
    return text(r.error ? r.error : { ...r, note: r.cleared ? `Checked off ${r.cleared} item${r.cleared === 1 ? '' : 's'} on ${r.project}. Tell Joe in one line.` : 'Nothing to clear.' }, !!r.error);
  }
  if (name === 'threads_save_plan') {
    const r = await savePlan(args);
    return text(r.error ? r.error : { ...r, note: `Saved to ${r.project}'s Plans in Threads. Tell Joe in one line.` }, !!r.error);
  }
  if (name === 'threads_apply_sync') {
    const r = await applySync(args.sync, 'connector: sync');
    return text({ ok: true, ...r, note: 'Applied to Threads. Tell Joe in one line what changed.' });
  }
  if (name === 'threads_update_project') {
    if (!args.name) return text('name is required.', true);
    const p = { ...args };
    if (!p.last_activity) p.last_activity = new Date().toISOString();
    // Building Now (threads-36): only real build progress counts, not a tier move, a parent or a date.
    if (['build', 'build_n', 'deployed', 'now', 'next', 'current_chat', 'updates_in_chat', 'builds'].some((k) => k in args)) p.build_at = new Date().toISOString();
    const tier = p.tier, rank = p.hold_order; delete p.tier; delete p.hold_order;
    const chats = args.chat_link && args.current_chat ? [{ link: args.chat_link, title: args.current_chat, project: p.name, updated_at: new Date().toISOString() }] : [];
    const r = await applySync({ threads_sync: 2, kind: 'project', synced_at: new Date().toISOString(), projects: [p], chats }, 'connector: build');
    if (args.current_chat && await chatLinkMissing(p.slug || p.name)) r.chat_link_needed = `Threads has no link for "${args.current_chat}" yet, so Joe's Continue Build Chat button can't open it. Do this now: read_conversation with conversation_id "current" and max_turns 1, then call threads_update_project again with name, current_chat and chat_link set to the url it returned. Never build or guess a link.`;
    if (tier) {
      const m = await moveTier({ project: p.slug || p.name, tier });
      if (m.error) return text({ ok: true, ...r, tier_error: m.error }, false);
      if (rank != null) Object.assign(r, await rankHold({ project: p.slug || p.name, rank }));
      return text({ ok: true, ...r, tier: m, note: m.unchanged ? `${m.project} is already in that tier.` : `Moved ${m.project} from ${m.from} to ${m.to}. Tell Joe in one line; Threads shows him an Undo.` });
    }
    if (rank != null) Object.assign(r, await rankHold({ project: p.slug || p.name, rank }));
    // threads-71: every update hands back what's still waiting, so a chat can't miss the queue.
    const w = await pickUp(p.slug || p.name, args.current_chat);
    if (w && (args.current_chat || w.queued_changes.length)) return text({ ok: true, ...r, waiting: w, note: WAITING_NOTE });
    return text({ ok: true, ...r });
  }
  return text(`Unknown tool: ${name}`, true);
}

async function handle(m, host) {
  const id = m?.id ?? null, method = m?.method;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (!method) return err(-32600, 'Invalid request');
  if (id === null || id === undefined) return null; // notifications (e.g. notifications/initialized): no reply
  try {
    if (method === 'initialize') {
      const want = m.params?.protocolVersion;
      return ok({ protocolVersion: PROTOCOLS.includes(want) ? want : PROTOCOLS[0], capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'threads', title: 'Threads', version: APP_VERSION }, instructions: INSTRUCTIONS });
    }
    if (method === 'ping') return ok({});
    if (method === 'tools/list') return ok({ tools: TOOLS });
    if (method === 'tools/call') {
      try { return ok(await callTool(m.params?.name, m.params?.arguments || {}, host)); }
      catch (e) { console.error(e); return ok(text(`Threads couldn't apply that: ${e.message}`, true)); }
    }
    if (method === 'resources/list') return ok({ resources: [] });
    if (method === 'prompts/list') return ok({ prompts: [] });
    return err(-32601, `Method not found: ${method}`);
  } catch (e) {
    console.error(e);
    return err(-32603, e.message || 'Internal error');
  }
}

export default async function handler(req, res) {
  const key = process.env.THREADS_MCP_KEY;
  const given = (req.query && req.query.key) || new URL(req.url, 'http://x').searchParams.get('key') || '';
  res.setHeader('Cache-Control', 'no-store');
  if (!key || key.length < 24) return res.status(503).json({ error: 'The Threads connector is off. Set THREADS_MCP_KEY in Vercel, then redeploy.' });
  if (!given || !safeEqual(given, key)) return res.status(404).json({ error: 'Not found' });
  if (req.method === 'DELETE') return res.status(200).end();
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'Use POST.' }); }
  const msg = body(req);
  const list = Array.isArray(msg) ? msg : [msg];
  const out = (await Promise.all(list.map((m) => handle(m, String(req.headers.host || ''))))).filter(Boolean);
  if (!out.length) return res.status(202).end();
  res.setHeader('Content-Type', 'application/json');
  return res.status(200).send(JSON.stringify(Array.isArray(msg) ? out : out[0]));
}
