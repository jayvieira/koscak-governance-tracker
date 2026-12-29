// Lets the tracker run on any web host. Everything is kept in this browser:
// records in localStorage, uploaded PDFs in IndexedDB. Nothing is sent anywhere.
{
const KEY = 'koscak-tracker-data', subs = {}, urls = {}, files = {};
let data = null;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { throw { message: 'This browser is out of space or blocks storage.' }; } };
const snap = c => ({ docs: Object.entries(data[c] || {}).map(([id, d]) => ({ id, exists: true, data: () => structuredClone(d) })), metadata: { fromCache: false } });
const fire = c => (subs[c] || []).forEach(f => f(snap(c)));
const change = (c, fn) => { data = read() || data; const old = structuredClone(data); try { data[c] ??= {}; fn(data[c]); keep(); } catch (x) { data = old; throw x; } fire(c); };
const merge = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' ? merge(a[k], v) : v; return a; };
const db = { collection: c => ({
  onSnapshot(f) { (subs[c] ??= []).push(f); setTimeout(() => f(snap(c))); },
  doc: id => ({ set: async d => change(c, t => { t[id] = structuredClone(d); }), update: async d => change(c, t => { if (!t[id]) throw { message: 'That entry no longer exists.' }; merge(t[id], d); }), delete: async () => change(c, t => { delete t[id]; }) })
}) };

const idb = new Promise((ok, no) => { const r = indexedDB.open('koscak-tracker', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no({ message: 'This browser cannot store files.' }); });
idb.catch(() => {});
const tx = async (mode, fn) => { const d = await idb; return new Promise((ok, no) => { const t = d.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no({ message: 'The file could not be stored.' }); }); };
const hold = (id, b) => { files[id] = b; urls[id] = URL.createObjectURL(b); };
const assets = { async upload(f) {
  if (f.type !== 'application/pdf') throw { message: 'Choose a PDF file.' };
  const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), b = new Blob([await f.arrayBuffer()], { type: 'application/pdf' });
  await tx('readwrite', s => s.put(b, id)); hold(id, b); return { id };
} };
const downloads = { async save({ filename, data: d }) { const a = document.createElement('a'); a.href = URL.createObjectURL(d instanceof Blob ? d : new Blob([d])); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); return { status: 'saved' }; } };

const ready = (async () => {
  data = read();
  if (!data) { const r = await fetch('sample-data.json'); data = r.ok ? await r.json() : {}; try { keep(); } catch {} }
  try { const d = await idb; await new Promise(ok => { const c = d.transaction('files').objectStore('files').openCursor(); c.onerror = ok; c.onsuccess = () => { const x = c.result; if (!x) return ok(); hold(x.key, x.value); x.continue(); }; }); } catch {}
})().catch(() => { data ??= {}; });
addEventListener('storage', e => { if (e.key === KEY && data) { data = read() || data; Object.keys(subs).forEach(fire); } });

window.claude = {
  use: async n => { await ready; return { db, assets, downloads }[n] ?? null; },
  // Sample documents are files in this folder; uploaded ones live in the browser.
  blobUrl: id => /^files\/[\w-]+\.pdf$/.test(id) ? id : urls[id] || ''
};

// Backup and restore, since records do not travel between browsers
const b64 = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); });
document.getElementById('backup').onclick = async () => {
  await ready; const f = {}; for (const [id, b] of Object.entries(files)) f[id] = await b64(b);
  downloads.save({ filename: 'koscak-tracker-backup.json', data: JSON.stringify({ koscakBackup: 1, data, files: f }) });
};
const note = t => { document.getElementById('note').textContent = t; };
document.getElementById('restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text()); if (j.koscakBackup !== 1 || typeof j.data !== 'object' || !j.data) throw 0;
    if (!confirm('Replace everything in this browser with the backup? This cannot be undone.')) return;
    for (const [id, s] of Object.entries(j.files || {})) { const b = new Blob([Uint8Array.from(atob(s), c => c.charCodeAt(0))], { type: 'application/pdf' }); await tx('readwrite', t => t.put(b, id)); hold(id, b); }
    data = j.data; keep(); location.reload();
  } catch (x) { note(x?.message && !(x instanceof SyntaxError) ? x.message : 'That file is not a tracker backup.'); }
};
}
