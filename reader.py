# Runs inside Pyodide (see reader.js): gives homr the modules it expects, then converts photos with tools/convert.py
import json, os, sys, types
import numpy as np
from js import ort as _ort, postMessage
from pyodide.ffi import to_js

KINDS = {'f': 1, 'l': 7, 'q': 7, '?': 9, 'i': 6, 'd': 11, 'e': 10}; BACK = {1: np.float32, 7: np.int64, 9: np.bool_, 6: np.int32, 11: np.float64, 10: np.float16}
NAMES = {'segnet': 'seg', 'encoder': 'enc', 'decoder': 'dec', 'numbers': 'num', 'staff_relations': 'rel', 'staff_pieces': 'pie'}


now = dict(page=0, pages=1, again=0, seg=1, staffs=1, a=0, b=0)        # for the progress bar


def step(k):
    if k == 'seg': now['a'] += 1
    elif k == 'enc': now['b'] += 1
    else: return
    f = (now['page'] + min(1, now['a'] / now['seg']) * .35 + min(1, now['b'] / now['staffs']) * .65) / now['pages'] / 2 + now['again'] / 2
    _ort.say('twice', f) if now['again'] else _ort.say('prog', to_js([now['page'] + 1, now['pages'], f]))


class OrtValue:
    def __init__(self, i): self.i = i
    def __del__(self): _ort.free(self.i)
    def numpy(self): t, b, d = _ort.get(self.i); return np.frombuffer(b.to_py(), BACK[t]).reshape(d.to_py())
    @staticmethod
    def ortvalue_from_numpy(a, *_):
        a = np.ascontiguousarray(a); k = 7 if a.dtype == np.int64 or a.dtype.kind == 'i' and a.dtype.itemsize == 8 else KINDS[a.dtype.char]
        return OrtValue(_ort.make(k, to_js(memoryview(a.tobytes())), to_js(list(a.shape))))


def value(a):
    a = np.asarray(a); return OrtValue.ortvalue_from_numpy(a.astype(np.int64) if a.dtype.kind == 'i' else a)


class Binding:
    def __init__(self): self.inp = {}; self.out = []; self.res = []
    def bind_cpu_input(self, n, a): self.inp[n] = value(a)
    def bind_ortvalue_input(self, n, v): self.inp[n] = v
    def bind_output(self, n, *_):
        if n not in self.out: self.out.append(n)
    def get_outputs(self): return self.res


class InferenceSession:
    def __init__(self, path, *_, **__): self.k = next(v for n, v in NAMES.items() if os.path.basename(str(path)).startswith(n))
    def io_binding(self): return Binding()
    def get_providers(self): return ['CPUExecutionProvider']
    def _run(self, inp, out):
        step(self.k); return [OrtValue(i) for i in _ort.run(self.k, to_js(list(inp)), to_js([v.i for v in inp.values()]), to_js(out))]
    def run_with_iobinding(self, iobinding, *_): iobinding.res = self._run(iobinding.inp, iobinding.out)
    def run(self, out, feed, *_): return [v.numpy() for v in self._run({n: value(a) for n, a in feed.items()}, list(out or _ort.outputs(self.k).to_py()))]


def module(name, **kw): m = types.ModuleType(name); m.__dict__.update(kw); sys.modules[name] = m; return m


module('typing_extensions', Self=__import__('typing').Self)
module('onnxruntime', InferenceSession=InferenceSession, OrtValue=OrtValue, get_available_providers=lambda: ['CPUExecutionProvider'], set_default_logger_severity=lambda *_: None)
for path, text in json.loads(HOMR).items():
    f = os.path.join('homr', path); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'w').write(text)
sys.path.insert(0, os.getcwd())
import homr
homr.pdf_utils = module('homr.pdf_utils', render_pdf_to_image=None); homr.download_utils = module('homr.download_utils')
homr.title_detection = module('homr.title_detection', detect_title=lambda *_: types.SimpleNamespace(result=lambda *_: ''), download_ocr_weights=lambda: None)
import homr.main, homr.segmentation.inference_segnet as seg, time
homr.main.download_weights = lambda *_: None
import convert
_inference, _staffs, _image = seg.inference, homr.main.parse_staffs, homr.main.process_image


def inference(im, use_gpu_inference, batch_size, step_size, win_size):
    batch, hop, win = batch_size, step_size, win_size
    s = hop if hop > 0 else win // 2; n = len(range(0, max(im.shape[0], win), s)) * len(range(0, max(im.shape[1], win), s)); now.update(seg=-(-n // batch), a=0, b=0); return _inference(im, use_gpu_inference, batch_size, step_size, win_size)


def parse_staffs(debug, staffs, *a, **k): now.update(staffs=max(1, sum(len(r.staffs) for r in staffs)), b=0); return _staffs(debug, staffs, *a, **k)


def process_image(path, *a): now['page'] = int(path.rsplit('/', 1)[1][1:-4]); return _image(path, *a)


seg.inference, homr.main.parse_staffs, homr.main.process_image = inference, parse_staffs, process_image


def convert_pages(n, twice):
    files = [f'p{i}.jpg' for i in range(n)]; out = sys.stdout; now.update(pages=n, again=0); t = time.time()
    try:
        a = convert.read_chain((files, False, '/tmp')); now['again'] = 1
        if twice == 'auto': twice = any(x[0] for x in a) and time.time() - t < 90 * n      # a slow tablet reads once; bars that do not add up are still marked
        b = convert.read_chain((files, True, '/tmp')) if twice else [(None,) * 4] * n
    finally: sys.stdout = out
    score, (_, lost) = convert.combine(a, b); main = score['xml'].count('<measure ') // max(1, score['xml'].count('<part id'))
    return json.dumps(dict(gz=convert.pack(score), bars=main, left=len(score['flags']), lost=lost))
