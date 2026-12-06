/* Relief cases (frozen 05.12.2026): every damage entry opens a case; the Patwari and the office complete it. */
import { $, $$, esc, on, N, dmy, today } from '../core/dom.js';
import { toast, fail, busy, pill, sk, openSheet, closeSheet } from '../core/ui.js';
import { api } from '../core/api.js';
import { recall, keep, stamp, staleMark } from '../core/keep.js';
import { role } from '../core/session.js';
import { register, go, redraw } from '../core/router.js';
import { pickPhoto, sdrfTag, LOSSG } from './sitrep.js';

const ST = { REPORTED: ['Particulars missing', 'a'], COMPLETE: ['Particulars complete', 'b'], SENT: ['Sent to DC', 'g'], SANCTIONED: ['Sanctioned', 'g'], PAID: ['Relief paid', 'g'], CLOSED: ['Closed', ''] };
const stPill = s => pill((ST[s] || [s])[0], (ST[s] || [])[1]);
const daysSince = d => d ? Math.max(0, Math.floor((Date.now() - new Date(String(d).slice(0, 10) + 'T00:00:00+05:30')) / 864e5)) : 0;
const ago = d => { const n = daysSince(d); return n === 0 ? 'today' : n === 1 ? '1 day' : n + ' days'; };
const TYPES = { house: 'House', shed: 'Cattle shed', death: 'Death', missing: 'Missing', injury: 'Injury', livestock: 'Livestock', crops: 'Crops' };
/* Aadhaar check digit (Verhoeff) */
const VD = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const VP = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export const aadhaarOk = a => { a = String(a || '').replace(/\s/g, ''); if (!/^[2-9]\d{11}$/.test(a)) return false; let c = 0; a.split('').reverse().forEach((d, i) => c = VD[c][VP[i % 8][Number(d)]]); return c === 0; };

/* ---------- C1 · the register ---------- */
register('os-rel', { title: 'Relief cases', async render(el, a, ctx) {
  let D = null, T = 0, BZ = true, f = a.f || 'all';
  const FL = [['all', 'All'], ['miss', 'Particulars missing'], ['await', 'Awaiting documents'], ['ready', 'Ready to send'], ['sent', 'Sent'], ['done', 'Sanctioned / paid']];
  const pass = (c) => f === 'all' ? ['CLOSED'].indexOf(c.status) < 0 : f === 'miss' ? c.status === 'REPORTED' : f === 'await' ? c.docs.awaited.length > 0 && ['REPORTED', 'COMPLETE'].indexOf(c.status) >= 0
    : f === 'ready' ? c.status === 'COMPLETE' && !c.docs.missing.length : f === 'sent' ? c.status === 'SENT' : ['SANCTIONED', 'PAID', 'CLOSED'].indexOf(c.status) >= 0;
  const draw = () => { if (!ctx.alive()) return;
    if (!D) { el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">Relief cases</div><h1 class="t">Damage register</h1></div><div class="cd">${sk(120)}</div></div>`; return; }
    const R = D.rows.filter(pass), n = k => D.rows.filter(c => { const o = f; f = k; const r = pass(c); f = o; return r; }).length;
    el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">Relief cases · every damage reported by a Patwari opens one</div><h1 class="t">Damage register</h1>${stamp(T, BZ)}</div>
      <div class="chips">${FL.map(x => `<button class="${f === x[0] ? 'on' : ''}" data-f="${x[0]}">${x[1]} ${n(x[0])}</button>`).join('')}</div>
      <div class="cd pl0">${R.map(c => `<button class="pr" data-c="${esc(c.case_no)}" style="display:block"><div style="display:flex;justify-content:space-between;gap:8px"><b>${esc(c.case_no)} · ${esc(c.name || '(no name)')}</b>${stPill(c.status)}</div>
        <small style="display:block;margin-top:2px">${esc(c.village)} · ${esc(c.types.map(t => TYPES[t] || t).join(', ') || '–')} · ${dmy(String(c.incident_at).slice(0, 10)).slice(0, 5)} · ${ago(c.incident_at)}</small>
        <i style="display:block;height:6px;background:#EEF1EE;border-radius:99px;margin-top:8px;overflow:hidden"><u style="display:block;height:6px;width:${c.docs.req ? Math.round(c.docs.done / c.docs.req * 100) : 0}%;background:var(--g)"></u></i>
        <small style="display:block;margin-top:4px">${c.docs.done} of ${c.docs.req} documents${c.docs.awaited.length ? ' · awaited: ' + esc(c.docs.awaited.map(x => x.label.split(' (')[0] + (x.from ? ' (' + x.from + ')' : '')).join(', ')) : ''}${c.miss.length ? ' · missing: ' + esc(c.miss.join(', ')) : ''}</small>
        ${c.dup ? `<small style="display:block;color:var(--rd);font-weight:600">Possible duplicate: ${esc(c.dup)}</small>` : ''}</button>`).join('') || '<div class="pr"><span class="nm"><small>No cases here.</small></span></div>'}</div>
      ${D.office ? `<div class="hd2">Lists for the DC office</div><div class="cd st30"><button class="btn o w" data-x="list">Consolidated damage list (Excel)</button><button class="btn o w" data-x="dbt">Beneficiary list for DBT (Excel)</button>
        <div class="sub">Both use the cases shown in the filter above. The beneficiary list has full account numbers: send it only to the DC office.</div></div>` : ''}</div>`; };
  const load = async () => { BZ = true; try { D = keep('rel36', await api('rel36List', {})); T = Date.now(); } catch (e) { BZ = false; staleMark(el, false); if (!D) { el.innerHTML = `<div class="pg nr"><div class="cd er">${esc(e.message)}</div></div>`; return; } fail(e.message); } BZ = false; staleMark(el, false); draw(); };
  { const r = await recall('rel36'); if (r) { D = r.d; T = r.t; staleMark(el, true); } }
  draw(); load();
  on(el, '[data-f]', 'click', b => { f = b.dataset.f; draw(); });
  on(el, '[data-c]', 'click', b => go('os-rel-case', { id: b.dataset.c }));
  on(el, '[data-x]', 'click', b => busy(b, 'Making', async () => { const ids = D.rows.filter(pass).map(c => c.case_no); if (!ids.length) return fail('No cases in this filter.');
    const X = await api('rel36Export', { cases: ids, what: b.dataset.x }, { timeout: 60000 }); await xlsx(X, b.dataset.x); }));
} });
async function xlsx(X, what) {
  if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'lib/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the Excel tool.')); document.head.appendChild(s); });
  let rows;
  if (what === 'dbt') rows = [['S.No.', 'Case no.', 'Village', 'Name of beneficiary (payee)', 'Affected person', 'Account number', 'IFSC', 'Bank / branch', 'Nature of loss', 'Cause', 'SDRF / general']].concat(X.rows.map((r, i) => [i + 1, r.case_no, r.village, r.payee, r.name, r.acct, r.ifsc, r.bank, lossText(r), r.cause, r.sdrf]));
  else rows = [['Damage Report in respect of Tehsil ' + X.tehsil], ['S.No.', 'Tehsil', 'Village', 'Date of Incident', 'Name of Sufferer', 'Mobile Number', 'Deaths', 'Injuries', 'Fully / Severely Houses', 'Partially (Kuccha)', 'Partially (Pucca)', 'Cattle Shed', 'Huts', 'Live stock Death', 'Livestock Injured', 'Crops Damaged (ha)', 'Any other Loss', 'Remarks']]
    .concat(X.rows.map((r, i) => [i + 1, X.tehsil, r.village, dmy(r.date), r.name, r.mobile || 'Nil', ...['deaths', 'injured', 'h_full', 'h_pk', 'h_pp', 'shed', 'hut', 'ls_dead', 'ls_inj', 'crop_ha'].map(k => Number(r[k]) || 'Nil'), r.other || 'Nil', r.case_no + (r.cause ? ' · ' + r.cause : '')]));
  const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.aoa_to_sheet(rows), what === 'dbt' ? 'Beneficiaries' : 'Damage report');
  window.XLSX.writeFile(wb, (what === 'dbt' ? 'Relief beneficiaries ' : 'Damage report Kastigarh ') + today() + '.xlsx'); }
const lossText = r => [['deaths', 'death'], ['injured', 'injured'], ['h_full', 'house fully/severely damaged'], ['h_pk', 'house partly (kuccha)'], ['h_pp', 'house partly (pucca)'], ['shed', 'cattle shed'], ['hut', 'hut'], ['ls_dead', 'livestock died'], ['ls_inj', 'livestock injured'], ['crop_ha', 'ha crops']]
  .filter(x => Number(r[x[0]])).map(x => r[x[0]] + ' ' + x[1]).join(', ');

/* ---------- C2 · the case file ---------- */
register('os-rel-case', { title: 'Relief case', async render(el, a, ctx) {
  let D = null, C = null, F = null, dirty = false, show = {};
  const fld = (id, label, val, extra) => `<label class="fld"><span>${label}</span><input id="${id}" value="${esc(val == null ? '' : val)}" ${extra || ''}></label>`;
  const chips = (key, opts, cur) => `<div class="chips">${opts.map(o => `<button class="${cur === o[0] ? 'on' : ''}" data-ch="${key}" data-val="${esc(o[0])}">${o[1]}</button>`).join('')}</div>`;
  const draw = () => { if (!ctx.alive()) return;
    if (!C) { el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">Relief case</div><h1 class="t">${esc(a.id || '')}</h1></div><div class="cd">${sk(200)}</div></div>`; return; }
    const p = F.person, y = F.payee, L = F.loss, T = L.types || [], K = L.counts || {}, H = L.house || {}, lock = ['SENT', 'SANCTIONED', 'PAID', 'CLOSED'].indexOf(C.status) >= 0 && !D.admin;
    const docs = C.docsAll || {}, dk = Object.keys(docs);
    el.innerHTML = `<div class="pg nr st30"><div class="hd0"><div class="sub">${esc(C.case_no)} · ${esc(C.village)} · reported ${dmy(String(C.created_at).slice(0, 10))}</div><h1 class="t">${esc(p.name || 'Relief case')}</h1>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${stPill(C.status)}${sdrfTag(F.sdrf)}${C.follow === 'Y' ? pill('Documents to follow', 'a') : ''}</div></div>
      ${C.dup ? `<div class="note r">Possible duplicate: ${esc(C.dup)}. Check before sending.</div>` : ''}
      ${C.miss.length ? `<div class="note a">Still needed: ${esc(C.miss.join(', '))}</div>` : ''}
      ${lock ? '<div class="note">This case has gone to the DC office. Only the Tehsildar can change it.</div>' : ''}
      <div class="hd2">Incident</div><div class="cd st30">
        ${fld('event', 'Event', F.event, lock ? 'disabled' : '')}
        <label class="fld"><span>Cause</span><select id="cause" ${lock ? 'disabled' : ''}><option value="">Choose</option>${D.causes.map(c => `<option ${F.cause === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <div class="sub">${F.sdrf === 'SDRF' ? 'A notified disaster under SDRF.' : F.sdrf === 'CHECK' ? 'Check whether J&K has notified this as a state-specific disaster; otherwise it goes as general relief.' : F.sdrf === 'GENERAL' ? 'Not a notified disaster: this goes as a general relief case.' : ''}</div>
        <div style="display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:10px">${fld('incident_at', 'Date and time', String(F.incident_at || '').slice(0, 16).replace(' ', 'T'), 'type="datetime-local"' + (lock ? ' disabled' : ''))}
        <label class="fld"><span>Village</span><select id="village_id" ${lock ? 'disabled' : ''}>${D.villages.map(v => `<option value="${esc(v.village_id)}" ${F.village_id === v.village_id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label></div>
        ${fld('place', 'Mohalla / hamlet, exact place', F.place, lock ? 'disabled' : '')}</div>
      <div class="hd2">Affected person / head of family</div><div class="cd st30">
        ${fld('p_name', 'Name', p.name)}${fld('p_parentage', 'S/o, W/o, D/o', p.parentage)}
        <div class="sub">Gender</div>${chips('gender', [['M', 'Male'], ['F', 'Female'], ['O', 'Other']], p.gender)}
        <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('p_dob', 'Date of birth', p.dob, 'type="date"')}${fld('p_age', 'or age (years)', p.age, 'inputmode="numeric"')}</div>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('p_mobile', 'Mobile', p.mobile, 'inputmode="numeric" maxlength="10"')}${fld('p_mobile2', 'Alternate mobile', p.mobile2, 'inputmode="numeric" maxlength="10"')}</div>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('p_house_no', 'House no.', p.house_no)}${fld('p_members', 'Family members', p.members, 'inputmode="numeric"')}</div>
        ${fld('p_hamlet', 'Mohalla / hamlet', p.hamlet)}${fld('p_panchayat', 'Panchayat', p.panchayat)}${fld('p_ration', 'Ration card no.', p.ration)}
        <div class="sub">Aadhaar ${C.aadhaar ? `· on file: <b>${esc(C.aadhaar)}</b>${D.office ? ` <button class="lk" data-rv="aadhaar">Reveal</button>` : ''}` : '· not yet entered'}</div>
        ${fld('aadhaar', C.aadhaar ? 'Replace Aadhaar (12 digits)' : 'Aadhaar number (12 digits)', '', 'inputmode="numeric" maxlength="14" autocomplete="off"')}</div>
      <div class="hd2">Payee (bank)<span>${T.indexOf('death') >= 0 ? 'the legal heir who will be paid' : 'usually the head of family'}</span></div><div class="cd st30">
        ${fld('y_holder', 'Account holder name', y.holder)}${fld('y_relation', 'Relation to the affected person', y.relation, 'placeholder="Self / wife / son…"')}
        <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('y_bank', 'Bank', y.bank)}${fld('y_branch', 'Branch', y.branch)}</div>${fld('y_ifsc', 'IFSC', y.ifsc, 'autocapitalize="characters" maxlength="11"')}
        <div class="sub">Account ${C.acct ? `· on file: <b>${esc(C.acct)}</b>${D.office ? ` <button class="lk" data-rv="acct">Reveal</button>` : ''}` : '· not yet entered'}</div>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('acct', C.acct ? 'Replace account no.' : 'Account no.', '', 'inputmode="numeric" autocomplete="off"')}${fld('acct2', 'Account no. again', '', 'inputmode="numeric" autocomplete="off"')}</div></div>
      <div class="hd2">Loss</div><div class="cd st30">
        ${LOSSG.map(g => `<div class="sub">${g[0]}</div>${g[1].map(i => `<div style="display:flex;align-items:center;gap:10px"><span style="flex:1;font-size:14px;${K[i[0]] ? 'font-weight:600' : ''}">${i[1]}</span><button class="btn s o" data-m="${i[0]}" aria-label="Less">−</button><b style="width:30px;text-align:center">${K[i[0]] || 0}</b><button class="btn s o" data-p="${i[0]}" aria-label="More">+</button></div>`).join('')}`).join('')}
        ${T.indexOf('house') >= 0 || T.indexOf('shed') >= 0 ? `<div class="hd2">House</div><div class="sub">Type</div>${chips('h_type', [['pucca', 'Pucca'], ['kutcha', 'Kutcha'], ['hut', 'Hut']], H.type)}
          <div class="sub">Extent of damage</div>${chips('h_extent', [['full', 'Fully damaged / destroyed'], ['severe', 'Severely damaged'], ['partly', 'Partly damaged']], H.extent)}
          ${H.extent === 'partly' ? `${fld('h_pct', 'Estimated damage %', H.pct, 'inputmode="numeric"')}${Number(H.pct) && Number(H.pct) < 15 ? '<div class="note a">Below 15%: not eligible as a partly damaged house under the norms.</div>' : ''}` : ''}
          <div class="sub">Lived in by the family</div>${chips('h_lived', [['Y', 'Yes, their dwelling'], ['N', 'No']], H.lived)}<div class="sub">Occupant</div>${chips('h_tenure', [['owner', 'Owner'], ['tenant', 'Tenant']], H.tenure)}
          <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('h_rooms', 'Rooms / storeys affected', H.rooms)}${fld('h_khasra', 'Khasra of the house land', H.khasra)}</div>${fld('h_desc', 'What is damaged', H.desc)}
          <div class="sub">Household goods</div>${chips('goods', [['Y', 'Washed away / inundated over 2 days'], ['N', 'No']], L.goods)}` : ''}
        ${T.indexOf('death') >= 0 ? `<div class="hd2">Deceased</div>${fld('d_name', 'Name', (L.death || {}).name)}<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('d_age', 'Age', (L.death || {}).age)}${fld('d_date', 'Date of death', (L.death || {}).date, 'type="date"')}</div>${fld('d_place', 'Place and how it happened', (L.death || {}).place)}` : ''}
        ${T.indexOf('missing') >= 0 ? `<div class="hd2">Missing person</div>${fld('ms_name', 'Name', (L.missing || {}).name)}${fld('ms_seen', 'Last seen (date, place)', (L.missing || {}).seen)}` : ''}
        ${T.indexOf('injury') >= 0 ? `<div class="hd2">Injury</div>${fld('i_hosp', 'Hospital', (L.injury || {}).hosp)}<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('i_adm', 'Admitted on', (L.injury || {}).adm, 'type="date"')}${fld('i_dis', 'Discharged on', (L.injury || {}).dis, 'type="date"')}</div>${fld('i_disab', 'Disability % (if any)', (L.injury || {}).disab, 'inputmode="numeric"')}` : ''}
        ${T.indexOf('livestock') >= 0 ? `<div class="hd2">Livestock</div>${fld('l_kind', 'Species and number (e.g. 2 goats, 1 cow)', (L.livestock || {}).kind)}${fld('l_tag', 'Ear tag nos. (if any)', (L.livestock || {}).tag)}` : ''}
        ${T.indexOf('crops') >= 0 ? `<div class="hd2">Crops / land</div><div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('c_khasra', 'Khasra nos.', (L.crops || {}).khasra)}${fld('c_crop', 'Crop', (L.crops || {}).crop)}</div>
          <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px">${fld('c_pct', 'Loss %', (L.crops || {}).pct, 'inputmode="numeric"')}${fld('c_hold', 'Total holding (kanal)', (L.crops || {}).hold, 'inputmode="numeric"')}</div>${Number((L.crops || {}).pct) && Number((L.crops || {}).pct) < 33 ? '<div class="note a">Below 33% loss: not eligible under the norms.</div>' : ''}` : ''}
        ${fld('other', 'Any other loss / remarks', L.other)}</div>
      ${T.indexOf('death') >= 0 ? `<div class="hd2">Legal heirs<span>tick the one who will be paid</span></div><div class="cd st30">${(F.heirs || []).map((h, i) => `<div class="cd" style="padding:10px 12px"><div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px">${fld('hn' + i, 'Name', h.name)}${fld('hr' + i, 'Relation', h.relation)}${fld('ha' + i, 'Age', h.age)}</div>
          ${fld('hx' + i, h.aadhaar ? 'Aadhaar on file ' + h.aadhaar + ' (type to replace)' : 'Aadhaar (12 digits)', '', 'inputmode="numeric" maxlength="14" autocomplete="off"')}
          <div style="display:flex;justify-content:space-between;margin-top:6px"><button class="btn s ${h.payee ? '' : 'o'}" data-pay="${i}">${h.payee ? 'Will be paid' : 'Pay this heir'}</button>${h.aadhaar && D.office ? `<button class="lk" data-rv="heir:${i}">Reveal Aadhaar</button>` : ''}<button class="lk" data-hdel="${i}" style="color:var(--rd)">Remove</button></div></div>`).join('')}
        <button class="btn o w" id="hadd">+ Add a legal heir</button></div>` : ''}
      <div class="hd2">Photos<span>${(C.photos || []).length} on file</span></div><div class="cd st30">${show.ph ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${(C.photos || []).map((x, i) => `<img data-img="${esc(x.id)}" alt="Photo ${i + 1}" style="width:96px;height:96px;object-fit:cover;border-radius:10px;background:#EEF1EE">`).join('')}</div>` : (C.photos || []).length ? '<button class="btn o w" id="shph">Show photos</button>' : ''}
        <button class="btn o w" id="cam">Add photo (camera)</button></div>
      <div class="hd2">Documents<span>${C.docs.done} of ${C.docs.req} required</span></div><div class="cd pl0">${dk.map(k => { const d = docs[k]; return `<div class="pr" style="display:block">
        <div style="display:flex;justify-content:space-between;gap:8px"><b style="font-size:14px">${esc(d.label)}${d.req ? '' : ' <small>(if applicable)</small>'}</b>${d.state === 'RECEIVED' ? pill('Received', 'g') : d.state === 'AWAITED' ? pill('Awaited', 'a') : d.state === 'NA' ? pill('Not needed', '') : pill('Pending', 'r')}</div>
        <small style="display:block">${d.state === 'AWAITED' ? 'From ' + esc(d.from) + ' · asked ' + dmy(d.asked).slice(0, 5) + (d.due ? ' · expected ' + dmy(d.due).slice(0, 5) : '') + ' · ' + ago(d.asked) : d.state === 'NA' ? esc(d.reason) : ''}${(d.files || []).length ? (d.state === 'AWAITED' ? ' · ' : '') + d.files.length + ' file' + (d.files.length > 1 ? 's' : '') : ''}</small>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn s o" data-dcam="${k}">Photo</button><button class="btn s o" data-dfile="${k}">PDF / file</button><button class="btn s o" data-dawait="${k}">Awaited</button><button class="btn s o" data-dna="${k}">Not needed</button>${(d.files || []).map((x, i) => `<button class="btn s o" data-open="${esc(x.id)}">View ${i + 1}</button>`).join('')}</div></div>`; }).join('')}
        <div class="pr"><button class="lk" id="dadd">+ Add another document</button></div></div>
      ${!lock ? '<button class="btn w" id="save" style="height:54px">Save particulars</button>' : ''}
      ${D.office ? `<div class="hd2">Progress</div><div class="cd st30">${(C.steps || []).map(s => `<div class="sub"><b>${esc((ST[s.s] || [s.s])[0])}</b> · ${dmy(String(s.at).slice(0, 10))}${s.no ? ' · no. ' + esc(s.no) : ''}${s.date ? ' dated ' + dmy(s.date) : ''}${s.note ? ' · ' + esc(s.note) : ''}</div>`).join('')}
        <div style="display:flex;gap:6px;flex-wrap:wrap">${['COMPLETE', 'REPORTED'].indexOf(C.status) >= 0 ? `<button class="btn s" data-st="SENT">Sent to DC</button>${D.admin ? '<button class="btn s o" data-st="SENTF">Send now, documents to follow</button>' : ''}` : ''}
        ${C.status === 'SENT' ? '<button class="btn s" data-st="SANCTIONED">Sanctioned</button>' : ''}${C.status === 'SANCTIONED' ? '<button class="btn s" data-st="PAID">Relief paid</button>' : ''}${D.admin && C.status !== 'CLOSED' ? '<button class="btn s o" data-st="CLOSED">Close case</button>' : ''}</div></div>` : ''}</div>`;
    if (show.ph) $$('[data-img]', el).forEach(async im => { try { const f = await api('rel36File', { id: im.dataset.img }, { timeout: 60000 }); im.src = 'data:' + f.mime + ';base64,' + f.b64; } catch (e) {} });
  };
  const collect = () => { const v = id => { const i = $('#' + id, el); return i ? i.value.trim() : undefined; }, out = {};
    if (v('event') !== undefined && !$('#event', el).disabled) Object.assign(out, { event: v('event'), cause: v('cause'), place: v('place'), village_id: v('village_id'), incident_at: (v('incident_at') || '').replace('T', ' ') });
    out.person = Object.assign({}, F.person, { name: v('p_name'), parentage: v('p_parentage'), dob: v('p_dob'), age: v('p_age'), mobile: v('p_mobile'), mobile2: v('p_mobile2'), house_no: v('p_house_no'), members: v('p_members'), hamlet: v('p_hamlet'), panchayat: v('p_panchayat'), ration: v('p_ration') });
    out.payee = Object.assign({}, F.payee, { holder: v('y_holder'), relation: v('y_relation'), bank: v('y_bank'), branch: v('y_branch'), ifsc: (v('y_ifsc') || '').toUpperCase() });
    const L = JSON.parse(JSON.stringify(F.loss)); L.house = Object.assign({}, L.house, { pct: v('h_pct') != null ? v('h_pct') : (L.house || {}).pct, rooms: v('h_rooms'), khasra: v('h_khasra'), desc: v('h_desc') });
    if (v('d_name') !== undefined) L.death = { name: v('d_name'), age: v('d_age'), date: v('d_date'), place: v('d_place') };
    if (v('ms_name') !== undefined) L.missing = { name: v('ms_name'), seen: v('ms_seen') };
    if (v('i_hosp') !== undefined) L.injury = { hosp: v('i_hosp'), adm: v('i_adm'), dis: v('i_dis'), disab: v('i_disab') };
    if (v('l_kind') !== undefined) L.livestock = { kind: v('l_kind'), tag: v('l_tag') };
    if (v('c_khasra') !== undefined) L.crops = { khasra: v('c_khasra'), crop: v('c_crop'), pct: v('c_pct'), hold: v('c_hold') };
    L.other = v('other'); out.loss = L;
    (F.heirs || []).forEach((h, i) => { if (v('hn' + i) !== undefined) { h.name = v('hn' + i); h.relation = v('hr' + i); h.age = v('ha' + i); const x = v('hx' + i); if (x) h.aadhaar = x; } });
    if ((F.loss.types || []).indexOf('death') >= 0) out.heirs = F.heirs;
    const ad = (v('aadhaar') || '').replace(/\s/g, ''); if (ad) out.aadhaar = ad;
    const ac = (v('acct') || '').replace(/\s/g, ''); if (ac) { out.acct = ac; out.acct2 = (v('acct2') || '').replace(/\s/g, ''); }
    return out; };
  const keep = () => { const o = collect(); ['event', 'cause', 'place', 'village_id', 'incident_at'].forEach(k => { if (o[k] !== undefined) F[k] = o[k]; }); F.person = o.person; F.payee = o.payee; F.loss = o.loss; if (o.heirs) F.heirs = o.heirs; dirty = true; };
  const set = c => { C = c; F = { event: c.event, cause: c.cause, sdrf: c.sdrf, village_id: c.village_id, place: c.place, incident_at: c.incident_at, person: Object.assign({}, c.person), payee: Object.assign({}, c.payee), loss: JSON.parse(JSON.stringify(c.loss || {})), heirs: (c.heirs || []).map(h => Object.assign({}, h, { aadhaar: h.aadhaar || '' })) }; dirty = false; };
  const load = async () => { try { D = await api('rel36Get', { case_no: a.id }); set(D.c); } catch (e) { el.innerHTML = `<div class="pg nr"><div class="cd er">${esc(e.message)}</div></div>`; return; } draw(); };
  draw(); load();
  on(el, '[data-ch]', 'click', b => { keep(); const k = b.dataset.ch, v = b.dataset.val;
    if (k === 'gender') F.person.gender = v; else if (k === 'goods') F.loss.goods = v; else { F.loss.house = F.loss.house || {}; F.loss.house[{ h_type: 'type', h_extent: 'extent', h_lived: 'lived', h_tenure: 'tenure' }[k]] = v; } draw(); });
  on(el, '[data-p]', 'click', b => { keep(); F.loss.counts = F.loss.counts || {}; F.loss.counts[b.dataset.p] = (Number(F.loss.counts[b.dataset.p]) || 0) + 1; F.loss.types = typesOf(F.loss.counts); draw(); });
  on(el, '[data-m]', 'click', b => { keep(); F.loss.counts = F.loss.counts || {}; F.loss.counts[b.dataset.m] = Math.max(0, (Number(F.loss.counts[b.dataset.m]) || 0) - 1); F.loss.types = typesOf(F.loss.counts); draw(); });
  on(el, '#hadd', 'click', () => { keep(); F.heirs.push({ name: '', relation: '', age: '', aadhaar: '', payee: !F.heirs.length }); draw(); });
  on(el, '[data-hdel]', 'click', b => { keep(); F.heirs.splice(Number(b.dataset.hdel), 1); draw(); });
  on(el, '[data-pay]', 'click', b => { keep(); F.heirs.forEach((h, i) => h.payee = i === Number(b.dataset.pay)); draw(); });
  on(el, '[data-rv]', 'click', b => busy(b, '…', async () => { const r = await api('rel36Reveal', { case_no: C.case_no, what: b.dataset.rv }); openSheet(`<h3>Full number</h3><p style="font-size:22px;font-weight:700;letter-spacing:1px">${esc(String(r.v).replace(/(\d{4})(?=\d)/g, '$1 '))}</p><p class="sub">This view is logged. Do not share it on WhatsApp.</p><button class="btn w" id="x">Close</button>`, s => { $('#x', s).onclick = () => closeSheet(); }); }));
  on(el, '#shph', 'click', () => { keep(); show.ph = 1; draw(); });
  on(el, '[data-img]', 'click', im => { if (im.src) { const w = window.open(''); if (w) w.document.write(`<img src="${im.src}" style="max-width:100%">`); } });
  on(el, '[data-open]', 'click', b => busy(b, '…', async () => { const f = await api('rel36File', { id: b.dataset.open }, { timeout: 60000 }); const bl = await (await fetch('data:' + f.mime + ';base64,' + f.b64)).blob(); window.open(URL.createObjectURL(bl), '_blank'); }));
  const saveCase = async (extra) => { const f = Object.assign(collect(), extra || {});
    if (f.aadhaar && !aadhaarOk(f.aadhaar)) throw new Error('This Aadhaar number is not valid. Check the 12 digits.');
    if (f.acct && f.acct !== f.acct2) throw new Error('The two account numbers do not match.');
    if (f.person.mobile && f.person.mobile.replace(/\D/g, '').length !== 10) throw new Error('Mobile must have 10 digits.');
    if (f.payee.ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.payee.ifsc)) throw new Error('IFSC looks wrong (like JAKA0DANDAL).');
    for (const h of (f.heirs || [])) if (h.aadhaar && !/^X/.test(h.aadhaar) && !aadhaarOk(h.aadhaar)) throw new Error('Aadhaar of ' + (h.name || 'a legal heir') + ' is not valid.');
    const r = await api('rel36Save', { case_no: C.case_no, f }, { write: 1, timeout: 90000 }); set(r.c); draw(); return r; };
  on(el, '#save', 'click', b => busy(b, 'Saving', async () => { await saveCase(); toast(C.miss.length ? 'Saved · still needed: ' + C.miss.join(', ') : 'Saved · particulars complete'); }));
  on(el, '#cam', 'click', () => { keep(); pickPhoto([C.village, C.case_no, 'Relief'].join(' · '), ph => busy($('#cam', el), 'Uploading', async () => { await saveCase({ photos_add: [ph] }); toast('Photo added'); })); });
  const docUp = (k, file) => busy($(`[data-dcam="${k}"]`, el) || $('#save', el), 'Uploading', async () => { const r = await api('rel36Doc', { case_no: C.case_no, key: k, state: 'RECEIVED', files: [file] }, { write: 1, timeout: 120000 }); set(r.c); draw(); toast('Document added'); });
  on(el, '[data-dcam]', 'click', b => { keep(); const k = b.dataset.dcam; pickPhoto('', async f => { const c = await shrink(f); docUp(k, { b64: c, mime: 'image/jpeg' }); }, { raw: 1, gallery: 1, accept: 'image/*' }); });
  on(el, '[data-dfile]', 'click', b => { keep(); const k = b.dataset.dfile; pickPhoto('', async f => { if (f.size > 7.5 * 1024 * 1024) return fail('File over 7 MB. Scan at a lower size.');
    const b64 = /^image\//.test(f.type) ? await shrink(f) : await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); }); docUp(k, { b64, mime: /^image\//.test(f.type) ? 'image/jpeg' : (f.type || 'application/pdf') }); }, { raw: 1, gallery: 1, accept: 'application/pdf,image/*' }); });
  on(el, '[data-dawait]', 'click', b => { keep(); const k = b.dataset.dawait, d = C.docsAll[k];
    openSheet(`<h3>${esc(d.label)} · awaited</h3><div class="st30"><label class="fld"><span>From whom (e.g. PS Dessa, family, JE PWD Bhagwah)</span><input id="fr" value="${esc(d.from || '')}"></label><label class="fld"><span>Expected by</span><input type="date" id="du" value="${esc(d.due || '')}"></label><button class="btn w" id="go">Save</button></div>`, s => {
      $('#go', s).onclick = () => busy($('#go', s), 'Saving', async () => { const r = await api('rel36Doc', { case_no: C.case_no, key: k, state: 'AWAITED', from: $('#fr', s).value, due: $('#du', s).value }, { write: 1 }); closeSheet(); set(r.c); draw(); }); }); });
  on(el, '[data-dna]', 'click', b => { keep(); const k = b.dataset.dna, d = C.docsAll[k];
    openSheet(`<h3>${esc(d.label)} · not needed</h3><div class="st30"><label class="fld"><span>Why (e.g. post-mortem not conducted; police report attached)</span><input id="rs" value="${esc(d.reason || '')}"></label><button class="btn w" id="go">Save</button></div>`, s => {
      $('#go', s).onclick = () => busy($('#go', s), 'Saving', async () => { const r = await api('rel36Doc', { case_no: C.case_no, key: k, state: 'NA', reason: $('#rs', s).value }, { write: 1 }); closeSheet(); set(r.c); draw(); }); }); });
  on(el, '#dadd', 'click', () => openSheet(`<h3>Add a document</h3><div class="st30"><label class="fld"><span>Name of the document</span><input id="lb"></label><button class="btn w" id="go">Add</button></div>`, s => {
    $('#go', s).onclick = () => busy($('#go', s), 'Saving', async () => { const lb = $('#lb', s).value.trim(); if (!lb) return; const r = await api('rel36Doc', { case_no: C.case_no, key: 'x' + Date.now().toString(36), label: lb, req: 1, state: 'PENDING' }, { write: 1 }); closeSheet(); set(r.c); draw(); }); }));
  on(el, '[data-st]', 'click', b => { const s = b.dataset.st, follow = s === 'SENTF', S = follow ? 'SENT' : s, lab = { SENT: 'Sent to the DC office', SANCTIONED: 'Sanctioned', PAID: 'Relief paid', CLOSED: 'Close the case' }[S];
    openSheet(`<h3>${lab}${follow ? ' · documents to follow' : ''}</h3><div class="st30">${S !== 'CLOSED' ? `<label class="fld"><span>${S === 'PAID' ? 'Payment reference' : S === 'SANCTIONED' ? 'Sanction order no.' : 'Letter no.'}</span><input id="no"></label><label class="fld"><span>Date</span><input type="date" id="dt" value="${today()}"></label>` : ''}<label class="fld"><span>Note</span><input id="nt"></label><button class="btn w" id="go">Save</button></div>`, sh => {
      $('#go', sh).onclick = () => busy($('#go', sh), 'Saving', async () => { const r = await api('rel36Status', { case_no: C.case_no, s: S, follow: follow ? 1 : 0, no: $('#no', sh) ? $('#no', sh).value : '', date: $('#dt', sh) ? $('#dt', sh).value : '', note: $('#nt', sh).value }, { write: 1 }); closeSheet(); set(r.c); draw(); toast(lab); }); }); });
} });
function typesOf(L) { const T = []; if (Number(L.deaths)) T.push('death'); if (Number(L.missing)) T.push('missing'); if (Number(L.injured)) T.push('injury');
  if (['h_full', 'h_severe', 'h_pk', 'h_pp', 'hut'].some(k => Number(L[k]))) T.push('house'); if (Number(L.shed)) T.push('shed'); if (Number(L.ls_dead) || Number(L.ls_inj)) T.push('livestock'); if (Number(L.crop_k)) T.push('crops'); return T; }
async function shrink(f) { const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read the image.')); i.src = URL.createObjectURL(f); });
  const max = 2000, s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.8); }
