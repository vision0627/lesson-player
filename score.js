// The website's build number (?v=…), passed on to every file the app loads, so that files of two versions can never mix. Empty elsewhere.
const BUILD=new URL(document.currentScript.src).search;
// The score itself: packing, timing for the player, and every correction a teacher can make.
// A score is {doc: MusicXML document, pos, lines, flags, doubt}. 3360 ticks = one quarter note.
const SC = (() => {
const Q = 3360, NAMES = 'CDEFGAB', SEMI = [0, 2, 4, 5, 7, 9, 11], SHARPS = 'FCGDAEB', FLATS = 'BEADGCF';
const LEN = { whole: 4 * Q, half: 2 * Q, quarter: Q, eighth: Q / 2, '16th': Q / 4, '32nd': Q / 8, '64th': Q / 16 };
const $$ = (e, q) => [...e.querySelectorAll(q)], kid = (e, t) => { for (const c of e.children) if (c.tagName == t) return c; return null };
const txt = (e, t) => kid(e, t)?.textContent, num = (e, t, d = 0) => +(txt(e, t) ?? d);
const parse = s => new DOMParser().parseFromString(s, 'application/xml'), ser = d => new XMLSerializer().serializeToString(d);
// ---------- packing: gzip + base64, so that a whole piece fits in one record ----------
async function pipe(u8, how) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(how)).arrayBuffer()) }
async function pack(s) {
  const u = await pipe(new TextEncoder().encode(JSON.stringify({ xml: ser(s.doc), pos: s.pos, lines: s.lines, flags: s.flags, doubt: s.doubt })), new CompressionStream('gzip'));
  let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(b);
}
async function unpack(b64) {
  const o = JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(atob(b64), c => c.charCodeAt(0)), new DecompressionStream('gzip'))));
  return { ...o, doc: parse(o.xml), xml: undefined };
}
// ---------- finding things ----------
const el = (d, tag, text) => { const e = d.createElement(tag); if (text != null) e.textContent = text; return e };
const parts = d => $$(d, 'part'), bars = p => [...p.children], find = (d, id) => d.querySelector(`[id="${id}"]`);
const barOf = n => n.closest('measure'), indexOf = m => [...m.parentNode.children].indexOf(m), ids = d => bars(parts(d)[0]).map(m => m.id);
const staffOf = n => num(n, 'staff', 1), isRest = n => !!kid(n, 'rest');
const head = n => { while (kid(n, 'chord')) n = n.previousElementSibling; return n };
const chord = n => { const a = [n = head(n)]; while ((n = n.nextElementSibling)?.tagName == 'note' && kid(n, 'chord')) a.push(n); return a };
// what is in force at the start of bar i: key, time and the clef of every staff
function force(part, i) {
  const f = { key: null, time: null, clef: {} };
  bars(part).slice(0, i + 1).forEach((m, k) => { for (const a of m.children) { if (a.tagName != 'attributes') { if (k == i && a.tagName == 'note') break; continue }
    for (const c of a.children) if (c.tagName == 'key') f.key = c; else if (c.tagName == 'time') f.time = c; else if (c.tagName == 'clef') f.clef[c.getAttribute('number') || 1] = c } });
  return f;
}
const fifths = f => f.key ? num(f.key, 'fifths') : 0, barLen = f => f.time ? num(f.time, 'beats', 4) * 4 / num(f.time, 'beat-type', 4) * Q : 4 * Q;
const keyAlter = (step, k) => k > 0 && SHARPS.slice(0, k).includes(step) ? 1 : k < 0 && FLATS.slice(0, -k).includes(step) ? -1 : 0;
// notes of a bar with their start; chord notes share it
function walk(m) {
  let t = 0, p = 0; const out = [];
  for (const c of m.children) {
    const d = num(c, 'duration');
    if (c.tagName == 'backup') t -= d; else if (c.tagName == 'forward') t += d;
    else if (c.tagName == 'note') { if (!kid(c, 'chord')) { p = t; t += d } out.push({ n: c, t: p, d, s: staffOf(c), end: p + d }) }
  }
  return out;
}
function count(d, i) { // beats found in each staff of bar i, and the beats it should have
  const r = []; let want = 0;
  parts(d).forEach((p, k) => { const m = bars(p)[i], e = {}; want = barLen(force(p, i)); for (const w of walk(m)) e[w.s] = Math.max(e[w.s] || 0, w.end); for (const s in e) r.push({ part: k, s: +s, got: e[s] / Q }) });
  return { want: want / Q, staves: r };
}
// ---------- keeping a bar tidy after a change ----------
const ORDER = 'grace chord pitch rest duration tie voice type dot accidental time-modification stem staff beam notations'.split(' ');
const tidy = n => { [...n.children].sort((a, b) => ORDER.indexOf(a.tagName) - ORDER.indexOf(b.tagName)).forEach(c => n.append(c)); return n };
const put = (n, t, v) => { let c = kid(n, t); if (v == null) { c?.remove(); return } if (!c) n.append(c = el(n.ownerDocument, t)); c.textContent = v; tidy(n) };
const pitch = n => { const p = kid(n, 'pitch'); return p && { step: txt(p, 'step'), alter: num(p, 'alter'), oct: num(p, 'octave') } };
const dia = p => p.oct * 7 + NAMES.indexOf(p.step), midi = p => p.oct * 12 + 12 + SEMI[NAMES.indexOf(p.step)] + p.alter;
function setPitch(n, p) { const d = n.ownerDocument; kid(n, 'rest')?.remove(); let e = kid(n, 'pitch'); if (!e) n.append(e = el(d, 'pitch')); e.replaceChildren(el(d, 'step', p.step), ...(p.alter ? [el(d, 'alter', p.alter)] : []), el(d, 'octave', p.oct)); tidy(n) }
const at = (k, alter) => ({ step: NAMES[((k % 7) + 7) % 7], oct: Math.floor(k / 7), alter });
const ACC = { '-2': 'flat-flat', '-1': 'flat', 0: 'natural', 1: 'sharp', 2: 'double-sharp' };
function accidentals(m) { // write exactly the accidentals this bar needs
  const k = fifths(force(m.parentNode, indexOf(m))), seen = {};
  for (const w of walk(m).sort((a, b) => a.t - b.t)) { const p = pitch(w.n); if (!p) continue; const key = w.s + p.step + p.oct;
    if ($$(w.n, 'tie[type=stop]').length) { put(w.n, 'accidental'); continue }
    const now = seen[key] ?? keyAlter(p.step, k); put(w.n, 'accidental', p.alter == now ? null : ACC[p.alter]); seen[key] = p.alter }
}
function plain(m) { // notes that take their sharp or flat from the key signature, not from an accidental
  const seen = {}, out = [];
  for (const w of walk(m).sort((a, b) => a.t - b.t)) { const p = pitch(w.n); if (!p) continue; const key = w.s + p.step + p.oct; if (kid(w.n, 'accidental')) seen[key] = 1; else if (!seen[key]) out.push(w.n) }
  return out;
}
const runs = m => { const r = [[]]; for (const c of m.children) if (c.tagName == 'backup') r.push([]); else if (c.tagName == 'forward') r.at(-1).push(null); else if (c.tagName == 'note' && !kid(c, 'chord') && !kid(c, 'grace')) r.at(-1).push(c); return r };
function beams(m) {
  const f = force(m.parentNode, indexOf(m)), bt = f.time ? num(f.time, 'beat-type', 4) : 4, b = f.time ? num(f.time, 'beats', 4) : 4, g = bt == 8 ? (b % 3 ? Q / 2 * b : Q * 1.5) : Q, N = { eighth: 1, '16th': 2, '32nd': 3, '64th': 4 };
  const start = new Map(walk(m).map(w => [w.n, w.t])); $$(m, 'beam').forEach(x => x.remove()); const multi = {}; for (const r of runs(m)) if (r[0]) { const s = staffOf(r.find(Boolean)); multi[s] = (multi[s] || 0) + 1 }
  for (const r of runs(m)) { let grp = []; const flush = () => { if (grp.length > 1) grp.forEach((n, i) => { const c = N[txt(n, 'type')], pv = i ? N[txt(grp[i-1], 'type')] : 0, nx = i + 1 < grp.length ? N[txt(grp[i+1], 'type')] : 0;
      for (let l = 1; l <= c; l++) { const e = el(m.ownerDocument, 'beam', pv >= l ? nx >= l ? 'continue' : 'end' : nx >= l ? 'begin' : i ? 'backward hook' : 'forward hook'); e.setAttribute('number', l); n.append(e) } tidy(n) }); grp = [] }; let box = -1;
    for (const n of r) { if (!n || isRest(n) || !N[txt(n, 'type')]) { flush(); continue } const k = Math.floor(start.get(n) / g + 1e-6); if (k != box) { flush(); box = k } grp.push(n) } flush();
    for (const n of r) if (n && multi[staffOf(n)] < 2) chord(n).forEach(x => kid(x, 'stem')?.remove()) }
}
const notation = (n, tag, attrs) => { const d = n.ownerDocument; let e = kid(n, 'notations'); if (!e) { n.append(e = el(d, 'notations')); tidy(n) } const t = el(d, tag); for (const k in attrs) t.setAttribute(k, attrs[k]); e.prepend(t) };
function tuplets(m) { // put the bracket round every complete group
  $$(m, 'tuplet').forEach(x => x.remove());
  for (const r of runs(m)) { let g = [], sum = 0; const regular = t => { for (let k = -5; k < 3; k++) if (t == Q * 2 ** k || t == Q * 1.5 * 2 ** k) return true; return false };
    for (const n of r) { if (!n || !kid(n, 'time-modification')) { g = []; sum = 0; continue } g.push(n); sum += num(n, 'duration'); if (g.length > 1 && regular(sum)) { notation(g[0], 'tuplet', { type: 'start', number: 1 }); notation(n, 'tuplet', { type: 'stop', number: 1 }); g = []; sum = 0 } } }
}
function shift(n, delta) { // notes after n move by delta: the next step back in time has to follow
  if (!delta) return; let c = n; while ((c = c.nextElementSibling)) if (c.tagName == 'backup') { const d = kid(c, 'duration'); d.textContent = Math.max(0, +d.textContent + delta); return }
}
const redo = m => { tuplets(m); beams(m); accidentals(m) };
// ---------- ties ----------
function mate(n, dir) { // the other end of a tie
  const p = pitch(n); if (!p) return null; const m = barOf(n), all = walk(m), me = all.find(w => w.n == n), same = w => w.n != n && w.s == me.s && (q => q && dia(q) == dia(p))(pitch(w.n)), nb = dir > 0 ? m.nextElementSibling : m.previousElementSibling;
  if (dir > 0) return (all.find(w => same(w) && w.t == me.end) || nb && walk(nb).find(w => same(w) && w.t == 0))?.n || null;
  return (all.find(w => same(w) && w.end == me.t) || nb && walk(nb).reverse().find(w => same(w) && kid(w.n, 'tie')))?.n || null;
}
const tied = (n, type) => $$(n, `tie[type=${type}]`).length > 0;
const cut = (n, type) => $$(n, `tie[type=${type}],tied[type=${type}]`).forEach(x => x.remove());
function untie(n) { if (tied(n, 'start')) { const x = mate(n, 1); if (x) cut(x, 'stop') } if (tied(n, 'stop')) { const x = mate(n, -1); if (x) cut(x, 'start') } cut(n, 'start'); cut(n, 'stop') }
// ---------- corrections on a note ----------
let seq = 0; const fresh = () => 'u' + Date.now().toString(36) + (seq++).toString(36);
function chain(n) { const a = [n]; let x = n; while (tied(x, 'start') && (x = mate(x, 1)) && !a.includes(x)) a.push(x); x = n; while (tied(x, 'stop') && (x = mate(x, -1)) && !a.includes(x)) a.push(x); return a }
const op = {
  step(n, k) { if (!pitch(n)) return; const all = chain(n); for (const x of all) { const d = dia(pitch(x)) + k; if (d < 7 || d > 62) return; const s = NAMES[d % 7]; setPitch(x, at(d, keyAlter(s, fifths(force(barOf(x).parentNode, indexOf(barOf(x))))))) } all.map(barOf).forEach(accidentals) },
  alter(n, a) { const p = pitch(n); if (!p) return; const all = chain(n), v = p.alter == a && a ? 0 : a; for (const x of all) setPitch(x, { ...pitch(x), alter: v }); all.map(barOf).forEach(accidentals) },
  length(n, type, dots) { n = head(n); const c = chord(n), old = num(n, 'duration'), tm = kid(n, 'time-modification'), keep = tm && dots == null ? num(tm, 'normal-notes') / num(tm, 'actual-notes') : 1;
    dots ??= 0; const t = Math.round(LEN[type] * (2 - .5 ** dots) * keep); for (const x of c) { kid(x, 'rest')?.removeAttribute('measure'); if (keep == 1) kid(x, 'time-modification')?.remove(); $$(x, 'dot').forEach(e => e.remove()); put(x, 'type', type); for (let i = 0; i < dots; i++) x.append(el(x.ownerDocument, 'dot')); put(x, 'duration', t); tidy(x) }
    shift(c.at(-1), t - old); redo(barOf(n)) },
  dot(n) { n = head(n); const t = txt(n, 'type') || 'quarter'; op.length(n, t, $$(n, 'dot').length ? 0 : 1) },
  triplet(n) { n = head(n); const m = barOf(n), r = runs(m).find(x => x.includes(n)); let i = r.indexOf(n), g;
    if (kid(n, 'time-modification')) { let a = i, z = i; while (a && !$$(r[a], 'tuplet[type=start]').length && r[a-1] && kid(r[a-1], 'time-modification')) a--; while (!$$(r[z], 'tuplet[type=stop]').length && r[z+1] && kid(r[z+1], 'time-modification')) z++; g = r.slice(a, z + 1);
      for (const h of g) { const t = kid(h, 'time-modification'), old = num(h, 'duration'), v = Math.round(old * num(t, 'actual-notes') / num(t, 'normal-notes')), c = chord(h); c.forEach(x => { kid(x, 'time-modification')?.remove(); put(x, 'duration', v) }); shift(c.at(-1), v - old) } }
    else { g = r.slice(i, i + 3).filter(Boolean); if (g.length < 3) return '뒤에 음이 두 개 더 있어야 셋잇단으로 묶을 수 있습니다'; for (const h of g) { const old = num(h, 'duration'), v = Math.round(old * 2 / 3), c = chord(h); c.forEach(x => { kid(x, 'rest')?.removeAttribute('measure'); const t = el(x.ownerDocument, 'time-modification'); t.append(el(x.ownerDocument, 'actual-notes', 3), el(x.ownerDocument, 'normal-notes', 2)); kid(x, 'time-modification')?.remove(); x.append(t); put(x, 'duration', v) }); shift(c.at(-1), v - old) } }
    redo(m) },
  rest(n) { const m = barOf(n); n = head(n);
    if (isRest(n)) { const near = walk(m).filter(w => w.s == staffOf(n) && pitch(w.n)), t = walk(m).find(w => w.n == n).t, b = near.filter(w => w.t < t).at(-1) || near[0], whole = kid(n, 'rest').hasAttribute('measure') || !txt(n, 'type');
      const c = force(m.parentNode, indexOf(m)).clef[staffOf(n)], mid = bottom(c) + 4, k = fifths(force(m.parentNode, indexOf(m))); setPitch(n, b ? pitch(b.n) : at(mid, keyAlter(NAMES[mid % 7], k))); if (whole) op.length(n, 'quarter', 0) }
    else { chord(n).forEach((x, i) => { untie(x); if (i) x.remove() }); kid(n, 'pitch').remove(); ['accidental', 'stem', 'notations'].forEach(t => kid(n, t)?.remove()); n.append(el(n.ownerDocument, 'rest')); tidy(n) } redo(m) },
  tie(n) { if (!pitch(n)) return; if (tied(n, 'start')) { const x = mate(n, 1); cut(n, 'start'); if (x) cut(x, 'stop'); [n, x].filter(Boolean).map(barOf).forEach(accidentals); return } const x = mate(n, 1); if (!x) return '바로 뒤에 같은 음이 있어야 이을 수 있습니다';
    setPitch(x, { ...pitch(x), alter: pitch(n).alter }); for (const [e, t] of [[n, 'start'], [x, 'stop']]) { const i = el(e.ownerDocument, 'tie'); i.setAttribute('type', t); e.append(i); tidy(e); notation(e, 'tied', { type: t }) } [n, x].map(barOf).forEach(accidentals) },
  chordNote(n) { if (!pitch(n)) return '쉼표에는 화음을 넣을 수 없습니다'; const c = chord(n), top = Math.max(...c.map(x => dia(pitch(x)))) + 2, x = n.cloneNode(true); x.id = fresh(); ['notations', 'accidental', 'beam', 'tie', 'chord'].forEach(t => $$(x, t).forEach(e => e.remove())); x.prepend(el(x.ownerDocument, 'chord')); setPitch(x, at(top, keyAlter(NAMES[top % 7], fifths(force(barOf(n).parentNode, indexOf(barOf(n))))))); c.at(-1).after(x); tidy(x); accidentals(barOf(n)); return { sel: x.id } },
  after(n) { const c = chord(n), x = n.cloneNode(true), m = barOf(n); x.id = fresh(); ['notations', 'accidental', 'beam', 'tie', 'chord', 'time-modification'].forEach(t => $$(x, t).forEach(e => e.remove())); const whole = kid(x, 'rest')?.hasAttribute('measure'); if (whole || !txt(x, 'type')) { kid(x, 'rest')?.removeAttribute('measure'); put(x, 'type', 'quarter') }
    const t = Math.round(LEN[txt(x, 'type')] * (2 - .5 ** $$(x, 'dot').length)); put(x, 'duration', t); c.at(-1).after(x); shift(x, t); redo(m); return { sel: x.id } },
  remove(n) { const m = barOf(n), c = chord(n), i = c.indexOf(n); untie(n); let sel;
    if (c.length > 1) { if (!i) { kid(c[1], 'chord').remove(); const k = kid(n, 'notations'); if (k && !kid(c[1], 'notations')) { c[1].append(k); tidy(c[1]) } } sel = c[i ? i - 1 : 1].id; n.remove() }
    else { const all = walk(m).filter(w => w.s == staffOf(n)), k = all.findIndex(w => w.n == n); if (all.length == 1) { if (!isRest(n)) { op.rest(n); return { sel: n.id } } return '마디에는 쉼표라도 하나 있어야 합니다' } sel = (all[k+1] || all[k-1]).n.id; const d = num(n, 'duration'), p = n.previousElementSibling; shift(n, -d); n.remove(); void p }
    redo(m); return { sel } }
};
const LINE = { G: 4, F: 3, C: 4 }, bottom = c => { const s = c ? txt(c, 'sign') : 'G', l = c ? num(c, 'line') : 2, o = (c ? num(c, 'clef-octave-change') : 0) * 7; return NAMES.indexOf(s) + LINE[s] * 7 - (l - 1) * 2 + o };
// ---------- corrections on whole bars ----------
function attr(m, tag, make, number) { let a = [...m.children].find(c => c.tagName == 'attributes'); if (!a || [...m.children].slice(0, [...m.children].indexOf(a)).some(c => c.tagName == 'note')) m.prepend(a = el(m.ownerDocument, 'attributes'));
  for (const c of [...a.children]) if (c.tagName == tag && (number == null || (c.getAttribute('number') || '1') == number)) c.remove(); a.append(make); const o = 'divisions key time staves part-symbol clef'.split(' '); [...a.children].sort((x, y) => o.indexOf(x.tagName) - o.indexOf(y.tagName)).forEach(c => a.append(c)) }
const has = (m, tag, number) => [...m.children].some(a => a.tagName == 'attributes' && [...a.children].some(c => c.tagName == tag && (number == null || (c.getAttribute('number') || '1') == number)));
const wholeRest = (d, len, s, v, i) => { const n = el(d, 'note'), r = el(d, 'rest'); n.id = i || fresh(); r.setAttribute('measure', 'yes'); n.append(r, el(d, 'duration', len), el(d, 'voice', v), el(d, 'staff', s)); return n };
const renumber = d => parts(d).forEach(p => bars(p).forEach((m, i) => m.setAttribute('number', i + 1)));
const bar = {
  key(d, i, k) { for (const p of parts(d)) { const ms = bars(p); for (let j = i; j < ms.length && (j == i || !has(ms[j], 'key')); j++) { const pl = plain(ms[j]); if (j == i) { const e = el(d, 'key'); e.append(el(d, 'fifths', k)); attr(ms[i], 'key', e) } for (const n of pl) { const q = pitch(n); setPitch(n, { ...q, alter: keyAlter(q.step, k) }) } accidentals(ms[j]) } } },
  time(d, i, b, t) { for (const p of parts(d)) { const ms = bars(p); for (let j = i; j < ms.length && (j == i || !has(ms[j], 'time')); j++) { if (j == i) { const e = el(d, 'time'); e.append(el(d, 'beats', b), el(d, 'beat-type', t)); attr(ms[i], 'time', e) } for (const n of $$(ms[j], 'rest[measure]')) { const x = n.parentNode, o = num(x, 'duration'), v = b * 4 / t * Q; put(x, 'duration', v); shift(x, v - o) } beams(ms[j]) } } },
  clef(d, i, part, s, sign) { const p = parts(d)[part], ms = bars(p), line = { G: 2, F: 4, C: 3, T: 4 }[sign], e = el(d, 'clef'); e.setAttribute('number', s); e.append(el(d, 'sign', sign == 'T' ? 'C' : sign), el(d, 'line', line)); const by = bottom(e) - bottom(force(p, i).clef[s]); if (!by) return;
    for (let j = i; j < ms.length && (j == i || !has(ms[j], 'clef', String(s))); j++) { const pl = new Set(plain(ms[j])), k = fifths(force(p, j)); for (const w of walk(ms[j])) { const q = pitch(w.n); if (w.s != s || !q) continue; const t = at(dia(q) + by, q.alter); if (pl.has(w.n)) t.alter = keyAlter(t.step, k); setPitch(w.n, t) } if (j > i) accidentals(ms[j]) } attr(ms[i], 'clef', e, String(s)); accidentals(ms[i]) },
  insert(sc, i) { const d = sc.doc, id = fresh(); parts(d).forEach((p, k) => { const ref = bars(p)[i], m = el(d, 'measure'), L = barLen(force(p, i)), two = $$(p, 'staves').some(x => +x.textContent == 2); m.id = k ? id + 'p' : id; m.append(wholeRest(d, L, 1, 1)); if (two) { const b = el(d, 'backup'); b.append(el(d, 'duration', L)); m.append(b, wholeRest(d, L, 2, 5)) } ref.after(m) }); const l = sc.lines.find(l => l.ms.includes(ids(d)[i])); l?.ms.splice(l.ms.indexOf(ids(d)[i]) + 1, 0, id); renumber(d); return id },
  remove(sc, i) { const d = sc.doc, id = ids(d)[i]; if (ids(d).length < 2) return '마디가 하나뿐이라 지울 수 없습니다'; for (const p of parts(d)) { const m = bars(p)[i], n = bars(p)[i + 1]; $$(m, 'note').forEach(untie); if (n) for (const a of [...m.children].filter(c => c.tagName == 'attributes')) for (const c of [...a.children]) if (!has(n, c.tagName, c.tagName == 'clef' ? c.getAttribute('number') || '1' : null)) attr(n, c.tagName, c.cloneNode(true), c.tagName == 'clef' ? c.getAttribute('number') || '1' : null); m.remove() }
    for (const l of sc.lines) l.ms = l.ms.filter(x => x != id); sc.lines = sc.lines.filter(l => l.ms.length || l.lost); delete sc.flags[id]; renumber(d) },
  repeat(d, i, dir) { const side = dir == 'forward' ? 'left' : 'right', on = !bar.hasRepeat(d, i, dir); for (const p of parts(d)) { const m = bars(p)[i]; $$(m, 'barline').filter(b => $$(b, `repeat[direction=${dir}]`).length).forEach(b => b.remove()); if (on) { const b = el(d, 'barline'), r = el(d, 'repeat'); b.setAttribute('location', side); r.setAttribute('direction', dir); b.append(el(d, 'bar-style', dir == 'forward' ? 'heavy-light' : 'light-heavy'), r); side == 'left' ? m.prepend(b) : m.append(b) } } },
  hasRepeat: (d, i, dir) => $$(bars(parts(d)[0])[i], `repeat[direction=${dir}]`).length > 0
};
// ---------- a few bars as a little score of their own ----------
function excerpt(d, list) {
  const n = d.cloneNode(true), all = ids(d), a = all.indexOf(list[0]), keep = new Set(list.map(x => all.indexOf(x)));
  parts(d).forEach((p, k) => { const q = parts(n)[k], f = force(p, a), qs = bars(q), m = qs[a], two = $$(p, 'staves').some(x => +x.textContent == 2); qs.forEach((x, i) => { if (!keep.has(i)) x.remove() });
    for (const c of Object.values(f.clef)) if (!has(m, 'clef', c.getAttribute('number') || '1')) attr(m, 'clef', c.cloneNode(true), c.getAttribute('number') || '1'); for (const t of ['key', 'time']) if (f[t] && !has(m, t)) attr(m, t, f[t].cloneNode(true)); if (two && !has(m, 'staves')) attr(m, 'staves', el(n, 'staves', 2)); if (!has(m, 'divisions')) attr(m, 'divisions', el(n, 'divisions', Q));
    $$(q, 'repeat').forEach(r => r.remove()) });
  return n;
}
// ---------- timing for the player ----------
function midiNotes(b64) { // [[start, length, pitch], ...] in quarters, one list for each staff
  const u = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), v = new DataView(u.buffer), tpq = v.getUint16(12), out = []; let p = 14;
  while (p < u.length) { const end = p + 8 + v.getUint32(p + 4); p += 8; let t = 0, st = 0; const on = {}, es = []; const vl = () => { let x = 0, b; do { b = u[p++]; x = x << 7 | b & 127 } while (b & 128); return x };
    while (p < end) { t += vl(); if (u[p] & 128) st = u[p++]; if (st >= 240) { if (st == 255) p++; const n = vl(); p += n } else { const k = st >> 4, a = u[p++], b = k == 12 || k == 13 ? 0 : u[p++]; if (k == 9 && b) (on[a] ??= []).push(t); else if ((k == 8 || k == 9) && on[a]?.length) { const s = on[a].shift(); es.push([s / tpq, (t - s) / tpq, a]) } } }
    p = end; out.push(es.sort((a, b) => a[0] - b[0] || a[2] - b[2])) }
  return out.slice(1);
}
const beat = (b, t) => t == 8 ? (b % 3 == 0 && b > 3 ? 1.5 : .5) : 4 / t;
function timing(d, eng, unit) {
  const base = s => s.replace(/-rend\d+$/, ''), r4 = x => Math.round(x * 1e4) / 1e4, tm = eng.tm, ps = parts(d), f = force(ps[0], 0), b = f.time ? num(f.time, 'beats', 4) : 4, t = f.time ? num(f.time, 'beat-type', 4) : 4;
  const ms = tm.filter(e => e.measureOn).map(e => [e.qstamp, base(e.measureOn)]), end = tm.at(-1).qstamp, all = ids(d), U = {}; let u = unit || beat(b, t);
  bars(ps[0]).forEach((m, i) => { const x = $$(m, 'time')[0]; if (x && i) u = beat(num(x, 'beats', 4), num(x, 'beat-type', 4)); U[all[i]] = u });
  const marks = tm.map(e => [r4(e.qstamp), [...(e.on || []), ...(e.restsOn || [])].map(base), [...(e.off || [])].map(base)]);
  const roles = []; ps.forEach(p => { const two = $$(p, 'staves').some(x => +x.textContent == 2); two ? roles.push(1, 2) : roles.push(0) }); const B = b * 4 / t, U0 = unit || beat(b, t), ev = [], rnd = (s => () => (s = s * 16807 % 2147483647) / 2147483647 - .5)(7);
  const grid = []; ms.forEach((m, i) => { const e = ms[i+1]?.[0] ?? end; for (let q = m[0]; q < e - 1e-4; q += U[m[1]] || U0) grid.push(r4(q)) });
  const first = (ms[1]?.[0] ?? end) - ms[0][0], pick = ms.length > 1 && first < B - .01 ? first : 0;
  midiNotes(eng.midi).forEach((es, k) => { if (!es.length) return; const part = roles[k] ?? 2, mean = es.reduce((a, e) => a + e[2], 0) / es.length; let j = 0;
    es.forEach(([s, l, n], i) => { while (j + 1 < ms.length && ms[j+1][0] <= s + 1e-6) j++; const w = es.slice(Math.max(0, i - 8), i + 9), sm = w.reduce((a, e) => a + e[2], 0) / w.length, o = s - ms[j][0], g = o / U0, acc = o < .01 && !(pick && !j) ? .7 : Math.abs(o - B / 2) < .01 ? .35 : Math.abs(g - Math.round(g)) < .02 ? .1 : -.35;
      ev.push([r4(s), r4(Math.max(l, .03)), n, part, Math.round(Math.min(12, Math.max(4, [8.6, 9, 8.2][part] + acc + .05 * (sm - mean) + .05 * (n - sm) + rnd() * .5)) * 100) / 100]) }) });
  ev.sort((a, b) => a[0] - b[0] || a[3] - b[3] || a[2] - b[2]);
  return { ms, marks, ev, end, grid, bar: B, unit: U0, pick, solo: roles.includes(0) };
}
return { Q, parse, ser, pack, unpack, parts, bars, ids, find, barOf, indexOf, staffOf, isRest, head, chord, force, fifths, count, pitch, midi, dia, txt, kid, tied, op, bar, excerpt, timing, $$, num, bottom };
})();
