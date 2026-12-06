/* 15.1 Where Daftr lives.
 * New address: https://daftr-app.github.io/ – the app must be installed (no browser tab).
 * Old address (tehsildarkastigarhdoda.github.io/farmerid): sends pending work, then forwards to the new address.
 */
import { esc } from './dom.js';
import { S, me } from './session.js';
import { kget } from './store.js';
import { flush, queued } from './queue.js';

export const HOME = 'https://daftr-app.github.io/';
export const isOld = () => location.hostname === 'tehsildarkastigarhdoda.github.io';
export const isHome = () => location.hostname === 'daftr-app.github.io';
export const installed = () => { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true; } catch (e) { return false; } };

const card = inner => { const w = document.createElement('div'); w.className = 'up30 gate30'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
  w.innerHTML = `<div class="pn"><span class="seal">D</span>${inner}</div>`; document.body.appendChild(w); return w.querySelector('.pn'); };

/** old address: send what is waiting, then go to the new address. Resolves only if the person chooses to stay (never, normally). */
export async function moved() {
  const p = card(`<h2>Daftr has a new address</h2><span class="vv">daftr-app.github.io</span>
    <p>The office app now lives at the new address. Install it there, then log in once with your name and PIN.</p>
    <div class="st" id="mv_s"></div><button class="btn w" id="mv_go" disabled><span class="spin"></span>Sending your saved work</button><div id="mv_x"></div>`);
  const st = p.querySelector('#mv_s'), b = p.querySelector('#mv_go'), x = p.querySelector('#mv_x');
  let n = 0, old = 0;
  if (S.session && me()) { try { await flush(); n = await queued(); } catch (e) {} try { old = ((await kget('queue:' + me().user_id)) || []).length; } catch (e) {} }
  if (n || old) { st.className = 'st r';
    st.textContent = [n ? `${n} change${n > 1 ? 's' : ''} still waiting for signal` : '', old ? `${old} older Farmer ID entr${old > 1 ? 'ies' : 'y'} not sent yet` : ''].filter(Boolean).join(' · ') + '. They are on this phone only: send them before you move.';
    x.innerHTML = old ? '<button class="btn o w" id="mv_old" style="margin-top:10px">Send the older entries first</button>' : '';
    const ob = x.querySelector('#mv_old'); if (ob) ob.onclick = () => location.href = 'legacy.html';
    b.disabled = false; b.className = 'btn o w'; b.textContent = 'Move anyway'; }
  else { b.disabled = false; b.textContent = 'Open the new Daftr'; }
  b.onclick = () => location.replace(HOME);
  if (!n && !old) setTimeout(() => location.replace(HOME), 2500);
  return new Promise(() => {});   // this address does nothing else now
}

/** new address in a browser tab: install first */
let BIP = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); BIP = e; const b = document.querySelector('#in_go'); if (b) b.hidden = false; });
export function gate() {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), inApp = /FBAN|FBAV|Instagram|WhatsApp|; wv\)|Line\//i.test(ua),
    android = /Android/.test(ua), ff = /Firefox\//.test(ua), mobile = android || ios;
  const steps = inApp ? ['Tap the ⋮ menu at the top of this screen.', 'Choose <b>Open in Chrome</b> (or Open in browser).', 'Daftr opens there and shows the Install button.']
    : ios ? ['Open this page in <b>Safari</b>.', 'Tap the <b>Share</b> button (square with an arrow).', 'Choose <b>Add to Home Screen</b>, then <b>Add</b>.']
    : ff ? ['Firefox cannot install Daftr.', 'Open <b>daftr-app.github.io</b> in <b>Chrome</b> or <b>Edge</b>.', 'Then tap Install.']
    : android ? ['Tap the <b>⋮</b> menu at the top right of Chrome.', 'Choose <b>Add to Home screen</b> or <b>Install app</b>.', 'Open Daftr from its new icon on your home screen.']
    : ['Click the <b>install icon</b> at the right end of the address bar (a screen with a down arrow).', 'Or open the <b>⋮</b> menu → <b>Cast, save and share</b> → <b>Install page as app</b>.', 'Daftr then opens in its own window; pin it to the taskbar.'];
  const p = card(`<h2>Install Daftr to continue</h2>
    <p>Daftr works as an app, full screen, on your ${mobile ? 'phone' : 'computer'}. Install it once; after that open it from ${mobile ? 'your home screen' : 'its icon'}. <span class="mu">Ek baar install karein.</span></p>
    <button class="btn w" id="in_go" ${BIP ? '' : 'hidden'}>Install Daftr</button>
    <ol class="steps30">${steps.map(s => `<li>${s}</li>`).join('')}</ol><div class="st" id="in_s"></div>`);
  const b = p.querySelector('#in_go'), st = p.querySelector('#in_s');
  b.onclick = async () => { if (!BIP) return; BIP.prompt(); try { const r = await BIP.userChoice; if (r && r.outcome === 'accepted') { BIP = null; b.hidden = true; st.textContent = 'Installing… Open Daftr from its new icon.'; } } catch (e) {} };
  window.addEventListener('appinstalled', () => { b.hidden = true; st.className = 'st'; st.innerHTML = '<b style="color:var(--ok)">Installed.</b> Open Daftr from its new icon' + (mobile ? ' on your home screen.' : '.'); });
  return new Promise(() => {});
}
/** the navy splash in app.html goes once the first screen is drawn */
export function splashOff() { const s = document.getElementById('sp30'); if (!s) return; s.classList.add('off'); setTimeout(() => s.remove(), 450); }
export { esc };
