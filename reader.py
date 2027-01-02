# Runs inside Pyodide (see reader.js): gives homr the modules it expects, then converts photos with tools/convert.py
import base64, json, os, pickle, sys, types
import numpy as np
from js import ort as _ort, postMessage
from pyodide.ffi import to_js

KINDS = {'f': 1, 'l': 7, 'q': 7, '?': 9, 'i': 6, 'd': 11, 'e': 10}; BACK = {1: np.float32, 7: np.int64, 9: np.bool_, 6: np.int32, 11: np.float64, 10: np.float16}
NAMES = {'segnet': 'seg', 'encoder': 'enc', 'decoder': 'dec', 'numbers': 'num', 'staff_relations': 'rel', 'staff_pieces': 'pie'}


now = dict(seg=1, staffs=1, a=0, b=0)        # for the progress bar


def step(k):
    if k == 'seg': now['a'] += 1
    elif k == 'enc': now['b'] += 1
    else: return
    _ort.say('prog', min(1, now['a'] / now['seg']) * .35 + min(1, now['b'] / now['staffs']) * .65)


class OrtValue:
    def __init__(self, i): self.i = i
    def __del__(self): _ort.free(self.i)
    def numpy(self):
        t, d = _ort.get(self.i); a = np.empty(d.to_py(), BACK[t])
        if a.size: _ort.get(self.i, a.reshape(-1).view(np.uint8))
        return a
    @staticmethod
    def ortvalue_from_numpy(a, *_):
        a = np.ascontiguousarray(a); k = 7 if a.dtype == np.int64 or a.dtype.kind == 'i' and a.dtype.itemsize == 8 else KINDS[a.dtype.char]
        return OrtValue(_ort.make(k, a.reshape(-1).view(np.uint8), to_js(list(a.shape))))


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
EVERY = '''def every_tenth(img, mask):
    out, n = [], 0
    for i in range(0, len(img), 200):
        p = img[i:i + 200][mask[i:i + 200] > 0]; out.append(p[-n % 10::10].copy()); n += len(p)
    return np.concatenate(out)


'''
# The same arithmetic in smaller pieces: bytes instead of floats, and a band of the picture at a time
LEAN = {'segmentation/inference_segnet.py': [
    ('np.transpose(image_org, (2, 0, 1)).astype(np.float32)', 'np.transpose(image_org, (2, 0, 1))'),
    ('data.append(np.argmax(out, axis=0))', 'data.append(np.argmax(out, axis=0).astype(np.uint8))')],
    'autocrop.py': [
    ('img[y : y + h, x : x + w][thresh[y : y + h, x : x + w] > 0][::10]', 'every_tenth(img[y : y + h, x : x + w], thresh[y : y + h, x : x + w])'),
    ('def autocrop(', EVERY + 'def autocrop('),
    ('    difference = np.abs(_chromaticity(smooth) - paper_chromaticity).sum(axis=2)\n', '    far = np.concatenate([np.abs(_chromaticity(smooth[i:i + 200]) - paper_chromaticity).sum(axis=2) > max_chromaticity_difference for i in range(0, len(smooth), 200)])\n'),
    ('smooth.mean(axis=2) > 0.25 * paper_color.mean()', 'np.concatenate([smooth[i:i + 200].mean(axis=2) > 0.25 * paper_color.mean() for i in range(0, len(smooth), 200)])'),
    ('(difference > max_chromaticity_difference)', 'far')]}


def lean(path, text):
    for old, new in LEAN.get(path, []):
        assert old in text, path; text = text.replace(old, new)
    return text


sys.path.insert(0, os.getcwd())
import convert


def put_together(r):
    a, b = json.loads(r); none = (None,) * 4; score, (_, lost) = convert.combine([x['r'] for x in a], [x['r'] if x else none for x in b])
    main = score['xml'].count('<measure ') // max(1, score['xml'].count('<part id'))
    return json.dumps(dict(gz=convert.pack(score), bars=main, left=len(score['flags']), lost=lost))


def read_page(alt, times):
    """one page, once. times: the time signature the page before ended in"""
    out = sys.stdout
    try: r, t = convert.read_chain((['p0.jpg'], alt, '/tmp'), pickle.loads(base64.b64decode(times)) if times else None, True)
    finally: sys.stdout = out
    return json.dumps(dict(r=r[0], times=base64.b64encode(pickle.dumps(t)).decode()))


if HOMR:
    for path, text in json.loads(HOMR).items():
        f = os.path.join('homr', path); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'w').write(lean(path, text))
    import homr
    homr.pdf_utils = module('homr.pdf_utils', render_pdf_to_image=None); homr.download_utils = module('homr.download_utils')
    homr.title_detection = module('homr.title_detection', detect_title=lambda *_: types.SimpleNamespace(result=lambda *_: ''), download_ocr_weights=lambda: None)
    import homr.main, homr.segmentation.inference_segnet as seg, time
    homr.main.download_weights = lambda *_: None
    _inference, _staffs = seg.inference, homr.main.parse_staffs


    def inference(im, use_gpu_inference, batch_size, step_size, win_size):
        batch_size = int(_ort.batch); batch, hop, win = batch_size, step_size, win_size        # few at a time: a phone closes a page that takes too much memory
        s = hop if hop > 0 else win // 2; n = len(range(0, max(im.shape[0], win), s)) * len(range(0, max(im.shape[1], win), s)); now.update(seg=-(-n // batch), a=0, b=0); return _inference(im, use_gpu_inference, batch_size, step_size, win_size)


    def parse_staffs(debug, staffs, *a, **k): now.update(staffs=max(1, sum(len(r.staffs) for r in staffs)), b=0); return _staffs(debug, staffs, *a, **k)


    seg.inference, homr.main.parse_staffs = inference, parse_staffs
