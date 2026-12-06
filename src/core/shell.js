/* The frame around every screen.
 * Phone: slim header (Back · title · avatar) and a floating bottom bar of five.
 * Desktop: one left sidebar (modules, extras, the person at the bottom); no second header.
 */
import { $, $$, esc, on, initials } from './dom.js';
import { svg, openSheet, closeSheet } from './ui.js';
import { S, me, role, rk } from './session.js';
import { go, reset, back, current, depth, onRender, VIEWS, redraw } from './router.js';
import { legacyEvents, legacyQuiet } from './legacy.js';
import { onApi } from './api.js';
import { VERSION } from './config.js';
import { flush, queued } from './queue.js';

/* the five tabs per role (frozen 27.11) */
const BARS = {
  teh: [['os-home', 'Home', 'home'], ['os-fid', 'Farmer ID', 'fid'], ['c25', 'Certificates', 'cert'], ['m28', 'Meetings', 'meet'], ['os-mods', 'More', 'more']],
  nt: [['os-home', 'Home', 'home'], ['c25', 'Certificates', 'cert'], ['m28', 'Meetings', 'meet'], ['os-fid', 'Farmer ID', 'fid'], ['os-mods', 'More', 'more']],
  da: [['os-home', 'Home', 'home'], ['m28', 'Meetings', 'meet'], ['c25', 'Certificates', 'cert'], ['os-fid', 'Farmer ID', 'fid'], ['os-mods', 'More', 'more']],
  oq: [['os-home', 'Home', 'home'], ['svm12', 'SVAMITVA', 'map'], ['m28', 'Meetings', 'meet'], ['c25', 'Certificates', 'cert'], ['os-mods', 'More', 'more']],
  gq: [['os-home', 'Home', 'home'], ['os-fid', 'Farmer ID', 'fid'], ['m28', 'Meetings', 'meet'], ['svm12', 'SVAMITVA', 'map'], ['os-mods', 'More', 'more']],
  ph: [['os-aaj', 'Aaj', 'home'], ['os-reg', 'Register', 'doc'], ['os-mr', 'Mausam', 'ppl'], ['c25', 'Certificates', 'cert'], ['os-mods', 'More', 'more']],
};
const EXTRA = () => { const k = rk(), r = role();
  if (k === 'ph') return [['os-25', 'Aaj ke 25', 'ppl'], ['os-rel', 'Relief cases', 'doc'], ['home', 'Farmer ID (old)', 'fid']];
  const L = k === 'gq' ? [['cov10', 'Coverage', 'cov']] : k === 'oq' ? [['cov10', 'Coverage', 'cov'], ['ins19', 'Insights', 'ins']]
    : [['cov10', 'Coverage', 'cov'], ['camps10', 'Camps', 'camp'], ['ins19', 'Insights', 'ins'], ['ppl83', 'People', 'ppl']];
  if (['teh', 'da', 'nt'].indexOf(k) >= 0) { L.unshift(['os-rel', 'Relief cases', 'doc']); L.unshift(['os-sit', 'Weather SITREP', 'cov']); }
  if (['teh', 'da', 'nt', 'oq'].indexOf(k) >= 0) L.push(['os-out', 'Outbox', 'doc']);
  if (r === 'ADMIN' || r === 'DA') L.push(['os-staff', 'Staff & logins', 'lock']);
  if (r === 'ADMIN') L.push(['mast12', 'Settings & masters', 'set']);
  return L; };
/* which tab a screen belongs to */
const TAB_OF = { 'os-mr': 'os-mr', 'os-mr-add': 'os-mr', 'os-sit': 'os-mods', 'os-rel': 'os-mods', 'os-rel-case': 'os-mods', 'os-fid': 'os-fid', 'os-camp': 'os-fid', 'os-close': 'os-fid', 'os-aaj': 'os-aaj', 'os-reg': 'os-reg', 'os-reg-list': 'os-reg', 'os-card': 'os-reg', 'os-25': 'os-25', 'os-home': 'os-home', 'os-needs': 'os-home', 'os-mods': 'os-mods', 'os-staff': 'os-mods', 'os-person': 'os-mods', 'os-pin': 'os-mods', 'os-out': 'os-mods', 'os-out-new': 'os-mods', 'os-sign': 'os-mods', 'os-out-letter': 'os-mods', 'os-signature': 'os-mods',
  home: 'os-fid', cov10: 'os-fid', camps10: 'os-fid', ins19: 'os-fid', pp19: 'os-fid', ppl83: 'os-fid', portal: 'os-fid', day19: 'os-fid', c25: 'c25', c25f: 'c25', c25p: 'c25', c25r: 'c25', c25d: 'c25', c25b: 'c25',
  m28: 'm28', m28e: 'm28', m28m: 'm28', m28r: 'm28', svm12: 'svm12', svmv12: 'svm12', svmk12: 'svm12', svmc12: 'svm12', svmr12: 'svm12', svml12: 'svm12' };
/* older screens that now live in the new core */
export const NATIVE_OF = { tos12: 'os-home', inbox12: 'os-needs', mods28: 'os-mods', users: 'os-staff', staff94: 'os-staff' };

let legacyTitle = '', legacyD = 1;
export function mountShell() {
  if ($('#app30')) return;
  document.body.insertAdjacentHTML('afterbegin', `<div id="nb30"></div>
    <aside id="sb30" aria-label="Main"><div class="br"><i class="seal">D</i><div>Daftr<small id="of30"></small></div></div><nav class="tb"></nav><nav class="x"></nav><button class="u" id="u30"></button></aside>
    <header id="hd30"><button id="bk30" aria-label="Back">${svg('back', 22)}</button><i class="seal">D</i><b id="tt30">Daftr</b><button id="av30" aria-label="Account"></button></header>
    <main id="v30"></main><nav id="bb30" aria-label="Main"></nav><div id="app30"></div>`);
  $('#bk30').onclick = () => back();
  $('#av30').onclick = $('#u30').onclick = () => accountSheet();
  on(document.body, '[data-tab]', 'click', b => { const n = b.dataset.tab; const c = current(); if (c && c.name === n && depth() === 1) return; reset(n); });
  legacyEvents({
    title: (t, d) => { legacyTitle = t; legacyD = d || 1; paintHeader(); },
    open: (name, args) => go(NATIVE_OF[name] || name, args),
    out: () => window.dispatchEvent(new Event('os-logout')),
  });
  onRender(() => paintChrome());
  onApi('busy', n => $('#nb30').classList.toggle('on', n > 0));
  netStrip(); pullRefresh();
  verCheck(); setInterval(verCheck, 300000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') verCheck(); });
}
export function paintChrome() {
  const show = !!S.session && !!current() && ['os-login', 'os-retry'].indexOf(current().name) < 0;
  document.body.classList.toggle('sh', show);
  if (!show) return;
  const tabs = BARS[rk()] || BARS.teh, c = current(), on_ = TAB_OF[c.name] || (VIEWS[c.name] ? '' : tabs[1][0]);
  const btn = (x, cls) => `<button type="button" data-tab="${x[0]}" class="${cls || ''}${on_ === x[0] ? ' on' : ''}">${svg(x[2], 21)}<span>${esc(x[1])}</span></button>`;
  $('#bb30').innerHTML = tabs.map(x => btn(x)).join('');
  $('#sb30 .tb').innerHTML = tabs.filter(x => x[0] !== 'os-mods').map(x => btn(x)).join('') + btn(['os-mods', 'All modules', 'more']);
  $('#sb30 .x').innerHTML = EXTRA().map(x => btn(x)).join('');
  const u = me() || {};
  $('#u30').innerHTML = `<i>${esc(initials(u.name))}</i><span><b>${esc(u.name || '')}</b><small>${esc(u.designation || u.role || '')}</small></span>`;
  $('#av30').textContent = initials(u.name);
  $('#of30').textContent = S.boot && S.boot.tehsils ? 'Tehsil ' + S.boot.tehsils.map(t => t.name).join(', ') : '';
  paintHeader();
}
function paintHeader() {
  const c = current(); if (!c) return; const def = VIEWS[c.name];
  const t = def ? (typeof def.title === 'function' ? def.title(c.args) : def.title) : legacyTitle;
  $('#tt30').textContent = t || 'Daftr';
  const canBack = depth() > 1 || (!def && legacyD > 1);
  $('#bk30').style.display = canBack ? '' : 'none'; $('#hd30 .seal').style.display = canBack ? 'none' : '';
  document.title = (t ? t + ' · ' : '') + 'Daftr';
}
export function setTitle(t) { $('#tt30').textContent = t; document.title = t + ' · Daftr'; }

function accountSheet() {
  const u = me() || {};
  openSheet(`<div class="shd"><b>${esc(u.name || '')}</b><button class="x" data-x aria-label="Close">${svg('x', 20)}</button></div>
    <p class="mu" style="margin:-6px 0 14px">${esc(u.designation || '')}${S.boot && S.boot.tehsils ? ' · ' + esc(S.boot.tehsils.map(t => t.name).join(', ')) : ''}</p>
    <div class="list"><button class="row" data-g="set8"><span>My settings<small>Text size, language</small></span>›</button>
      <button class="row" data-g="os-pin"><span>Change my PIN<small>4 digits</small></span>›</button>
      ${u.role === 'ADMIN' ? '<button class="row" data-g="os-signature"><span>My signature<small>For signing letters in the Outbox</small></span>›</button><button class="row" data-g="os-srv"><span>Server update<small>Install the latest server code from here</small></span>›</button>' : ''}
      <button class="row" data-out style="color:#B42318"><span>Log out</span>${svg('out', 18)}</button></div>
    <p class="mu" style="text-align:center;margin-top:14px;font-size:12px">Daftr ${VERSION}</p>`, p => {
    on(p, '[data-x]', 'click', () => closeSheet());
    on(p, '[data-g]', 'click', b => { closeSheet(true); go(b.dataset.g); });
    on(p, '[data-out]', 'click', () => { closeSheet(true); window.dispatchEvent(new Event('os-logout-ask')); });
  });
}
const vnum = v => String(v || '0').split('.').reduce((a, x) => a * 1000 + (Number(x) || 0), 0);
let upShown = false;
async function verCheck() {
  if (upShown) return;
  try { const r = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json(); if (r && r.v && vnum(r.v) > vnum(VERSION)) updateCard(r.v); } catch (e) {}
}
/* A new version cannot be skipped: a full-screen card, pending work sent first, then one button. */
async function updateCard(v) {
  upShown = true; const w = document.createElement('div'); w.className = 'up30'; w.setAttribute('role', 'alertdialog'); w.setAttribute('aria-modal', 'true');
  w.innerHTML = `<div class="pn"><span class="seal">D</span><h2>Daftr has been updated</h2><span class="vv">Version ${esc(v)}</span>
    <p>Please update now to keep working. It takes a few seconds and nothing you saved is lost.</p><div class="st" id="up30s"></div>
    <button class="btn w" id="up30n" disabled><span class="spin"></span>Saving your work</button></div>`;
  document.body.appendChild(w); document.body.classList.add('noscroll'); try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
  const st = w.querySelector('#up30s'), b = w.querySelector('#up30n');
  b.onclick = async () => { b.disabled = true; b.innerHTML = '<span class="spin"></span>Updating';
    try { if (window.caches) for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    location.replace(location.pathname + '?u=' + Date.now() + location.hash); };
  let n = 0; try { await flush(); n = await queued(); } catch (e) {}
  st.className = 'st' + (n ? ' r' : ''); st.textContent = n ? n + ' change' + (n > 1 ? 's are' : ' is') + ' still waiting for signal. They stay saved on this phone.' : '';
  b.disabled = false; b.textContent = 'Update now';
}
/* amber strip while offline; "Back online" in green for a moment when signal returns */
function netStrip() {
  const d = document.createElement('div'); d.id = 'nw30'; d.setAttribute('role', 'status'); document.body.appendChild(d); let t = 0;
  const off = async () => { clearTimeout(t); let n = 0; try { n = await queued(); } catch (e) {} d.className = 'on'; d.textContent = 'No signal · ' + (n ? n + ' change' + (n > 1 ? 's' : '') + ' saved on this phone' : 'showing saved copies'); };
  const onl = async () => { d.className = 'on ok'; d.textContent = 'Back online'; try { await flush(); } catch (e) {} let n = 0; try { n = await queued(); } catch (e) {} if (!n) d.textContent = 'Back online · sent'; clearTimeout(t); t = setTimeout(() => { d.className = 'ok'; }, 2500); };
  window.addEventListener('offline', off); window.addEventListener('online', onl); if (!navigator.onLine) off();
}
/* pull down at the top of a screen to refresh it: the seal turns as you pull */
function pullRefresh() {
  const p = document.createElement('div'); p.id = 'pr30'; p.innerHTML = '<i class="seal">D</i>'; document.body.appendChild(p);
  let y0 = -1, dy = 0, busyP = false;
  const ok = () => { const c = current(); return c && VIEWS[c.name] && !VIEWS[c.name].form && !document.querySelector('#sh30,.up30') && (document.scrollingElement || document.documentElement).scrollTop <= 0; };
  window.addEventListener('touchstart', e => { y0 = !busyP && e.touches.length === 1 && ok() ? e.touches[0].clientY : -1; dy = 0; }, { passive: true });
  window.addEventListener('touchmove', e => { if (y0 < 0) return; dy = Math.max(0, Math.min(110, (e.touches[0].clientY - y0) * 0.5));
    p.style.transform = `translate(-50%, ${dy - 50}px)`; p.style.opacity = Math.min(1, dy / 50); p.querySelector('i').style.transform = `rotate(${dy * 4}deg)`; p.classList.toggle('go', dy >= 70); }, { passive: true });
  window.addEventListener('touchend', async () => { if (y0 < 0) return; y0 = -1;
    if (dy >= 70) { busyP = true; p.classList.add('spin'); try { navigator.vibrate && navigator.vibrate(10); } catch (e) {}
      const c = current(), def = c && VIEWS[c.name]; if (c) c.args.fresh = 1;
      try { await (def && def.refresh ? def.refresh() : redraw()); } catch (e) {}
      setTimeout(() => { p.classList.remove('spin', 'go'); busyP = false; p.style.transform = ''; p.style.opacity = ''; }, 500); }
    else { p.style.transform = ''; p.style.opacity = ''; }
    dy = 0; });
}
