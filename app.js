{
const $ = i => document.getElementById(i), main = $('main'), dlg = $('dlg'), dbody = $('dbody');
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = { companies: null, events: [], records: [], people: [], deals: [], policies: [], capital: [], holdings: [], committees: [], meetings: [], drafts: [] };
const COLS = Object.keys(S), ui = { co: 'halden', person: '', cat: 'all', filed: false, who: 'all', body: '' };
let db = null, assets = null, downloads = null, problem = '', stale = false, openForm = null;
try { Object.assign(ui, JSON.parse(localStorage.getItem('koscak-ui') || '{}')); } catch {}
const keepUi = () => { try { localStorage.setItem('koscak-ui', JSON.stringify(ui)); } catch {} };
const uid = () => Math.random().toString(36).slice(2, 10);
const dot = s => String(s).replace(/\.$/, '') + '.', isDone = f => f.type === 'meeting' || f.type === 'release';
const by = (c, id) => (S[c] || []).find(x => x.id === id);
const recs = () => Object.fromEntries(S.records.map(r => [r.id, r]));
const list = co => filingsFor(co, S.events, recs());
// This tracker is for one company: the real one once added, otherwise the sample.
const co = () => S.companies?.find(c => !c.sample) || by('companies', 'halden');

let mt;
function say(t) { $('msg').textContent = t; try { $('msg').hidePopover(); } catch {} try { $('msg').showPopover(); } catch {} clearTimeout(mt); mt = setTimeout(() => { $('msg').textContent = ''; try { $('msg').hidePopover(); } catch {} }, 5000); }
const chain = {};
function write(col, id, data, op = 'set') { // one write at a time per document
  const k = col + '/' + id;
  const run = async () => { if (!db) throw { message: 'Saving is not available here.' }; const r = db.collection(col).doc(id); await (op === 'delete' ? r.delete() : r[op](data)); };
  return chain[k] = (chain[k] || Promise.resolve()).catch(() => {}).then(run);
}
const save = async (col, id, data, op, done) => { try { await write(col, id, data, op); if (done) say(done); return true; } catch (x) { say('Not saved. ' + (x?.message || 'Please try again.')); return false; } };
const strip = ({ id, ...r }) => r;
const setRec = (f, patch, done) => save('records', f.id, { ...strip(by('records', f.id) || { id: 0 }), company: f.co, ...patch }, 'set', done);

const when = f => { const n = D.diff(D.today(), f.due); return n < 0 ? 'Past due' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`; };
const docUrl = r => r.blob ? claude.blobUrl(r.blob) : /^https:\/\//.test(r.url || '') ? r.url : '';
const ext = (l, c = '') => `<a class="btn ${c}" target="_blank" rel="noopener" href="${e(l[1])}">${e(l[0])}</a>`;
const li = l => `<li><a target="_blank" rel="noopener" href="${e(l[1])}">${e(l[0])}</a></li>`;

function primary(f) {
  const u = docUrl(f.rec);
  if (f.rec.filed) return u ? ext(['Open filed document', u], 'pri') : `<button data-a="open" data-id="${e(f.id)}">Add the document</button>`;
  if (f.app?.[0] && f.app[0] !== 'resolution') return `<button class="pri" data-a="form" data-id="${e(f.id)}" data-form="${f.app[0]}">${draft(f.id, f.app[0]) ? 'Continue form' : 'Fill in form'}</button>`;
  if (f.off?.[0]) return ext([f.cat === 'fin' ? 'Get certificate' : 'Get the form', LINK[f.off[0]][1]], 'pri');
  return '';
}
const draft = (key, form) => by('drafts', key + '~' + form);
function row(f, name) {
  const late = !f.rec.filed && D.diff(D.today(), f.due) <= 7;
  return `<div class="f"><div class="${late ? 'late' : ''}"><b>${f.rec.filed ? (isDone(f) ? 'Done' : 'Filed') : when(f)}</b><div class="sm">${D.show(f.rec.filed || f.due)}</div></div>
<div><h3>${e(f.title)}</h3><div class="sm soft">${name ? e(dot(name)) + ' ' : ''}${e(f.sub)}</div></div>
<div class="acts">${primary(f)}<button data-a="open" data-id="${e(f.id)}" aria-label="Details for ${e(f.title)}">Details</button></div></div>`;
}

const num = n => Number(n || 0).toLocaleString('en-CA'), money = p => p === '' || p == null ? 'None' : '$' + Number(p).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const gone = x => !!x.expiry && x.expiry < D.today(), sum = (xs, k) => xs.filter(x => k.includes(x.kind) && !gone(x)).reduce((t, x) => t + Number(x.qty || 0), 0);
const korder = Object.keys(KINDS), bySec = (a, b) => korder.indexOf(a.kind) - korder.indexOf(b.kind) || ((a.expiry || '9') < (b.expiry || '9') ? -1 : 1);
const capFor = id => S.capital.filter(x => x.company === id).sort(bySec), holdFor = p => S.holdings.filter(x => x.person === p.id && x.company === p.company).sort(bySec);
const rank = { both: 0, director: 1, officer: 2 }, team = id => S.people.filter(p => p.company === id).sort((a, b) => rank[a.role] - rank[b.role]);
const comsFor = id => S.committees.filter(x => x.company === id), roleName = p => ({ both: 'Director and officer', director: 'Director', officer: 'Officer' })[p.role];
const bodyName = m => m.body === 'board' ? 'Board of directors' : by('committees', m.body)?.name || m.bodyName || 'Former committee';
const pct = (a, b) => b ? (a / b * 100).toLocaleString('en-CA', { maximumFractionDigits: 2 }) + '%' : '';
function expiry(x) { if (!x.expiry) return 'None'; const n = D.diff(D.today(), x.expiry); return D.show(x.expiry) + (n < 0 ? '<br><b class="late">Expired</b>' : n <= 90 ? `<br><b class="late">${n ? `In ${n} day${n > 1 ? 's' : ''}` : 'Today'}</b>` : ''); }
const secCells = x => `<td data-l="Security">${e(x.name || KINDS[x.kind])}${x.note ? `<br><span class="sm soft">${e(x.note)}</span>` : ''}</td><td data-l="Number" class="n">${num(x.qty)}</td><td data-l="Exercise price" class="n">${money(x.price)}</td><td data-l="Expiry date">${expiry(x)}</td>`;
const secHead = '<th>Security</th><th class="n">Number</th><th class="n">Exercise price</th><th>Expiry date</th><th></th>';

function vCapital(c) {
  const xs = capFor(c.id), com = sum(xs, ['common']), dil = sum(xs, DILUTE), ins = S.holdings.filter(x => x.company === c.id);
  const over = ['common', ...DILUTE].filter(k => xs.length && sum(ins, [k]) > sum(xs, [k]));
  return `<section class="panel" id="capital" tabindex="-1"><div class="row sp"><h2>Capital</h2><button data-a="cap">Add securities</button></div>
${xs.length ? `<div class="figs"><div><b>${num(com)}</b><span>Common shares issued and outstanding</span></div>${DILUTE.map(k => `<div><b>${num(sum(xs, [k]))}</b><span>${KINDS[k]} outstanding</span></div>`).join('')}<div><b>${num(com + dil)}</b><span>Fully diluted</span></div></div>
${over.length ? `<p class="late" style="margin-bottom:12px">Directors and officers are shown holding more ${over.map(k => KINDS[k].toLowerCase()).join(' and ')} than are listed as outstanding. Check the entries.</p>` : ''}
<table class="lab"><thead><tr>${secHead}</tr></thead><tbody>${xs.map(x => `<tr>${secCells(x)}<td><button data-a="cap" data-id="${e(x.id)}" aria-label="Edit ${e(x.name || KINDS[x.kind])}">Edit</button></td></tr>`).join('')}</tbody></table>
<p class="sm soft" style="margin-top:12px">Fully diluted counts one common share for each unexpired option, warrant and share unit. Preferred shares and other securities are listed but not counted.${c.capAsOf ? ` Last changed ${D.show(c.capAsOf)}.` : ''}</p>` : '<p class="soft" style="margin-top:10px">List the issued shares, then each series of options and warrants with its expiry date.</p>'}</section>`;
}
function vCommittees(c) {
  const xs = comsFor(c.id);
  return `<section class="panel" id="committees" tabindex="-1"><div class="row sp" style="margin-bottom:12px"><h2>Committees</h2><button data-a="com">Add committee</button></div>
${xs.length ? `<table class="lab"><thead><tr><th style="width:30%">Committee</th><th>Members</th><th></th></tr></thead><tbody>${xs.map(x => { const ms = (x.members || []).map(i => by('people', i)).filter(Boolean).sort((a, b) => (b.id === x.chair) - (a.id === x.chair)), u = docUrl(x); return `<tr><th scope="row"><b>${e(x.name)}</b>${x.role ? `<br><span class="sm soft">${e(x.role)}</span>` : ''}</th><td data-l="Members">${ms.map(m => `${e(m.name)}${m.id === x.chair ? ' (chair)' : ''}`).join('<br>') || 'No members listed'}</td><td><div class="acts2">${u ? ext(['Charter', u]) : ''}<button data-a="com" data-id="${e(x.id)}" aria-label="Edit ${e(x.name)}">Edit</button></div></td></tr>`; }).join('')}</tbody></table>` : '<p class="soft">No committees yet.</p>'}</section>`;
}
function vMinutes(c) {
  const all = S.meetings.filter(m => m.company === c.id).sort((a, b) => a.date < b.date ? 1 : -1), bodies = [['', 'All meetings'], ['board', 'Board of directors'], ...comsFor(c.id).map(x => [x.id, x.name])], cur = bodies.some(b => b[0] === ui.body) ? ui.body : '';
  const xs = all.filter(m => !cur || m.body === cur), miss = all.filter(m => !docUrl(m)).length;
  return `<section class="panel" id="minutes" tabindex="-1"><div class="row sp"><h2>Meeting minutes</h2><button data-a="meet">Add past meeting</button></div>
<div class="row" style="margin:14px 0 12px"><select id="bodypick" aria-label="Meetings shown" style="width:auto;max-width:100%">${bodies.map(([k, t]) => `<option value="${e(k)}" ${k === cur ? 'selected' : ''}>${e(t)}</option>`).join('')}</select>${miss ? `<span class="late">${miss} meeting${miss > 1 ? 's have' : ' has'} no minutes on file</span>` : ''}</div>
${xs.map(m => { const u = docUrl(m); return `<div class="f"><div><b>${D.show(m.date)}</b><div class="sm ${u && m.status === 'approved' ? '' : 'late'}">${!u ? 'Minutes missing' : m.status === 'approved' ? 'Approved' : 'Draft'}</div></div><div><h3>${e(bodyName(m))}</h3><div class="sm soft">${m.decisions ? e(m.decisions) : 'No decisions noted'}${m.present?.length ? `<br>Present: ${e(m.present.join(', '))}` : ''}</div></div><div class="acts">${u ? ext(['Open minutes', u], 'pri') : `<button class="pri" data-a="mform" data-id="${e(m.id)}">${draft(m.id, 'minutes') ? 'Continue minutes' : 'Write minutes'}</button>`}<button data-a="meet" data-id="${e(m.id)}" aria-label="Edit ${e(bodyName(m))} meeting of ${D.show(m.date)}">Edit</button></div></div>`; }).join('') || '<p class="soft">No past meetings recorded here.</p>'}</section>`;
}

function vCompany() {
  const c = co(), all = list(c), open = all.filter(f => !f.rec.filed), done = all.filter(f => f.rec.filed).sort((a, b) => a.rec.filed < b.rec.filed ? 1 : -1), n = open[0];
  const cats = [['all', 'All'], ['fin', 'Financial statements'], ['gov', 'Governance'], ['deal', 'Transactions'], ['ins', 'Insiders']], sel = f => ui.cat === 'all' || f.cat === ui.cat;
  const shown = (ui.filed ? done : open).filter(sel), deals = S.deals.filter(d => d.company === c.id), shut = c.trading !== 'open';
  return `<header class="row sp"><div><h1>${e(c.name)}</h1><p class="soft" style="margin-top:6px">${c.act}, ${e(c.exchange)}, ${c.status === 'venture' ? 'venture' : 'non-venture'} issuer. Year-end ${D.show(D.end(2026, c.ye)).replace(/,.*/, '')}.${c.sample ? ' Sample data.' : ''}</p></div>
<div class="row"><button data-a="ics">Add deadlines to calendar</button><button data-a="co-edit">Edit company</button>${c.sample ? '<button data-a="clear">Use your own company</button>' : ''}</div></header>
${n ? `<section class="hero row sp"><div style="flex:1 1 380px"><div class="soft">Next deadline: ${when(n).toLowerCase()}, ${D.show(n.due)}</div><h2>${e(n.title)}</h2><div>${e(n.sub)}</div></div><button data-a="open" data-id="${e(n.id)}">Work on this</button></section>` : ''}
<div class="chips" style="margin:0">${[['filings', 'Filings'], ['capital', 'Capital'], ['committees', 'Committees'], ['minutes', 'Minutes'], ['deals', 'Transactions']].map(([k, t]) => `<button data-a="jump" data-to="${k}">${t}</button>`).join('')}</div>
<section class="panel"><div class="row sp"><h2>Something happened?</h2></div><p class="soft" style="margin:4px 0 14px">Record it and the required filings appear below with their dates.</p><div class="row">${Object.entries(EVENTS).map(([k, v]) => `<button data-a="event" data-type="${k}">${v[0]}</button>`).join('')}</div></section>
<section class="panel" id="filings"><div class="row sp"><h2>${ui.filed ? 'Filed' : 'To file'}</h2><button id="tog" class="plain" data-a="filed">${ui.filed ? `Show to file (${open.length})` : `Show filed (${done.length})`}</button></div>
<div class="chips">${cats.map(([k, t]) => `<button id="cat-${k}" data-a="cat" data-cat="${k}" aria-pressed="${ui.cat === k}">${t}</button>`).join('')}</div>
${shown.map(f => row(f)).join('') || `<p class="soft" style="padding-top:14px">${ui.filed ? 'Nothing recorded as filed here yet. Open a filing and choose “Mark as filed”.' : 'Nothing due here in the next 12 months.'}</p>`}</section>
${vCapital(c)}${vCommittees(c)}${vMinutes(c)}
<section class="panel" id="deals"><div class="row sp" style="margin-bottom:12px"><h2>Transactions</h2><button data-a="deal">Add transaction</button></div>
${deals.length ? `<table><thead><tr><th>Transaction</th><th>Stage</th><th>Next step</th><th>Target date</th><th></th></tr></thead><tbody>${deals.map(d => `<tr><th scope="row"><b>${e(d.name)}</b></th><td>${e(d.stage)}</td><td>${e(d.next)}</td><td>${d.date ? D.show(d.date) : 'Not set'}</td><td><button data-a="deal" data-id="${e(d.id)}" aria-label="Edit ${e(d.name)}">Edit</button></td></tr>`).join('')}</tbody></table>` : '<p class="soft">No transactions yet.</p>'}</section>
<section class="trade ${shut ? 'no' : ''} row sp"><div style="flex:1 1 320px"><h2>${shut ? 'Trading window closed' : 'Trading window open'}</h2><p>${e(c.why || (shut ? 'Directors, officers and insiders should not trade.' : 'Insiders must still not trade on undisclosed material information.'))}</p></div><button data-a="trading">Change</button></section>`;
}

const polsFor = id => S.policies.filter(x => x.company === id).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
const acked = (p, x) => { const d = p.acks?.[x.id]; return d && d >= (x.approved || '') && D.diff(d, D.today()) <= 365 ? d : ''; };
const needAck = p => polsFor(p.company).filter(x => x.ack !== false && !acked(p, x));
const polLate = x => x.review && x.review < D.today();
const polMeta = x => [x.approved ? 'Approved ' + D.show(x.approved) : 'No approval date', x.owner ? 'Owner: ' + e(x.owner) : '', x.review ? `<span class="${polLate(x) ? 'late' : ''}">${polLate(x) ? 'Review was due' : 'Next review'} ${D.show(x.review)}</span>` : ''].filter(Boolean).join('. ') + '.';
function vPoliciesAll(c) {
  const xs = polsFor(c.id), ps = team(c.id);
  return `<section class="panel" id="policies" tabindex="-1"><div class="row sp"><h2>Company policies</h2><button data-a="policy">Add policy</button></div>
${xs.length ? '<p class="soft" style="margin:4px 0 14px">Directors and officers acknowledge each policy every year and whenever the board approves a new version.</p>' : ''}
${xs.map(x => { const w = ps.filter(p => !acked(p, x)), u = docUrl(x), ref = x.ack === false, n = ps.length - w.length; return `<div class="f"><div class="${ref || !w.length ? '' : 'late'}"><b>${ref ? 'For reference' : `${n} of ${ps.length}`}</b><div class="sm">${ref ? '' : 'acknowledged'}</div></div><div><h3>${e(x.name)}</h3><div class="sm soft">${polMeta(x)}${ref || !w.length ? '' : `<br>Still to acknowledge: ${w.map(p => e(p.name)).join(', ')}`}</div></div><div class="acts"><button class="pri" data-a="readpol" data-id="${e(x.id)}" aria-label="Read ${e(x.name)}">Read</button>${u ? `<a class="btn" target="_blank" rel="noopener" href="${e(u)}" aria-label="Open the full ${e(x.name)} policy">Full policy</a>` : ''}</div></div>`; }).join('') || `<p style="margin:10px 0 14px">No policies are listed for ${e(c.name)} yet.</p><button class="pri" data-a="polset">Add the starter set</button><p class="sm soft" style="margin-top:10px">Adds key points for four common board policies. Edit them to match what your board approved.</p>`}</section>`;
}
function vPolicies(p, c) {
  if (!p) return vPoliciesAll(c);
  const xs = polsFor(c.id), need = needAck(p).length;
  return `<section class="panel" id="policies" tabindex="-1"><div class="row sp"><h2>Company policies</h2><div class="row">${xs.length ? '<button data-a="ackform">Acknowledgement form</button>' : ''}<button data-a="policy">Add policy</button></div></div>
${xs.length ? `<p class="soft" style="margin:4px 0 14px">${need ? `${e(p.name)} has ${need} still to acknowledge.` : `${e(p.name)} is up to date.`} Acknowledgements renew each year and whenever the board approves a new version.</p>` : ''}
${xs.map(x => { const d = acked(p, x), u = docUrl(x), old = p.acks?.[x.id]; return `<div class="f"><div class="${d || x.ack === false ? '' : 'late'}"><b>${x.ack === false ? 'For reference' : d ? 'Acknowledged' : old ? 'Renew' : 'To read'}</b><div class="sm">${d ? D.show(d) : ''}</div></div><div><h3>${e(x.name)}</h3><div class="sm soft">${[x.approved ? 'Approved ' + D.show(x.approved) : 'No approval date', x.owner ? 'Owner: ' + e(x.owner) : '', x.review ? `<span class="${polLate(x) ? 'late' : ''}">${polLate(x) ? 'Review was due' : 'Next review'} ${D.show(x.review)}</span>` : ''].filter(Boolean).join('. ')}.</div></div><div class="acts"><button class="${d || x.ack === false ? '' : 'pri'}" data-a="readpol" data-id="${e(x.id)}" aria-label="Read ${e(x.name)}">Read</button>${u ? `<a class="btn" target="_blank" rel="noopener" href="${e(u)}" aria-label="Open the full ${e(x.name)} policy">Full policy</a>` : ''}</div></div>`; }).join('') || `<p style="margin:10px 0 14px">No policies are listed for ${e(c.name)} yet.</p><button class="pri" data-a="polset">Add the starter set</button><p class="sm soft" style="margin-top:10px">Adds key points for four common board policies. Edit them to match what your board approved.</p>`}</section>`;
}
function tasksFor(p) {
  const c = by('companies', p.company); if (!c) return [];
  const all = list(c).filter(f => !f.rec.filed), dir = p.role !== 'officer', cert = /chief (executive|financial)|\bC[EF]O\b/i.test(p.title || ''), T = [];
  all.forEach(f => {
    if (f.type === 'annual' || f.type === 'interim') { if (dir) T.push([`ok~${f.id}`, f.due, `Review and approve: ${f.title}`, f.sub, f.id]); if (cert) T.push([`cert~${f.id}`, f.due, `Sign your certificate: ${f.title}`, 'Do not sign until you have reviewed the filing.', f.id]); }
    if (f.type === 'circular' && dir) T.push([`q~${f.id}`, D.add(f.due, -30), 'Give updated details for the circular', 'Independence, other boards and share ownership. Suggested date: 30 days before mailing.', f.id]);
    if (f.person === p.id && (f.type === 'insider' || f.type === 'initial')) T.push([`in~${f.id}`, f.due, `File on SEDI: ${f.title}`, f.sub, f.id]);
  });
  S.deals.filter(d => d.company === c.id && d.stage !== 'Closed').forEach(d => T.push([`int~${d.id}`, d.date || '', `Disclose any interest: ${d.name}`, 'Complete a disclosure even if the answer is none, before the board votes.', '', d.id]));
  if (!p.reviewed || D.diff(p.reviewed, D.today()) > 365) T.push(['duty', '', 'Review your duties', 'Read the table below, then record it. Repeats each year.']);
  holdFor(p).filter(x => x.expiry && !gone(x)).forEach(x => T.push([`exp~${x.id}`, x.expiry, `${KINDS[x.kind]} expire: ${num(x.qty)}${x.price !== '' && x.price != null ? ' at ' + money(x.price) : ''}`, 'Check with the corporate secretary before exercising, especially while the trading window is closed.']));
  const na = needAck(p); if (na.length) T.push(['acks', '', `Read and acknowledge ${na.length} compan${na.length > 1 ? 'y policies' : 'y policy'}`, na.map(x => x.name).join(', ')]);
  return T.filter(t => !t[1] || D.diff(D.today(), t[1]) <= 180).sort((a, b) => (a[1] || '9') < (b[1] || '9') ? -1 : 1);
}
function holdTable(ps, one) {
  const c = co(), com = sum(capFor(c.id), ['common']);
  const rows = ps.flatMap(p => { const hs = holdFor(p); return hs.map((x, i) => `<tr class="${i ? '' : 'first'}">${one ? '' : `<th scope="row">${i ? '' : `<b>${e(p.name)}</b><br><span class="sm soft">${e(p.title || roleName(p))}</span>`}</th>`}${secCells(x)}<td><button data-a="hold" data-id="${e(x.id)}" data-person="${e(p.id)}" aria-label="Edit ${e(p.name)}, ${e(x.name || KINDS[x.kind])}">Edit</button></td></tr>`); });
  const none = ps.filter(p => !holdFor(p).length), all = ps.flatMap(holdFor), sh = sum(all, ['common']);
  return `<section class="panel" id="holdings" tabindex="-1"><div class="row sp"><h2>Securities held</h2><div class="row"><button data-a="event" data-type="trade">Record a change to report</button><button data-a="hold" ${one ? `data-person="${e(ps[0].id)}"` : ''}>Add holding</button></div></div>
<p class="soft" style="margin:4px 0 16px">${all.length ? `${one ? '' : 'Together: '}${num(sh)} common shares${com ? ` (${pct(sh, com)} of those outstanding)` : ''}, ${num(sum(all, ['option']))} options and ${num(sum(all, ['warrant']))} warrants.` : 'Nothing recorded yet.'} A change in holdings usually needs an insider report within 5 days.</p>
${rows.length ? `<table class="lab"><thead><tr>${one ? '' : '<th>Holder</th>'}${secHead}</tr></thead><tbody>${rows.join('')}</tbody></table>` : ''}${!one && rows.length && none.length ? `<p class="sm soft" style="margin-top:12px">No holdings recorded: ${none.map(p => e(p.name)).join(', ')}.</p>` : ''}</section>`;
}
const whoPick = (ps, cur) => `<select id="who" aria-label="Person shown" style="width:auto;max-width:100%"><option value="">Everyone</option>${ps.map(x => `<option value="${e(x.id)}" ${x.id === cur ? 'selected' : ''}>${e(x.name)}</option>`).join('')}</select>`;
function vTrade(c) { const shut = c.trading !== 'open'; return `<section class="trade ${shut ? 'no' : ''}"><h2>${shut ? 'Do not trade' : 'Trading window open'}</h2><p>${e(c.why || (shut ? 'The trading window is closed.' : 'You still cannot trade on undisclosed material information.'))}</p></section>`; }
function vDuties(p, c) {
  const ps = team(c.id), w = ps.filter(x => !x.reviewed || D.diff(x.reviewed, D.today()) > 365), note = p ? (p.reviewed ? `Last reviewed ${D.show(p.reviewed)}.` : '') : w.length ? `Not reviewed in the past year: ${w.map(x => e(x.name)).join(', ')}.` : 'Everyone has reviewed these in the past year.';
  return `<section class="panel" id="dutybox"><div class="row sp" style="margin-bottom:12px"><h2>${p ? 'Your duties' : 'Duties of directors and officers'}</h2>${p ? '<button data-a="reviewed">I have reviewed these</button>' : ''}</div>${note ? `<p class="soft" style="margin-bottom:12px">${note}</p>` : ''}
<table><thead><tr><th style="width:20%">Duty</th><th>What it asks of you</th><th style="width:24%">Source</th></tr></thead><tbody>${DUTIES.map(d => `<tr><th scope="row"><b>${d[0]}</b></th><td>${d[1]}</td><td>${c.act === 'CBCA' ? d[3] : d[2]}</td></tr>`).join('')}</tbody></table>
<p class="sm soft" style="margin-top:14px">General reminders, not legal advice.</p></section>`;
}
function vTeamForms(ps) { return `<section class="panel" id="pforms" tabindex="-1"><h2 style="margin-bottom:12px">Personal forms</h2><label class="fl" style="max-width:320px;margin-bottom:14px"><span>Form for</span><select id="pfor">${ps.map(x => `<option value="${e(x.id)}">${e(x.name)}</option>`).join('')}</select></label><div class="row">${['conflict', 'consent', 'insider'].map(k => `<button data-a="pform" data-form="${k}">${e(FORMS[k].name)}</button>`).join('')}<button data-a="ackform">${e(FORMS.ack.name)}</button></div></section>`; }
function vTeam(c, ps) {
  const cs = comsFor(c.id), inCom = p => cs.filter(x => x.members?.includes(p.id)).map(x => e(x.name) + (x.chair === p.id ? ' (chair)' : '')).join('<br>') || 'None', left = p => tasksFor(p).filter(t => !p.done?.[t[0]]).length;
  const tab = (h, xs) => xs.length ? `<section class="panel"><h2 style="margin-bottom:14px">${h}</h2><table class="lab"><thead><tr><th style="width:24%">Name</th><th style="width:26%">Position</th><th>Committees</th><th style="width:12%">To do</th></tr></thead><tbody>${xs.map(p => `<tr><th scope="row"><button class="plain" style="padding:0;min-height:32px;text-align:left" data-a="one" data-id="${e(p.id)}">${e(p.name)}</button></th><td data-l="Position">${e(p.title || roleName(p))}${p.role === 'both' ? '<br><span class="sm soft">Director and officer</span>' : ''}</td><td data-l="Committees">${inCom(p)}</td><td data-l="To do">${left(p)}</td></tr>`).join('')}</tbody></table></section>` : '';
  return `<header class="row sp"><div><h1>Directors and officers</h1><p class="soft" style="margin-top:6px">${e(dot(c.name))}${c.sample ? ' Sample data.' : ''}</p></div><div class="row">${whoPick(ps, '')}<button data-a="person">Add person</button></div></header>
<div class="chips" style="margin:0">${[['team', 'People'], ['policies', 'Policies'], ['holdings', 'Securities held'], ['pforms', 'Forms'], ['dutybox', 'Duties']].map(([k, t]) => `<button data-a="jump" data-to="${k}">${t}</button>`).join('')}</div>
${vTrade(c)}<div id="team" style="display:grid;gap:26px">${tab('Directors', ps.filter(p => p.role !== 'officer'))}${tab('Officers', ps.filter(p => p.role !== 'director'))}</div>
${vPolicies(null, c)}${holdTable(ps)}${vTeamForms(ps)}${vDuties(null, c)}`;
}
function vPeople() {
  const c = co(), ps = team(c.id), p = ps.find(x => x.id === ui.person) || ps[0], cb = c.act === 'CBCA', shut = c.trading !== 'open';
  if (!p) return `<h1>Directors and officers</h1><section class="panel"><p style="margin-bottom:14px">No one is listed for ${e(c.name)} yet.</p><button class="pri" data-a="person">Add a director or officer</button></section>`;
  if (ui.who === 'all') return vTeam(c, ps);
  const ts = tasksFor(p), mine = comsFor(c.id).filter(x => x.members?.includes(p.id)), left = ts.filter(t => !p.done?.[t[0]]).length;
  return `<header class="row sp"><div><h1>${e(p.name)}</h1><p class="soft" style="margin-top:6px">${e(p.title || (p.role === 'officer' ? 'Officer' : 'Director'))}, ${e(dot(c.name))}${mine.length ? ' ' + mine.map(x => e(x.name) + (x.chair === p.id ? ' (chair)' : '')).join(', ') + '.' : ''}${p.sample ? ' Sample data.' : ''}</p></div>
<div class="row">${whoPick(ps, p.id)}<button data-a="person" data-id="${e(p.id)}">Edit</button><button data-a="person">Add person</button></div></header>
<section class="trade ${shut ? 'no' : ''}"><h2>${shut ? 'Do not trade' : 'Trading window open'}</h2><p>${e(c.why || (shut ? 'The trading window is closed.' : 'You still cannot trade on undisclosed material information.'))}</p></section>
<section class="panel"><div class="row sp"><h2>To do</h2><span class="soft">${left ? left + ' left' : 'All done'}</span></div>
${ts.map(t => { const ok = !!p.done?.[t[0]], soon = t[1] && !ok && D.diff(D.today(), t[1]) <= 7; return `<div class="f"><div class="${soon ? 'late' : ''}"><b>${t[1] ? when({ due: t[1] }) : 'When ready'}</b><div class="sm">${t[1] ? D.show(t[1]) : ''}</div></div><label class="ck" style="padding:0;${t[0] === 'acks' ? '' : 'cursor:pointer'}">${t[0] === 'acks' ? '<span aria-hidden="true" style="width:22px;flex:none"></span>' : `<input type="checkbox" id="t-${e(t[0])}" data-a="task" data-key="${e(t[0])}" ${ok ? 'checked' : ''}>`}<span><b style="${ok ? 'text-decoration:line-through' : ''}">${e(t[2])}</b><br><span class="sm soft">${e(t[3])}</span></span></label><div class="acts">${t[5] ? `<button data-a="pform" data-form="conflict" data-deal="${e(t[5])}">Fill in form</button>` : t[4] ? `<button data-a="open" data-id="${e(t[4])}">Open</button>` : t[0] === 'duty' ? '<a class="btn" href="#duties" data-a="jump" data-to="dutybox">Read duties</a>' : t[0] === 'acks' ? '<button data-a="jump" data-to="policies">See policies</button>' : ''}</div></div>`; }).join('') || '<p class="soft" style="margin-top:12px">Nothing due in the next six months.</p>'}</section>
${holdTable([p], true)}
${vPolicies(p, c)}
<section class="panel"><h2 style="margin-bottom:12px">Personal forms</h2><div class="row">${['conflict', ...(p.role !== 'officer' ? ['consent'] : []), 'insider'].map(k => `<button data-a="pform" data-form="${k}">${e(FORMS[k].name)}</button>`).join('')}</div></section>
${vDuties(p, c)}`;
}
function vForms() {
  return `<header><h1>Forms</h1><p class="soft" style="margin-top:6px">Fill in a draft here and download it as a Word file, or open the official form.</p></header>
<section class="panel"><h2>Fill in here</h2>${Object.entries(FORMS).map(([k, f]) => `<div class="f" style="grid-template-columns:minmax(0,1fr) auto"><div><h3>${e(f.name)}</h3><div class="sm soft">${e(f.cite)}</div></div><div class="acts"><button data-a="lform" data-form="${k}">${draft(co()?.id + '~library', k) ? 'Continue' : 'Start'}</button></div></div>`).join('')}</section>
<section class="panel"><h2 style="margin-bottom:12px">Official forms</h2><ul class="links">${Object.values(LINK).map(li).join('')}</ul></section>
<section class="panel"><h2 style="margin-bottom:12px">Where to file</h2><div class="row">${Object.values(FILE).map(l => ext(l)).join('')}</div><p class="sm soft" style="margin-top:14px">Regulators replace forms from time to time. Check that you have the current version before filing.</p></section>`;
}
const VIEWS = { company: vCompany, people: vPeople, forms: vForms };
function render() {
  const v = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'company';
  document.querySelectorAll('#nav a').forEach(a => a.hash === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (problem || !S.companies) { main.innerHTML = `<p role="status">${e(problem || 'Loading your company…')}</p>`; return; }
  $('cname').textContent = co()?.name || '';
  const f = document.activeElement?.id, pf = $('pfor')?.value;
  main.innerHTML = (stale ? '<p role="status">This may be out of date. Trying to reconnect.</p>' : '') + (co() || v === 'forms' ? VIEWS[v]() : `<h1>Add your company</h1><section class="panel"><p style="margin-bottom:14px">Enter its year-end, governing statute and exchange. Its filing calendar appears right away.</p><button class="pri" data-a="co-new">Add company</button></section>`);
  if (pf && $('pfor') && by('people', pf)) $('pfor').value = pf;
  if (f && main.contains($(f))) $(f).focus();
}

const show = h => { dbody.innerHTML = h; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; };
const head = (t, s = '') => `<div class="row sp" style="flex-wrap:nowrap;align-items:flex-start"><div><h2 id="dt">${e(t)}</h2><p class="soft">${e(s)}</p></div><button type="button" data-a="close">Close</button></div>`;
const fld = (id, l, v = '', t = 'text', x = '') => `<label class="fl"><span>${l}</span><input id="${id}" name="${id}" type="${t}" value="${e(v)}" ${x}></label>`;
const sel = (id, l, v, o) => `<label class="fl"><span>${l}</span><select id="${id}" name="${id}">${o.map(([k, t]) => `<option value="${e(k)}" ${String(k) === String(v) ? 'selected' : ''}>${e(t)}</option>`).join('')}</select></label>`;
let onSubmit = null;
const form = (t, s, body, btn, fn, extra = '') => { onSubmit = fn; show(`<form id="df" class="dlg" style="padding:0">${head(t, s)}${body}<div class="row"><button class="pri">${btn}</button>${extra}</div></form>`); };
const find = id => { for (const c of S.companies) { const f = list(c).find(x => x.id === id); if (f) return f; } };

function openFiling(id) {
  const f = find(id); if (!f) return; const r = f.rec, u = docUrl(r), c = by('companies', f.co), where = f.file && FILE[f.file];
  show(`${head(f.title, `${dot(c.name)} ${f.sub}`)}
<p><b>${r.filed ? (isDone(f) ? 'Done ' : 'Filed ') + D.show(r.filed) : `Due ${D.show(f.due)}`}</b>${r.filed ? '' : ` (${when(f).toLowerCase()})`}</p>
${u ? `<div>${ext(['Open filed document', u], 'pri')}${r.fileName ? `<p class="sm soft" style="margin-top:6px">${e(r.fileName)}</p>` : ''}</div>` : ''}
${f.steps ? `<section><h3>Steps</h3><div>${f.steps.map((s, i) => `<label class="ck"><input type="checkbox" data-a="step" data-id="${e(id)}" data-i="${i}" ${r.steps?.[i] ? 'checked' : ''}><span>${e(s)}</span></label>`).join('')}</div></section>` : ''}
${f.app || f.off?.length ? `<section><h3>Documents to complete</h3>${f.app ? `<div class="row">${f.app.map(k => `<button data-a="form" data-id="${e(id)}" data-form="${k}">${draft(id, k) ? 'Continue' : 'Fill in'}: ${e(FORMS[k].name)}</button>`).join('')}</div>` : ''}${f.off?.length ? `<ul class="links">${f.off.map(k => li(LINK[k])).join('')}</ul>` : ''}</section>` : ''}
${where ? `<section><h3>File it</h3><div>${ext(['Go to ' + where[0], where[1]])}</div></section>` : ''}
<form id="ff" data-id="${e(id)}" style="border-top:1px solid var(--line);padding-top:16px;display:grid;gap:14px"><h3>${r.filed ? 'Filing record' : 'Record it as done'}</h3><div class="two">${fld('fd', isDone(f) ? 'Date done' : 'Date filed', r.filed || D.today(), 'date', 'required')}${fld('fu', isDone(f) ? 'Link to the document' : 'Link to the filed document', r.url, 'url', 'placeholder="https://"')}</div>
${assets ? `<label class="fl"><span>${r.blob ? 'Replace the PDF' : 'Or upload the PDF'}</span><input id="fp" type="file" accept="application/pdf"></label>` : ''}
<div class="row"><button class="pri" id="fs">${r.filed ? 'Save changes' : isDone(f) ? 'Mark as done' : 'Mark as filed'}</button>${r.filed ? `<button type="button" data-a="unfile" data-id="${e(id)}">Move back to “To file”</button>` : ''}${f.event ? `<button type="button" class="plain" data-a="delevent" data-id="${e(f.event)}">Delete this event</button>` : ''}</div></form>`);
}

function prefill(key, k, ctx) {
  const c = by('companies', ctx.co), p = by('people', ctx.person), ev = by('events', ctx.event), d = by('deals', ctx.deal), t = D.today(), who = p ? `${p.name}, ${p.title || p.role}` : '';
  const v = { corp: c?.name, name: c?.name, who: k === 'consent' ? p?.name : who, date: ev?.date, eff: ev?.date, deal: d?.name };
  if (k === 'mcr') { v.sum = ev?.note; v.rep = t; } if (k === 'bar') { v.biz = ev?.note; v.rep = t; }
  if (k === 'change') { v.who = p?.name; v.what = ev?.note; v.pos = p?.title; }
  if (k === 'conflict') delete v.date;
  if (k === 'minutes') { const m = by('meetings', ctx.meeting); if (m) { v.body = bodyName(m); v.date = m.date; v.pres = (m.present || []).join('\n'); v.res = m.decisions; } }
  if (k === 'ack') { v.pol = polsFor(ctx.co).filter(x => x.ack !== false).map(x => x.name + (x.approved ? `, approved ${D.show(x.approved)}` : '')).join('\n'); v.stmt = 'I have read each policy listed above in full. I understand my obligations and accept my responsibilities under it.'; }
  if (k === 'resolution') { v.period = ctx.title ? `${ctx.title}. ${ctx.sub.split('. Due')[0]}.` : ''; v.res = 'The statements described above, as presented to the board, are approved.\nAny director or officer is authorized to sign and file them and to take any related steps.'; }
  return Object.fromEntries(FORMS[k].f.map(([n]) => [n, v[n] || '']));
}
function openFormDlg(key, k, ctx) {
  const F = FORMS[k], id = key + '~' + k, d = by('drafts', id), v = d?.values || prefill(key, k, ctx);
  openForm = { id, k, ctx, back: ctx.back, values: { ...v } };
  show(`${head(F.name, F.cite)}<p class="sm soft" id="fst" role="status">${d ? 'Your saved draft' : 'Starts saving when you type'}</p>${F.f.map(([n, l, h, t]) => `<label class="fl"><span>${e(l)}</span>${h ? `<span class="sm soft" style="font-weight:400">${e(h)}</span>` : ''}${t ? `<input data-f="${n}" id="x-${n}" type="${t === 'date' ? 'date' : 'text'}" value="${e(v[n])}">` : `<textarea data-f="${n}" id="x-${n}" rows="3">${e(v[n])}</textarea>`}</label>`).join('')}
<div class="row">${downloads ? '<button class="pri" data-a="docx">Download as Word</button>' : ''}${d ? '<button data-a="deldraft">Delete draft</button>' : ''}${ctx.back ? `<button data-a="open" data-id="${e(ctx.back)}">Back to filing</button>` : ''}</div>`);
}
let ft; // autosave a draft after a pause in typing
function saveDraft() { clearTimeout(ft); ft = 0; const o = openForm; if (!o) return; $('fst') && ($('fst').textContent = 'Saving…'); return write('drafts', o.id, { company: o.ctx.co || '', form: o.k, values: { ...o.values }, updated: D.today() }).then(() => { if (openForm === o && $('fst')) $('fst').textContent = 'Draft saved'; }, x => { if ($('fst')) $('fst').textContent = 'Not saved. ' + (x?.message || ''); }); }
dbody.addEventListener('input', ev => { const n = ev.target.dataset.f; if (n && openForm) { openForm.values[n] = ev.target.value; clearTimeout(ft); ft = setTimeout(saveDraft, 900); } });
dlg.addEventListener('close', () => { if (ft) saveDraft(); openForm = null; onSubmit = null; dbody.innerHTML = ''; });

const zipLib = () => window.JSZip ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; s.onload = ok; s.onerror = () => no({ message: 'The Word file could not be built. Check your connection.' }); document.head.append(s); });
async function makeDocx(k, vals) {
  await zipLib(); const F = FORMS[k], x = s => e(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const p = (t, o = '', pp = '') => `<w:p><w:pPr><w:spacing w:after="120"/>${pp}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>${o}</w:rPr><w:t xml:space="preserve">${x(t)}</w:t></w:r></w:p>`;
  const body = p('Draft for review', '<w:i/><w:sz w:val="20"/>') + p(F.name, '<w:b/><w:sz w:val="34"/>') + F.f.map(([n, l, , t]) => p(l, '<w:b/><w:sz w:val="23"/>', '<w:keepNext/>') + (String(vals[n] || '') ? String(t === 'date' ? D.show(vals[n]) : vals[n]).split('\n') : ['____________________']).map(s => p(s, '<w:sz w:val="22"/>')).join('')).join('') + (vals.sig !== undefined ? p('') + p('Signature: ______________________________', '<w:sz w:val="22"/>') : '');
  const z = new JSZip(), h = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  z.file('[Content_Types].xml', h + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels', h + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml', h + `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return z.generateAsync({ type: 'blob' });
}
const fname = s => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim();
async function offer(filename, data) { if (!downloads) return say('Downloads are not available in this view.'); try { await downloads.save({ filename, data }); say('Saved ' + filename); } catch (x) { if (x?.code !== 'declined') say(x?.message || 'The file was not saved.'); } }
function ics(c) {
  const q = s => s.replace(/\\/g, '\\\\').replace(/[;,]/g, m => '\\' + m).replace(/\n/g, '\\n'), fold = l => { const o = []; while (l.length > 60) { o.push(l.slice(0, 60)); l = ' ' + l.slice(60); } o.push(l); return o.join('\r\n'); }, st = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const ev = list(c).filter(f => !f.rec.filed && f.due >= D.today()).map(f => ['BEGIN:VEVENT', `UID:${f.id}@koscak-tracker`, `DTSTAMP:${st}`, `DTSTART;VALUE=DATE:${f.due.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${D.add(f.due, 1).replace(/-/g, '')}`, fold(`SUMMARY:${q(`Due: ${f.title} (${c.name})`)}`), fold(`DESCRIPTION:${q(f.sub)}`), ...[14, 3].flatMap(n => ['BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${q(f.title)}`), `TRIGGER:-P${n}D`, 'END:VALARM']), 'END:VEVENT']);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Koscak//Governance tracker//EN', ...ev.flat(), 'END:VCALENDAR', ''].join('\r\n');
}

const MONTHS = 'January February March April May June July August September October November December'.split(' ').map((m, i) => [i + 1, m]);
function companyForm(c) {
  form(c ? 'Edit company' : 'Add company', 'These details set the filing calendar.', `<div class="two">${fld('name', 'Company name', c?.name, 'text', 'required maxlength="120"')}${sel('act', 'Governing statute', c?.act || 'OBCA', [['OBCA', 'Ontario (OBCA)'], ['CBCA', 'Federal (CBCA)']])}${sel('exchange', 'Exchange', c?.exchange || 'TSX', [['TSX', 'TSX'], ['TSXV', 'TSX Venture'], ['CSE', 'CSE']])}${sel('status', 'Issuer status', c?.status || 'nonventure', [['nonventure', 'Non-venture'], ['venture', 'Venture']])}${sel('ye', 'Year-end (last day of)', c?.ye || 12, MONTHS)}${fld('from', 'Track filings due from', c?.from || D.today(), 'date', 'required')}${fld('last', 'Last annual meeting', c?.last, 'date')}${fld('meeting', 'Next annual meeting, if set', c?.meeting, 'date')}${fld('anniv', 'Incorporation, amalgamation or continuance date', c?.anniv, 'date')}</div>
<p class="sm soft">Federal corporations need the incorporation date for the annual return. Confirm issuer status with counsel: some CSE issuers are treated as non-venture.</p>
<label class="ck"><input type="checkbox" id="semi" name="semi" ${c?.semi ? 'checked' : ''}><span>Uses the semi-annual reporting pilot. Eligible TSXV and CSE venture issuers only; revenue can be no more than $10 million, and other conditions apply.</span></label>`, c ? 'Save changes' : 'Add company', async v => {
    const id = c?.id || uid(), o = { ...(c ? strip(c) : { trading: 'closed' }), ...v, name: v.name.trim(), ye: +v.ye, semi: v.semi === 'on' };
    if (await save('companies', id, o, 'set', c ? 'Company updated' : 'Company added')) { ui.co = id; keepUi(); dlg.close(); if (!c) location.hash = 'company'; render(); }
  }, c && !c.sample ? '<button type="button" class="plain" data-a="co-del">Delete company</button>' : '');
  if (!c) $('exchange').addEventListener('change', x => { $('status').value = x.target.value === 'TSX' ? 'nonventure' : 'venture'; });
}
function eventForm(type) {
  const c = co(), ps = S.people.filter(p => p.company === c.id), [t, l] = EVENTS[type], per = [['', 'Not listed'], ...ps.map(p => [p.id, p.name])];
  form(t, c.name, `<div class="two">${fld('date', l, D.today(), 'date', 'required')}${type === 'change' ? sel('who', 'Who changed', 'director', [['director', 'Director'], ['officer', 'Officer'], ['both', 'Both']]) + sel('joined', 'What happened', '', [['yes', 'Joined'], ['', 'Left or changed details']]) : ''}${type === 'change' || type === 'trade' ? sel('person', 'Person', '', per) : ''}</div>${fld('note', 'Short description', '', 'text', 'required maxlength="200"')}${type === 'material' ? '<p class="soft">Do not let anyone trade or discuss it publicly until it has been disclosed. If early disclosure would be unduly harmful, ask counsel about a confidential report.</p>' : ''}`, 'Record it', async v => {
    if (await save('events', uid(), { ...v, note: v.note.trim().replace(/\.$/, ''), joined: v.joined === 'yes', type, company: c.id }, 'set', 'Recorded. The filings are listed below.')) { if (type === 'material') await save('companies', c.id, { trading: 'closed', why: 'Undisclosed information may be material. Do not trade.' }, 'update'); ui.cat = 'all'; ui.filed = false; keepUi(); dlg.close(); render(); }
  });
}
const saver = (col, id, base, msg) => async v => { if (await save(col, id, { ...base, ...v }, 'set', msg)) dlg.close(); };
const ask = (t, s, btn, fn) => form(t, s, '', btn, fn, '<button type="button" data-a="close">Cancel</button>');
async function removeAll(test) { let ok = true; for (const c of [...COLS].reverse()) for (const d of [...(S[c] || [])].filter(x => test(x, c))) ok = await save(c, d.id, null, 'delete') && ok; return ok; }

function readPolicy(id) {
  const x = by('policies', id), p = person(), c = by('companies', x.company), u = docUrl(x), d = acked(p, x);
  show(`${head(x.name, `${c.name}`)}<p class="soft">${[x.approved ? 'Approved ' + D.show(x.approved) : 'No approval date recorded', x.owner ? 'Owner: ' + e(x.owner) : ''].filter(Boolean).join('. ')}.</p>
${x.points?.length ? `<section><h3>Key points</h3><ul style="margin:0;padding-left:20px;display:grid;gap:8px">${x.points.map(t => `<li>${e(t)}</li>`).join('')}</ul></section>` : ''}
<section>${u ? `<div>${ext(['Open the full policy', u], 'pri')}</div><p class="sm soft">The full policy governs. The key points are a summary.</p>` : '<p>The full policy has not been added yet. Choose “Edit policy” to upload the PDF or paste a link.</p>'}</section>
${ui.who === 'all' && x.ack !== false ? `<section><h3>Acknowledgements</h3><p class="soft">Record each one once the person has read the full policy. It is a log entry, not a signature.</p>${team(x.company).map(q => { const a = acked(q, x); return `<div class="row sp" style="padding:6px 0"><span><b>${e(q.name)}</b><br><span class="sm soft">${a ? 'Acknowledged ' + D.show(a) : 'Not yet acknowledged'}</span></span><button data-a="${a ? 'unack' : 'ack'}" data-id="${e(id)}" data-person="${e(q.id)}" aria-label="${a ? 'Remove' : 'Record'} acknowledgement for ${e(q.name)}">${a ? 'Remove' : 'Record'}</button></div>`; }).join('')}</section>` : x.ack === false ? '' : `<section><h3>${e(p.name)}</h3>${d ? `<p>Acknowledged ${D.show(d)}.</p><div><button data-a="unack" data-id="${e(id)}">Remove acknowledgement</button></div>` : `<p class="soft">Record this once ${e(p.name)} has read the full policy. It is a log entry, not a signature.</p><div><button class="pri" data-a="ack" data-id="${e(id)}">Record acknowledgement</button></div>`}</section>`}
<div class="row"><button data-a="policy" data-id="${e(id)}">Edit policy</button></div>`);
}
function policyForm(x) {
  const c = co();
  form(x ? 'Edit policy' : 'Add policy', c.name, `${fld('name', 'Policy name', x?.name, 'text', 'required maxlength="120"')}<div class="two">${fld('owner', 'Owner', x?.owner, 'text', 'maxlength="100" placeholder="For example, audit committee"')}${fld('approved', 'Last approved by the board', x?.approved, 'date')}${fld('review', 'Next review', x?.review, 'date')}${fld('url', 'Link to the full policy', x?.url, 'url', 'placeholder="https://"')}</div>
${assets ? `<label class="fl"><span>${x?.blob ? 'Replace the PDF' : 'Or upload the PDF'}</span><input id="pf" name="pf" type="file" accept="application/pdf"></label>${x?.blob ? `<p class="sm soft">Current file: ${e(x.fileName)}</p>` : ''}` : ''}
<label class="fl"><span>Key points</span><span class="sm soft" style="font-weight:400">One per line</span><textarea id="points" name="points" rows="7">${e((x?.points || []).join('\n'))}</textarea></label>
<label class="ck"><input type="checkbox" id="ackq" name="ackq" ${x?.ack === false ? '' : 'checked'}><span>Directors and officers must acknowledge this policy each year</span></label>`, x ? 'Save changes' : 'Add policy', async v => {
    const url = v.url.trim(), file = $('pf')?.files[0]; if (url && !/^https:\/\//.test(url)) return say('The link must start with https://');
    const o = { ...(x ? strip(x) : { company: c.id, order: polsFor(c.id).length }), name: v.name.trim(), owner: v.owner.trim(), approved: v.approved, review: v.review, url, ack: v.ackq === 'on', points: v.points.split('\n').map(s => s.trim()).filter(Boolean) };
    if (file) { say('Uploading…'); const a = await assets.upload(file); o.blob = a.id; o.fileName = file.name; }
    if (await save('policies', x?.id || uid(), o, 'set', x ? 'Policy updated' : 'Policy added')) dlg.close();
  }, x ? `<button type="button" class="plain" data-a="poldel" data-id="${e(x.id)}">Delete</button>` : '');
}
const digits = (v, l) => { const n = Number(String(v).replace(/[\s,$]/g, '')); if (!Number.isFinite(n) || n < 0) throw { message: `${l} can only contain digits.` }; return n; };
function secForm(col, x, person) {
  const c = co(), h = col === 'holdings', ps = team(c.id);
  if (h && !ps.length) return say('Add a director or officer first.');
  form(x ? (h ? 'Edit holding' : 'Edit securities') : h ? 'Add holding' : 'Add securities', c.name, `<div class="two">${h ? sel('person', 'Holder', x?.person || person || '', ps.map(p => [p.id, p.name])) : ''}${sel('kind', 'Type', x?.kind || 'common', Object.entries(KINDS))}${fld('name', 'Name or series, if any', x?.name, 'text', 'maxlength="100" placeholder="For example, 2024 options"')}${fld('qty', h ? 'Number held' : 'Number issued and outstanding', x ? num(x.qty) : '', 'text', 'required inputmode="numeric"')}${fld('price', 'Exercise or conversion price', x?.price, 'text', 'inputmode="decimal"')}${fld('issued', 'Issue or grant date', x?.issued, 'date')}${fld('expiry', 'Expiry date', x?.expiry, 'date')}</div>${fld('note', h ? 'Notes, such as vesting or indirect ownership' : 'Notes, such as vesting or authorized capital', x?.note, 'text', 'maxlength="200"')}`, 'Save', async v => {
    if (['option', 'warrant'].includes(v.kind) && !v.expiry) return say('Enter the expiry date for options and warrants.');
    const o = { ...(x ? strip(x) : { company: c.id }), ...v, name: v.name.trim(), note: v.note.trim(), qty: digits(v.qty, 'The number'), price: v.price.trim() === '' ? '' : digits(v.price, 'The price') };
    if (await save(col, x?.id || uid(), o, 'set', h ? 'Holding saved' : 'Securities saved')) { dlg.close(); if (!h) save('companies', c.id, { capAsOf: D.today() }, 'update'); }
  }, x ? `<button type="button" class="plain" data-a="rowdel" data-col="${col}" data-id="${e(x.id)}">Delete</button>` : '');
}
const checks = (n, l, o, on) => `<fieldset style="border:0;padding:0;margin:0"><legend style="font-weight:600;padding:0">${l}</legend><div class="two" style="gap:0 14px">${o.map(([k, t], i) => `<label class="ck"><input type="checkbox" id="${n}${i}" name="${n}" value="${e(k)}" ${on.includes(k) ? 'checked' : ''}><span>${e(t)}</span></label>`).join('')}</div></fieldset>`;
const picked = n => [...dbody.querySelectorAll(`[name=${n}]:checked`)].map(i => i.value);
const docFld = (l, x) => `<div class="two">${fld('url', `Link to the ${l}`, x?.url, 'url', 'placeholder="https://"')}${assets ? `<label class="fl"><span>${x?.blob ? 'Replace the PDF' : 'Or upload the PDF'}</span><input id="pf" name="pf" type="file" accept="application/pdf"></label>` : ''}</div>${x?.blob ? `<p class="sm soft">Current file: ${e(x.fileName)}</p>` : ''}`;
async function docVals(v) { const url = v.url.trim(), file = $('pf')?.files[0]; if (url && !/^https:\/\//.test(url)) throw { message: 'The link must start with https://' }; const o = { url }; if (file) { say('Uploading…'); const a = await assets.upload(file); o.blob = a.id; o.fileName = file.name; } return o; }
function comForm(x) {
  const c = co(), ps = team(c.id);
  form(x ? 'Edit committee' : 'Add committee', c.name, `${fld('name', 'Committee name', x?.name, 'text', 'required maxlength="120"')}${fld('role', 'What it does', x?.role, 'text', 'maxlength="240"')}${ps.length ? checks('mem', 'Members', ps.map(p => [p.id, `${p.name}, ${p.title || roleName(p)}`]), x?.members || []) + sel('chair', 'Chair', x?.chair || '', [['', 'Not set'], ...ps.map(p => [p.id, p.name])]) : '<p>Add directors first to choose members.</p>'}${docFld('charter', x)}`, 'Save', async v => {
    const members = picked('mem'), chair = v.chair || ''; if (chair && !members.includes(chair)) members.push(chair);
    if (await save('committees', x?.id || uid(), { ...(x ? strip(x) : { company: c.id }), name: v.name.trim(), role: v.role.trim(), members, chair, ...await docVals(v) }, 'set', 'Committee saved')) dlg.close();
  }, x ? `<button type="button" class="plain" data-a="rowdel" data-col="committees" data-id="${e(x.id)}">Delete</button>` : '');
}
function meetForm(m) {
  const c = co(), names = [...new Set([...team(c.id).map(p => p.name), ...(m?.present || [])])], bodies = [['board', 'Board of directors'], ...comsFor(c.id).map(x => [x.id, x.name])];
  if (m && !bodies.some(b => b[0] === m.body)) bodies.push([m.body, bodyName(m)]);
  form(m ? 'Edit meeting' : 'Add past meeting', c.name, `<div class="two">${sel('body', 'Meeting of', m?.body || (ui.body || 'board'), bodies)}${fld('date', 'Meeting date', m?.date, 'date', `required max="${D.today()}"`)}${sel('status', 'Minutes', m?.status || 'draft', [['draft', 'Draft, not yet approved'], ['approved', 'Approved']])}</div>${names.length ? checks('pres', 'Present', names.map(n => [n, n]), m?.present || []) : ''}${fld('decisions', 'Main decisions', m?.decisions, 'text', 'maxlength="400"')}${docFld('minutes', m)}`, 'Save', async v => {
    if (await save('meetings', m?.id || uid(), { ...(m ? strip(m) : { company: c.id }), body: v.body, bodyName: bodies.find(b => b[0] === v.body)[1], date: v.date, status: v.status, decisions: v.decisions.trim(), present: picked('pres'), ...await docVals(v) }, 'set', 'Meeting saved')) dlg.close();
  }, m ? `<button type="button" data-a="mform" data-id="${e(m.id)}">${draft(m.id, 'minutes') ? 'Continue draft minutes' : 'Write minutes'}</button><button type="button" class="plain" data-a="rowdel" data-col="meetings" data-id="${e(m.id)}">Delete</button>` : '');
}
const setAck = async (id, d, msg, who) => { const p = by('people', who) || person(); if (await save('people', p.id, { ...strip(p), acks: { ...p.acks, [id]: d } }, 'set', msg)) { if (ui.who === 'all') readPolicy(id); else dlg.close(); } };

const ACT = {
  cap: t => secForm('capital', by('capital', t.dataset.id)), hold: t => secForm('holdings', by('holdings', t.dataset.id), t.dataset.person), com: t => comForm(by('committees', t.dataset.id)), meet: t => meetForm(by('meetings', t.dataset.id)),
  mform: t => { const m = by('meetings', t.dataset.id); openFormDlg(m.id, 'minutes', { co: m.company, meeting: m.id }); },
  rowdel: t => { const { col, id } = t.dataset; ask('Delete this entry?', 'This cannot be undone.', 'Delete', async () => { if (await removeAll((x, k) => (k === col && x.id === id) || (k === 'drafts' && col === 'meetings' && x.id === id + '~minutes'))) say('Deleted'); dlg.close(); }); },
  one: t => { ui.who = 'one'; ui.person = t.dataset.id; keepUi(); render(); scrollTo(0, 0); },
  policy: t => policyForm(by('policies', t.dataset.id)), readpol: t => readPolicy(t.dataset.id),
  ack: t => setAck(t.dataset.id, D.today(), 'Acknowledgement recorded', t.dataset.person), unack: t => setAck(t.dataset.id, '', 'Acknowledgement removed', t.dataset.person),
  ackform: () => { const p = formFor(); openFormDlg(p.id + '~own', 'ack', { co: p.company, person: p.id }); },
  poldel: t => { const x = by('policies', t.dataset.id); ask(`Delete ${x.name}?`, 'It is removed for everyone at this company. This cannot be undone.', 'Delete policy', async () => { if (await save('policies', x.id, null, 'delete', 'Policy deleted')) dlg.close(); }); },
  polset: async t => { t.disabled = true; const c = co(); for (const [i, [name, owner, points]] of POLICY_SET.entries()) if (!await save('policies', uid(), { company: c.id, order: i, name, owner, points, approved: '', review: '', url: '', ack: true }, 'set')) return; say('Starter policies added'); },
  close: () => dlg.close(), 'co-new': () => companyForm(), 'co-edit': () => companyForm(co()), event: t => eventForm(t.dataset.type), open: t => { if (ft) saveDraft(); openForm = null; openFiling(t.dataset.id); },
  'co-del': () => { const c = co(); ask(`Delete ${c.name}?`, 'This removes its filings, people, transactions and drafts from the tracker. It cannot be undone.', 'Delete company', async () => { if (await removeAll((x, k) => k === 'companies' ? x.id === c.id : x.company === c.id)) say('Company deleted'); dlg.close(); }); },
  clear: () => ask('Replace the sample with your company?', 'All sample data is deleted, including anything you added to the sample company. This cannot be undone. You then enter your own company.', 'Delete sample and continue', async () => { const ids = S.companies.filter(c => c.sample).map(c => c.id); const ok = await removeAll((x, k) => k === 'companies' ? ids.includes(x.id) : ids.includes(x.company)); dlg.close(); if (ok) { ui.who = 'all'; ui.body = ''; keepUi(); setTimeout(() => companyForm(), 50); } }),
  cat: t => { ui.cat = t.dataset.cat; keepUi(); render(); }, filed: () => { ui.filed = !ui.filed; keepUi(); render(); },
  jump: (t, ev) => { ev.preventDefault(); $(t.dataset.to).scrollIntoView(); },
  form: t => { const f = find(t.dataset.id); openFormDlg(f.id, t.dataset.form, { co: f.co, event: f.event, person: f.person, title: f.title, sub: f.sub, back: f.id }); },
  pform: t => { const p = formFor(); openFormDlg([p.id, t.dataset.deal || 'own'].join('~'), t.dataset.form, { co: p.company, person: p.id, deal: t.dataset.deal }); },
  lform: t => openFormDlg((co()?.id || 'none') + '~library', t.dataset.form, { co: co()?.id }),
  docx: async () => { const o = openForm, n = by('companies', o.ctx.co)?.name || ''; try { const b = await makeDocx(o.k, o.values); await offer(fname(`${n} ${FORMS[o.k].name}`) + '.docx', b); } catch (x) { say(x?.message || 'The Word file could not be built.'); } },
  deldraft: async () => { const id = openForm.id; clearTimeout(ft); ft = 0; if (await save('drafts', id, null, 'delete', 'Draft deleted')) { openForm = null; dlg.close(); } },
  ics: () => offer(fname(co().name + ' deadlines') + '.ics', ics(co())),
  unfile: async t => { const f = find(t.dataset.id); if (await setRec(f, { filed: '' }, 'Moved back to “To file”')) dlg.close(); },
  delevent: t => { const id = t.dataset.id; ask('Delete this event?', 'Its filings and drafts are removed too.', 'Delete event', async () => { if (await removeAll((x, k) => (k === 'events' && x.id === id) || ((k === 'records' || k === 'drafts') && x.id.split('~')[2] === id))) say('Event deleted'); dlg.close(); }); },
  trading: () => { const c = co(); form('Trading window', c.name, sel('trading', 'Status', c.trading || 'closed', [['closed', 'Closed'], ['open', 'Open']]) + fld('why', 'Message to directors and officers', c.why, 'text', 'maxlength="240"'), 'Save', saver('companies', c.id, strip(c), 'Trading window updated')); },
  deal: t => { const d = by('deals', t.dataset.id), c = co(); form(d ? 'Edit transaction' : 'Add transaction', c.name, `<div class="two">${fld('name', 'Transaction', d?.name, 'text', 'required maxlength="120"')}${sel('stage', 'Stage', d?.stage || 'Negotiating', ['Negotiating', 'Due diligence', 'Board approval', 'Signed', 'Closed'].map(x => [x, x]))}${fld('date', 'Target date', d?.date, 'date')}</div>${fld('next', 'Next step', d?.next, 'text', 'maxlength="200"')}`, 'Save', saver('deals', d?.id || uid(), { ...(d ? strip(d) : {}), company: c.id }, 'Transaction saved'), d ? `<button type="button" class="plain" data-a="dealdel" data-id="${e(d.id)}">Delete</button>` : ''); },
  dealdel: async t => { if (await save('deals', t.dataset.id, null, 'delete', 'Transaction deleted')) dlg.close(); },
  person: t => { const p = by('people', t.dataset.id), c = co(); form(p ? 'Edit person' : 'Add a director or officer', c.name, `<div class="two">${fld('name', 'Full name', p?.name, 'text', 'required maxlength="100"')}${sel('role', 'Role', p?.role || 'director', [['director', 'Director'], ['officer', 'Officer'], ['both', 'Director and officer']])}${fld('title', 'Title', p?.title, 'text', 'maxlength="100" placeholder="For example, chief financial officer"')}</div>`, 'Save', async v => { const id = p?.id || uid(); if (await save('people', id, { ...(p ? strip(p) : { company: c.id, done: {} }), ...v }, 'set', 'Person saved')) { ui.person = id; keepUi(); dlg.close(); render(); } }, p ? `<button type="button" class="plain" data-a="pdel" data-id="${e(p.id)}">Remove</button>` : ''); },
  pdel: t => { const p = by('people', t.dataset.id); ask(`Remove ${p.name}?`, 'Their holdings, forms and committee seats are removed too. Past minutes keep their name.', 'Remove', async () => {
    for (const x of S.committees.filter(x => x.members?.includes(p.id))) if (!await save('committees', x.id, { ...strip(x), members: x.members.filter(i => i !== p.id), chair: x.chair === p.id ? '' : x.chair }, 'set')) return;
    if (await removeAll((x, k) => (k === 'people' && x.id === p.id) || (k === 'holdings' && x.person === p.id) || (k === 'drafts' && x.id.startsWith(p.id + '~')))) say('Person removed'); ui.who = 'all'; keepUi(); dlg.close(); render(); }); },
  reviewed: () => { const p = person(); save('people', p.id, { ...strip(p), reviewed: D.today() }, 'set', 'Review recorded'); }
};
const formFor = () => (ui.who === 'all' && by('people', $('pfor')?.value)) || person();
const person = () => { const ps = team(co().id); return ps.find(x => x.id === ui.person) || ps[0]; };
document.addEventListener('click', ev => { const t = ev.target.closest('[data-a]'); if (t && ACT[t.dataset.a]) ACT[t.dataset.a](t, ev); });
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (t.id === 'bodypick') { ui.body = t.value; keepUi(); render(); }
  if (t.id === 'who' && main.contains(t)) { ui.who = t.value ? 'one' : 'all'; if (t.value) ui.person = t.value; keepUi(); render(); }
  if (t.dataset.a === 'task') { const p = person(); if (t.dataset.key === 'duty') return ACT.reviewed(); if (!await save('people', p.id, { ...strip(p), done: { ...p.done, [t.dataset.key]: t.checked ? D.today() : '' } }, 'set')) render(); }
  if (t.dataset.a === 'step') { const f = find(t.dataset.id); if (!await setRec(f, { steps: { ...f.rec.steps, [t.dataset.i]: t.checked } })) t.checked = !t.checked; }
});
dbody.addEventListener('submit', async ev => {
  ev.preventDefault(); const b = ev.submitter || ev.target.querySelector('.pri'); b.disabled = true;
  try {
    if (ev.target.id === 'df') { await onSubmit?.(Object.fromEntries(new FormData(ev.target))); return; }
    const f = find(ev.target.dataset.id), url = $('fu').value.trim(), file = $('fp')?.files[0], patch = { filed: $('fd').value, url };
    if (url && !/^https:\/\//.test(url)) return say('The link must start with https://');
    if (file) { b.textContent = 'Uploading…'; const a = await assets.upload(file); patch.blob = a.id; patch.fileName = file.name; }
    if (await setRec(f, patch, 'Filing recorded')) dlg.close();
  } catch (x) { say(x?.message || 'That did not work. Please try again.'); } finally { b.disabled = false; if (b.textContent === 'Uploading…') b.textContent = 'Try again'; }
});
addEventListener('hashchange', render);

async function start() {
  render();
  if (!window.claude?.use) { problem = 'The tracker could not start. Reload the page.'; return render(); }
  claude.use('assets').then(a => { assets = a; }); claude.use('downloads').then(d => { downloads = d; });
  db = await claude.use('db');
  if (!db) { problem = 'Your company cannot be loaded here. Reload the page.'; return render(); }
  const wait = new Set(COLS), timer = setTimeout(() => { if (S.companies) stale = true; else problem = 'Your company is taking a while to load. Still trying.'; render(); }, 10000);
  COLS.forEach(c => db.collection(c).onSnapshot(s => {
    S[c] = s.docs.map(d => ({ ...d.data(), id: d.id })).sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    if (!s.metadata.fromCache) wait.delete(c);
    if (!wait.size) { clearTimeout(timer); stale = false; }
    if (c === 'companies') problem = '';
    render();
  }, x => { clearTimeout(timer); problem = 'Your company cannot be loaded. ' + (x?.message || ''); render(); }));
}
window.claude?.hot?.snapshot?.(() => ({ ui }));
const boot = d => { if (d?.ui) Object.assign(ui, d.ui); start(); };
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
}
