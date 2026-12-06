// Threads Hub app endpoint (threads-43). Session required.
//   POST /api/hub {op: 'log', ai, sector?, project?, task, kind?} → one row in threads_ai_log (source "paste")
// Paste Update saves the AI Update on the project through /api/data like any other edit, then logs the session here.
import { route, send, body } from './_lib/auth.js';
import { logSession } from './_lib/hub.js';
import { APP_VERSION } from './_lib/version.js';

export default route(async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  if (req.headers['x-app-version'] !== APP_VERSION) return send(res, 409, { error: 'Threads was updated. Reload to keep saving.', version: APP_VERSION });
  const b = body(req);
  if (b.op !== 'log') return send(res, 400, { error: 'Unknown op.' });
  send(res, 200, await logSession(b, 'paste'));
});
