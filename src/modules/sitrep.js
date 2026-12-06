/* Weather SITREP (frozen 05.12.2026): Patwari reports every 2 hours, the DA prepares, the Tehsildar approves, the DA shares. */
import { $, $$, esc, on, N, dmy, today } from '../core/dom.js';
import { toast, fail, busy, pill, sk, openSheet, closeSheet } from '../core/ui.js';
import { api } from '../core/api.js';
import { recall, keep, stamp, staleMark } from '../core/keep.js';
import { enqueue, queued, onQueue } from '../core/queue.js';
import { me, role } from '../core/session.js';
import { register, go, back, redraw } from '../core/router.js';

const hm12 = t => { if (!t) return ''; const h = Number(String(t).slice(0, 2)), m = String(t).slice(3, 5); return (h % 12 || 12) + ':' + m + ' ' + (h < 12 ? 'AM' : 'PM'); };
const at12 = s => s ? hm12(String(s).slice(11, 16)) : '';
const nowLocal = () => { const d = new Date(Date.now() + 5.5 * 3600e3); return d.toISOString().slice(0, 16); };
export const SUBS = { DISRUPT: [['road', 'Road blocked'], ['power', 'Power off'], ['water', 'Water off'], ['network', 'Network down'], ['other', 'Other service']],
  PUBLIC: [['road_d', 'Road damaged'], ['bridge', 'Bridge damaged'], ['power_d', 'Power line damaged'], ['water_d', 'Water line damaged'], ['other_d', 'Other public property']] };
export const LOSSG = [['Loss of life', [['deaths', 'Deaths'], ['injured', 'Injured'], ['missing', 'Missing']]],
  ['Residential house', [['h_full', 'Fully damaged'], ['h_severe', 'Severely damaged'], ['h_pk', 'Partly (kuccha)'], ['h_pp', 'Partly (pucca)'], ['shed', 'Cattle shed'], ['hut', 'Hut']]],
  ['Livestock', [['ls_dead', 'Died'], ['ls_inj', 'Injured']]], ['Crops', [['crop_k', 'Area damaged (kanal)']]]];
export const sdrfTag = (s) => s === 'SDRF' ? pill('SDRF notified', 'g') : s === 'CHECK' ? pill('Check: state-specific', 'a') : s === 'GENERAL' ? pill('General relief', 'r') : '';

/* ---------- geo-tagged photo from the camera ---------- */
const pos = () => new Promise(res => { if (!navigator.geolocation) return res(null); navigator.geolocation.getCurrentPosition(p => res(p), () => res(null), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }); });
async function bitmap(file) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {
  return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read the photo.')); i.src = URL.createObjectURL(file); }); } }
export async function geoShot(file, label) {
  if (Date.now() - (file.lastModified || 0) > 4 * 60 * 1000) throw new Error('Take the photo now with the camera. Old photos from the gallery are not accepted as proof.');
  const [p, img] = await Promise.all([pos(), bitmap(file)]);
  const max = 1600, s = Math.min(1, max / Math.max(img.width, img.height)), w = Math.round(img.width * s), h = Math.round(img.height * s), c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h);
  const fs = Math.max(16, Math.round(Math.min(w, h) * 0.032)), lines = [label || '', p ? p.coords.latitude.toFixed(6) + ', ' + p.coords.longitude.toFixed(6) + ' (±' + Math.round(p.coords.accuracy) + ' m)' : 'Location not available', dmy(nowLocal().slice(0, 10)) + ' ' + hm12(nowLocal().slice(11, 16)) + ' IST'];
  const bh = Math.round(fs * 1.35 * lines.length + fs); x.fillStyle = 'rgba(0,0,0,0.55)'; x.fillRect(0, h - bh, w, bh); x.fillStyle = '#fff'; x.font = '600 ' + fs + 'px Inter, Arial, sans-serif';
  lines.forEach((t, i) => x.fillText(t, Math.round(fs * 0.7), h - bh + Math.round(fs * 1.25) + Math.round(i * fs * 1.35)));
  return { b64: c.toDataURL('image/jpeg', 0.72), lat: p ? +p.coords.latitude.toFixed(6) : '', lng: p ? +p.coords.longitude.toFixed(6) : '', acc: p ? Math.round(p.coords.accuracy) : '', at: nowLocal().replace('T', ' ') };
}
export function pickPhoto(label, cb, opt) { const i = document.createElement('input'); i.type = 'file'; i.accept = (opt && opt.accept) || 'image/*'; if (!opt || !opt.gallery) i.setAttribute('capture', 'environment');
  i.onchange = async () => { const f = i.files && i.files[0]; if (!f) return; try { cb(opt && opt.raw ? f : await geoShot(f, label)); } catch (e) { fail(e.message); } }; i.click(); }

/* ---------- P1 · Mausam report (Patwari) ---------- */
let ME = null, MET = 0, MEB = false;
register('os-mr', { title: 'Mausam report', async render(el, a, ctx) {
  let ph = a.ph || '', pend = await queued();
  const draw = () => { if (!ctx.alive()) return; const D = ME;
    if (!D) { el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">Loading…</div><h1 class="t">Mausam report</h1></div><div class="cd">${sk(80)}</div></div>`; return; }
    if (!D.phs.length) { el.innerHTML = `<div class="pg nr"><div class="cd er">No halqa is linked to your login. Ask the office.</div></div>`; return; }
    if (!ph || !D.phs.some(p => p.ph_id === ph)) ph = D.phs[0].ph_id; const P = D.phs.find(p => p.ph_id === ph);
    const left = Math.round((new Date(D.cut.replace(' ', 'T') + ':00+05:30') - Date.now()) / 60000), mine = x => x.ph_id === ph;
    el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">${esc(P.name)}${D.event ? ' · ' + esc(D.event) : ''}</div><h1 class="t">Next report ${hm12(D.next.slice(11))}</h1>${stamp(MET, MEB)}
      <div class="sub" style="color:var(--am);font-weight:600;font-size:14px;margin-top:4px">Your entry closes at ${hm12(D.cut.slice(11))}${left > 0 ? ' · ' + left + ' min left' : ''}</div></div>
      ${D.phs.length > 1 ? `<div class="chips">${D.phs.map(p => `<button class="${p.ph_id === ph ? 'on' : ''}" data-ph="${esc(p.ph_id)}">${esc(p.name)}</button>`).join('')}</div>` : ''}
      ${pend ? `<div class="note a">${pend} entr${pend > 1 ? 'ies' : 'y'} saved on this phone, waiting for signal. Phone mein save hai, signal aate hi chala jayega.</div>` : ''}
      <div class="cd st30"><div class="sub">Every 2 hours, Nil included. Har 2 ghante report dein, Nil bhi.</div>
        <button class="btn g w" id="nil" style="height:56px;font-size:16px">Sab theek · Nil report</button>
        <button class="btn o w" data-add="1">+ Kuch hua · damage or disruption</button></div>
      <div class="hd2">Still open<span>goes into every report until restored</span></div>
      <div class="cd pl0">${D.open.filter(mine).map(o => `<div class="pr"><span class="nm"><b>${esc(o.line)}</b><small>${esc(at12(o.at))} · ${dmy(o.at.slice(0, 10)).slice(0, 5)}</small></span><button class="btn s o" data-rest="${esc(o.eid)}">Restored</button></div>`).join('') || '<div class="pr"><span class="nm"><small>Nothing open.</small></span></div>'}</div>
      <div class="hd2">Today</div>
      <div class="cd pl0">${D.today.filter(mine).map(o => `<div class="pr"><span class="nm"><b>${esc(o.line)}</b><small>${esc(at12(o.at))}${o.case_no ? ' · case ' + esc(o.case_no) : ''} · for the ${hm12(o.report_at.slice(11))} report</small></span></div>`).join('') || '<div class="pr"><span class="nm"><small>No entry yet today.</small></span></div>'}</div></div>`; };
  const load = async () => { MEB = true; try { ME = keep('sit36Me', await api('sit36Me', {})); MET = Date.now(); } catch (e) { MEB = false; staleMark(el, false); if (!ME) { el.innerHTML = `<div class="pg nr"><div class="cd er">${esc(e.message)}</div></div>`; return; } fail(e.message); } MEB = false; staleMark(el, false); draw(); };
  if (!ME) { const r = await recall('sit36Me'); if (r) { ME = r.d; MET = r.t; } } staleMark(el, !!ME); MEB = true;
  draw(); load(); onQueue(n => { pend = n; draw(); });
  on(el, '[data-ph]', 'click', b => { ph = b.dataset.ph; draw(); });
  on(el, '[data-add]', 'click', () => go('os-mr-add', { ph }));
  on(el, '#nil', 'click', async b => { b.disabled = true; await enqueue('sit36Save', { kind: 'NIL', ph_id: ph }); toast('Nil report saved'); setTimeout(load, 2500); });
  on(el, '[data-rest]', 'click', b => { const id = b.dataset.rest;
    openSheet(`<h3>Restored at</h3><label class="fld"><span>Date and time</span><input type="datetime-local" id="rt" value="${nowLocal()}"></label><button class="btn w" id="rs" style="margin-top:12px">Mark restored</button>`, s => {
      $('#rs', s).onclick = () => busy($('#rs', s), 'Saving', async () => { await api('sit36Restore', { eid: id, at: $('#rt', s).value.replace('T', ' ') }, { write: 1 }); closeSheet(); toast('Marked restored'); load(); }); }); });
} });

/* ---------- P2–P4 · add an entry ---------- */
register('os-mr-add', { title: 'Add an entry', async render(el, a, ctx) {
  if (!ME) { try { ME = await api('sit36Me', {}); } catch (e) { el.innerHTML = `<div class="pg nr"><div class="cd er">${esc(e.message)}</div></div>`; return; } }
  const P = ME.phs.find(p => p.ph_id === a.ph) || ME.phs[0], who = (me() || {}).name || '';
  const F = { kind: a.kind || '', village_id: P.villages.length === 1 ? P.villages[0].village_id : '', loss: {}, photos: [], when: nowLocal(), sub: '', restored: false };
  const draw = () => { if (!ctx.alive()) return; const vill = `<div class="sub">Village</div><div class="chips">${P.villages.map(v => `<button class="${F.village_id === v.village_id ? 'on' : ''}" data-v="${esc(v.village_id)}">${esc(v.name)}</button>`).join('')}</div>`;
    const photos = `<div class="hd2">Photos<span>${F.kind === 'DAMAGE' ? 'at least 2: whole house + damage; family in front' : 'optional'}</span></div>
      <div class="cd st30">${F.photos.length ? `<div class="sub">${F.photos.length} photo${F.photos.length > 1 ? 's' : ''} taken${F.photos.some(p => !p.lat) ? ' · some without location' : ' · with location'}</div><div style="display:flex;gap:8px;flex-wrap:wrap">${F.photos.map((p, i) => `<img src="${p.b64}" alt="Photo ${i + 1}" style="width:96px;height:96px;object-fit:cover;border-radius:10px">`).join('')}</div>` : ''}
        <button class="btn o w" id="cam">Take photo (camera)</button></div>`;
    if (!F.kind) { el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">${esc(P.name)} · for the ${hm12(ME.next.slice(11))} report</div><h1 class="t">Kya hua?</h1></div>
      ${[['DAMAGE', 'Damage to a family', 'Death, injured, missing · house fully or partly damaged · cattle shed, hut · livestock · crops', 'Goes to the SITREP and opens a relief case'],
         ['DISRUPT', 'Disruption', 'Road blocked · power off · water off · network down · other services', 'Stays open in every report until restored'],
         ['PUBLIC', 'Public property damaged', 'Road, bridge, power line, water line, school or other building', 'Goes to the SITREP (public infrastructure)']].map(k => `<button class="cd" data-k="${k[0]}" style="text-align:left;display:block;width:100%"><b style="font-size:16px">${k[1]}</b><div class="sub" style="margin-top:4px;line-height:1.45">${k[2]}</div><div class="sub" style="color:var(--g);margin-top:6px;font-weight:600">${k[3]}</div></button>`).join('')}
      <p class="ft">One family = one card. Several families hit by the same slide: add a card for each.</p></div>`; return; }
    if (F.kind === 'DAMAGE') { el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">${esc(P.name)} · damage to a family</div><h1 class="t">Damage card</h1></div>${vill}
      <label class="fld"><span>Mohalla / hamlet, exact place</span><input id="place" value="${esc(F.place || '')}"></label>
      <label class="fld"><span>Name of the affected person / head of family</span><input id="name" value="${esc(F.name || '')}"></label>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px"><label class="fld"><span>S/o, W/o, D/o</span><input id="parentage" value="${esc(F.parentage || '')}"></label><label class="fld"><span>Mobile</span><input id="mobile" inputmode="numeric" maxlength="10" value="${esc(F.mobile || '')}"></label></div>
      <label class="fld"><span>When did it happen</span><input type="datetime-local" id="when" value="${esc(F.when)}"></label>
      <div class="sub">Cause</div><div class="chips">${ME.causes.map(c => `<button class="${F.cause === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="hd2">What was lost<span>tap − / +</span></div>
      ${LOSSG.map(g => `<div class="cd" style="padding:8px 14px"><div class="sub">${g[0]}</div>${g[1].map(i => `<div style="display:flex;align-items:center;gap:10px;padding:5px 0"><span style="flex:1;font-size:14.5px;${F.loss[i[0]] ? 'font-weight:600' : ''}">${i[1]}</span><button class="btn s o" data-m="${i[0]}" aria-label="Less">−</button><b style="width:34px;text-align:center">${F.loss[i[0]] || 0}</b><button class="btn s o" data-p="${i[0]}" aria-label="More">+</button></div>`).join('')}</div>`).join('')}
      <label class="fld"><span>Any other loss / remarks</span><input id="remarks" value="${esc(F.remarks || '')}"></label>${photos}
      <button class="btn w" id="save" style="height:54px">Save · goes to the office</button><p class="ft">Saved on your phone first, sent when there is signal.</p></div>`; return; }
    el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">${esc(P.name)}</div><h1 class="t">${F.kind === 'DISRUPT' ? 'Disruption' : 'Public property damaged'}</h1></div>
      <div class="sub">What</div><div class="chips">${SUBS[F.kind].map(s => `<button class="${F.sub === s[0] ? 'on' : ''}" data-s="${s[0]}">${s[1]}</button>`).join('')}</div>${vill}
      <label class="fld"><span>Exact place (road name, near khasra / landmark)</span><input id="place" value="${esc(F.place || '')}"></label>
      <label class="fld"><span>${F.kind === 'DISRUPT' ? 'Since' : 'When'}</span><input type="datetime-local" id="when" value="${esc(F.when)}"></label>
      <label class="fld"><span>Cause, and who is working on it</span><input id="note" value="${esc(F.note || '')}" placeholder="e.g. landslide; PMGSY JE informed, JCB awaited"></label>
      ${F.kind === 'DISRUPT' ? `<div class="sub">Status</div><div class="chips"><button class="${!F.restored ? 'on' : ''}" data-r="0">Still disrupted</button><button class="${F.restored ? 'on' : ''}" data-r="1">Already restored</button></div>` : ''}
      ${photos}<button class="btn w" id="save" style="height:54px">Save · goes to the office</button></div>`; };
  const keep = () => ['place', 'name', 'parentage', 'mobile', 'remarks', 'note', 'when'].forEach(k => { const i = $('#' + k, el); if (i) F[k] = i.value; });
  draw();
  on(el, '[data-k]', 'click', b => { F.kind = b.dataset.k; draw(); window.scrollTo(0, 0); });
  on(el, '[data-v]', 'click', b => { keep(); F.village_id = b.dataset.v; draw(); });
  on(el, '[data-c]', 'click', b => { keep(); F.cause = b.dataset.c; draw(); });
  on(el, '[data-s]', 'click', b => { keep(); F.sub = b.dataset.s; draw(); });
  on(el, '[data-r]', 'click', b => { keep(); F.restored = b.dataset.r === '1'; draw(); });
  on(el, '[data-p]', 'click', b => { keep(); F.loss[b.dataset.p] = (F.loss[b.dataset.p] || 0) + 1; draw(); });
  on(el, '[data-m]', 'click', b => { keep(); F.loss[b.dataset.m] = Math.max(0, (F.loss[b.dataset.m] || 0) - 1); draw(); });
  on(el, '#cam', 'click', () => { keep(); const v = P.villages.find(x => x.village_id === F.village_id); pickPhoto([v ? v.name : '', P.name, who].filter(Boolean).join(' · '), ph => { if (F.photos.length >= 6) return fail('Six photos are enough.'); F.photos.push(ph); draw(); }); });
  on(el, '#save', 'click', async b => { keep();
    if (!F.village_id) return fail('Choose the village.');
    if (F.kind === 'DAMAGE') { if (!String(F.name || '').trim()) return fail('Write the name of the affected person.'); if (!F.cause) return fail('Choose the cause.');
      if (!Object.keys(F.loss).some(k => F.loss[k])) return fail('Tap + on what was lost.'); if (F.photos.length < 2) return fail('Take at least 2 photos: the whole house and the damage.');
      if (F.mobile && String(F.mobile).replace(/\D/g, '').length !== 10) return fail('Mobile must have 10 digits.'); }
    else if (!F.sub) return fail('Choose what happened.');
    if (!String(F.place || '').trim()) return fail('Write the exact place.');
    b.disabled = true; const when = String(F.when || '').replace('T', ' ');
    const data = F.kind === 'DAMAGE' ? { name: F.name.trim(), parentage: F.parentage || '', mobile: F.mobile || '', cause: F.cause, loss: F.loss, remarks: F.remarks || '', hamlet: F.place || '' } : { since: when, note: F.note || '' };
    await enqueue('sit36Save', { kind: F.kind, sub: F.sub, ph_id: P.ph_id, village_id: F.village_id, place: F.place, at: when, data, photos: F.photos, restored: F.restored, restored_at: F.restored ? when : '' });
    toast('Saved · it goes to the office when there is signal'); back(); });
} });

/* ---------- J1 / T1 · the SITREP board (office) ---------- */
register('os-sit', { title: 'SITREP', async render(el, a, ctx) {
  let D = null, R = a.r || '', UT = 0, BZ = true;
  const draw = () => { if (!ctx.alive()) return;
    if (!D) { el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">Weather SITREP</div><h1 class="t">SITREP</h1></div><div class="cd">${sk(90)}</div></div>`; return; }
    const L = D.live, rep = D.rep, st = rep ? rep.status : 'NOT PREPARED', S = rep && rep.snap && rep.snap.cols && ['SUBMITTED', 'APPROVED', 'SHARED'].indexOf(st) >= 0 ? rep.snap : L, rel = (rep && rep.relief) || {};
    const lock = ['APPROVED', 'SHARED'].indexOf(st) >= 0, cut = L.P.cut, T = S.totals || L.totals, past = D.now.slice(0, 16) >= cut;
    const cnt = k => { const v = S.cols[k]; return v === 'Nil' ? 0 : Number(String(v).split(':')[0]) || 0; };
    el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">${esc(D.event || 'Weather SITREP')} · ${dmy(D.R.slice(0, 10))}</div><h1 class="t">SITREP ${hm12(D.R.slice(11))}</h1>${stamp(UT, BZ)}
      <div class="sub" style="margin-top:4px">Period ${hm12(L.P.from.slice(11))}${L.P.from.slice(0, 10) !== D.R.slice(0, 10) ? ' (previous day)' : ''} to ${hm12(D.R.slice(11))} · Patwari entries close ${hm12(cut.slice(11))}</div></div>
      <div class="chips">${[D.R, D.next].filter(Boolean).concat(D.recent.map(x => x.report_at)).filter((x, i, A) => A.indexOf(x) === i).sort().reverse().slice(0, 6).map(x => `<button class="${x === D.R ? 'on' : ''}" data-r="${esc(x)}">${dmy(x.slice(0, 10)).slice(0, 5)} ${hm12(x.slice(11))}</button>`).join('')}</div>
      <div class="note ${st === 'RETURNED' ? 'r' : st === 'SUBMITTED' ? 'a' : st === 'APPROVED' || st === 'SHARED' ? 'g' : ''}"><b>${{ 'NOT PREPARED': 'Not prepared yet', SUBMITTED: 'Prepared · waiting for the Tehsildar', APPROVED: 'Approved · share with DEOC', SHARED: 'Shared', RETURNED: 'Returned by the Tehsildar' }[st] || st}</b>${rep && rep.prep_by ? ` · ${esc(rep.prep_by)} ${at12(rep.prep_at)}` : ''}${rep && rep.appr_at ? ` · approved ${at12(rep.appr_at)}` : ''}${rep && rep.shared_at ? ` · shared ${at12(rep.shared_at)}` : ''}${st === 'RETURNED' && rep.note ? '<br>' + esc(rep.note) : ''}</div>
      <div class="cd pl0">${L.phs.map(p => `<div class="pr"><i class="dot ${p.n ? 'g' : past ? 'r' : 'a'}"></i><span class="nm"><b>${esc(p.name)}</b><small>${p.n ? (p.nil ? 'Nil' : esc(p.lines.join(' · ')) || 'Reported') + ' · ' + at12(p.last) : 'Not reported yet'}</small></span>${!p.n && p.mobile ? `<a class="btn s o" target="_blank" rel="noopener" href="https://wa.me/91${esc(p.mobile)}?text=${encodeURIComponent('Mausam report for the ' + hm12(D.R.slice(11)) + ' SITREP is due by ' + hm12(cut.slice(11)) + '. Please send it in TehsilOS (Mausam report), Nil if nothing happened.')}">Remind</a>` : ''}</div>`).join('')}</div>
      <div class="hd2">This period</div>
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${[['Deaths', T.deaths], ['Injured', T.injured], ['Missing', T.missing], ['Houses', T.houses], ['Roads blocked', cnt('road_b')], ['Power off', cnt('elec')]].map(x => `<div class="cd" style="padding:10px 12px"><b style="font-size:20px">${N(x[1])}</b><div class="sub">${x[0]}</div></div>`).join('')}</div>
      <div class="hd2">Relief and response${lock ? '' : '<span>DA fills</span>'}</div>
      ${[['dist', 'By District Administration'], ['sdrf', 'By SDRF'], ['other', 'By other agencies'], ['dev', 'Other developments needing attention']].map(f => `<label class="fld"><span>${f[1]}</span><input id="rl_${f[0]}" value="${esc(rel[f[0]] || '')}" placeholder="Nil" ${lock || !D.can.prep ? 'disabled' : ''}></label>`).join('')}
      ${S.cols.auto_dev ? `<div class="sub">Added from the Patwari entries: ${esc(S.cols.auto_dev)}</div>` : ''}
      ${!lock && D.can.prep ? `<button class="btn w" id="prep" style="height:54px">${D.can.appr ? 'Prepare and approve' : st === 'SUBMITTED' ? 'Prepare again (update)' : 'Prepare SITREP · send to Tehsildar'}</button>` : ''}
      ${st === 'SUBMITTED' && D.can.appr ? `<div style="display:flex;gap:10px"><button class="btn o" id="ret" style="flex:1">Return</button><button class="btn g" id="ok" style="flex:1.4">Approve</button></div>` : ''}
      ${rep && rep.snap && rep.snap.cols ? `<button class="btn o w" id="sheet">View the sheet (PDF)</button>` : ''}
      ${lock ? `<button class="btn o w" id="wa">Share text on WhatsApp</button>${st === 'APPROVED' ? '<button class="btn w" id="shared">Mark as shared with DEOC</button>' : ''}` : ''}
      ${D.can.prep ? `<details class="cd"><summary style="font-weight:600">Event name and report times</summary><div class="st30" style="margin-top:10px"><label class="fld"><span>Event (e.g. Snowfall 04–06 Dec 2026)</span><input id="ev" value="${esc(D.event)}"></label>
        ${D.can.appr ? `<label class="fld"><span>Report times (24 h, comma)</span><input id="tm" value="${esc(D.times.join(', '))}"></label><label class="fld"><span>Signed by (name)</span><input id="sn" value="${esc(D.sign.name)}"></label><label class="fld"><span>Designation</span><input id="sd" value="${esc(D.sign.desig)}"></label><label class="fld"><span>Phone on the report</span><input id="sp" value="${esc(D.sign.phone)}"></label>` : ''}
        <button class="btn o w" id="evs">Save</button></div></details>` : ''}</div>`; };
  const load = async () => { BZ = true; const cur = !R; try { D = await api('sit36Board', { report_at: R }); if (cur) keep('sit36Board', D); UT = Date.now(); R = D.R; } catch (e) { BZ = false; staleMark(el, false); if (!D) { el.innerHTML = `<div class="pg nr"><div class="cd er">${esc(e.message)}</div></div>`; return; } fail(e.message); } BZ = false; staleMark(el, false); draw(); };
  if (!R) { const r = await recall('sit36Board'); if (r) { D = r.d; UT = r.t; staleMark(el, true); } }
  draw(); load();
  const relief = () => ({ dist: $('#rl_dist', el).value, sdrf: $('#rl_sdrf', el).value, other: $('#rl_other', el).value, dev: $('#rl_dev', el).value });
  on(el, '[data-r]', 'click', b => { R = b.dataset.r; D = null; draw(); load(); });
  on(el, '#prep', 'click', b => busy(b, 'Preparing', async () => { const r = await api('sit36Prepare', { report_at: D.R, relief: relief(), approve: D.can.appr ? 1 : 0 }, { write: 1 }); toast(r.status === 'APPROVED' ? 'Prepared and approved' : 'Sent to the Tehsildar'); await load(); }));
  on(el, '#ok', 'click', b => busy(b, 'Approving', async () => { await api('sit36Decide', { report_at: D.R, ok: 1 }, { write: 1 }); toast('Approved'); await load(); }));
  on(el, '#ret', 'click', () => openSheet(`<h3>Return to the DA</h3><label class="fld"><span>What should change</span><input id="nt"></label><button class="btn w" id="go" style="margin-top:12px">Return</button>`, s => {
    $('#go', s).onclick = () => busy($('#go', s), 'Saving', async () => { await api('sit36Decide', { report_at: D.R, ok: 0, note: $('#nt', s).value }, { write: 1 }); closeSheet(); load(); }); }));
  on(el, '#sheet', 'click', () => sheetWin(D));
  on(el, '#wa', 'click', () => { const t = waText(D); if (navigator.share) navigator.share({ text: t }).catch(() => {}); else window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank'); });
  on(el, '#shared', 'click', b => busy(b, 'Saving', async () => { await api('sit36Shared', { report_at: D.R }, { write: 1 }); toast('Marked as shared'); await load(); }));
  on(el, '#evs', 'click', b => busy(b, 'Saving', async () => { const x = { event: $('#ev', el).value }; if ($('#tm', el)) { x.times = $('#tm', el).value; x.sign = { name: $('#sn', el).value, desig: $('#sd', el).value, phone: $('#sp', el).value }; }
    await api('sit36Event', x, { write: 1 }); toast('Saved'); await load(); }));
} });

function waText(D) { const s = D.rep.snap, c = s.cols, T = s.totals, rel = D.rep.relief || {}, bits = [];
  if (T.deaths) bits.push(T.deaths + ' death' + (T.deaths > 1 ? 's' : '')); if (T.injured) bits.push(T.injured + ' injured'); if (T.missing) bits.push(T.missing + ' missing');
  if (c.houses !== 'Nil') bits.push('houses: ' + c.houses); [['road_b', 'road blocked'], ['elec', 'power off'], ['water_d', 'water off'], ['comm', 'network down']].forEach(k => { if (c[k[0]] !== 'Nil') bits.push(c[k[0]].split(':')[0] + ' ' + k[1]); });
  return `SITREP Tehsil Kastigarh, ${dmy(D.R.slice(0, 10))}, ${hm12(D.R.slice(11))}: ` + (bits.length ? bits.join('; ') + '.' : 'Nil. No incident, damage or disruption reported.') + (rel.dist ? ' Relief: ' + rel.dist + '.' : '') + ' Sheet attached.'; }

/** S1 · the DMRRR sheet in a new tab, ready to print or save as PDF */
function sheetWin(D) { const s = D.rep.snap, c = s.cols, rel = D.rep.relief || {}, sg = D.sign, T = s.totals, nil = v => esc(v || 'Nil');
  const th = 'border:1px solid #333;padding:5px 4px;font-weight:700;font-size:9px;background:#EDEFF2;text-align:center;overflow-wrap:anywhere;hyphens:auto', td = 'border:1px solid #333;padding:5px 4px;font-size:10px;text-align:center;vertical-align:top;overflow-wrap:anywhere';
  const cols = ['Deaths', 'Injured', 'Missing Persons', 'Residential Houses', 'Roads', 'Bridges', 'Power Supply Networks', 'Water Supply Networks', 'Other Essential Services', 'Road Blockages', 'Electricity Disruption', 'Water Supply Disruption', 'Communication Disruption', 'Other Critical Services', 'By District Administration', 'By SDRF', 'By Other Response Agencies'];
  const vals = [c.deaths, c.injured, c.missing, c.houses, c.roads, c.bridges, c.power_n, c.water_n, c.other_n, c.road_b, c.elec, c.water_d, c.comm, c.other_d, rel.dist, rel.sdrf, rel.other, [rel.dev, c.auto_dev].filter(Boolean).join('; ')];
  const P = s.P, prev = P.from.slice(0, 10) !== D.R.slice(0, 10);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>SITREP ${esc(D.R)}</title><style>@page{size:A4 landscape;margin:10mm}body{font-family:Arial,Helvetica,sans-serif;color:#000;margin:0}table{border-collapse:collapse;width:100%;table-layout:fixed}</style></head><body>
    <div style="text-align:center;line-height:1.35"><div style="font-weight:700;font-size:14px">GOVERNMENT OF JAMMU &amp; KASHMIR</div><div style="font-weight:700;font-size:12px">DIRECTORATE OF DISASTER MANAGEMENT | DMRRR</div><div style="font-weight:700;font-size:14px;margin-top:4px">SIX-HOURLY WEATHER-RELATED SITUATION REPORT (SITREP)</div></div>
    <div style="display:flex;justify-content:space-between;font-size:11px;margin:8px 0 4px"><span><b>REPORTING SCHEDULE:</b> ${D.times.map(hm12).join(' | ')}</span><span>Reporting period: ${hm12(P.from.slice(11))}${prev ? ' (previous day)' : ''} to ${hm12(D.R.slice(11))}</span></div>
    <div style="display:flex;gap:28px;font-size:11.5px;margin-bottom:6px"><span><b>Reporting Date:</b> ${dmy(D.R.slice(0, 10))}</span><span><b>Reporting Time:</b> ${hm12(D.R.slice(11))}</span>${D.rep.event ? `<span><b>Event:</b> ${esc(D.rep.event)}</span>` : ''}</div>
    <table><thead><tr><th rowspan="2" style="${th};width:30px">S. No.</th><th rowspan="2" style="${th};width:62px">Tehsil</th><th colspan="4" style="${th}">Loss</th><th colspan="5" style="${th}">Public Infrastructure – Damage</th><th colspan="5" style="${th}">Disruption</th><th colspan="3" style="${th}">Relief / Response Measures</th><th rowspan="2" style="${th};width:92px">Other Significant Developments / Issues Requiring Attention</th></tr>
      <tr>${cols.map(x => `<th style="${th}">${x}</th>`).join('')}</tr></thead>
      <tbody><tr><td style="${td};font-weight:700" colspan="2">TOTAL</td><td style="${td}">${T.deaths}</td><td style="${td}">${T.injured}</td><td style="${td}">${T.missing}</td><td style="${td}">${T.houses}</td>${('<td style="' + td + '"></td>').repeat(14)}</tr>
      <tr><td style="${td}">1</td><td style="${td}">Kastigarh</td>${vals.map(v => `<td style="${td}">${nil(v)}</td>`).join('')}</tr></tbody></table>
    <div style="font-size:11px;line-height:1.5;margin-top:10px"><b>CERTIFICATE</b><br>Certified that the information furnished in this report has been collected from the concerned field agencies/departments and duly verified by the District Administration. The report reflects the position as on the reporting cut-off time. The information is factual and accurate to the best of our knowledge. NIL has been indicated wherever no incident, damage or disruption has been reported.</div>
    <div style="display:flex;justify-content:flex-end;font-size:11.5px;text-align:right;line-height:1.5;margin-top:14px"><div>${esc(sg.name)}<br>${esc(sg.desig)}${sg.phone ? '<br>' + esc(sg.phone) : ''}<br>${dmy(D.R.slice(0, 10)).replace(/-/g, '/')}, ${hm12(D.R.slice(11))}</div></div>
    <script>setTimeout(function(){window.print()},400)<\/script></body></html>`;
  const w = window.open('', '_blank'); if (!w) return fail('Allow pop-ups to open the sheet.'); w.document.open(); w.document.write(html); w.document.close(); }
