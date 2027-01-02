// Photo -> score, on the visitor's own device: nothing is sent anywhere. Runs in a module worker.
// homr (https://github.com/liebharc/homr, AGPL-3.0) in Pyodide; its networks in ONNX Runtime's WebAssembly build,
// called one step at a time below because Python cannot wait for a promise.
import { loadPyodide } from './omr/pyodide.mjs';
import ortFactory from './omr/ort-wasm-simd-threaded.mjs';
const at = f => new URL('omr/' + f, import.meta.url).href, say = (k, v) => postMessage({ k, v });
const FILES = { seg: ['seg.onnx'], enc: ['enc.onnx'], dec: ['dec.onnx.0', 'dec.onnx.1'], num: ['num.onnx'], rel: ['rel.onnx'], pie: ['pie.onnx'] };
const NT = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - (navigator.hardwareConcurrency > 4 ? 1 : 0))) : 1;
async function fill() { // only brings the large files onto the device. The browser writes them down itself: read here, they would fill the page's memory
  const S = {'rel.onnx': 0.8, 'pie.onnx': 0.7, 'num.onnx': 7.1, 'seg.onnx': 28.7, 'enc.onnx': 26.5, 'dec.onnx.0': 30.0, 'dec.onnx.1': 17.3, 'ort-wasm-simd-threaded.wasm': 14.8, 'pyodide.asm.wasm': 9.6, 'python_stdlib.zip': 2.5, 'numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl': 3.0, 'opencv_python-4.11.0.86-cp314-cp314-pyemscripten_2026_0_wasm32.whl': 10.7, 'pillow-12.2.0-cp314-cp314-pyemscripten_2026_0_wasm32.whl': 1.0}, all = Object.values(S).reduce((a, b) => a + b, 0); let got = 0; const c = self.crossOriginIsolated && await caches.open('reader-1').catch(() => null);
  for (const f in S) {
    const u = at(f), k = new URL(u).pathname; if (c && await c.match(k)) { got += S[f]; continue } const r = await fetch(u + (c ? '?get' : '')); if (!r.ok) throw Error('load ' + f + ' ' + r.status);
    if (c) await c.put(k, r).catch(() => { }); else for (const d = r.body.getReader(); !(await d.read()).done;); got += S[f]; say('load', got / all);
  }
}
async function load(f, keep) { // one file, from the device if it is there. keep: as a blob, which stays outside this page's memory until it is read
  const c = self.crossOriginIsolated && await caches.open('reader-1').catch(() => null), r = c && await c.match(new URL(at(f)).pathname) || await fetch(at(f)); if (!r.ok) throw Error('load ' + f + ' ' + r.status);
  return keep ? r.blob() : new Uint8Array(await r.arrayBuffer());
}
let W; const raw = {}, sess = {}, P = 4, BYTES = { 1: 4, 7: 8, 9: 1, 10: 2, 6: 4, 11: 8 };
const fail = m => { const s = W.stackSave(), p = W.stackAlloc(2 * P); W._OrtGetLastError(p, p + P); const q = W.getValue(p + P, '*'), t = q ? W.UTF8ToString(q) : ''; W.stackRestore(s); throw Error(m + ': ' + t) };
const cstr = s => { const n = W.lengthBytesUTF8(s) + 1, p = W._malloc(n); W.stringToUTF8(s, p, n); return p };
function session(k) { // the model is opened the first time it is needed
  if (sess[k]) return sess[k]; let d = new Uint8Array(new FileReaderSync().readAsArrayBuffer(raw[k])); const size = d.length, p = W._malloc(size); W.HEAPU8.set(d, p); d = null;
  const id = cstr(k), o = W._OrtCreateSessionOptions(99, 0, 0, 0, 0, 0, id, 3, 0, 0); if (!o) fail('options'); const h = W._OrtCreateSession(p, size, o); if (!h) fail('open ' + k); W._free(p); W._OrtReleaseSessionOptions(o);
  const s = W.stackSave(), q = W.stackAlloc(3 * P); W._OrtGetInputOutputCount(h, q, q + P); const ni = W.getValue(q, '*'), no = W.getValue(q + P, '*'), name = i => { if (W._OrtGetInputOutputMetadata(h, i, q, q + P)) fail('names'); return W.getValue(q, '*') };
  const I = {}, O = []; for (let i = 0; i < ni; i++) { const x = name(i); I[W.UTF8ToString(x)] = x } for (let i = 0; i < no; i++) { const x = name(ni + i); O.push([W.UTF8ToString(x), x]) } W.stackRestore(s); return sess[k] = { h, I, O, n: 0 };
}
const close = k => { if (sess[k]) { W._OrtReleaseSession(sess[k].h); delete sess[k] } };  // one big model at a time, to spare a tablet's memory
const T = new Map; let next = 1; // tensors: number -> [handle, memory to free]
globalThis.ort = {
  batch: +new URLSearchParams(self.location.search).get('b') || 1,
  make(type, array, dims) { const v = array.getBuffer('u8'), b = v.data, d = [...dims], p = W._malloc(Math.max(8, b.length)); W.HEAPU8.set(b, p); const s = W.stackSave(), q = W.stackAlloc(P * Math.max(1, d.length)); d.forEach((v, i) => W.setValue(q + i * P, v, '*')); const h = W._OrtCreateTensor(type, p, b.length, q, d.length, 1); W.stackRestore(s); v.release(); if (!h) fail('tensor'); T.set(next, [h, p]); return next++ },
  free(i) { const t = T.get(i); if (!t) return; T.delete(i); W._OrtReleaseTensor(t[0]); if (t[1]) W._free(t[1]) },
  say(k, v) { say(k, v?.toJs ? v.toJs() : v) },
  outputs(k) { return session(k).O.map(o => o[0]) },
  run(k, names, ids, outs) {
    if (k == 'enc') close('seg'); else if (k == 'seg') { close('enc'); close('dec') } const S = session(k), t0 = performance.now(); names = [...names]; ids = [...ids]; outs = [...outs]; const O = Object.fromEntries(S.O), s = W.stackSave(), n = names.length, m = outs.length, a = W.stackAlloc(P * n), b = W.stackAlloc(P * n), c = W.stackAlloc(P * m), d = W.stackAlloc(P * m);
    names.forEach((x, i) => { W.setValue(a + i * P, S.I[x], '*'); W.setValue(b + i * P, T.get(ids[i])[0], '*') }); outs.forEach((x, i) => { W.setValue(c + i * P, O[x], '*'); W.setValue(d + i * P, 0, '*') });
    const ro = W._OrtCreateRunOptions(3, 0, 0, 0), e = W._OrtRun(S.h, a, b, n, c, m, d, ro); W._OrtReleaseRunOptions(ro); if (e) fail('run ' + k); const r = outs.map((_, i) => { T.set(next, [W.getValue(d + i * P, '*'), 0]); return next++ }); W.stackRestore(s);
    (time[k] ??= [0, 0])[0]++; time[k][1] += performance.now() - t0; return r;
  },
  get(i, into) { // without into: its type and shape. Straight from one memory to the other: copies in between pile up faster than they are cleared away
    const s = W.stackSave(), q = W.stackAlloc(4 * P); if (W._OrtGetTensorData(T.get(i)[0], q, q + P, q + 2 * P, q + 3 * P)) fail('read'); const type = W.getValue(q, 'i32') , p = W.getValue(q + P, '*'), dp = W.getValue(q + 2 * P, '*'), n = W.getValue(q + 3 * P, '*'), dims = []; for (let j = 0; j < n; j++)dims.push(W.getValue(dp + j * P, '*')); W._OrtFree(dp); W.stackRestore(s); if (!into) return [type, dims]; const v = into.getBuffer('u8'); v.data.set(W.HEAPU8.subarray(p, p + dims.reduce((x, y) => x * y, 1) * BYTES[type])); v.release() },
};
const time = {};
let py;
const start = async reads => { // reads: false = only put the readings together, which needs none of the networks
  const all = !reads ? [] : Object.entries(FILES).map(async ([k, f]) => { const b = []; for (const x of f) b.push(await load(x, 1)); raw[k] = new Blob(b) });
  const rt = reads && load('ort-wasm-simd-threaded.wasm').then(b => ortFactory({ numThreads: NT, wasmBinary: b.buffer, locateFile: f => at(f) })).then(w => { W = w; if (W._OrtInit(NT, 3)) fail('init') });
  const pp = loadPyodide({ indexURL: at(''), packages: reads ? ['numpy', 'opencv-python', 'pillow'] : ['numpy'], checkIntegrity: false });
  const txt = Promise.all([reads && 'omr/homr.json', 'tools/convert.py', 'reader.py'].map(f => f && fetch(new URL(f + self.location.search, import.meta.url)).then(r => r.text())));
  [py] = await Promise.all([pp, rt, ...all]); const [homr, conv, main] = await txt; py.globals.set('HOMR', homr || ''); py.FS.writeFile('convert.py', conv); py.runPython(main); say('ready');
};
// One page, one reading, then local.js ends this worker: that is the only way to give the memory back, and a phone closes a page that takes too much.
onmessage = async ({ data: { photo, alt, times, readings } }) => {
  try {
    if (!photo && !readings) { await fill(); return say('done') }
    await start(!!photo); const t = performance.now();
    if (photo) { py.FS.writeFile('p0.jpg', new Uint8Array(photo)); const r = py.globals.get('read_page')(!!alt, times || ''); say('done', { ...JSON.parse(r), sec: (performance.now() - t) / 1e3, time, heap: [W.HEAPU8.length >> 20, py._module.HEAPU8.length >> 20], cores: NT }) }
    else say('done', JSON.parse(py.globals.get('put_together')(JSON.stringify(readings))));
  } catch (e) { console.error(e); say('error', String(e?.message || e).slice(-600)) }
};
