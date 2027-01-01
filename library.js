// My songs: the list, adding photos, and opening a song. Songs live in the page's own storage:
//   songs/<id>  {title, by, ins, status: waiting|check|ready|failed, pages:[{id,w,h}], bpm, bars, left, msg, at}
//   scores/<id> {gz, at}     photos are uploaded as assets and shown from /_blob/<id>
const pic = id => LOCAL ? LOCAL.url(id) : '/_blob/' + encodeURIComponent(id);
let DB = null, AS = null, MY = new Map, dbs = 'load', opening = 0;
const X = '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>', waits = s => s.status == 'waiting' || s.status == 'failed';
let chainW = Promise.resolve();                                     // one write at a time
const patch = (id, data) => chainW = chainW.catch(() => { }).then(() => DB.doc('songs/' + id).update(data));
let kt; const keepTempo = (id, bpm) => { clearTimeout(kt); kt = setTimeout(() => patch(id, { bpm }).catch(() => toast('템포를 저장하지 못했습니다. 인터넷 연결을 확인해 주세요.')), 900) };
// the copy for a family tester (<html data-family>): the tester adds photos, the teacher asks Claude to convert them
const FAM = 'family' in document.documentElement.dataset;
// ---------- the list ----------
const state = s => s.status == 'waiting' ? [LOCAL ? '변환 중' : '변환 대기', 'w'] : s.status == 'failed' ? ['변환 안 됨', 'w'] : s.left ? [`의심 마디 ${s.left}곳`, 'w'] : [`${s.bars || ''}마디`, ''];
function library() {
  const my = [...MY.values()].sort((a, b) => (b.at || 0) - (a.at || 0)), row = s => { const [t, c] = state(s); return `<div class="rw"><button data-p="${esc(s.id)}"${s.id == P?.id ? ' aria-current="true"' : ''}><span class="art" data-c="${esc(s.ins)}">${art(INS[s.ins] ? s.ins : 'violin')}</span><span><b>${esc(s.title)}</b><small>${s.by ? esc(s.by) + ' · ' : ''}<i class="${c}">${t}</i></small></span></button><button class="ic" data-e="${esc(s.id)}" aria-label="${esc(s.title)} 정보 바꾸기"><svg class="i" viewBox="0 0 24 24"><path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="3"/></svg></button></div>` };
  $('mine').innerHTML = my.length ? my.map(row).join('') : `<p class="no">${{ load: '내 곡을 불러오는 중입니다.', slow: '내 곡을 아직 불러오지 못했습니다. 예시 곡은 그대로 쓸 수 있습니다.', off: FAM ? '사진을 넣으려면 초대받은 이메일로 Claude에 로그인하고 이 링크를 다시 열어 주세요. 아래 예시 곡은 바로 연주해 볼 수 있습니다.' : '악보 추가는 앱 주인이 Claude에 로그인했을 때만 됩니다. 아래 예시 곡은 누구나 연주해 볼 수 있습니다.', on: '아직 없습니다' }[dbs]}</p>`;
  const guest = dbs == 'off'; $('new').hidden = $('myh').hidden = guest; $('new').disabled = !DB || !AS;
  $('ls').innerHTML = D.pieces.map(p => `<div class="rw"><button data-p="${p.id}"${p.id == P?.id ? ' aria-current="true"' : ''}><span class="art" data-c="${p.ins}">${art(p.ins)}</span><span><b>${esc(p.title)}</b><small>${esc(p.by)}</small></span></button></div>`).join('');
}
$('lib').addEventListener('click', e => { const b = e.target.closest('[data-p]'), m = e.target.closest('[data-e]'); if (m) { $('lib').close(); return form(MY.get(m.dataset.e)) } if (!b) return; $('lib').close(); if (b.dataset.p != P?.id) open(b.dataset.p) });
$('new').onclick = () => { $('lib').close(); form() };
// ---------- opening ----------
const sample = {};
async function open(id) {
  const me = ++opening; if (T) stop(); const s = MY.get(id), q = D.pieces.find(p => p.id == id) || (s ? null : D.pieces[0]);
  st.piece = s ? id : q.id; save(); title(s || q); busy(true);
  try {
    if (q) { const sc = sample[q.id] ??= await SC.unpack(q.gz); if (me == opening) await put({ id: q.id, title: q.title, by: q.by, ins: q.ins, bpm: q.bpm }, sc, q.unit) }
    else if (waits(s)) waiting4(s);
    else { const d = await DB.doc('scores/' + id).get(); if (me != opening) return; if (!d.exists) throw Error('no score'); const sc = await SC.unpack(d.data().gz); if (me == opening) await openScore(s, sc) }
  } catch (e) { console.error(e); if (me == opening) { $('by').textContent = '악보를 열지 못했습니다. 새로고침해 주세요.'; toast('악보를 열지 못했습니다. 인터넷 연결을 확인하고 다시 골라 주세요.') } }
  finally { if (me == opening) busy(false) }
}
const busy = on => { clearTimeout(busy.t); if (on) busy.t = setTimeout(() => $('load').classList.add('s'), 350); else $('load').classList.remove('s') };
const openScore = (s, sc, at) => put({ id: s.id, mine: true, title: s.title, by: s.by, ins: s.ins, bpm: MY.get(s.id)?.bpm ?? s.bpm, pages: s.pages?.map(p => ({ ...p })), score: sc, flags: sc.flags }, sc, null, at);
async function put(meta, sc, unit, at) {
  const me = opening, p = await build(meta, sc.doc, unit); if (me != opening) return; number(p, SC.ids(sc.doc), !!p.pick);
  document.body.classList.remove('wait'); title(p); await show(p, at ? p.ms.find(m => m[1] == at)?.[0] : 0); if (!at) $('main').scrollTop = 0; ui(); check(); if (ctx) need().forEach(n => load(n).catch(() => { }));
}
function title(s) { document.documentElement.dataset.c = INS[s.ins] ? s.ins : 'violin'; document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--field').trim(); $('art').innerHTML = art(INS[s.ins] ? s.ins : 'violin'); $('ti').textContent = s.title; $('by').textContent = s.by || INS[s.ins] || '' }
function check() { const n = P.mine ? Object.keys(P.flags).length : 0; $('fix').hidden = !P.mine; $('chk').hidden = !n; $('chk').textContent = `의심 마디 ${n}곳 확인하기` }
$('fix').onclick = () => edit(P.ms[mi(here())][1]); $('chk').onclick = () => edit();
const ask = s => FAM ? `「${s.title}」 악보 사진 넣었어요. 변환해 주세요.` : `「${s.title}」 변환해줘`;
function waiting4(s) { // not converted yet: the photos, and what to do next
  P = { ...s, mine: true, wait: true }; anc = []; vis = []; loop = null; layout = ''; document.body.classList.add('wait'); $('fix').hidden = true;
  $('wt').textContent = s.status == 'failed' ? '이 사진은 악보로 바꾸지 못했습니다' : '아직 악보로 바꾸기 전입니다'; $('wd').textContent = s.status == 'failed' ? s.msg || '밝은 곳에서 다시 찍어 추가해 주세요.' : FAM ? '아래 말을 복사해 카카오톡으로 선생님께 보내 주세요. 선생님이 변환하면 이 화면이 저절로 악보로 바뀝니다.' : 'Claude 대화창에 아래 말을 붙여 넣으면 바꿔 드립니다. 끝나면 이 화면이 저절로 악보로 바뀝니다.';
  if (LOCAL) progress(s); $('wagain').hidden = !(LOCAL && s.status == 'failed'); $('wbar').hidden = !(LOCAL && s.status != 'failed'); $('wa').hidden = !!LOCAL || s.status == 'failed'; $('wq').textContent = ask(s); $('wp').innerHTML = (s.pages || []).map((p, i) => `<img src="${pic(p.id)}" alt="${i + 1}쪽" width="${+p.w || 1}" height="${+p.h || 1}" loading="lazy">`).join(''); $('main').scrollTop = 0;
}
function progress(s) { if (s.status == 'failed') return; const k = LOCAL.look, on = k.id == s.id; $('wt').textContent = '악보로 바꾸고 있습니다'; $('wd').textContent = (on ? k.step : '앞 곡이 끝나면 시작합니다') + '. 한 쪽에 1~3분쯤 걸립니다. 이 화면을 켜 두세요.'; $('wb').style.width = (on ? k.f * 100 : 0) + '%' }
if (LOCAL) LOCAL.onprogress = () => { if (P?.wait && MY.has(P.id)) progress(MY.get(P.id)) };
$('wagain').onclick = () => LOCAL.convert(P.id);
function pictures() { $('pics').innerHTML = P.mine ? (P.pages || []).map((p, i) => `<img src="${pic(p.id)}" alt="${i + 1}쪽 사진" width="${+p.w || 1}" height="${+p.h || 1}">`).join('') : `<img src="${P.id}.jpg" alt="인식에 쓴 악보 사진">`; }
async function copy(el, b) { let ok = false; try { await navigator.clipboard.writeText(el.textContent); ok = true } catch { const r = document.createRange(); r.selectNodeContents(el); const g = getSelection(); g.removeAllRanges(); g.addRange(r); try { ok = document.execCommand('copy') } catch { } } b.textContent = ok ? '복사했습니다' : '길게 눌러 복사하세요'; setTimeout(() => b.textContent = '복사', 2500) }
$('wc').onclick = () => copy($('wq'), $('wc')); $('dc').onclick = () => copy($('dq'), $('dc'));
// ---------- adding photos, or changing a song's title ----------
let F = null;
function form(s) {
  F = { s, items: [], ins: s?.ins || st.ins || 'violin', busy: false }; $('ah').textContent = s ? '곡 정보' : '악보 추가'; $('f1').hidden = !!s; $('aform').hidden = false; $('adone').hidden = true;
  $('at').value = s?.title || ''; $('ab').value = s?.by || ''; $('del').hidden = !s; $('del').textContent = '이 곡 지우기'; delete $('del').dataset.sure; $('as').textContent = '저장하기'; $('am').textContent = ''; inst(); thumbs(); $('add').showModal();
}
const inst = () => $('ai').innerHTML = Object.entries(INS).map(([k, t]) => `<button type="button" data-i="${k}" aria-pressed="${k == F.ins}">${t}</button>`).join('');
$('ai').onclick = e => { const k = e.target.closest('button')?.dataset.i; if (k) { F.ins = k; st.ins = k; save(); inst() } };
function thumbs() {
  $('thm').innerHTML = F.items.map((p, i) => `<figure><img src="${p.url}" alt="${i + 1}쪽"><figcaption>${i + 1}쪽</figcaption>${p.warn ? `<p>${p.warn}</p>` : ''}<div><button type="button" data-t="l${i}" aria-label="${i + 1}쪽을 앞으로"${i ? '' : ' disabled'}><svg class="i" viewBox="0 0 24 24"><path d="m14 7-5 5 5 5"/></svg></button><button type="button" data-t="x${i}" aria-label="${i + 1}쪽 빼기">${X}</button><button type="button" data-t="r${i}" aria-label="${i + 1}쪽을 뒤로"${i < F.items.length - 1 ? '' : ' disabled'}><svg class="i" viewBox="0 0 24 24"><path d="m10 7 5 5-5 5"/></svg></button></div></figure>`).join('');
  $('pick').classList.toggle('few', F.items.length > 0); $('pickt').textContent = F.items.length ? '사진 더 넣기' : '사진 찍기 · 고르기'; $('ahint').hidden = F.items.length > 0;
}
$('thm').onclick = e => { const t = e.target.closest('[data-t]')?.dataset.t; if (!t || F.busy) return; const i = +t.slice(1), a = F.items; if (t[0] == 'x') URL.revokeObjectURL(a.splice(i, 1)[0].url); else { const j = i + (t[0] == 'l' ? -1 : 1); [a[i], a[j]] = [a[j], a[i]] } thumbs() };
$('af').onchange = async e => {
  const fs = [...e.target.files], f = F; e.target.value = ''; if (!fs.length) return; $('am').textContent = '사진을 확인하는 중입니다.'; let bad = 0;
  for (const x of fs) { if (F != f) return; try { f.items.push(await shrink(x)); thumbs() } catch (er) { console.error(er); bad++ } }
  if (F == f) $('am').textContent = bad ? `${bad}장은 열 수 없는 파일이라 뺐습니다. 사진(JPG, PNG)으로 넣어 주세요.` : '';
};
async function shrink(file) { // at most 2800 px on the long side, upright, with a warning if it is too blurred or too small to read
  const url = URL.createObjectURL(file), im = new Image; im.src = url; try { await im.decode() } finally { setTimeout(() => URL.revokeObjectURL(url), 1e3) }
  const w0 = im.naturalWidth, h0 = im.naturalHeight, cv = (m, smooth) => { const k = Math.min(1, m / Math.max(w0, h0)), c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k); const g = c.getContext('2d', { willReadFrequently: !!smooth }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); return [c, g] };
  const [c] = cv(2800), [s, g] = cv(1600, true), px = g.getImageData(0, 0, s.width, s.height).data, n = s.width * s.height, L = new Uint8Array(n); for (let i = 0; i < n; i++) L[i] = px[i * 4] * .299 + px[i * 4 + 1] * .587 + px[i * 4 + 2] * .114;
  const hd = new Uint32Array(256), hl = new Uint32Array(256); let m = 0; for (let y = 0; y < s.height; y++) for (let x = 1; x < s.width - 1; x++) { const i = y * s.width + x; hd[Math.abs(L[i + 1] - L[i - 1])]++; hl[L[i]]++; m++ }
  const pc = (h, p) => { let k = 0, i = 0; while (i < 255 && (k += h[i]) < m * p) i++; return i }, sharp = pc(hd, .995) / Math.max(1, pc(hl, .9) - pc(hl, .01));
  const blob = await new Promise((y, x) => c.toBlob(b => b ? y(b) : x(Error('blob')), 'image/jpeg', .88));
  return { blob, w: c.width, h: c.height, url: URL.createObjectURL(blob), sharp, warn: Math.max(w0, h0) < 1500 ? '사진이 작아 잘못 읽힐 수 있습니다' : sharp < .3 ? '흐려 보입니다. 다시 찍는 편이 좋습니다' : w0 > h0 * 1.15 ? '옆으로 누웠다면 바로 세워 다시 찍어 주세요' : '' };
}
$('aform').onsubmit = async e => {
  e.preventDefault(); const f = F, t = $('at').value.trim(), by = $('ab').value.trim(), say = m => $('am').textContent = m; if (f.busy) return;
  if (!f.s && !f.items.length) return say('악보 사진을 먼저 넣어 주세요.'); if (!t) { say('곡 이름을 넣어 주세요.'); $('at').focus(); return }
  f.busy = true; $('as').disabled = true;
  try {
    if (f.s) { await patch(f.s.id, { title: t, by, ins: f.ins }); $('add').close(); if (P.id == f.s.id) { const r = P.ins != f.ins; Object.assign(P, { title: t, by, ins: f.ins }); title(P); if (P.wait) $('wq').textContent = ask(P); else { ui(); if (r && ctx) need().forEach(n => load(n).catch(() => { })) } } return }
    for (const [i, p] of f.items.entries()) { if (p.id) continue; say(`사진을 올리는 중 ${i + 1} / ${f.items.length}`); const r = await AS.upload(p.blob); p.id = r.id }
    say('저장하는 중'); const s = { title: t, by, ins: f.ins, status: 'waiting', pages: f.items.map(({ id, w, h }) => ({ id, w, h })), at: Date.now() }, ref = DB.collection('songs').doc(); await ref.set(s); MY.set(ref.id, { ...s, id: ref.id });
    if (LOCAL) { f.items.forEach(p => URL.revokeObjectURL(p.url)); f.items = []; $('add').close(); LOCAL.convert(ref.id); open(ref.id); return }
    $('aform').hidden = true; $('adone').hidden = false; $('dn').textContent = `사진 ${f.items.length}장을 저장했습니다`; $('dq').textContent = ask(s); if (FAM) $('dx').textContent = '아래 말을 복사해 카카오톡으로 선생님께 보내 주세요. 선생님이 변환하면 이 화면에 저절로 나타납니다.'; f.items.forEach(p => URL.revokeObjectURL(p.url)); f.items = []; open(ref.id);
  } catch (x) { console.error(x); say(x?.code == 'quota_exceeded' ? '저장 공간이 가득 찼습니다. 쓰지 않는 곡을 지워 주세요.' : '저장하지 못했습니다. 인터넷 연결을 확인하고 저장하기를 다시 눌러 주세요. 이미 올라간 사진은 그대로 이어집니다.') }
  finally { f.busy = false; $('as').disabled = false }
};
$('del').onclick = async () => { const b = $('del'), s = F.s; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '한 번 더 누르면 사진과 악보가 모두 지워집니다'; return } b.disabled = true;
  try { await chainW.catch(() => { }); await DB.doc('songs/' + s.id).delete(); await DB.doc('scores/' + s.id).delete(); for (const p of s.pages || []) await AS?.delete(p.id).catch(() => { }); MY.delete(s.id); $('add').close(); toast(`「${s.title}」을 지웠습니다.`); if (P.id == s.id) open(D.pieces[0].id) } catch (x) { console.error(x); $('am').textContent = '지우지 못했습니다. 잠시 뒤 다시 해 주세요.' } finally { b.disabled = false } };
// ---------- start ----------
async function storage(first) {
  const c = LOCAL ? { use: async n => n == 'db' ? LOCAL.db : LOCAL.as } : window.claude; if (LOCAL) await LOCAL.open(); if (!c?.use) { dbs = 'off'; first(); return } const slow = setTimeout(() => { if (dbs == 'load') { dbs = 'slow'; if ($('lib').open) library() } first() }, 1e4);
  [DB, AS] = await Promise.all([c.use('db').catch(() => null), c.use('assets').catch(() => null)]); if (!DB || !AS) { clearTimeout(slow); // a visitor: only the owner can add and see songs
     dbs = 'off'; if ($('lib').open) library(); first(); return }
  DB.collection('songs').onSnapshot(q => { const was = MY; MY = new Map(q.docs.map(d => [d.id, { ...d.data(), id: d.id }])); if (q.metadata.fromCache && !q.docs.length) return; clearTimeout(slow); dbs = 'on'; first(); if ($('lib').open) library();
    for (const [id, s] of MY) { const o = was.get(id); if (o && waits(o) && !waits(s)) { if (P?.id == id && !$('add').open) open(id); toast(`「${s.title}」 악보가 준비됐습니다.${s.left ? ` 의심 마디 ${s.left}곳을 확인해 주세요.` : ''}`) } else if (o && P?.wait && P.id == id && o.status != s.status) waiting4(s) } },
    e => { console.error(e); clearTimeout(slow); dbs = 'slow'; if ($('lib').open) library(); first() });
}
$('add').addEventListener('close', () => { const s = P?.wait && MY.get(P.id); if (s && !waits(s)) open(s.id) });
(async () => {
  try { D = await (await fetch('songs.json' + BUILD)).json() } catch (e) { $('ti').textContent = '페이지를 열지 못했습니다'; $('by').textContent = '새로고침해 주세요.'; console.error(e); return }
  const mine = !D.pieces.some(p => p.id == st.piece); let gone; const first = () => { if (gone) return; gone = 1; open(MY.has(st.piece) ? st.piece : D.pieces.some(p => p.id == st.piece) ? st.piece : D.pieces[0].id) };
  storage(mine ? first : () => { }); if (!mine) first(); else busy(true);
  let rt; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => fit().catch(console.error), 120) }).observe($('main'));
  graph(); ['piano5', 'piano8', 'piano11'].forEach(n => load(n).catch(() => { }));
})();
