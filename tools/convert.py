"""Photos of piano-accompaniment pages -> one song for the lesson player.

usage: python convert.py OUT.json page1.jpg [page2.jpg ...]

Every page is read twice by homr (https://github.com/liebharc/homr, AGPL-3.0): once as it is and once
slightly turned, resized and re-toned. Bars on which the two readings disagree, or whose beats do not
add up, are marked as doubtful. OUT.json holds {"gz": base64(gzip(json))} with
  xml    MusicXML, every note with an id, every bar of the first part with an id
  pos    {note id: [page, x, y]}        place on the photo, in 1/10000 of its width and height
  lines  [{p, box:[x0,y0,x1,y1], ms:[bar ids]}]
  flags  {bar id: "beat" | "diff"}      doubt  [note ids on which the readings disagree]
"""
import base64, copy, gzip, json, os, re, sys, tempfile
import xml.etree.ElementTree as ET
from fractions import Fraction as F

DIV = 3360          # ticks per quarter in the result: holds triplets, 5- and 7-tuplets down to 128ths
SECOND = (.8, .88, 1.25)


def second(im):
    import cv2, numpy as np
    h, w = im.shape[:2]; M = cv2.getRotationMatrix2D((w / 2, h / 2), SECOND[0], SECOND[1])
    o = cv2.warpAffine(im, M, (w, h), flags=cv2.INTER_AREA, borderMode=cv2.BORDER_REPLICATE)
    return cv2.LUT(o, np.clip(255 * (np.arange(256) / 255.) ** SECOND[2], 0, 255).astype(np.uint8)), M


def read_chain(args, times=None, both=False):
    """homr on all pages in turn; each page continues in the time signature of the one before"""
    files, alt, tmp = args
    sys.stdout = open(os.devnull, 'w')
    os.environ['OMP_NUM_THREADS'] = '2'
    import cv2, numpy as np
    from homr import main as H
    H.download_weights(False, False, False); H.ort.set_default_logger_severity(3)
    cfg = H.ProcessingConfig(False, False, False, False, -1, False, False, False, False)
    out = []
    for k, f in enumerate(files):
        im = cv2.imread(f); M = None; h, w = im.shape[:2]
        if alt: im, M = second(im)
        t = os.path.join(tmp, f'{"b" if alt else "a"}{k}.png'); cv2.imwrite(t, im); del im
        try:
            x = H.process_image(t, cfg, H.XmlGeneratorArguments(), times); s = open(x).read()
            times = H.last_time_signatures(ET.fromstring(s))
        except Exception as e:
            print(f'page {k+1} reading {"B" if alt else "A"}: {type(e).__name__} {e}', file=sys.stderr); s = None
        out.append((s, None if M is None else cv2.invertAffineTransform(M).tolist(), w, h))
    return (out, times) if both else out


def kids(m, tag): return [c for c in m if c.tag == tag]


def num(e, tag, d=0):
    t = e.findtext(tag); return int(t) if t else d


def page(s, inv, w, h, p, pre):
    """{'S': bars, 'P': bars}, positions. S = single-staff parts (solo), P = the piano"""
    r = ET.fromstring(s, ET.XMLParser(target=ET.TreeBuilder(insert_comments=True))); pos = {}; parts = []
    for i, part in enumerate(r.findall('part')):
        div = 1; two = False; bars = part.findall('measure')
        for b in bars:
            for a in b.iter('attributes'):
                if a.find('divisions') is not None: div = int(a.findtext('divisions')); a.remove(a.find('divisions'))
                if num(a, 'staves') == 2: two = True
            for d in b.iter('duration'): d.text = str(round(F(int(d.text), div) * DIV))
            for k, n in enumerate(b.findall('note')):
                n.set('id', f'{pre}{p}p{i}b{b.get("number")}n{k}')
                for c in list(n):
                    if c.tag is ET.Comment:
                        x, y = map(float, re.findall(r'-?[\d.]+', c.text)[:2]); n.remove(c)
                        if inv: x, y = inv[0][0]*x+inv[0][1]*y+inv[0][2], inv[1][0]*x+inv[1][1]*y+inv[1][2]
                        pos[n.get('id')] = [p, round(x / w * 1e4), round(y / h * 1e4)]
        parts.append((two, bars))
    if not any(t for t, _ in parts) and len(parts) >= 2:      # piano read as two single parts: join them
        a, b = parts[-2][1], parts[-1][1]
        for m, n in zip(a, b):
            total = max([0] + [e for e in ends(m)])
            for at in n.iter('clef'): at.set('number', '2')
            ET.SubElement(ET.SubElement(m, 'backup'), 'duration').text = str(cursor(m))
            for c in n:
                if c.tag == 'print': continue
                for v in c.iter('voice'): v.text = str(int(v.text) + 4)
                for v in c.iter('staff'): v.text = '2'
                m.append(c)
        at = a[0].find('attributes'); i = [c.tag for c in at]; j = i.index('clef') if 'clef' in i else len(i)
        e = ET.Element('staves'); e.text = '2'; at.insert(j, e); parts = parts[:-2] + [(True, a)]
    P = [b for t, b in parts if t]; S = [b for t, b in parts if not t]
    return {'S': S[0] if S else None, 'P': P[-1] if P else None}, pos


def cursor(m):
    t = 0
    for c in m:
        if c.tag == 'note' and c.find('chord') is None: t += num(c, 'duration')
        elif c.tag == 'forward': t += num(c, 'duration')
        elif c.tag == 'backup': t -= num(c, 'duration')
    return t


def notes(m):
    """[(onset, staff, midi, length, id)] and the end of every run of notes"""
    t = prev = 0; out = []; stop = {}
    for c in m:
        if c.tag == 'backup': t -= num(c, 'duration')
        elif c.tag == 'forward': t += num(c, 'duration')
        elif c.tag == 'note':
            d = num(c, 'duration'); s = num(c, 'staff', 1)
            if c.find('chord') is None: prev = t; t += d
            stop[s] = max(stop.get(s, 0), t); p = c.find('pitch')
            if p is not None and c.find('grace') is None:
                out.append((prev, s, 'C D EF G A B'.index(p.findtext('step')) + num(p, 'alter') + 12 * num(p, 'octave') + 12, d, c.get('id')))
    return out, stop


def ends(m): return list(notes(m)[1].values())


def sig(m): return {(a, b, c, d) for a, b, c, d, _ in notes(m)[0]} if m is not None else set()


def full(m, bar): e = ends(m); return bool(e) and all(x == bar for x in e)


def align(A, B):
    n, k = len(A), len(B); D = {(0, 0): (0, None)}
    for i in range(n + 1):
        for j in range(k + 1):
            c = []
            if i and j: c.append((D[i-1, j-1][0] + len(A[i-1] ^ B[j-1]) + (A[i-1] != B[j-1]), 0))
            if i: c.append((D[i-1, j][0] + len(A[i-1]) + 2, 1))
            if j: c.append((D[i, j-1][0] + len(B[j-1]) + 2, 2))
            if c: D[i, j] = min(c)
    M = {}; i, j = n, k
    while i or j:
        t = D[i, j][1]
        if t == 0: M[i-1] = j-1
        i -= t != 2; j -= t != 1
    return M


def bar_lengths(bars):
    L = 4 * DIV; out = []
    for b in bars:
        for t in b.iter('time'): L = round(F(num(t, 'beats', 4) * 4, num(t, 'beat-type', 4)) * DIV)
        out.append(L)
    return out


def combine(reads_a, reads_b):
    """all pages in one score; bars that do not add up are taken from the other reading if it does"""
    S, P, pos, lines, flags, doubt = [], [], {}, [], {}, []; swapped = 0; n0 = 0
    for p, (a, b) in enumerate(zip(reads_a, reads_b)):
        if a[0] is None: a, b = b, (None,) * 4
        if a[0] is None: lines.append(dict(p=p, lost=True, ms=[])); continue
        A, pa = page(*a, p, 'a'); B, pb = page(*b, p, 'b') if b[0] else ({'S': None, 'P': None}, {})
        N = len(A['P'] or A['S']); role = {}; bad = [None] * N; L = bar_lengths(A['P'] or A['S'])
        for r in 'SP':
            X, Y = A[r], B[r]
            if not X: role[r] = None; continue
            X = X[:N] + [ET.Element('measure') for _ in range(N - len(X))]; M = align([sig(m) for m in X], [sig(m) for m in Y]) if Y else {}
            for i in range(N):
                o = Y[M[i]] if i in M else None; ok = full(X[i], L[i]); same = o is not None and sig(X[i]) == sig(o)
                if Y and not same:
                    bad[i] = bad[i] or 'diff'
                    if not ok and o is not None and full(o, L[i]):
                        keep = [c for c in X[i] if c.tag in ('print', 'attributes')]; new = copy.deepcopy(o)
                        for c in [c for c in new if c.tag in ('print', 'attributes')]: new.remove(c)
                        for k, c in enumerate(keep): new.insert(k, c)
                        new.set('number', X[i].get('number')); o, X[i] = X[i], new; swapped += 1; ok = True
                    q = sig(o) if o is not None else set(); doubt += [n[4] for n in notes(X[i])[0] if n[:4] not in q]
                if not ok: bad[i] = 'beat'
            role[r] = X
        main = role['P'] or role['S']
        first = [sum(ends(m)[:1]) for m in main[:1]]
        if p == 0 and bad[0] == 'beat' and all(0 < e < L[0] for r in role.values() if r for e in ends(r[0])):
            tot = {max(ends(r[0])) for r in role.values() if r}
            if len(tot) == 1: bad[0] = None                                                  # an upbeat
        if bad[-1] == 'beat' and p == len(reads_a) - 1: bad[-1] = 'end'
        sysn = [i for i, m in enumerate(main) if i == 0 or any(x.get('new-system') == 'yes' for r in role.values() if r for x in r[i].iter('print'))]
        ids = [f'm{n0+i}' for i in range(N)]; pos.update(pa); pos.update(pb)
        for s, e in zip(sysn, sysn[1:] + [N]):
            pts = [pos[n.get('id')] for r in role.values() if r for m in r[s:e] for n in m.iter('note') if n.get('id') in pos]
            if pts: lines.append(dict(p=p, ms=ids[s:e], box=[min(q[1] for q in pts), min(q[2] for q in pts), max(q[1] for q in pts), max(q[2] for q in pts)]))
            else: lines.append(dict(p=p, ms=ids[s:e], box=[0, 0, 10000, 10000]))
        for i, f in enumerate(bad):
            if f and f != 'end': flags[ids[i]] = f
        for r, T in (('S', S), ('P', P)): T.append((role[r], N, L))
        n0 += N
    # room around every line, up to half way to its neighbours
    for p in {l['p'] for l in lines}:
        q = [l for l in lines if l['p'] == p and l['ms']]
        gaps = [b['box'][1] - a['box'][3] for a, b in zip(q, q[1:])]; g = max(150, sorted(gaps)[len(gaps) // 2] * .5) if gaps else 400
        for l in q: x0, y0, x1, y1 = l['box']; l['box'] = [max(0, x0 - 700), max(0, round(y0 - g)), min(10000, x1 + 350), min(10000, round(y1 + g))]
    root = ET.Element('score-partwise', version='4.0'); pl = ET.SubElement(root, 'part-list'); used = set()
    for r, T in (('S', S), ('P', P)):
        if not any(t[0] for t in T): continue
        sp = ET.SubElement(pl, 'score-part', id=r); ET.SubElement(sp, 'part-name'); part = ET.Element('part', id=r); force = {}; k = 0
        for bars, N, L in T:
            for i in range(N):
                m = bars[i] if bars else ET.Element('measure')
                if not m.findall('note'):
                    for st in ([1] if r == 'S' else [1, 2]):
                        if st == 2: ET.SubElement(ET.SubElement(m, 'backup'), 'duration').text = str(L[i])
                        n = ET.SubElement(m, 'note', id=f'r{r}{k}s{st}'); ET.SubElement(n, 'rest', measure='yes')
                        for t, v in (('duration', L[i]), ('voice', 1 if st == 1 else 5), ('staff', st)): ET.SubElement(n, t).text = str(v)
                m.attrib.clear(); m.set('number', str(k + 1)); m.set('id', f'm{k}' if not used else f'{r}m{k}')
                for c in kids(m, 'print'): m.remove(c)
                for a in kids(m, 'attributes'):
                    for c in list(a):
                        if c.tag in ('staves', 'part-symbol') and k: a.remove(c); continue
                        key = (c.tag, c.get('number', '1') if c.tag == 'clef' else ''); v = ET.tostring(c).strip()
                        if c.tag in ('key', 'time', 'clef'):
                            if force.get(key) == v: a.remove(c)
                            force[key] = v
                    if not len(a): m.remove(a)
                if k == 0:
                    a = m.find('attributes')
                    if a is None: a = ET.Element('attributes'); m.insert(0, a)
                    d = ET.Element('divisions'); d.text = str(DIV); a.insert(0, d)
                part.append(m); k += 1
        used.add(r); root.append(part)
    have = {n.get('id') for n in root.iter('note')}; lost = [l['p'] + 1 for l in lines if l.get('lost')]; lines = [l for l in lines if l['ms']]
    return dict(xml=ET.tostring(root, encoding='unicode'), pos={k: v for k, v in pos.items() if k in have}, lines=lines, flags=flags,
                doubt=[d for d in dict.fromkeys(doubt) if d in have]), (swapped, lost)


def pack(score):
    return base64.b64encode(gzip.compress(json.dumps(score, ensure_ascii=False, separators=(',', ':')).encode(), 9, mtime=0)).decode()


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    out, files = sys.argv[1], sys.argv[2:]
    with tempfile.TemporaryDirectory() as t, ProcessPoolExecutor(2) as ex:
        A, B = ex.map(read_chain, [(files, False, t), (files, True, t)])
    score, (sw, lost) = combine(A, B); n = len(re.findall('<measure ', score['xml'])) // max(1, score['xml'].count('<part id'))
    json.dump(dict(gz=pack(score)), open(out, 'w'))
    print(json.dumps(dict(bars=n, doubtful=len(score['flags']), swapped=sw, lines=len(score['lines']), lost_pages=lost,
                          parts=re.findall('<part id="(.)"', score['xml']), bytes=os.path.getsize(out))))
