// Threads Hub app endpoint (threads-43; usage read threads-45). Session required.
//   GET  /api/hub?usage=1 → {rows: [{at, ai, sector, project, task, kind, source}]}
//   POST /api/hub {op: 'log', ai, sector?, project?, task, kind?} → one row in threads_ai_log (source "paste")
// Paste Update saves the AI Update on the project through /api/data like any other edit, then logs the session here.
import { route, send, body } from './_lib/auth.js';
import { logSession } from './_lib/hub.js';
import { db, q } from './_lib/db.js';
import { APP_VERSION } from './_lib/version.js';

export default route(async (req, res) => {
  // GET /api/hub?usage=1 → the AI session log for the AI Usage page (threads-45): newest first, last 120 days, at most 3000 rows.
  if (req.method === 'GET' && req.query?.usage) {
    const since = new Date(Date.now() - 120 * 864e5).toISOString();
    const rows = await q(db().from('threads_ai_log').select('at,ai,sector,project,task,kind,source').gte('at', since).order('at', { ascending: false }).limit(3000));
    return send(res, 200, { rows });
  }
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  if (req.headers['x-app-version'] !== APP_VERSION) return send(res, 409, { error: 'Threads was updated. Reload to keep saving.', version: APP_VERSION });
  const b = body(req);
  if (b.op !== 'log') return send(res, 400, { error: 'Unknown op.' });
  send(res, 200, await logSession(b, 'paste'));
});
