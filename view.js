// The score on screen, the bar that runs over it, loops and the controls
const INS={flute:'플룻',violin:'바이올린',cello:'첼로'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
// ---------- the engraver: Verovio in a worker, or in the page if a worker cannot start ----------
const EN=(()=>{let w,tk,boot,n=0;const wait={},SIZE=8254797;
  async function start(){
    const r=await fetch('verovio.js');if(!r.ok)throw Error('verovio');const rd=r.body.getReader(),ch=[];let k=0;for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);k+=value.length;const e=$('ld');if(e)e.style.width=Math.min(100,k/SIZE*100)+'%'}
    const src=await(await fetch('engraver.js'+BUILD)).text();
    try{await new Promise((y,x)=>{w=new Worker(URL.createObjectURL(new Blob([...ch,'\n',src],{type:'text/javascript'})));const t=setTimeout(()=>x(Error('slow')),25000);w.onerror=e=>{clearTimeout(t);x(e)};
      w.onmessage=e=>{const m=e.data;if(m.ready){clearTimeout(t);y();return}const p=wait[m.id];delete wait[m.id];m.err?p[1](Error(m.err)):p[0](m.r)}})}
    catch{w?.terminate?.();w=null;const add=s=>new Promise((y,x)=>{const e=document.createElement('script');e.src=s;e.onload=y;e.onerror=x;document.head.append(e)});await add('engraver.js');await add('verovio.js');tk=await toolkit(verovio)}
  }
  return async(xml,width)=>{await(boot??=start().catch(e=>{boot=null;throw e}));return w?new Promise((y,x)=>{wait[++n]=[y,x];w.postMessage({id:n,xml,width})}):engrave(tk,xml,width)}})();
// ---------- cover art ----------
const ART={
flute:'<rect width="100" height="100" fill="#2a63ee"/><path d="M-10 0H60L-10 78z" fill="#4d82ff"/><g transform="rotate(-38 50 50)"><rect x="-30" y="50" width="160" height="22" rx="11" fill="#173fae"/><rect x="-30" y="37" width="160" height="22" rx="11" fill="#dfe8ff"/><rect x="-30" y="51" width="160" height="8" fill="#a9bdf0"/><rect x="-30" y="40" width="160" height="3.5" rx="1.7" fill="#fff"/><g fill="#a9bdf0"><circle cx="15" cy="47" r="10.5"/><circle cx="41" cy="47" r="10.5"/><circle cx="67" cy="47" r="10.5"/><circle cx="93" cy="47" r="10.5"/></g><g fill="#f6f9ff"><circle cx="15" cy="45.5" r="8.5"/><circle cx="41" cy="45.5" r="8.5"/><circle cx="67" cy="45.5" r="8.5"/><circle cx="93" cy="45.5" r="8.5"/></g></g>',
violin:'<rect width="100" height="100" fill="#ffb48a"/><path d="M-6 -6H70C96 8 90 34 80 44c-9 9-7 20 4 28 14 10 14 26 8 40H-6z" fill="#d9480f"/><path d="M-6 -6H58C84 10 78 32 69 43c-9 10-7 22 3 30 13 11 12 24 8 40H-6z" fill="#ee6327"/><g stroke="#ffe3d3" stroke-width="1.3"><path d="M8-2v104M16-2v104M24-2v104"/></g><path d="M61 22c-9-3-16 4-13 14 3 11 10 18 9 31-1 10-8 15-15 11" fill="none" stroke="#5a1703" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="25" r="5" fill="#5a1703"/><circle cx="43" cy="75" r="5.5" fill="#5a1703"/><path d="M46 51l14-3" stroke="#5a1703" stroke-width="2.5"/>',
cello:'<rect width="100" height="100" fill="#9b1c5e"/><path d="M0 100V60C30 44 70 44 100 60v40z" fill="#7a114a"/><path d="M12 88c2-12 8-15 9-26C22 47 34 36 50 36s28 11 29 26c1 11 7 14 9 26H70c-1-9-7-13-20-13s-19 4-20 13z" fill="#f3c9a5"/><path d="M50 50c-6-7-15-1-11 6 2 4 7 6 11 10 4-4 9-6 11-10 4-7-5-13-11-6z" fill="#7a114a"/><g stroke="#ffe9f3" stroke-linecap="round"><path d="M32-4V104" stroke-width="2.8"/><path d="M44-4V104" stroke-width="2.2"/><path d="M56-4V104" stroke-width="1.7"/><path d="M68-4V104" stroke-width="1.2"/></g>'};
const art=n=>`<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" style="display:block">${ART[n]}</svg>`;
let tt;const toast=m=>{const t=$('toast');t.textContent=m;t.style.bottom=Math.max($('pl').offsetHeight,$('ep').offsetHeight)+34+'px';t.classList.add('s');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('s'),5200)};
// ---------- score ----------
// a phone starts with a smaller score, and remembers its own size
const zk=()=>$('score').clientWidth<560?'zp':'z';
const pageWidth=()=>clamp(Math.round($('score').clientWidth/(document.body.classList.contains('ed')?.52:(zk()=='zp'?.26:.42)*1.25**st[zk()])/50)*50,document.body.classList.contains('ed')?700:400,4200);
let layout='',seen={};
// a score becomes something the player can play
async function build(meta,doc,unit,from){from??=short(doc)?0:1;SC.parts(doc).forEach(p=>SC.bars(p).forEach((m,i)=>m.setAttribute('number',i+from)));const W=pageWidth(),xml=SC.ser(doc),eng=await EN(xml,W),p={...meta,...SC.timing(doc,eng,unit),xml,eng:{W,svg:eng.svg}};p.num=Object.fromEntries(p.ms.map(m=>[m[1],0]));
  const low=[...new Set(p.ev.filter(e=>e[3]==2).map(e=>e[0]))];let k=0,m=0;for(const e of p.ev){while(k<low.length&&low[k]<=e[0]+1e-3)k++;while(m+1<p.ms.length&&p.ms[m+1][0]<=e[0]+1e-6)m++;e.ped=Math.min((low[k]??p.end)-.06,(p.ms[m+1]?.[0]??p.end)-.06,e[0]+p.bar/2)}return p}
// does the piece start with an upbeat?
const short=doc=>{const c=SC.count(doc,0);return SC.ids(doc).length>1&&Math.max(...c.staves.map(x=>x.got))<c.want-.01};
const number=(p,ids,up)=>{p.num=Object.fromEntries(ids.map((x,i)=>[x,i+(up?0:1)]))};
function show(p,at=0){if(T)stop();P=p;loop=null;cur=Math.min(at,P.end-.01);layout='';anc=[];return fit()}
async function fit(){if(!P?.xml||document.body.classList.contains('wait'))return;const p=P,W=pageWidth(),key=W+p.id+(p.rev||'');$('zi').disabled=W<=400||st[zk()]>=4;$('zo').disabled=W>=4200||st[zk()]<=-4;
  if(layout!=key){layout=key;if(p.eng.W!=W){const e=await EN(p.xml,W);if(layout!=key||P!=p)return;p.eng={W,svg:e.svg}}
    const d=new DOMParser().parseFromString(p.eng.svg,'image/svg+xml').documentElement;$('score').querySelector(':scope>svg')?.remove();$('score').prepend(document.importNode(d,true))}
  $('score').style.paddingBottom=($('pl').offsetHeight||$('ep').offsetHeight)+50+'px';measure();if(!P.ed)roll()}
function measure(){const s=$('score');if(!P||!s.querySelector(':scope>svg'))return;const o=s.getBoundingClientRect(),R=e=>{const r=e.getBoundingClientRect();return{l:r.left-o.left,r:r.right-o.left,t:r.top-o.top,b:r.bottom-o.top}},E=i=>document.getElementById(i),sys=[];
  seen={};vis=[];
  P.ms.forEach(([,id])=>{if(seen[id])return;const m=E(id),y=[...m.querySelectorAll('.staff')],a=R(y[0].querySelector(':scope>path')),z=R(y.at(-1).querySelectorAll(':scope>path')[4]),g=m.closest('.system');let k=sys.indexOf(g);if(k<0)k=sys.push(g)-1;const v={id,i:vis.length,n:P.num[id],l:a.l,r:a.r,t:a.t,b:z.b,sys:k};seen[id]=v;vis.push(v)});
  const cx={};let mk=0;anc=P.ms.map(([q,id],i)=>{const v=seen[id],e=mend(i),A=[];for(;mk<P.marks.length&&P.marks[mk][0]<e-1e-6;mk++){const[k,on]=P.marks[mk];if(k<q-1e-6)continue;let x=1e9;for(const n of on){if(!(n in cx)){const el=E(n);cx[n]=!el||el.classList.contains('mRest')||el.classList.contains('measure')?1e9:R(el.querySelector('.notehead')||el).l+4}x=Math.min(x,cx[n])}if(x<1e9&&(!A.length||x>A.at(-1)[1]))A.push([k,x])}
    if(!A.length||A[0][0]>q+1e-6)A.unshift([q,Math.min(v.l+14,A[0]?.[1]??1e9)]);A.push([e,v.r]);return{v,A}});
  paint();draw(true);if(P.ed)marked()}
function paint(){const p=20,S=new Set;if(loop)for(let i=loop.i;i<=loop.j;i++)S.add(seen[P.ms[i][1]].i);
  $('lay').innerHTML=vis.map((v,i)=>{const on=S.has(i),a=!S.has(i-1)||vis[i-1].sys!=v.sys,z=!S.has(i+1)||vis[i+1]?.sys!=v.sys;return`<button class="m${on?' lp'+(a?' a':'')+(z?' z':''):''}${P.flags?.[v.id]?' fl':''}" data-i="${i}" tabindex="-1" aria-label="${v.n||'시작'}마디" style="left:${v.l}px;top:${v.t-p}px;width:${v.r-v.l}px;height:${v.b-v.t+p*2}px"></button>`}).join('')}
// the whole piece as a small piano roll
function roll(){const W=$('roll').clientWidth,H=$('roll').clientHeight,p=P.ev.map(e=>e[2]),lo=Math.min(...p),hi=Math.max(...p),h=Math.max(2.5,H/(hi-lo+3)*1.7);
  const n=P.ev.map(([q,d,k,s])=>`<rect class="p${s}" x="${(q/P.end*W).toFixed(1)}" y="${((hi-k+.5)/(hi-lo+2)*(H-h)).toFixed(1)}" width="${Math.max(2,d/P.end*W-1.2).toFixed(1)}" height="${h.toFixed(1)}" rx="${(h/2).toFixed(1)}"/>`).join('');
  $('r1').innerHTML=P.ms.slice(1).map(m=>`<line x1="${m[0]/P.end*W}" x2="${m[0]/P.end*W}" y1="-2" y2="${H+2}"/>`).join('')+n;$('r2').innerHTML=n;region()}
function region(){const r=$('reg');r.style.display=loop?'block':'none';if(loop){r.style.left=loop.s/P.end*100+'%';r.style.width=(loop.e-loop.s)/P.end*100+'%'}}
let lastSys=-1,lit=[],lastMark=-1,lastCap='';
function draw(force){if(!P||!anc.length)return;let b=cur,c=0;
  if(T){const lat=(ctx.outputLatency||ctx.baseLatency||0)+st.lat/1000,t=ctx.currentTime-lat,s=segAt(t);if(s.kind=='count'){b=s.at;c=clamp(Math.floor((t-s.t0)/(P.unit*s.spb)),0,99)%s.n+1}else b=clamp(beatOf(s,t),s.b0,Math.max(s.b0,s.b1-.001))}
  const cn=$('count');cn.classList.toggle('s',!!c);if(c&&cn.textContent!=c)cn.textContent=c;document.body.classList.toggle('go',!!T&&!c);
  const i=mi(b),{v,A}=anc[i];let k=0;while(k+2<A.length&&A[k+1][0]<=b)k++;const f=clamp((b-A[k][0])/(A[k+1][0]-A[k][0]),0,1),x=A[k][1]+f*(A[k+1][1]-A[k][1]);
  const bar=$('bar');bar.style.transform=`translate(${x}px,${v.t-14}px)`;bar.style.height=v.b-v.t+28+'px';
  $('ph').style.left=b/P.end*100+'%';$('r2').style.clipPath=`inset(-4px ${100-b/P.end*100}% -4px 0)`;
  const cap=nm(i)+'마디';if(cap!=lastCap||force){lastCap=cap;$('now').innerHTML=`<b>${cap}</b> / ${vis.at(-1).n}`;const r=$('roll');r.setAttribute('aria-valuemax',P.ms.length);r.setAttribute('aria-valuenow',i+1);r.setAttribute('aria-valuetext',cap)}
  if(v.sys!=lastSys||force){lastSys=v.sys;const m=$('main'),top=$('score').offsetTop,see=m.clientHeight-($('pl').offsetHeight||$('ep').offsetHeight)-30,head=P.ed?10:90;if(v.t+top-head<m.scrollTop||v.b+top+20>m.scrollTop+see)m.scrollTop=Math.max(0,v.t+top-head-20)}
  let mk=0,hi=P.marks.length-1;while(mk<hi){const x=mk+hi+1>>1;P.marks[x][0]<=b+1e-4?mk=x:hi=x-1}if(c||!T)mk=-1;
  if(mk!=lastMark||force){lastMark=mk;const S=new Set;if(mk>=0)for(let j=Math.max(0,mk-60);j<=mk;j++){P.marks[j][2].forEach(n=>S.delete(n));P.marks[j][1].forEach(n=>S.add(n))}
    lit.forEach(n=>document.getElementById(n)?.classList.remove('on'));lit=[...S];lit.forEach(n=>{const e=document.getElementById(n);if(e?.classList.contains('note'))e.classList.add('on')})}}
(function frame(){if(T)draw();requestAnimationFrame(frame)})();
// ---------- loop: a range i..j of bars in playing order ----------
const nm=i=>P.num[P.ms[i][1]]||'시작 ';
function span(a,z){let r=null;P.ms.forEach(([q,id],i)=>{if(id!=vis[a].id)return;for(let j=i;j<P.ms.length;j++)if(P.ms[j][1]==vis[z].id){if(!r||mend(j)-q<mend(r[1])-P.ms[r[0]][0]-1e-6)r=[i,j];break}});return r}
function setLoop(i,j,quiet){loop=i==null?null:{i,j,s:P.ms[i][0],e:mend(j)};bump=0;paint();region();loopUI();if(!quiet){if(T)rebase();else if(loop&&(cur<loop.s-.01||cur>=loop.e-.01)){cur=loop.s;draw(true)}}}
function loopUI(){$('lp').setAttribute('aria-pressed',!!loop);$('lc').innerHTML=loop?`<button id="lx" aria-label="반복 해제">${loop.i==loop.j?nm(loop.i)+'마디':String(nm(loop.i)).trim().replace('시작','처음')+'–'+nm(loop.j)+'마디'} 반복<svg class="i" viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></button>`:''}
$('lc').onclick=()=>setLoop(null);
$('lp').onclick=()=>{if(loop)return setLoop(null);const i=mi(here()),k=anc[i].v.sys;let a=i,z=i;while(a&&anc[a-1].v.sys==k&&anc[a-1].v.i<anc[a].v.i)a--;while(z+1<anc.length&&anc[z+1].v.sys==k&&anc[z+1].v.i>anc[z].v.i)z++;if(P.pick&&!a&&!z)z=1;setLoop(a,z);toast(st.min?'지금 줄을 반복합니다. 구간을 바꾸려면 아래 창을 펼쳐 주세요.':'지금 줄을 반복합니다. 아래 색칠된 칸의 양끝을 끌면 구간이 바뀝니다.')};
let rd=null;const rb=e=>{const r=$('roll').getBoundingClientRect();return clamp((e.clientX-r.left)/r.width,0,.9999)*P.end};
$('roll').addEventListener('pointerdown',e=>{if(!P||e.button)return;$('roll').setPointerCapture(e.pointerId);const h=e.target.dataset?.h;rd={h};if(h)rd.i=loop.i,rd.j=loop.j;else{rd.b=rb(e);rd.x=e.clientX}});
$('roll').addEventListener('pointermove',e=>{if(!rd)return;const m=mi(rb(e));if(rd.h){if(rd.h=='i')rd.i=Math.min(m,rd.j);else rd.j=Math.max(m,rd.i);if(rd.i!=loop.i||rd.j!=loop.j){loop={i:rd.i,j:rd.j,s:P.ms[rd.i][0],e:mend(rd.j)};paint();region();loopUI()}}
  else if(Math.abs(e.clientX-rd.x)>8){const a=mi(rd.b);rd.sel=[Math.min(a,m),Math.max(a,m)];loop={i:rd.sel[0],j:rd.sel[1],s:P.ms[rd.sel[0]][0],e:mend(rd.sel[1])};paint();region();loopUI()}});
$('roll').addEventListener('pointerup',e=>{if(!rd)return;const d=rd;rd=null;if(d.h||d.sel)setLoop(loop.i,loop.j);else go(P.ms[mi(d.b)][0])});
$('roll').addEventListener('pointercancel',()=>{rd=null});
let drag=null;const hit=e=>{const m=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('.m');return m?+m.dataset.i:null};
$('lay').addEventListener('pointerdown',e=>{if(P.ed)return;const i=hit(e);if(i==null||e.button)return;drag={i,j:i,p:e.pointerType=='mouse'}});
addEventListener('pointermove',e=>{if(!drag?.p)return;const j=hit(e);if(j!=null&&j!=drag.j){drag.j=j;const a=Math.min(drag.i,j),z=Math.max(drag.i,j);document.querySelectorAll('.m').forEach((m,k)=>m.className='m'+(k>=a&&k<=z?' lp':'')+(k==a?' a':'')+(k==z?' z':''))}});
addEventListener('pointercancel',()=>{drag=null});
addEventListener('pointerup',e=>{if(!drag)return;const{i,j}=drag;drag=null;if(i!=j){const r=span(Math.min(i,j),Math.max(i,j));return setLoop(...r)}if(hit(e)!=i)return;
  const now=here(),q=P.ms.filter(m=>m[1]==vis[i].id).map(m=>m[0]).sort((a,b)=>Math.abs(a-now)-Math.abs(b-now))[0];go(q)});
// ---------- controls ----------
const TG=[['solo',()=>INS[P.ins]],['rh',()=>'오른손'],['lh',()=>'왼손']];
const OPT=[['tone','피아노 음색',[['soft','부드럽게'],['clear','또렷하게']]],['room','울림',[['none','없음'],['room','연습실'],['hall','연주홀']]],['a4','기준음',[[440,'440'],[441,'441'],[442,'442'],[443,'443']]]];
const RG=[['pv','반주 크기',0,100,'%'],['sv','솔로 크기',0,100,'%'],['lat','화면 늦추기',0,400,'ms','블루투스 스피커에서 바가 소리보다 앞서면 올리세요.']];
const SW=[['cnt','예비박 세고 시작'],['ramp','반복할 때마다 5%씩 원래 속도까지'],['ped','페달 자동으로 밟기']];
const val=k=>k=='ped'?!!st.ped[P.id]:st[k],fill=r=>r.style.setProperty('--v',(r.value-r.min)/(r.max-r.min)*100+'%');
const NOTE=u=>`<svg class="nt" viewBox="0 0 ${u==1||u==2?13:20} 26" aria-hidden="true"><ellipse cx="6" cy="21.5" rx="5.4" ry="3.9" transform="rotate(-22 6 21.5)"${u==2?' fill="none" stroke="currentColor" stroke-width="1.9"':''}/><path d="M10 20V2" fill="none" stroke="currentColor" stroke-width="1.7"/>${u==.5?'<path d="M10 2c.6 4.5 7.5 6 5.5 13 .2-4-2.500-5.500-5.500-6z"/>':''}${u==1.5?'<circle cx="16.5" cy="21" r="1.9"/>':''}</svg>`;
const NN=u=>u==1?'4분음표':u==.5?'8분음표':u==2?'2분음표':'점4분음표';
function speed(){const n=bpm(),p=Math.round(n/base()*100);$('sp').innerHTML=`${NOTE(P.unit)}<span>= ${n}</span>`;$('sp').setAttribute('aria-label',`템포 ${NN(P.unit)} 1분에 ${n}번. 바꾸기`);
  $('bn').innerHTML=NOTE(P.unit);if(document.activeElement!=$('bp')){$('bp').value=n;$('bp').style.width=String(n).length*.65+'em'}$('bp').setAttribute('aria-label',`템포, ${NN(P.unit)} 1분에 몇 번`);
  $('so').textContent=p+'%';$('sb').textContent=p==100?'':`기준 템포 ${base()}`;$('sr').value=pct();fill($('sr'));$('pre').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v==p))}
function parts(){$('pt').innerHTML=TG.filter(t=>t[0]!='solo'||P.solo).map(([k,f])=>`<button data-k="${k}" aria-pressed="${!!st[k]}"><i></i>${f()}</button>`).join('');$('roll').className=TG.map(([k],i)=>st[k]?'':'no'+i).join(' ')}
const rg=([k,l,a,b,u,h])=>`<div class="f"><label for="r-${k}">${l}<output id="o-${k}">${st[k]}${u}</output></label><input id="r-${k}" data-r="${k}" type="range" min="${a}" max="${b}" step="5" value="${st[k]}">${h?`<small>${h}</small>`:''}</div>`;
function ui(){parts();speed();loopUI();prog();$('met').setAttribute('aria-pressed',st.met);
  $('opts').innerHTML=RG.slice(0,2).map(rg).join('')+OPT.map(([k,l,o])=>`<div class="f"><span>${l}</span><div class="sg" role="group" aria-label="${l}">${o.map(([v,t],i)=>`<button data-o="${k}" data-i="${i}" aria-pressed="${val(k)===v}">${t}</button>`).join('')}</div></div>`).join('')+SW.map(([k,l])=>`<button class="sw" role="switch" data-s="${k}" aria-checked="${val(k)}">${l}<i></i></button>`).join('')+rg(RG[2]);$('opts').querySelectorAll('input').forEach(fill)}
$('pt').onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k;st[k]=!st[k];b.setAttribute('aria-pressed',st[k]);$('roll').classList.toggle('no'+TG.findIndex(t=>t[0]==k),!st[k]);save();mix()};
$('met').onclick=()=>{st.met=!st.met;$('met').setAttribute('aria-pressed',st.met);save()};
$('opts').onclick=e=>{const s=e.target.closest('[data-s]'),b=e.target.closest('[data-o]');
  if(s){const k=s.dataset.s,v=!val(k);if(k=='ped')st.ped[P.id]=v;else st[k]=v;s.setAttribute('aria-checked',v);if(k=='ramp'){bump=0;speed()}}
  else if(b){const k=b.dataset.o;st[k]=OPT.find(o=>o[0]==k)[2][b.dataset.i][0];b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x==b))}else return;save();mix()};
$('opts').oninput=e=>{const k=e.target.dataset.r;if(!k)return;st[k]=+e.target.value;fill(e.target);$('o-'+k).textContent=st[k]+RG.find(r=>r[0]==k)[4];save();mix()};
const changed=()=>{bump=0;save();speed();rebase()};
const setSpd=v=>{if(v==pct())return;st.spd[P.id]=v;changed()};                                   // practice ratio, %
const setBase=n=>{if(P.mine){P.bpm=n;keepTempo(P.id,n)}else st.bpm[P.id]=n;st.spd[P.id]=100;changed()};                                    // typed tempo becomes the new 100%
const nudge=d=>{const n=clamp(bpm()+d,LO,HI);if(n==bpm())return;if(pct()==100)setBase(n);else setSpd(n/base()*100)};
$('pre').innerHTML=[50,70,85,100].map(v=>`<button data-v="${v}">${v}%</button>`).join('');
$('pre').onclick=e=>{const v=e.target.closest('button')?.dataset.v;if(v)setSpd(+v)};$('sr').oninput=e=>setSpd(+e.target.value);
$('bd').onclick=()=>nudge(-1);$('bu').onclick=()=>nudge(1);
const bp=$('bp'),hint=m=>{$('bh').textContent=m||'숫자를 눌러 바로 입력하세요'};
bp.onfocus=()=>{bp.style.width='';bp.placeholder=bpm();bp.value='';hint()};bp.oninput=()=>{bp.value=bp.value.replace(/\D/g,'').slice(0,3)};
bp.onkeydown=e=>{if(e.key=='Enter'){e.preventDefault();bp.blur()}else if(e.key=='ArrowUp'||e.key=='ArrowDown'){e.preventDefault();bp.value=clamp((+bp.value||bpm())+(e.key=='ArrowUp'?1:-1),LO,HI)}};
bp.onblur=()=>{const v=+bp.value;if(!v)return speed();const n=clamp(v,LO,HI);setBase(n);speed();hint(n!=v&&`${LO}부터 ${HI}까지 넣을 수 있어 ${n}으로 맞췄습니다`)};
const lift=()=>{const d=$('spd'),v=window.visualViewport;d.style.translate='';if(!v||!d.open)return;const r=d.getBoundingClientRect(),o=r.bottom+12-(v.offsetTop+v.height);if(o>0)d.style.translate=`0 ${-Math.min(o,Math.max(0,r.top-v.offsetTop-8))}px`};
window.visualViewport?.addEventListener('resize',lift);
$('play').onclick=play;$('home').onclick=()=>go(loop?loop.s:0);
const lineStart=()=>{const b=here(),k=anc[mi(b)].v.sys;let i=mi(b);while(i&&anc[i-1].v.sys==k&&anc[i-1].v.i<anc[i].v.i)i--;go(Math.max(loop?loop.s:0,P.ms[i][0]))};$('line').onclick=lineStart;
$('song').onclick=()=>{if(D){library();$('lib').showModal()}};
document.querySelectorAll('dialog').forEach(d=>{const f=d.showModal;d.showModal=function(){$('toast').classList.remove('s');f.call(d)}});
new ResizeObserver(()=>document.body.style.setProperty('--plh',$('pl').offsetHeight+'px')).observe($('pl'));
// the player can shrink to its one row of buttons
function slim(){$('pl').classList.toggle('min',st.min);const b=$('fold'),t=st.min?'타임라인과 악기 선택 펼치기':'타임라인과 악기 선택 감추기';b.setAttribute('aria-expanded',!st.min);b.setAttribute('aria-label',t);b.title=t}
$('fold').onclick=()=>{st.min=!st.min;save();slim();if(P&&!P.wait){$('score').style.paddingBottom=$('pl').offsetHeight+50+'px';roll();draw(true)}};slim();
$('ver').textContent=VERSION;
const zoom=d=>{const k=zk();st[k]=clamp(st[k]+d,-4,4);save();fit()};$('zi').onclick=()=>zoom(1);$('zo').onclick=()=>zoom(-1);
$('sp').onclick=()=>{hint();speed();$('spd').showModal();lift()};$('set').onclick=()=>$('dlg').showModal();$('photo').onclick=()=>{if(T)stop();pictures();$('shot').showModal()};
document.querySelectorAll('dialog').forEach(d=>d.onclick=e=>{if(e.target==d||e.target.closest('[data-x]'))d.close()});
addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||!P?.xml||document.body.matches('.ed,.wait')||e.metaKey||e.ctrlKey)return;const k=e.key,step=d=>go(P.ms[clamp(mi(here())+d,0,P.ms.length-1)][0]);
  if(k==' '){e.preventDefault();e.target.blur?.();play()}else if(k=='PageDown'){e.preventDefault();play()}else if(k=='PageUp'){e.preventDefault();lineStart()}
  else if(k=='ArrowLeft')step(-1);else if(k=='ArrowRight')step(1);else if(k=='ArrowUp'||k=='ArrowDown'){e.preventDefault();nudge(k=='ArrowUp'?1:-1)}else if(k=='Escape'&&loop)setLoop(null)});
