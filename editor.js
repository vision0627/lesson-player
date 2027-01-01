// Checking a recognised score: one line at a time, the photo above and the score below
const LENS = ['whole', 'half', 'quarter', 'eighth', '16th', '32nd'], LKO = { whole: '온음표', half: '2분음표', quarter: '4분음표', eighth: '8분음표', '16th': '16분음표', '32nd': '32분음표', '64th': '64분음표' };
const DO = { C: '도', D: '레', E: '미', F: '파', G: '솔', A: '라', B: '시' }, AC = { '-2': '겹내림', '-1': '내림', 0: '', 1: '올림', 2: '겹올림' };
let E = null;
const noteIcon = t => { const o = t == 'whole', h = o || t == 'half', f = { eighth: 1, '16th': 2, '32nd': 3 }[t] || 0; return `<svg class="nt" viewBox="0 0 ${o ? 14 : f ? 18 : 13} 26" aria-hidden="true"><ellipse cx="6.300" cy="21.300" rx="5.200" ry="3.800" transform="rotate(-22 6.300 21.300)"${h ? ' fill="none" stroke="currentColor" stroke-width="2"' : ''}/>${o ? '' : '<path d="M10.700 20V2" fill="none" stroke="currentColor" stroke-width="1.600"/>'}${Array.from({ length: f }, (_, i) => `<path d="M10.700 ${2 + i * 5}c.6 3.600 6.300 4.500 4.800 10 .2-3-2.200-4.300-4.800-4.800z"/>`).join('')}</svg>` };
const SIGN = { '-1': '<path d="M8 3v17c5-2 8-5 7-8-1-2.500-5-2-7 .5"/>', 0: '<path d="M8 3v14l8-2.500M16 21V7.500L8 10"/>', 1: '<path d="M9 4v17M15 3v17M5.500 10.500l13-3M5.500 17l13-3"/>' };
$('e-acc').innerHTML = [1, 0, -1].map(a => `<button data-op="alter" data-v="${a}" aria-label="${['제자리표', '올림표', '내림표'].at(a)}" title="${['제자리표', '올림표', '내림표'].at(a)}"><svg class="i" viewBox="0 0 24 24">${SIGN[a]}</svg></button>`).join('');
$('e-len').innerHTML = LENS.map(t => `<button data-op="length" data-v="${t}" aria-label="${LKO[t]}" title="${LKO[t]}">${noteIcon(t)}</button>`).join('') + '<button data-op="dot" aria-label="점 붙이기" title="점 붙이기"><svg class="nt" viewBox="0 0 20 26"><ellipse cx="6" cy="17" rx="5.200" ry="3.800" transform="rotate(-22 6 17)"/><circle cx="16" cy="17" r="2.300"/></svg></button><button data-op="triplet">셋잇단</button>';

const lineOf = id => E.s.lines.findIndex(l => l.ms.includes(id)), order = () => SC.ids(E.s.doc), flagged = () => order().filter(x => E.s.flags[x]);
const noteOf = id => id && SC.find(E.s.doc, id), barId = n => order()[SC.indexOf(SC.barOf(n))];
async function edit(at) {
  const p = P; if (!p?.mine || !p.score) return; if (T) stop();
  E = { s: p.score, song: p, k: -1, bar: null, sel: null, undo: [], n: 0, up: !!p.pick };
  document.body.classList.add('ed'); $('eti').textContent = p.title; $('esv').textContent = ''; prog();
  await goBar(at || flagged()[0] || order()[0]);
}
async function goBar(id, sel) { E.bar = id; E.sel = sel || null; const k = lineOf(id); if (k != E.k || !P.ed) await line(k); else { pickFirst(); marked() } }
function pickFirst() { const n = noteOf(E.sel); if (n && barId(n) == E.bar) return; const i = order().indexOf(E.bar), all = SC.parts(E.s.doc).flatMap(p => SC.$$(SC.bars(p)[i], 'note')), d = all.find(n => E.s.doubt.includes(n.id)); E.sel = (d || all.find(n => SC.pitch(n)) || all[0])?.id }
async function line(k) { // draw line k again
  const l = E.s.lines[k], me = ++E.n, x = SC.excerpt(E.s.doc, l.ms), old = E.k; E.k = k;
  const p = await build({ ...E.song, score: null }, x, E.song.unit, order().indexOf(l.ms[0]) + (E.up ? 0 : 1)); if (me != E.n || !E) return;
  p.ed = true; p.rev = 'e' + me; number(p, order(), E.up); p.flags = E.s.flags; p.pick = 0;
  const top = $('main').scrollTop; await show(p, p.ms.find(m => m[1] == E.bar)?.[0]); if (k != old) { $('main').scrollTop = 0; photo(true) } else $('main').scrollTop = top; pickFirst(); marked();
}
// ---------- what is marked: the chosen note, doubtful notes, the place on the photo ----------
const PG = new Map();
function photo(fresh) {
  const l = E.s.lines[E.k], pg = E.song.pages?.[l.p], im = $('ci'); $('cut').hidden = !pg; if (!pg) { document.body.style.setProperty('--cut', '0px'); return }
  const src = pic(pg.id); if (im.getAttribute('src') != src) im.src = src;
  const cw = $('cut').clientWidth, near = cw < 680, pos = E.s.pos, i = order().indexOf(E.bar), here = SC.parts(E.s.doc).flatMap(p => SC.$$(SC.bars(p)[i], 'note')).map(n => pos[n.id]).filter(q => q && q[0] == l.p);
  let [x0, y0, x1, y1] = l.box; const mx0 = Math.min(...here.map(q => q[1])), mx1 = Math.max(...here.map(q => q[1]));
  if (near && here.length) { const w = Math.max((x1 - x0) * .5, mx1 - mx0 + 900), c = (mx0 + mx1) / 2; x0 = clamp(c - w / 2, x0, Math.max(x0, x1 - w)); x1 = x0 + w }
  const W = pg.w / 1e4, H = pg.h / 1e4, f = Math.min(cw / ((x1 - x0) * W), innerHeight * (near ? .24 : .3) / ((y1 - y0) * H)), h = (y1 - y0) * H * f;
  $('cut').style.height = h + 'px'; document.body.style.setProperty('--cut', h + 10 + 'px'); const ox = (cw - (x1 - x0) * W * f) / 2 - x0 * W * f, oy = -y0 * H * f; im.style.width = pg.w * f + 'px'; im.style.height = pg.h * f + 'px'; im.style.transform = `translate(${ox}px,${oy}px)`;
  const b = $('cb'), m = $('cm'); b.hidden = !here.length; if (here.length) { b.style.left = ox + (mx0 - 170) * W * f + 'px'; b.style.width = (mx1 - mx0 + 420) * W * f + 'px' }
  const q = pos[E.sel]; m.hidden = !q || q[0] != l.p; if (!m.hidden) m.style.transform = `translate(${ox + q[1] * W * f}px,${oy + q[2] * H * f}px)`;
  PG.set('v', { ox, oy, W: W * f, H: H * f });
}
function marked() {
  if (!E || !P.ed) return; const doc = E.s.doc, i = order().indexOf(E.bar), n = noteOf(E.sel);
  $('score').querySelectorAll('.db,.sel').forEach(e => e.classList.remove('db', 'sel')); for (const d of E.s.doubt) document.getElementById(d)?.classList.add('db');
  document.querySelectorAll('.m').forEach((m, k) => m.classList.toggle('now', vis[k]?.id == E.bar));
  const g = n && document.getElementById(E.sel), hl = $('halo'); hl.hidden = !g;
  if (g) { g.classList.add('sel'); const r = (g.querySelector('.notehead') || g).getBoundingClientRect(), o = $('score').getBoundingClientRect(); hl.style.transform = `translate(${(r.left + r.right) / 2 - o.left}px,${(r.top + r.bottom) / 2 - o.top}px)` }
  const c = SC.count(doc, i), part = n ? SC.parts(doc).indexOf(SC.barOf(n).parentNode) : 0, two = SC.$$(SC.parts(doc)[part], 'staves').some(x => +x.textContent == 2), hand = two ? (n && SC.staffOf(n) == 2 ? '왼손' : '오른손') : INS[E.song.ins];
  const q = n && SC.pitch(n), t = n && SC.txt(n, 'type'); let w = `<b>${P.num[E.bar] ? P.num[E.bar] + '마디' : '시작 마디'}</b>`; if (n) w += ` ${hand} · ${q ? (AC[q.alter] ? AC[q.alter] + ' ' : '') + DO[q.step] : '쉼표'}${t ? ' ' + LKO[t] : ''}`; $('einfo').innerHTML = w;
  const mine = n && c.staves.find(x => x.part == part && x.s == SC.staffOf(n)), d = mine ? mine.got - c.want : 0, fr = v => ({ .125: '⅛', .25: '¼', .5: '½', .75: '¾' })[v % 1] || (v % 1 ? '조금' : ''), say = v => (Math.floor(v) || '') + fr(v) + '박', full = !E.up || i;
  $('ebeat').textContent = !mine || !full ? '' : Math.abs(d) < 1e-3 ? '박자 맞음' : d > 0 ? say(d) + ' 넘침' : say(-d) + ' 모자람'; $('ebeat').className = Math.abs(d) < 1e-3 ? '' : 'bad';
  const left = flagged(), f = !!E.s.flags[E.bar]; $('eok').innerHTML = f ? '이 마디 맞아요' : left.length ? '다음 의심 마디' : '확인 끝내기'; $('eleft').textContent = left.length ? `의심 마디 ${left.length}곳 남음` : '의심 마디를 모두 확인했습니다';
  $('eun').disabled = !E.undo.length; $('epv').disabled = !E.k; $('enx').disabled = E.k >= E.s.lines.length - 1; $('ekn').textContent = `${E.k + 1} / ${E.s.lines.length}줄`;
  const rest = !q; document.querySelectorAll('#ep [data-op]').forEach(b => { const o = b.dataset.op, v = b.dataset.v; b.disabled = !n || (rest && ['step', 'alter', 'tie', 'chordNote'].includes(o)); if (o == 'length') b.setAttribute('aria-pressed', v == t); if (o == 'alter') b.setAttribute('aria-pressed', !!q && q.alter == v); if (o == 'dot') b.setAttribute('aria-pressed', !!n && SC.$$(SC.head(n), 'dot').length > 0); if (o == 'tie') b.setAttribute('aria-pressed', !!n && SC.tied(n, 'start')); if (o == 'triplet') b.setAttribute('aria-pressed', !!n && !!SC.kid(n, 'time-modification')); if (o == 'rest') b.textContent = rest ? '음표로' : '쉼표로' });
  photo();
}
// ---------- choosing: tap a note on the score or on the photo ----------
$('lay').addEventListener('click', e => { if (!P?.ed) return; const i = +e.target.closest('.m')?.dataset.i; if (isNaN(i)) return; const v = vis[i], g = document.getElementById(v.id); let best, bd = 1e9;
  for (const n of g.querySelectorAll('.note,.rest,.mRest')) { if (!noteOf(n.id)) continue; const r = (n.querySelector('.notehead') || n).getBoundingClientRect(), d = Math.hypot(e.clientX - (r.left + r.right) / 2, e.clientY - (r.top + r.bottom) / 2); if (d < bd) bd = d, best = n.id }
  choose(best, v.id) });
function choose(id, bar) { if (T) stop(); E.sel = id; E.bar = bar || barId(noteOf(id)); cur = P.ms.find(m => m[1] == E.bar)?.[0] ?? 0; draw(); marked(); hear() }
function hear() { const n = noteOf(E.sel); if (!n || !SC.pitch(n)) return; const c = SC.chord(n); blip(c.filter(x => SC.pitch(x)).map(x => SC.midi(SC.pitch(x))), SC.parts(E.s.doc).indexOf(SC.barOf(n).parentNode) || !E.song.solo ? 1 : 0) }
$('cut').onclick = e => { const v = PG.get('v'), r = $('cut').getBoundingClientRect(), x = (e.clientX - r.left - v.ox) / v.W, y = (e.clientY - r.top - v.oy) / v.H, l = E.s.lines[E.k]; let best, bd = 1e9;
  for (const b of l.ms) for (const p of SC.parts(E.s.doc)) for (const n of SC.$$(SC.bars(p)[order().indexOf(b)], 'note')) { const q = E.s.pos[n.id]; if (!q || q[0] != l.p) continue; const d = Math.hypot((q[1] - x) * v.W, (q[2] - y) * v.H); if (d < bd) bd = d, best = n.id } if (best) choose(best) };
function stepNote(k) { const i = order().indexOf(E.bar), n = noteOf(E.sel); if (!n) return; const p = SC.barOf(n).parentNode, s = SC.staffOf(n), all = SC.bars(p).flatMap(m => SC.$$(m, 'note').filter(x => SC.staffOf(x) == s)), x = all[all.indexOf(n) + k]; if (!x) return; void i; goBar(barId(x), x.id).then(hear) }
// ---------- changing ----------
const snap = () => ({ xml: SC.ser(E.s.doc), lines: JSON.stringify(E.s.lines), flags: { ...E.s.flags }, doubt: [...E.s.doubt], bar: E.bar, sel: E.sel });
async function change(f) { const b = snap(); let r; try { r = f() } catch (x) { console.error(x); r = '이 마디에는 적용할 수 없습니다' } if (typeof r == 'string') { Object.assign(E.s, { doc: SC.parse(b.xml), lines: JSON.parse(b.lines), flags: b.flags, doubt: b.doubt }); toast(r); return }
  E.undo.push(b); if (E.undo.length > 40) E.undo.shift(); if (r?.sel) E.sel = r.sel; const o = order(); if (!o.includes(E.bar)) E.bar = r?.bar || o[0];
  if (E.s.flags[E.bar] == 'beat') { const c = SC.count(E.s.doc, o.indexOf(E.bar)); if (c.staves.every(x => Math.abs(x.got - c.want) < 1e-3)) delete E.s.flags[E.bar] }
  if (noteOf(E.sel)) E.s.doubt = E.s.doubt.filter(d => d != E.sel); store(); await line(lineOf(E.bar)) }
$('ep').addEventListener('click', e => { const b = e.target.closest('[data-op]'); if (!b || b.disabled) return; apply(b.dataset.op, b.dataset.v) });
async function apply(o, v) { const n = noteOf(E.sel); if (!n) return; if (T) stop(); await change(() => o == 'length' ? SC.op.length(n, v) : SC.op[o](n, v == null ? undefined : +v)); if (!['remove', 'dot', 'length', 'triplet'].includes(o)) hear() }
async function undo() { const b = E.undo.pop(); if (!b) return; if (T) stop(); Object.assign(E.s, { doc: SC.parse(b.xml), lines: JSON.parse(b.lines), flags: b.flags, doubt: b.doubt }); E.bar = b.bar; E.sel = b.sel; store(); E.k = -1; await line(lineOf(E.bar)) }
async function ok() { const o = order(), i = o.indexOf(E.bar), had = E.s.flags[E.bar]; if (had) { E.undo.push(snap()); delete E.s.flags[E.bar]; const ns = new Set(SC.parts(E.s.doc).flatMap(p => SC.$$(SC.bars(p)[i], 'note')).map(n => n.id)); E.s.doubt = E.s.doubt.filter(d => !ns.has(d)); store() }
  const f = flagged(); if (!f.length) { if (!had) return finish(); paint(); marked(); return } const nx = f.find(x => o.indexOf(x) > i) || f[0]; paint(); await goBar(nx) }
$('eok').onclick = ok; $('eun').onclick = undo; $('eplay').onclick = play;
const turn = k => { const l = E.s.lines[E.k + k]; if (l?.ms.length) { if (T) stop(); goBar(l.ms[0]) } }; $('epv').onclick = () => turn(-1); $('enx').onclick = () => turn(1);
// ---------- saving: one record, one write at a time ----------
const SV = { t: 0, busy: null };
function store() { $('esv').textContent = '저장 중'; clearTimeout(SV.t); const s = E.s, id = E.song.id; SV.job = () => write(id, s); SV.t = setTimeout(flush, 900) }
async function flush() { clearTimeout(SV.t); const j = SV.job; SV.job = null; if (SV.busy) await SV.busy; if (!j) return true; SV.busy = j(); const r = await SV.busy; SV.busy = null; return r }
async function write(id, s) { for (let k = 0; k < 2; k++) try { await DB.doc('scores/' + id).set({ gz: await SC.pack(s), at: Date.now() }); const left = Object.keys(s.flags).length, n = SC.ids(s.doc).length; await patch(id, { left, bars: n, status: left ? 'check' : 'ready' }); $('esv').textContent = '저장됨'; return true } catch (x) { console.error(x); await new Promise(r => setTimeout(r, 800)) }
  $('esv').textContent = '저장 안 됨'; toast('고친 내용을 저장하지 못했습니다. 이 화면을 닫지 말고 잠시 뒤 완료를 눌러 주세요.'); SV.job = () => write(id, s); return false }
async function finish() { if (T) stop(); if (!await flush()) return; const e = E, at = e.bar; E = null; document.body.classList.remove('ed'); $('halo').hidden = true; await openScore(e.song, e.s, at) }
$('edone').onclick = finish;
// ---------- whole bars ----------
function barMenu() { const i = order().indexOf(E.bar), d = E.s.doc, ps = SC.parts(d), f = SC.force(ps[0], i), k = SC.fifths(f), b = f.time ? SC.txt(f.time, 'beats') + '/' + SC.txt(f.time, 'beat-type') : '4/4';
  $('mh').textContent = (P.num[E.bar] || '시작 ') + '마디'; $('mk').textContent = k ? (k > 0 ? '올림표 ' : '내림표 ') + Math.abs(k) + '개' : '없음'; $('mkd').disabled = k <= -7; $('mku').disabled = k >= 7;
  $('mt').innerHTML = ['2/4', '3/4', '4/4', '2/2', '3/8', '6/8', '9/8', '12/8'].map(x => `<button data-t="${x}" aria-pressed="${x == b}">${x}</button>`).join('');
  $('mc').innerHTML = ps.flatMap((p, q) => { const two = SC.$$(p, 'staves').some(x => +x.textContent == 2), c = SC.force(p, i).clef; return (two ? [1, 2] : [1]).map(s => { const g = c[s] ? SC.txt(c[s], 'sign') + SC.txt(c[s], 'line') : 'G2'; return `<div class="f"><span>${two ? ['오른손', '왼손'][s - 1] : INS[E.song.ins]} 음자리표</span><div class="sg">${[['G', '높은', 'G2'], ['F', '낮은', 'F4'], ['C', '가온', 'C3'], ['T', '테너', 'C4']].map(([v, t, w]) => `<button data-c="${q},${s},${v}" aria-pressed="${w == g}">${t}</button>`).join('')}</div></div>` }) }).join('');
  for (const [id, dir] of [['mr1', 'forward'], ['mr2', 'backward']]) $(id).setAttribute('aria-checked', SC.bar.hasRepeat(d, i, dir)) }
$('ebar').onclick = () => { if (T) stop(); barMenu(); $('mb').showModal() };
$('mb').addEventListener('click', async e => { const b = e.target.closest('button'); if (!b || b.hasAttribute('data-x')) return; const i = order().indexOf(E.bar), d = E.s.doc, k = SC.fifths(SC.force(SC.parts(d)[0], i));
  if (b.id == 'mkd' || b.id == 'mku') await change(() => SC.bar.key(E.s.doc, i, k + (b.id == 'mku' ? 1 : -1)));
  else if (b.dataset.t) { const [x, y] = b.dataset.t.split('/'); await change(() => SC.bar.time(E.s.doc, i, +x, +y)) }
  else if (b.dataset.c) { const [q, s, v] = b.dataset.c.split(','); await change(() => SC.bar.clef(E.s.doc, i, +q, +s, v)) }
  else if (b.id == 'mr1' || b.id == 'mr2') await change(() => SC.bar.repeat(E.s.doc, i, b.id == 'mr1' ? 'forward' : 'backward'));
  else if (b.id == 'min') { await change(() => { const x = SC.bar.insert(E.s, i); E.bar = x; E.sel = null }); $('mb').close(); return }
  else if (b.id == 'mdel') { await change(() => { const o = order(), x = SC.bar.remove(E.s, i); if (typeof x == 'string') return x; return { bar: o[i + 1] || o[i - 1] } }); $('mb').close(); return }
  barMenu() });
addEventListener('keydown', e => { if (!E || document.querySelector('dialog[open]')) return; const k = e.key; if ((e.metaKey || e.ctrlKey) && k.toLowerCase() == 'z') { e.preventDefault(); undo(); return } if (e.metaKey || e.ctrlKey) return;
  const f = { ArrowUp: () => apply('step', 1), ArrowDown: () => apply('step', -1), ArrowLeft: () => stepNote(-1), ArrowRight: () => stepNote(1), Delete: () => apply('remove'), Backspace: () => apply('remove'), ' ': () => { document.activeElement?.blur?.(); play() }, Enter: null }[k] || (/^[1-6]$/.test(k) ? () => apply('length', LENS[k - 1]) : null); if (f) { e.preventDefault(); f() } });
addEventListener('pagehide', () => { if (SV.job) flush() });
