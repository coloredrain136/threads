import { sign, safeEqual, send, body } from './_lib/auth.js';
import { lockedFor, wrongTry, rightTry, waitText } from './_lib/lockout.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST.' });
  const pass = String(process.env.APP_PASSCODE || '').trim();
  if (!pass) return send(res, 500, { error: 'APP_PASSCODE is not set. Add it in Vercel, then redeploy.' });
  const passcode = String(body(req).passcode || '').trim();
  let wait = await lockedFor(req);
  if (wait) return send(res, 429, { error: waitText(wait) });
  await new Promise((r) => setTimeout(r, 400)); // slows down guessing
  if (!passcode || !safeEqual(passcode, pass)) {
    wait = await wrongTry(req, passcode);
    return send(res, wait ? 429 : 401, { error: wait ? waitText(wait) : 'Wrong passcode.' });
  }
  await rightTry(req);
  try {
    send(res, 200, { token: sign({ kind: 'session', exp: Date.now() + 365 * 864e5 }) });
  } catch (err) {
    send(res, 500, { error: err.message });
  }
}
