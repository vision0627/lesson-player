// Photo -> score, on the visitor's own device: nothing is sent anywhere. Runs in a module worker.
// homr (https://github.com/liebharc/homr, AGPL-3.0) in Pyodide; its networks in ONNX Runtime's WebAssembly build,
// called one step at a time below because Python cannot wait for a promise.
import { loadPyodide } from './omr/pyodide.mjs';
import ortFactory from './omr/ort-wasm-simd-threaded.mjs';
const at = f => new URL('omr/' + f, import.meta.url).href, say = (k, v) => postMessage({ k, v });
const FILES = { seg: ['seg.onnx'], enc: ['enc.onnx'], dec: ['dec.onnx.0', 'dec.onnx.1'], num: ['num.onnx'], rel: ['rel.onnx'], pie: ['pie.onnx'] };
const TOTAL = 154e6; let got = 0;
const NT = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - (navigator.hardwareConcurrency > 4 ? 1 : 0))) : 1;
async function load(f) { // one file, with its progress
  const r = await fetch(at(f)); if (!r.ok) throw Error('load ' + f + ' ' + r.status); const c = [], rd = r.body.getReader(); let n = 0;
  for (; ;) { const { done, value } = await rd.read(); if (done) break; c.push(value); n += value.length; got += value.length; say('load', Math.min(1, got / TOTAL)) }
  const o = new Uint8Array(n); n = 0; for (const x of c) { o.set(x, n); n += x.length } return o;
}
let W; const raw = {}, sess = {}, P = 4, BYTES = { 1: 4, 7: 8, 9: 1, 10: 2, 6: 4, 11: 8 };
const fail = m => { const s = W.stackSave(), p = W.stackAlloc(2 * P); W._OrtGetLastError(p, p + P); const q = W.getValue(p + P, '*'), t = q ? W.UTF8ToString(q) : ''; W.stackRestore(s); throw Error(m + ': ' + t) };
const cstr = s => { const n = W.lengthBytesUTF8(s) + 1, p = W._malloc(n); W.stringToUTF8(s, p, n); return p };
function session(k) { // the model is opened the first time it is needed
  if (sess[k]) return sess[k]; const d = raw[k], p = W._malloc(d.length); W.HEAPU8.set(d, p); 
  const id = cstr(k), o = W._OrtCreateSessionOptions(99, 1, 1, 0, 0, 0, id, 3, 0, 0); if (!o) fail('options'); const h = W._OrtCreateSession(p, d.length, o); if (!h) fail('open ' + k); W._free(p); W._OrtReleaseSessionOptions(o);
  const s = W.stackSave(), q = W.stackAlloc(3 * P); W._OrtGetInputOutputCount(h, q, q + P); const ni = W.getValue(q, '*'), no = W.getValue(q + P, '*'), name = i => { if (W._OrtGetInputOutputMetadata(h, i, q, q + P)) fail('names'); return W.getValue(q, '*') };
  const I = {}, O = []; for (let i = 0; i < ni; i++) { const x = name(i); I[W.UTF8ToString(x)] = x } for (let i = 0; i < no; i++) { const x = name(ni + i); O.push([W.UTF8ToString(x), x]) } W.stackRestore(s); return sess[k] = { h, I, O, n: 0 };
}
const close = k => { if (sess[k]) { W._OrtReleaseSession(sess[k].h); delete sess[k] } };  // one big model at a time, to spare a tablet's memory
const T = new Map; let next = 1; // tensors: number -> [handle, memory to free]
globalThis.ort = {
  make(type, bytes, dims) { const b = bytes, d = [...dims], p = W._malloc(Math.max(8, b.length)); W.HEAPU8.set(b, p); const s = W.stackSave(), q = W.stackAlloc(P * Math.max(1, d.length)); d.forEach((v, i) => W.setValue(q + i * P, v, '*')); const h = W._OrtCreateTensor(type, p, b.length, q, d.length, 1); W.stackRestore(s); if (!h) fail('tensor'); T.set(next, [h, p]); return next++ },
  free(i) { const t = T.get(i); if (!t) return; T.delete(i); W._OrtReleaseTensor(t[0]); if (t[1]) W._free(t[1]) },
  say(k, v) { say(k, v?.toJs ? v.toJs() : v) },
  outputs(k) { return session(k).O.map(o => o[0]) },
  run(k, names, ids, outs) {
    if (k == 'enc') close('seg'); else if (k == 'seg') { close('enc'); close('dec') } const S = session(k), t0 = performance.now(); names = [...names]; ids = [...ids]; outs = [...outs]; const O = Object.fromEntries(S.O), s = W.stackSave(), n = names.length, m = outs.length, a = W.stackAlloc(P * n), b = W.stackAlloc(P * n), c = W.stackAlloc(P * m), d = W.stackAlloc(P * m);
    names.forEach((x, i) => { W.setValue(a + i * P, S.I[x], '*'); W.setValue(b + i * P, T.get(ids[i])[0], '*') }); outs.forEach((x, i) => { W.setValue(c + i * P, O[x], '*'); W.setValue(d + i * P, 0, '*') });
    const ro = W._OrtCreateRunOptions(3, 0, 0, 0), e = W._OrtRun(S.h, a, b, n, c, m, d, ro); W._OrtReleaseRunOptions(ro); if (e) fail('run ' + k); const r = outs.map((_, i) => { T.set(next, [W.getValue(d + i * P, '*'), 0]); return next++ }); W.stackRestore(s);
    (time[k] ??= [0, 0])[0]++; time[k][1] += performance.now() - t0; return r;
  },
  get(i) { const s = W.stackSave(), q = W.stackAlloc(4 * P); if (W._OrtGetTensorData(T.get(i)[0], q, q + P, q + 2 * P, q + 3 * P)) fail('read'); const type = W.getValue(q, 'i32') , p = W.getValue(q + P, '*'), dp = W.getValue(q + 2 * P, '*'), n = W.getValue(q + 3 * P, '*'), dims = []; for (let j = 0; j < n; j++)dims.push(W.getValue(dp + j * P, '*')); W._OrtFree(dp); W.stackRestore(s); return [type, W.HEAPU8.slice(p, p + dims.reduce((x, y) => x * y, 1) * BYTES[type]), dims] },
};
const time = {};
let py;
const ready = (async () => {
  const all = Object.entries(FILES).map(async ([k, f]) => { const p = await Promise.all(f.map(load)); if (p.length == 1) raw[k] = p[0]; else { const o = new Uint8Array(p.reduce((a, b) => a + b.length, 0)); let n = 0; for (const x of p) { o.set(x, n); n += x.length } raw[k] = o } });
  const rt = load('ort-wasm-simd-threaded.wasm').then(b => ortFactory({ numThreads: NT, wasmBinary: b.buffer, locateFile: f => at(f) })).then(w => { W = w; if (W._OrtInit(NT, 3)) fail('init') });
  const pp = loadPyodide({ indexURL: at(''), packages: ['numpy', 'opencv-python', 'pillow'], checkIntegrity: false });
  const txt = Promise.all(['omr/homr.json', 'tools/convert.py', 'reader.py'].map(f => fetch(new URL(f + self.location.search, import.meta.url)).then(r => r.text())));
  [py] = await Promise.all([pp, rt, ...all]); const [homr, conv, main] = await txt; py.globals.set('HOMR', homr); py.FS.writeFile('convert.py', conv); py.runPython(main);
})();
ready.then(() => say('ready'), e => say('error', String(e?.message || e)));
onmessage = async ({ data: { pages, twice = 'auto' } }) => {
  try { await ready; const t = performance.now(); pages.forEach((b, i) => py.FS.writeFile(`p${i}.jpg`, new Uint8Array(b))); const r = py.globals.get('convert_pages')(pages.length, twice); say('done', { ...JSON.parse(r), sec: (performance.now() - t) / 1e3, time, heap: W.HEAPU8.length >> 20, cores: NT }) }
  catch (e) { console.error(e); say('error', String(e?.message || e).slice(-600)) }
};
