// The plain website (no Claude around the page): songs, photos and the conversion all stay on this device.
// Gives library.js the same two stores it gets from Claude, kept in IndexedDB, and turns photos into scores with reader.js.
const LOCAL = !window.claude?.use && (() => {
  const urls = new Map, mem = { rows: new Map, pics: new Map }; let idb = null, heard = [], live = 0;
  const req = r => new Promise((y, n) => { r.onsuccess = () => y(r.result); r.onerror = () => n(r.error) });
  const store = (s, m = 'readonly') => idb.transaction(s, m).objectStore(s);
  const put = async (s, k, v) => { if (idb) await req(store(s, 'readwrite').put(v, k)); mem[s].set(k, v) }, cut = async (s, k) => { if (idb) await req(store(s, 'readwrite').delete(k)); mem[s].delete(k) };
  const snap = p => ({ id: p.split('/').pop(), exists: mem.rows.has(p), data: () => mem.rows.get(p), metadata: { fromCache: false } }), tell = () => heard.forEach(f => f());
  const doc = p => ({ id: p.split('/').pop(), get: async () => snap(p), set: async d => { await put('rows', p, structuredClone(d)); tell() }, update: async d => { if (!mem.rows.has(p)) throw Error('missing ' + p); await put('rows', p, { ...mem.rows.get(p), ...structuredClone(d) }); tell() }, delete: async () => { await cut('rows', p); tell() } });
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const db = { doc, collection: c => ({ doc: i => doc(c + '/' + (i || id())), onSnapshot: f => { const g = () => f({ docs: [...mem.rows.keys()].filter(k => k.startsWith(c + '/')).map(snap), metadata: { fromCache: false } }); heard.push(g); g() } }) };
  const as = { upload: async b => { const i = id(); await put('pics', i, await b.arrayBuffer()); urls.set(i, URL.createObjectURL(b)); return { id: i } }, delete: async i => { await cut('pics', i); URL.revokeObjectURL(urls.get(i)); urls.delete(i) } };
  // ---------- conversion, one song at a time ----------
  let w = null, job = null; const queue = [], look = { id: null, f: 0, step: '' };
  const show = (step, f) => { look.step = step; look.f = f; LOCAL.onprogress?.(look) };
  function worker() {
    if (w) return w; w = new Worker('reader.js' + BUILD, { type: 'module' }); w.onerror = e => end(Error(e.message || 'worker'));
    w.onmessage = ({ data: { k, v } }) => { if (!job && k != 'error') return; if (k == 'load') show(`변환 프로그램을 받는 중 (처음 한 번, 약 150MB)`, v); else if (k == 'ready') show('사진을 읽을 준비 중', 0); else if (k == 'prog') show(v[1] > 1 ? `${v[0]} / ${v[1]}쪽을 읽는 중` : '악보를 읽는 중', v[2]); else if (k == 'twice') show('틀린 곳이 없는지 한 번 더 읽는 중', v); else if (k == 'done') end(null, v); else if (k == 'error') end(Error(v)) }; return w;
  }
  async function end(e, v) {
    const j = job; job = null; live = 0; lock?.release?.().catch(() => { }); lock = null; if (e) { console.error(e); w?.terminate(); w = null } if (!j) return;
    try {
      if (!mem.rows.has('songs/' + j)) return;
      if (e) await doc('songs/' + j).update({ status: 'failed', msg: /memory|allocat|abort/i.test(e.message) ? '이 기기의 메모리가 모자라 멈췄습니다. 다른 탭과 앱을 닫고 다시 해 주세요.' : /load|fetch|network/i.test(e.message) ? '변환 프로그램을 받지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.' : '사진에서 악보를 읽지 못했습니다. 밝은 곳에서 위에서 똑바로 다시 찍어 주세요.' });
      else if (!v.bars) await doc('songs/' + j).update({ status: 'failed', msg: '사진에서 오선을 찾지 못했습니다. 밝은 곳에서 위에서 똑바로, 악보가 화면을 꽉 채우게 다시 찍어 주세요.' });
      else { await doc('scores/' + j).set({ gz: v.gz, at: Date.now() }); await doc('songs/' + j).update({ status: v.left ? 'check' : 'ready', left: v.left, bars: v.bars, bpm: 80, msg: '' }); if (v.lost.length) toast(`${v.lost.join(', ')}쪽은 읽지 못해 뺐습니다.`) }
    } catch (x) { console.error(x); toast('악보를 저장하지 못했습니다. 기기의 저장 공간을 확인해 주세요.') } finally { next() }
  }
  let lock = null;
  async function next() {
    if (job || !queue.length) return; const j = queue.shift(), s = mem.rows.get('songs/' + j); if (!s) return next(); job = look.id = j; show('준비하는 중', 0); navigator.wakeLock?.request('screen').then(l => lock = l, () => { });
    if (s.status != 'waiting') await doc('songs/' + j).update({ status: 'waiting', msg: '' }); const pages = s.pages.map(p => mem.pics.get(p.id)?.slice(0)); if (pages.some(p => !p)) return end(Error('photo is gone')); worker().postMessage({ pages }, pages);
  }
  return {
    db, as, look, url: i => urls.get(i) || '', busy: i => job == i || queue.includes(i), convert: i => { if (job != i && !queue.includes(i)) queue.push(i); next() },
    async open() {
      try { const r = indexedDB.open('lesson', 1); r.onupgradeneeded = () => { r.result.createObjectStore('rows'); r.result.createObjectStore('pics') }; idb = await req(r); navigator.storage?.persist?.().catch(() => { });
        for (const s of ['rows', 'pics']) { const [k, v] = await Promise.all([req(store(s).getAllKeys()), req(store(s).getAll())]); k.forEach((x, i) => mem[s].set(x, v[i])) } mem.pics.forEach((b, i) => urls.set(i, URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })))) }
      catch (e) { console.warn('kept until the page closes', e); idb = null }
      for (const [k, s] of mem.rows) if (k.startsWith('songs/') && s.status == 'waiting') queue.push(k.slice(6)); next();
    },
  };
})();
// A small helper of the browser's: keeps the 150 MB reader on the device and lets it use several processor cores. Needs one reload.
if (LOCAL && 'serviceWorker' in navigator && !self.crossOriginIsolated) navigator.serviceWorker.register('sw.js').then(async () => { await navigator.serviceWorker.ready; let was; try { was = sessionStorage.getItem('sw'); sessionStorage.setItem('sw', '1') } catch { was = 1 } if (!was) location.reload() }).catch(() => { });
// The phone may still hold the page of an older version: ask the site which one is newest, and open that, twice at most, unless something is going on
if (LOCAL && BUILD) (async () => {
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  const t = await (await fetch('index.html?' + Date.now(), { cache: 'no-store' })).text(), v = t.match(/score\.js(\?v=\w+)/)?.[1]; let k;
  if (!v || v == BUILD || (k = +sessionStorage.getItem('new' + v)) > 1 || T || waiting || document.querySelector('dialog[open]')) return;
  sessionStorage.setItem('new' + v, k + 1); location.replace(location.pathname + v);
})().catch(() => { });
