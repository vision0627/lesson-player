// The plain website (no Claude around the page): songs, photos and the conversion all stay on this device.
// Gives library.js the same two stores it gets from Claude, kept in IndexedDB, and turns photos into scores with reader.js.
const LOCAL = !window.claude?.use && (() => {
  const urls = new Map, mem = { rows: new Map, pics: new Map }; let idb = null, heard = [];
  const req = r => new Promise((y, n) => { r.onsuccess = () => y(r.result); r.onerror = () => n(r.error) });
  const store = (s, m = 'readonly') => idb.transaction(s, m).objectStore(s);
  const put = async (s, k, v) => { if (idb) await req(store(s, 'readwrite').put(v, k)); mem[s].set(k, v) }, cut = async (s, k) => { if (idb) await req(store(s, 'readwrite').delete(k)); mem[s].delete(k) };
  const snap = p => ({ id: p.split('/').pop(), exists: mem.rows.has(p), data: () => mem.rows.get(p), metadata: { fromCache: false } }), tell = () => heard.forEach(f => f());
  const doc = p => ({ id: p.split('/').pop(), get: async () => snap(p), set: async d => { await put('rows', p, structuredClone(d)); tell() }, update: async d => { if (!mem.rows.has(p)) throw Error('missing ' + p); await put('rows', p, { ...mem.rows.get(p), ...structuredClone(d) }); tell() }, delete: async () => { await cut('rows', p); tell() } });
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const db = { doc, collection: c => ({ doc: i => doc(c + '/' + (i || id())), onSnapshot: f => { const g = () => f({ docs: [...mem.rows.keys()].filter(k => k.startsWith(c + '/')).map(snap), metadata: { fromCache: false } }); heard.push(g); g() } }) };
  const as = { upload: async b => { const i = id(); await put('pics', i, await b.arrayBuffer()); urls.set(i, URL.createObjectURL(b)); return { id: i } }, delete: async i => { await cut('pics', i); URL.revokeObjectURL(urls.get(i)); urls.delete(i) } };
  // ---------- conversion, one song at a time ----------
  // Every page and every reading gets a worker of its own, which ends afterwards: otherwise the memory adds up and a phone closes the page.
  // What was read is kept under parts/<song>, so that a song that was cut off goes on where it stopped.
  let w = null, job = null, lock = null, had = false; const queue = [], look = { id: null, f: 0, step: '' };
  const show = (step, f) => { look.step = step; look.f = f; LOCAL.onprogress?.(look) };
  const ask = (task, on, give = []) => new Promise((y, n) => {
    w = new Worker('reader.js' + BUILD, { type: 'module' }); const stop = (f, x) => { w?.terminate(); w = null; setTimeout(() => f(x), 250) };
    w.onerror = e => stop(n, Error(e.message || 'worker')); w.onmessage = ({ data: { k, v } }) => { if (k == 'done') stop(y, v); else if (k == 'error') stop(n, Error(v)); else on(k, v) }; w.postMessage(task, give);
  });
  async function read(j) {
    const s = mem.rows.get('songs/' + j), n = s.pages.length, key = 'parts/' + j, got = mem.rows.get(key) || { a: [], b: [] }, late = got.a.length == n; let sec = 0;
    const page = async (r, i) => {
      if (got[r][i]) return; const b = mem.pics.get(s.pages[i].id)?.slice(0); if (!b) throw Error('photo is gone');
      const at = (i + (r == 'b' ? n : 0)) / n / 2, step = r == 'b' ? '틀린 곳이 없는지 한 번 더 읽는 중' : n > 1 ? `${i + 1} / ${n}쪽을 읽는 중` : '악보를 읽는 중'; show(step, at);
      const v = await ask({ photo: b, alt: r == 'b', times: got[r][i - 1]?.times }, (k, v) => show(step, at + (k == 'prog' ? v : 0) / n / 2), [b]);
      if (!mem.rows.has('songs/' + j)) throw Error('gone'); got[r][i] = { r: v.r, times: v.times }; sec += v.sec; await put('rows', key, got); (LOCAL.log ??= []).push({ r, i, sec: v.sec, heap: v.heap, cores: v.cores });
    };
    if (!had) { await ask({}, (k, v) => show('변환 프로그램을 받는 중 (처음 한 번, 약 150MB)', v)); had = true }
    for (let i = 0; i < n; i++) await page('a', i);
    if (!late && got.a.some(x => x.r[0]) && sec < 90 * n) for (let i = 0; i < n; i++) await page('b', i); // a slow device, or one that gave up here before, reads once; bars that do not add up are still marked
    show('악보를 만드는 중', .99); return ask({ readings: [got.a, got.a.map((_, i) => got.b[i] || null)] }, () => { });
  }
  async function next() {
    if (job || !queue.length) return; const j = queue.shift(), id = 'songs/' + j, s = mem.rows.get(id); if (!s) return next(); job = look.id = j; show('준비하는 중', 0); navigator.wakeLock?.request('screen').then(l => lock = l, () => { });
    try {
      if (s.status != 'waiting') await doc(id).update({ status: 'waiting', msg: '' }); let v, e; try { v = await read(j) } catch (x) { e = x; console.error(x) }
      if (mem.rows.has(id)) {
        if (e) await doc(id).update({ status: 'failed', msg: /memory|allocat|abort/i.test(e.message) ? '이 기기의 메모리가 모자라 멈췄습니다. 다른 탭과 앱을 닫고 다시 해 주세요.' : /load|fetch|network/i.test(e.message) ? '변환 프로그램을 받지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.' : '사진에서 악보를 읽지 못했습니다. 밝은 곳에서 위에서 똑바로 다시 찍어 주세요.' });
        else if (!v.bars) { await cut('rows', 'parts/' + j); await doc(id).update({ status: 'failed', msg: '사진에서 오선을 찾지 못했습니다. 밝은 곳에서 위에서 똑바로, 악보가 화면을 꽉 채우게 다시 찍어 주세요.' }) }
        else { await doc('scores/' + j).set({ gz: v.gz, at: Date.now() }); await doc(id).update({ status: v.left ? 'check' : 'ready', left: v.left, bars: v.bars, bpm: 80, msg: '', cuts: 0 }); if (v.lost.length) toast(`${v.lost.join(', ')}쪽은 읽지 못해 뺐습니다.`) }
      }
      if (!e || !mem.rows.has(id)) await cut('rows', 'parts/' + j);
    } catch (x) { console.error(x); toast('악보를 저장하지 못했습니다. 기기의 저장 공간을 확인해 주세요.') } finally { lock?.release?.().catch(() => { }); lock = null; job = null; next() }
  }
  return {
    db, as, look, url: i => urls.get(i) || '', busy: i => job == i || queue.includes(i), convert: i => { if (job != i && !queue.includes(i)) queue.push(i); next() },
    async open() {
      try { const r = indexedDB.open('lesson', 1); r.onupgradeneeded = () => { r.result.createObjectStore('rows'); r.result.createObjectStore('pics') }; idb = await req(r); navigator.storage?.persist?.().catch(() => { });
        for (const s of ['rows', 'pics']) { const [k, v] = await Promise.all([req(store(s).getAllKeys()), req(store(s).getAll())]); k.forEach((x, i) => mem[s].set(x, v[i])) } mem.pics.forEach((b, i) => urls.set(i, URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })))) }
      catch (e) { console.warn('kept until the page closes', e); idb = null }
      // Cut off while converting, perhaps by the phone itself: never start again on its own, or the page would be closed each time it is opened
      for (const [k, s] of [...mem.rows]) if (k.startsWith('songs/') && s.status == 'waiting') { const cuts = (s.cuts || 0) + 1, n = mem.rows.get('parts/' + k.slice(6))?.a.length; await doc(k).update({ status: 'failed', cuts, msg: cuts > 1 ? '또 중간에 멈췄습니다. 이 기기의 메모리가 모자란 것 같습니다. 다른 앱과 탭을 닫고 다시 하거나, 컴퓨터나 아이패드에서 이 주소를 열어 사진을 넣어 주세요.' : `변환하는 중에 화면이 닫혔습니다. 다른 앱과 탭을 닫고 아래 단추를 눌러 주세요.${n ? ` 읽어 둔 ${n}쪽은 건너뜁니다.` : ''}` }) }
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
