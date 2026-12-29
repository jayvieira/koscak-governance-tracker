// Deadline rules, official links and in-app forms. Dates are 'YYYY-MM-DD' strings.
const D = {
  p: s => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); },
  s: d => d.toISOString().slice(0, 10), // d is always built in UTC, so this is safe
  today() { const n = new Date(); return D.s(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))); },
  add: (s, n) => D.s(new Date(D.p(s).getTime() + n * 864e5)),
  end: (y, m) => D.s(new Date(Date.UTC(y, m, 0))), // last day of month m (1-12, may overflow)
  months(s, n, snap = true) { const d = D.p(s), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1 + n, last = D.end(y, m); return d.getUTCDate() >= +last.slice(8) || (snap && s === D.end(y, d.getUTCMonth() + 1)) ? last : last.slice(0, 8) + s.slice(8); },
  diff: (a, b) => Math.round((D.p(b) - D.p(a)) / 864e5),
  show: s => D.p(s).toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' }),
  holiday(s) { // Ontario public holidays; not the Civic Holiday or September 30
    const d = D.p(s), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, n = d.getUTCDate(), w = d.getUTCDay();
    if ((m === 1 && n === 1) || (m === 7 && n === 1) || (m === 12 && (n === 25 || n === 26))) return true;
    if (w === 1 && ((m === 2 && n > 14 && n < 22) || (m === 5 && n > 17 && n < 25) || (m === 9 && n < 8) || (m === 10 && n > 7 && n < 15))) return true;
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, e = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, f = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - e - (c % 4)) % 7, g = Math.floor((a + 11 * e + 22 * f) / 451), k = e + f - 7 * g + 114;
    return s === D.add(D.s(new Date(Date.UTC(y, Math.floor(k / 31) - 1, (k % 31) + 1))), -2);
  },
  roll(s) { while ([0, 6].includes(D.p(s).getUTCDay()) || D.holiday(s)) s = D.add(s, 1); return s; }
};

const B = 'https://www.bcsc.bc.ca/-/media/PWS/', N = B + 'New-Resources/Securities-Law/Instruments-and-Policies/Policy-5/', P5 = B + 'Resources/Securities_Law/Policies/Policy5/';
const LINK = {
  mda: ['Form 51-102F1, MD&A requirements (PDF)', N + '51102F1-F-July-25-2023.pdf'],
  aif: ['Form 51-102F2, annual information form requirements (PDF)', N + '51102F2-F-July-25-2023.pdf'],
  mcr: ['Form 51-102F3, material change report (PDF)', N + '51102F3-F-July-25-2023.pdf'],
  bar: ['Form 51-102F4, business acquisition report (PDF)', N + '51102F4-post-IFRS-F-July-25-2023.pdf'],
  circ: ['Form 51-102F5, information circular (PDF)', N + '51102F5-F-July-25-2023.pdf'],
  pay: ['Form 51-102F6, executive compensation (Word)', P5 + '51102F6-F-June-30-2015.doc'],
  payv: ['Form 51-102F6V, executive compensation for venture issuers (Word)', P5 + '51102F6V-F-June-30-2015x.docx'],
  c1: ['Form 52-109F1, annual CEO and CFO certificate (Word)', P5 + '52109F1-F.doc'],
  c2: ['Form 52-109F2, interim CEO and CFO certificate (Word)', P5 + 'postIFRS-52109F2-F.doc'],
  cv1: ['Form 52-109FV1, annual certificate for venture issuers (Word)', P5 + 'postIFRS-52109FV1-F.doc'],
  cv2: ['Form 52-109FV2, interim certificate for venture issuers (Word)', P5 + 'postIFRS-52109FV2-F.doc'],
  f1: ['Form 45-106F1, report of exempt distribution (OSC page)', 'https://osc.ca/fr/node/465026'],
  on: ['Form 5284E, Ontario notice of change or annual return (fillable PDF)', 'https://forms.mgcs.gov.on.ca/dataset/00b8386d-f8fd-44fe-afda-384aab67aad3/resource/2c2e82e5-c598-40a5-b5d9-5de63d924dc0/download/5284e.pdf'],
  fed: ['Federal annual return (Corporations Canada page)', 'https://ised-isde.canada.ca/site/corporations-canada/en/node/337']
};
const FILE = {
  sedar: ['SEDAR+', 'https://www.sedarplus.ca/'],
  sedi: ['SEDI', 'https://www.sedi.ca/'],
  obr: ['Ontario Business Registry', 'https://www.ontario.ca/businessregistry'],
  cc: ['Corporations Canada', 'https://ised-isde.canada.ca/site/corporations-canada/en']
};

// In-app forms: [field id, label, hint, kind]. kind: undefined = long text, 'line', 'date'
const FORMS = {
  mcr: { name: 'Material change report', cite: 'Follows the items of Form 51-102F3', f: [
    ['name', 'Item 1. Name and address of company', 'Full name and principal office in Canada'], ['date', 'Item 2. Date of material change', '', 'date'],
    ['news', 'Item 3. News release', 'Date and how it was issued'], ['sum', 'Item 4. Summary of material change', 'Brief and accurate'],
    ['full', 'Item 5.1 Full description of material change', 'Dates, parties, terms, dollar values, reasons and likely effect'], ['rest', 'Item 5.2 Disclosure for restructuring transactions', 'Write "Not applicable" if there is none'],
    ['conf', 'Item 6. Reliance on subsection 7.1(2) of NI 51-102', 'Reasons, only if filing confidentially'], ['omit', 'Item 7. Omitted information', 'Say whether anything was left out as confidential'],
    ['off', 'Item 8. Executive officer', 'Name and business telephone number'], ['rep', 'Item 9. Date of report', '', 'date']] },
  bar: { name: 'Business acquisition report', cite: 'Follows the items of Form 51-102F4', f: [
    ['name', 'Item 1.1 Name and address of company', ''], ['off', 'Item 1.2 Executive officer', 'Name and business telephone number'], ['biz', 'Item 2.1 Nature of business acquired', ''],
    ['date', 'Item 2.2 Acquisition date', '', 'date'], ['con', 'Item 2.3 Consideration', 'Type, amount and source of funds'], ['eff', 'Item 2.4 Effect on financial position', 'Plans for material changes to either business'],
    ['val', 'Item 2.5 Prior valuations', ''], ['par', 'Item 2.6 Parties to transaction', 'Say whether an informed person, associate or affiliate was involved'], ['rep', 'Item 2.7 Date of report', '', 'date'],
    ['fs', 'Item 3. Financial statements and other information', 'List the statements attached']] },
  resolution: { name: 'Board resolution approving statements', cite: 'Template for counsel to review', f: [
    ['corp', 'Corporation', '', 'line'], ['period', 'Statements and period covered', 'For example, audited annual statements for the year ended…'], ['rec', 'Audit committee recommendation', 'Date and outcome'],
    ['res', 'Resolutions', ''], ['date', 'Date of resolution', '', 'date'], ['sig', 'Directors signing', 'One name per line']] },
  conflict: { name: "Director's or officer's disclosure of interest", cite: 'OBCA s. 132, CBCA s. 120', f: [
    ['who', 'Name and position', '', 'line'], ['corp', 'Corporation', '', 'line'], ['deal', 'Contract or transaction', ''], ['int', 'Nature and extent of the interest', 'Write "None" if there is no interest to disclose'],
    ['date', 'Date you became aware of the interest', '', 'date'], ['vote', 'Voting', 'Whether you will leave the meeting and not vote'], ['sig', 'Date signed', '', 'date']] },
  consent: { name: 'Consent to act as director', cite: 'Template for counsel to review', f: [
    ['who', 'Full name', '', 'line'], ['corp', 'Corporation', '', 'line'], ['addr', 'Address for service', ''], ['res', 'Resident Canadian', 'Yes or no. Federal corporations generally need at least 25%', 'line'], ['eff', 'Effective date', '', 'date'], ['sig', 'Date signed', '', 'date']] },
  insider: { name: 'Insider report worksheet', cite: 'Gathers what you enter on SEDI. The report itself is filed there.', f: [
    ['who', 'Insider name and relationship to issuer', '', 'line'], ['corp', 'Issuer', '', 'line'], ['cls', 'Security', 'For example, common shares or share units', 'line'], ['date', 'Date of transaction', '', 'date'],
    ['nat', 'Nature of transaction', 'For example, purchase, sale, grant or exercise', 'line'], ['num', 'Number and unit price', '', 'line'], ['bal', 'Closing balance held', '', 'line'], ['own', 'Direct, indirect or control or direction', '', 'line'], ['rem', 'Remarks', '']] },
  minutes: { name: 'Meeting minutes', cite: 'Template for counsel to review', f: [
    ['corp', 'Corporation', '', 'line'], ['body', 'Meeting of', '', 'line'], ['date', 'Date', '', 'date'], ['place', 'Time and place, or how held', '', 'line'], ['pres', 'Present', 'One name per line'], ['guest', 'Also attending', ''],
    ['chair', 'Chair and secretary of the meeting', ''], ['quor', 'Notice and quorum', ''], ['conf', 'Conflicts disclosed', 'Who, what interest, and whether they left the meeting. Write "None" if there were none'], ['bus', 'Business discussed', ''], ['res', 'Resolutions passed', 'Include any dissent'], ['end', 'Adjournment', '', 'line'], ['sig', 'Date signed', '', 'date']] },
  ack: { name: 'Policy acknowledgement', cite: 'For the director or officer to sign', f: [
    ['corp', 'Corporation', '', 'line'], ['who', 'Name and position', '', 'line'], ['pol', 'Policies read', 'One per line'], ['stmt', 'Acknowledgement', ''], ['sig', 'Date signed', '', 'date']] },
  change: { name: 'Director or officer change sheet', cite: 'Gathers what the government filing asks for', f: [
    ['corp', 'Corporation', '', 'line'], ['who', 'Name of director or officer', '', 'line'], ['what', 'What changed', 'Elected, appointed, resigned, removed or new address'], ['pos', 'Position', '', 'line'], ['addr', 'Address for service', ''], ['eff', 'Effective date', '', 'date']] }
};

const KINDS = { common: 'Common shares', preferred: 'Preferred shares', option: 'Options', warrant: 'Warrants', unit: 'Share units', other: 'Other convertible or security' };
const DILUTE = ['option', 'warrant', 'unit']; // counted in the fully diluted total, one share each

const EVENTS = {
  material: ['Possible material change', 'When did the change happen?'],
  placement: ['Private placement closed', 'Closing date'],
  acquisition: ['Acquisition completed', 'Acquisition date'],
  change: ['Director or officer change', 'Date of the change'],
  trade: ['Insider holdings changed', 'Date of the transaction']
};

function filingsFor(co, events, records) {
  const T = D.today(), v = co.status === 'venture', cb = co.act === 'CBCA', out = [], ty = +T.slice(0, 4);
  const put = (type, period, due, o) => { const id = [co.id, type, period].join('~'); out.push({ id, co: co.id, type, period, due, rec: records[id] || {}, ...o }); };
  const approve = ['Audit committee reviewed', 'Board approved', 'CEO and CFO signed certificates'];
  for (let y = ty - 2; y <= ty + 2; y++) {
    const ye = D.end(y, co.ye), L = D.show(ye);
    put('annual', ye, D.roll(D.add(ye, v ? 120 : 90)), { cat: 'fin', title: v ? 'Annual statements and MD&A' : 'Annual statements, MD&A and AIF', sub: `Year ended ${L}. Due ${v ? 120 : 90} days after year-end.`, steps: ['Auditor finished', ...approve], app: ['resolution'], off: v ? ['cv1', 'mda'] : ['c1', 'mda', 'aif'], file: 'sedar' });
    [[9, 'First-quarter report'], [6, 'Second-quarter report'], [3, 'Third-quarter report']].forEach(([b, t]) => {
      const semi = v && co.semi; if (semi && b !== 6) return;
      const q = D.end(y, co.ye - b);
      put('interim', q, D.roll(D.add(q, v ? 60 : 45)), { cat: 'fin', title: semi ? 'Six-month report' : t, sub: `Period ended ${D.show(q)}. Due ${v ? 60 : 45} days after period-end.`, steps: approve, app: ['resolution'], off: v ? ['cv2', 'mda'] : ['c2', 'mda'], file: 'sedar' });
    });
    put('pay', ye, D.add(ye, v ? 180 : 140), { cat: 'gov', title: 'Executive pay disclosure', sub: `Year ended ${L}. Often included in the meeting circular.`, off: [v ? 'payv' : 'pay'], file: 'sedar' });
    if (co.last) { const six = D.months(ye, 6), fifteen = D.months(co.last, 15, false); if (ye >= co.last && D.months(ye, -12) < co.last) put('meeting', ye, six < fifteen ? six : fifteen, { cat: 'gov', title: 'Hold the annual meeting', sub: `Last meeting ${D.show(co.last)}. Latest date under the ${co.act}${co.meeting && co.meeting > T ? `; planned for ${D.show(co.meeting)}` : ''}.`, steps: ['Date set by the board', 'Notice sent', 'Meeting held', 'Minutes signed'], off: [] }); }
    if (cb) { if (co.anniv) { const a = y + co.anniv.slice(4), an = D.months(D.s(new Date(Date.UTC(y, +co.anniv.slice(5, 7) - 1, 1))), 0).slice(0, 8); const day = Math.min(+co.anniv.slice(8), +D.end(y, +co.anniv.slice(5, 7)).slice(8)); const base = an + String(day).padStart(2, '0'); put('return', String(y), D.add(base, 60), { cat: 'gov', title: 'Federal annual return', sub: `Due within 60 days after the ${D.show(base)} anniversary.`, off: ['fed'], file: 'cc' }); } }
    else put('return', ye, D.months(ye, 6), { cat: 'gov', title: 'Ontario annual return', sub: `Year ended ${L}. Due within 6 months of year-end.`, off: ['on'], file: 'obr' });
  }
  if (co.meeting && co.meeting >= T) put('circular', co.meeting, D.add(co.meeting, -21), { cat: 'gov', title: 'Send meeting notice and circular', sub: `Meeting ${D.show(co.meeting)}. Send no earlier than ${D.show(D.add(co.meeting, cb ? -60 : -50))} and at least 21 days before. Notice-and-access and intermediary timing can be earlier.`, off: ['circ'], file: 'sedar' });
  const keep = out.filter(f => f.rec.filed || (f.due >= (co.from || T) && D.diff(T, f.due) <= 365));
  out.length = 0;
  events.filter(e => e.company === co.id).forEach(e => {
    const w = e.note ? e.note + '. ' : '', on = D.show(e.date), x = { event: e.id, person: e.person };
    if (e.type === 'material') {
      put('release', e.id, e.date, { ...x, cat: 'deal', title: 'Issue a news release', sub: `${w}Required immediately once a material change occurs.`, off: [], file: 'sedar' });
      put('mcr', e.id, D.add(e.date, 10), { ...x, cat: 'deal', title: 'Material change report', sub: `${w}Changed ${on}. Due within 10 days.`, app: ['mcr'], off: ['mcr'], file: 'sedar' });
    }
    if (e.type === 'placement') put('f1', e.id, D.roll(D.add(e.date, 10)), { ...x, cat: 'deal', title: 'Report of exempt distribution', sub: `${w}Closed ${on}. Due within 10 days.`, off: ['f1'], file: 'sedar' });
    if (e.type === 'acquisition') put('bar', e.id, D.add(e.date, 75), { ...x, cat: 'deal', title: 'Business acquisition report', sub: `${w}Acquired ${on}. Needed only if significant: ${v ? 'asset or investment test at 100%' : 'at least two of three tests above 30%'}. Usually due in 75 days.`, steps: ['Significance tests done'], app: ['bar'], off: ['bar'], file: 'sedar' });
    if (e.type === 'change') {
      if (e.who !== 'officer' || !cb) put('noc', e.id, D.add(e.date, 15), { ...x, cat: 'gov', title: cb ? 'Report the director change' : 'Ontario notice of change', sub: `${w}Changed ${on}. Due within 15 days.`, app: e.joined && e.who !== 'officer' ? ['change', 'consent'] : ['change'], off: cb ? [] : ['on'], file: cb ? 'cc' : 'obr' });
      if (e.joined) put('initial', e.id, D.add(e.date, 10), { ...x, cat: 'ins', title: 'First insider report', sub: `${w}Due within 10 days of becoming a reporting insider.`, app: ['insider'], off: [], file: 'sedi' });
    }
    if (e.type === 'trade') put('insider', e.id, D.add(e.date, 5), { ...x, cat: 'ins', title: 'Insider report', sub: `${w}Transaction ${on}. Due within 5 calendar days.`, app: ['insider'], off: [], file: 'sedi' });
  });
  return keep.concat(out).sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
}

// Starter set: key points only. Added to a company when someone chooses "Add the starter set".
const POLICY_SET = [
  ['Related party transactions', 'Audit committee', [
    'The audit committee must approve or ratify any deal between the company and a related party.',
    'Related parties include directors, senior officers, control persons and holders of more than 10% of the votes.',
    'The committee weighs whether the terms match an arm’s-length deal and how large the related party’s interest is.',
    'You cannot take part in approving a deal in which you are the related party.',
    'Some ordinary-course deals are pre-approved, such as where related parties together hold 5% or less of the other company.',
    'Every related party deal is reported to the board and disclosed as the rules require.']],
  ['Confidentiality and trading', 'Corporate secretary', [
    'Do not discuss undisclosed material information outside the company. Inside it, share only with those who need to know.',
    'Speak to the chief executive officer or corporate secretary before any trade in company securities.',
    'Do not trade from the first day of the month after a quarter ends until two days after the financial statements are filed.',
    'Do not trade for two business days after any other news release.',
    'Cancel open orders as soon as you learn undisclosed material information, or before a blackout begins.',
    'Only designated spokespersons answer the media, analysts and shareholders.',
    'File insider reports on SEDI within 5 days of a change and copy the corporate secretary.']],
  ['Whistleblower', 'Audit committee chair', [
    'Report accounting, audit, fraud or serious misconduct concerns to the audit committee chair or the compliance officer.',
    'Reports can be anonymous and are kept confidential as far as an investigation allows.',
    'No one who reports in good faith may be punished or harassed for it.',
    'Named reporters receive an acknowledgement within 10 business days.',
    'The audit committee hears about reports at least quarterly, and records are kept for at least three years.']],
  ['Code of business conduct and ethics', 'Board of directors', [
    'Put the company’s interests first. Directors and executive officers disclose possible conflicts to the board.',
    'Do not work for or hold an interest in a direct competitor, other than under 1% of a public company.',
    'Do not take business opportunities you find through your position.',
    'Do not give or accept gifts beyond insignificant value. Bribes and kickbacks are prohibited everywhere.',
    'Keep records honest and never mislead the auditors.',
    'Only the board can waive the code for a director or executive officer, and waivers are disclosed as required.',
    'Certify each year that you have read, understood and followed the code.']]
];

const DUTIES = [
  ['Loyalty', 'Act honestly and in good faith, with a view to the best interests of the corporation.', 'OBCA s. 134(1)(a)', 'CBCA s. 122(1)(a)'],
  ['Care', 'Use the care, diligence and skill of a reasonably prudent person. Read the package, ask questions, get advice.', 'OBCA s. 134(1)(b)', 'CBCA s. 122(1)(b)'],
  ['Conflicts', 'Disclose any interest in a material contract or transaction. Directors generally step out of the vote.', 'OBCA s. 132', 'CBCA s. 120'],
  ['Compliance', 'Follow the Act, regulations, articles, by-laws and any unanimous shareholder agreement.', 'OBCA s. 134(2)', 'CBCA s. 122(2)'],
  ['Dissent', 'A director who disagrees should have it recorded. One who missed the meeting has 7 days after learning of the resolution.', 'OBCA s. 135', 'CBCA s. 123'],
  ['Wages', 'Directors can be personally liable for up to six months of unpaid wages. The OBCA adds up to 12 months of vacation pay.', 'OBCA s. 131', 'CBCA s. 119'],
  ['Improper payments', 'Directors who approve a dividend or share payment that breaks the solvency tests can have to repay it.', 'OBCA s. 130', 'CBCA s. 118'],
  ['Payroll tax and HST', 'Directors can owe amounts the company failed to remit.', 'Income Tax Act s. 227.1; Excise Tax Act s. 323', 'Income Tax Act s. 227.1; Excise Tax Act s. 323'],
  ['Inside information', 'Do not trade on, or pass along, material information the public does not have.', 'Securities Act (Ontario) s. 76', 'Securities Act (Ontario) s. 76; CBCA s. 131'],
  ['Insider reports', 'File a first report within 10 days of becoming a reporting insider, then within 5 days of each change.', 'NI 55-104', 'NI 55-104']
];
if (typeof module !== 'undefined') module.exports = { D, filingsFor, LINK, FILE };
