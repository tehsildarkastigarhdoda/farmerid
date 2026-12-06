/* Server update from the phone (Tehsildar only): the server reads the new code from the private GitHub repo and updates itself. */
import { esc } from '../core/dom.js';
import { toast, busy, sk } from '../core/ui.js';
import { api, loadRoutes } from '../core/api.js';
import { S as SS } from '../core/session.js';
import { register, redraw } from '../core/router.js';
import { role } from '../core/session.js';
const NEW24 = 'https://marfrhiuaemazhyegity.supabase.co/functions/v1/api';

// Copy progress lives outside the screen, so a refresh of the screen does not lose it.
const CP = { on: false, text: '', done: new Set() };
const cpSay = t => { CP.text = t; const o = document.querySelector('#cpo'); if (o) o.textContent = t; };
register('os-srv', { title: 'Server update', form: true, async render(el, a, ctx) {
  if (role() !== 'ADMIN') { el.innerHTML = '<div class="pg nr"><div class="cd er">Only the Tehsildar can update the server.</div></div>'; return; }
  el.innerHTML = `<div class="pg nr st30">${sk(24, '50%')}<div class="cd">${sk(160)}</div></div>`;
  let R, err = ''; try { R = await api('srvUpd24', {}, { timeout: 60000 }); } catch (e) { err = e.message; }
  if (!ctx.alive()) return;
  if (err && /Unknown action/i.test(err)) { el.innerHTML = '<div class="pg nr"><div class="cd er">The server does not have the updater yet. Paste the 13.3 server code once more (the last time), then come back here.</div></div>'; return; }
  const tokBox = `<label class="fld"><span>GitHub read token (starts with github_pat_)</span><input id="tk" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></label><button class="btn w" id="tks">Save token</button>`;
  el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">Settings</div><h1 class="t">Server update</h1></div>
    ${err ? `<div class="cd er">${esc(err)}</div>` : ''}
    <div class="cd"><div style="display:flex;justify-content:space-between;padding:6px 0"><span>Running now</span><b>${esc(R ? R.current : '–')}</b></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0"><span>On GitHub</span><b>${esc(R && R.latest || '–')}</b></div>
      ${R && R.last ? `<p class="hint">Last update: ${esc(R.last)}</p>` : ''}
      ${R && R.newer ? `<button class="btn btn-primary w" id="up" style="margin-top:10px">Update server to ${esc(R.latest)}</button>` : R && R.latest ? '<p class="hint">The server is up to date.</p>' : ''}</div>
    <div class="cd">${R && R.has_token ? '<p class="hint" style="margin-top:0">GitHub token saved. Paste a new one only if GitHub stops accepting it.</p>' : '<p class="hint" style="margin-top:0">One-time: paste the read-only GitHub token.</p>'}${tokBox}</div>
    <div class="cd"><b>Daftr: copy data to the new server</b><p class="hint">Copies every sheet to the new server (Supabase, Mumbai). Safe to repeat: each copy replaces the last. Takes a few minutes; keep this screen open.</p>
      <button class="btn w" id="cp"${CP.on ? ' disabled' : ''}>${CP.on ? 'Copying…' : CP.done.size ? `Continue copy (${CP.done.size} tables done)` : 'Copy now'}</button><div id="cpo" class="hint" style="white-space:pre-line;margin-top:8px">${esc(CP.text)}</div></div>
    <div class="cd" id="sw40"><b>Daftr: switch-over</b><p class="hint">Loading…</p></div>
    <p class="ft">The old version stays in Apps Script's version history. Phones switch to the new server on their next request.</p></div>`;
  const tks = el.querySelector('#tks'); tks.onclick = () => busy(tks, 'Checking', async () => { const t = el.querySelector('#tk').value.trim(); if (!t) return; await api('srvUpd24', { gh: t }, { timeout: 60000 }); toast('Token saved'); redraw(); });
  const cp = el.querySelector('#cp'), cpo = el.querySelector('#cpo');
  cp.onclick = async () => {
    if (CP.on) return; CP.on = true; cp.disabled = true; cp.textContent = 'Copying…';
    try {
      const T = (await api('mig38Tables', {}, { timeout: 60000 })).tables, t0 = Date.now(); let done = 0; const bad = [];
      for (const x of T) {
        if (CP.done.has(x.t)) { done++; continue; }
        let from = 0, r;
        do { cpSay(`${done}/${T.length} tables · ${x.t}: ${from}/${x.n} rows`); r = await api('mig38Copy', { t: x.t, from }, { timeout: 300000 }); from = r.next; } while (!r.done);
        done++; CP.done.add(x.t);
      }
      const S = await (await fetch(NEW24 + '?s=' + Date.now())).json(), got = {}; (S.copied || []).forEach(c => got[c.tbl] = c.rows);
      T.forEach(x => { if (Number(got[x.t.toLowerCase()] || 0) !== x.n) bad.push(`${x.t} ${x.n}→${got[x.t.toLowerCase()] || 0}`); });
      CP.done.clear(); cpSay(`Copied ${T.length} tables in ${Math.round((Date.now() - t0) / 1000)} s. New server database: ${S.mb} MB.\n` + (bad.length ? 'Row counts differ: ' + bad.join(', ') : 'Every table matches row for row.'));
    } catch (e) { cpSay('Stopped: ' + e.message + '\n' + CP.text); }
    CP.on = false; const b = document.querySelector('#cp'); if (b) { b.disabled = false; b.textContent = CP.done.size ? `Continue copy (${CP.done.size} tables done)` : 'Copy now'; }
  };
  sw40(el.querySelector('#sw40'));
  const up = el.querySelector('#up'); if (up) up.onclick = () => busy(up, 'Updating… about 30 s', async () => { const r = await api('srvUpd24', { apply: 1 }, { timeout: 120000 }); toast('Server updated to ' + r.latest + '. Google takes up to a minute to switch.');
    // Google serves the old version for a short while after a redeploy: wait until it answers with the new one
    up.textContent = 'Switching to ' + r.latest + '…';
    for (let i = 0; i < 12; i++) { await new Promise(z => setTimeout(z, 5000)); try { const n = await api('srvUpd24', {}, { timeout: 30000 }); if (n.current === r.latest) break; } catch (e) {} }
    redraw(); });
} });

/* Switch-over (frozen 05.12.2026, option A): pair the servers once, then switch in one go:
   saving pauses, records copy to Daftr, Daftr goes live, Google starts reading Daftr, saving resumes. */
const dft = async (action, data) => { const r = await (await fetch(NEW24, { method: 'POST', body: JSON.stringify(Object.assign({ action, token: SS.session ? SS.session.token : '' }, data || {})) })).json(); if (!r.ok) throw new Error(r.error || 'Daftr refused.'); return r; };
async function copyLight(say) {
  const T = (await api('mig38Tables', { light: 1 }, { timeout: 60000 })).tables; let done = 0;
  for (const x of T) { let from = 0, r; do { say(`Copying records: ${done}/${T.length} tables · ${x.t} ${from}/${x.n}`); r = await api('mig38Copy', { t: x.t, from }, { timeout: 300000 }); from = r.next; } while (!r.done); done++; }
  const St = await (await fetch(NEW24 + '?s=' + Date.now())).json(), got = {}; (St.copied || []).forEach(c => got[c.tbl] = c.rows);
  const bad = T.filter(x => Number(got[x.t.toLowerCase()] || 0) !== x.n).map(x => `${x.t} ${x.n}→${got[x.t.toLowerCase()] || 0}`);
  if (bad.length) throw new Error('Row counts differ after copy: ' + bad.join(', '));
  return T.length;
}
async function sw40(box) {
  let st, live = false; try { st = await api('r40State', {}, { timeout: 30000 }); live = !!(await dft('routes')).live; } catch (e) { box.innerHTML = '<b>Daftr: switch-over</b><p class="hint">' + esc(e.message) + '</p>'; return; }
  const on = st.on && live;
  box.innerHTML = `<b>Daftr: switch-over</b>
    <p class="hint">Servers paired: <b>${st.paired ? 'yes' : 'no'}</b> · Daftr live: <b>${live ? 'yes' : 'no'}</b> · Google reading Daftr: <b>${st.on ? 'yes' : 'no'}</b>${st.paused ? ' · <b>saving paused</b>' : ''}</p>
    <button class="btn w" id="pr">${st.paired ? 'Pair again' : 'Pair servers'}</button>
    ${on ? '<button class="btn w" id="mr" style="margin-top:8px">Copy records into the Google Sheet now</button><button class="btn w" id="sb" style="margin-top:8px">Switch back to Google only</button>' : `<button class="btn btn-primary w" id="sg" style="margin-top:8px"${st.paired ? '' : ' disabled'}>Switch to Daftr now</button>`}
    <div id="swo" class="hint" style="white-space:pre-line;margin-top:8px"></div>
    <p class="hint">Switch at a quiet time: saving pauses for 5 to 10 minutes while records are copied. Farmer ID's big data stays on Google.</p>`;
  const say = t => { const o = box.querySelector('#swo'); if (o) o.textContent = t; };
  box.querySelector('#pr').onclick = e => busy(e.target, 'Pairing…', async () => { const k = (await dft('pair40Start')).key; const r = await api('pair40Set', { key: k }, { timeout: 60000 }); toast('Paired' + (r.props && r.props.length ? ' · relief key copied' : '')); sw40(box); });
  const sg = box.querySelector('#sg'); let armed = 0;
  if (sg) sg.onclick = async () => {
    if (Date.now() - armed > 6000) { armed = Date.now(); sg.textContent = 'Tap again to switch now'; return; }
    sg.disabled = true; sg.textContent = 'Switching…'; let paused = false, wentLive = false;
    try {
      say('Pausing saving…'); await api('r40Pause', { on: 1 }, { timeout: 60000 }); paused = true;
      const n = await copyLight(say);
      say('Making Daftr live…'); await dft('live40', { on: 1 }); wentLive = true;
      say('Google now reads Daftr…'); await api('r40Switch', { on: 1 }, { timeout: 60000 });
      await api('r40Pause', { on: 0 }, { timeout: 60000 }); paused = false;
      await loadRoutes();
      say(`Done: ${n} tables moved, every count matched. This phone uses Daftr now; other phones switch the next time the app opens.`);
      setTimeout(() => sw40(box), 4000);
    } catch (e) {
      say('Stopped: ' + e.message + '\nNothing was switched; saving resumes on Google.');
      try { if (wentLive) await dft('live40', { on: 0 }); } catch (x) {}
      try { if (paused) await api('r40Pause', { on: 0 }, { timeout: 60000 }); } catch (x) {}
      sg.disabled = false; sg.textContent = 'Switch to Daftr now';
    }
  };
  const mr = box.querySelector('#mr');
  if (mr) mr.onclick = () => busy(mr, 'Copying into the Sheet…', async () => { const r = await api('mirror40Run', {}, { timeout: 330000 }); say(`Sheet updated: ${r.tabs} tabs now show Daftr's records (read-only copy; it also refreshes every night).`); });
  const sb = box.querySelector('#sb'); let armed2 = 0;
  if (sb) sb.onclick = async () => {
    if (Date.now() - armed2 > 6000) { armed2 = Date.now(); sb.textContent = 'Tap again: records saved since the switch stay in Daftr only'; return; }
    await busy(sb, 'Switching back…', async () => { await api('r40Switch', { on: 0 }, { timeout: 60000 }); await dft('live40', { on: 0 }); await loadRoutes(); toast('Back on Google only'); sw40(box); });
  };
}
