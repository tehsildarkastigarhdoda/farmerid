/* Instant screens (15.0): the last answer is kept on this phone and shown at once; the fresh one replaces it.
 * While the saved copy shows, the screen's buttons wait (class st0). Cleared at log-out with the other os: keys. */
import { kget, kput } from './store.js';
import { me } from './session.js';
const kk = n => 'os:keep:' + ((me() || {}).user_id || '') + ':' + n;
export async function recall(n) { const r = await kget(kk(n)); return r && r.d ? r : null; }
export function keep(n, d) { kput(kk(n), { t: Date.now(), d }); return d; }
export function agoTxt(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 720 ? Math.floor(m / 60) + ' h ago' : 'on ' + new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
/** "Updated 5 min ago · refreshing" */
export const stamp = (t, busy) => `<div class="upd${busy ? ' ld' : ''}" style="margin-top:6px"><i></i>${t ? 'Updated ' + agoTxt(t) : 'Loading…'}${busy && t ? ' · refreshing' : ''}</div>`;
/** mark the screen as showing a saved copy (buttons wait) or fresh */
export const staleMark = (el, on) => el.classList.toggle('st0', !!on);
