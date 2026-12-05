/* Server update from the phone (Tehsildar only): the server reads the new code from the private GitHub repo and updates itself. */
import { esc } from '../core/dom.js';
import { toast, busy, sk } from '../core/ui.js';
import { api } from '../core/api.js';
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
  const up = el.querySelector('#up'); if (up) up.onclick = () => busy(up, 'Updating… about 30 s', async () => { const r = await api('srvUpd24', { apply: 1 }, { timeout: 120000 }); toast('Server updated to ' + r.latest); setTimeout(redraw, 1500); });
} });
