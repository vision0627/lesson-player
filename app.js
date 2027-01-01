{
const $=i=>document.getElementById(i), clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const ICON={play:'<svg class="i" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',stop:'<svg class="i" viewBox="0 0 24 24"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>'};
// ---------- settings, remembered on this device ----------
const st={piece:'bach',spd:{},bpm:{},solo:true,rh:true,lh:true,cnt:true,met:false,tone:'clear',room:'room',pv:80,sv:70,a4:440,ped:{arioso:true},lat:0,ramp:false,z:0};
try{Object.assign(st,JSON.parse(localStorage.getItem('lesson-v1')||'{}'))}catch{}
const save=()=>{try{localStorage.setItem('lesson-v1',JSON.stringify(st))}catch{}};
let D,P,vis=[],anc=[],loop=null,cur=0;          // cur: position in beats while stopped
// ---------- sound ----------
let ctx,G={},buf={},voices=[],loading={};
function ir(t,lp){const n=ctx.sampleRate*t|0,b=ctx.createBuffer(2,n,ctx.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let y=0,e=0;for(let i=0;i<n;i++){const k=i/n,a=lp*(1-.7*k);y+=a*((Math.random()*2-1)-y);d[i]=i<.012*ctx.sampleRate?0:y*Math.exp(-6.9*k);e+=d[i]*d[i]}e=Math.sqrt(e);for(let i=0;i<n;i++)d[i]/=e}return b}
function graph(){
  ctx=new(window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
  const g=(to,v=1)=>{const x=ctx.createGain();x.gain.value=v;if(to)x.connect(to);return x};
  const lim=ctx.createDynamicsCompressor();lim.threshold.value=-10;lim.ratio.value=6;lim.attack.value=.004;lim.release.value=.18;const end=g(ctx.destination,.6);lim.connect(end);
  G.out=g(lim,1.9);G.click=g(lim,.5);G.conv=ctx.createConvolver();G.wet=g(G.out,0);G.conv.connect(G.wet);G.irs={room:ir(.55,.55),hall:ir(1.9,.4)};
  G.sh=ctx.createBiquadFilter();G.sh.type='highshelf';G.sh.frequency.value=2200;G.sh.connect(G.out);G.sh.connect(G.conv);
  G.piano=g(G.sh);G.solo=g(G.out);const s2=g(G.conv,.8);G.solo.connect(s2);G.p=[g(G.solo),g(G.piano),g(G.piano)];mix(0);
}
function mix(t=.03){if(!ctx)return;const s=(p,v)=>t?p.setTargetAtTime(v,ctx.currentTime,t):p.value=v;
  s(G.p[0].gain,st.solo?1:0);s(G.p[1].gain,st.rh?1:0);s(G.p[2].gain,st.lh?1:0);s(G.piano.gain,(st.pv/80)**2);s(G.solo.gain,1.05*(st.sv/70)**2);
  s(G.sh.gain,st.tone=='clear'?5:-5);s(G.wet.gain,{none:0,room:.16,hall:.26}[st.room]);const b=G.irs[st.room];if(b&&G.conv.buffer!==b)G.conv.buffer=b}
const got={};
async function load(n){ if(buf[n])return; return loading[n]??=(async()=>{
  const r=await fetch(n+'.mp3');if(!r.ok)throw Error(n);const rd=r.body.getReader(),ch=[];let k=0;
  for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);k+=value.length;got[n]=k;prog()}
  const u=new Uint8Array(k);let o=0;for(const c of ch){u.set(c,o);o+=c.length}
  const b=await new Promise((y,x)=>ctx.decodeAudioData(u.buffer,y,x)),d=b.getChannelData(0);
  let i=0;while(i<d.length&&i<b.sampleRate*.4&&Math.abs(d[i])<.3)i++;           // a short tick at 0.05 s marks the true start
  buf[n]={b,off:i/b.sampleRate-.05,k:D.samples[n]};prog()})().catch(e=>{delete loading[n];throw e})}
const need=()=>['piano5','piano8','piano11',P.ins],SIZE={piano5:1279417,piano8:1279417,piano11:1279417,flute:701903,violin:1092799,cello:947349};
const ready=()=>need().every(n=>buf[n]);
function prog(){const b=$('play');if(waiting&&!ready()){const n=need(),t=n.reduce((a,x)=>a+SIZE[x],0),h=n.reduce((a,x)=>a+Math.min(SIZE[x],got[x]||0),0);b.setAttribute('aria-busy',true);b.textContent=Math.min(99,Math.round(h/t*100))+'%'}else{b.removeAttribute('aria-busy');b.innerHTML=T?ICON.stop:ICON.play;b.setAttribute('aria-label',T?'멈춤':'재생')}}
function voice(n,p,t,d,g,to,atk,rel){const S=buf[n];let k=S.k[0];for(const x of S.k)if(Math.abs(x[0]-p)<Math.abs(k[0]-p))k=x;
  const s=ctx.createBufferSource(),a=ctx.createGain(),r=2**((p-k[0])/12)*st.a4/440;t=Math.max(t,ctx.currentTime+.002);s.buffer=S.b;s.playbackRate.value=r;s.connect(a);a.connect(to);
  a.gain.setValueAtTime(atk?0:g,t);if(atk)a.gain.linearRampToValueAtTime(g,t+atk);a.gain.setTargetAtTime(0,t+d,rel);
  const len=Math.min(d+rel*7,k[2]/r);s.start(t,k[1]+S.off,k[2]);s.stop(t+len);const v={s,a,t};voices.push(v);s.onended=()=>{const i=voices.indexOf(v);i<0||voices.splice(i,1);a.disconnect()}}
function note(e,t,spb){const[q,d,p,part,v]=e;
  if(!part)return voice(P.ins,p,t,Math.max(.07,d*spb*.97),10**((v-9)*.045),G.p[0],Math.min(.03,d*spb*.25),.035);
  const L=v<6.5?5:v<9.5?8:11,end=st.ped[P.id]?Math.max(d,e.ped-q):d;voice('piano'+L,p,t,Math.max(.08,end*spb*.98),10**((v-L)*.12),G.p[part],0,p>84?.06:.085)}
function click(t,hi){const o=ctx.createOscillator(),a=ctx.createGain();o.frequency.value=hi?1760:1175;a.gain.setValueAtTime(.6,t);a.gain.exponentialRampToValueAtTime(.001,t+.06);o.connect(a);a.connect(G.click);o.start(t);o.stop(t+.07);const v={s:o,a,t};voices.push(v);o.onended=()=>{const i=voices.indexOf(v);i<0||voices.splice(i,1)}}
function hush(all){const n=ctx.currentTime;for(const v of[...voices])if(all||v.t>n+.004){try{if(v.t>n)v.s.stop(0);else{v.a.gain.cancelScheduledValues(n);v.a.gain.setTargetAtTime(0,n,.03);v.s.stop(n+.25)}}catch{}}}
// ---------- transport: a queue of segments, each a straight run of beats ----------
let T=null,timer=0,waiting=false,bump=0;
const pct=()=>st.spd[P.id]??100,base=()=>st.bpm[P.id]??Math.round(P.q/P.unit),LO=20,HI=300,
  bpm=()=>clamp(Math.round(base()*(pct()+(T&&loop&&st.ramp?bump:0))/100),LO,HI),spb=()=>60/(bpm()*P.unit);
const mi=b=>{let i=0;while(i+1<P.ms.length&&P.ms[i+1][0]<=b+1e-6)i++;return i},mend=i=>P.ms[i+1]?.[0]??P.end;
const low=b=>{let i=0;while(i<P.ev.length&&P.ev[i][0]<b-1e-4)i++;return i};
const beatOf=(s,t)=>s.b0+(t-s.t0)/s.spb,segAt=t=>{let r=T[0];for(const s of T)if(s.t0<=t)r=s;return r};
function seg(kind,t0,b0,b1){const s={kind,t0,b0,b1,spb:spb()};s.t1=t0+(b1-b0)*s.spb;s.i=low(b0);s.g=0;s.gb=[];
  if(kind=='count'){const n=s.n;for(let k=0;k<Math.round((b1-b0)/P.unit);k++)s.gb.push(b0+k*P.unit)}
  else P.grid.forEach(b=>{if(b>=b0-1e-4&&b<b1-1e-4)s.gb.push(b)});return s}
function count(t,b){const m=mi(b),n=P.pick&&m==0&&b<.01?P.bar/P.unit-1:4,s=seg('count',t,0,n*P.unit);s.at=b;return s}
function begin(b,withCount){hush(true);const t=ctx.currentTime+.08,e=loop?loop.e:P.end;T=[];let t0=t;if(withCount&&st.cnt){const c=count(t,b);T.push(c);t0=c.t1}T.push(seg('play',t0,b,e));clearInterval(timer);timer=setInterval(tick,25);tick();prog()}
function tick(){if(!T)return;const now=ctx.currentTime,H=now+.18;
  while(T.length>1&&T[1].t0<now-1.2)T.shift();
  let l=T.at(-1);while(l.t1<H+.1){if(!loop){if(now>l.t1+.35)return stop(0);break}bump=Math.min(100-Math.min(100,pct()),bump+5);let t=l.t1;if(st.cnt){const c=count(t,loop.s);T.push(c);t=c.t1}T.push(l=seg('play',t,loop.s,loop.e));speed()}
  for(const s of T){
    if(s.kind=='play')while(s.i<P.ev.length&&P.ev[s.i][0]<s.b1-1e-4){const e=P.ev[s.i],t=s.t0+(e[0]-s.b0)*s.spb;if(t>H)break;const q=Math.min(e[1],s.b1-e[0]+.05);note(q<e[1]?Object.assign([e[0],q,e[2],e[3],e[4]],{ped:Math.min(e.ped,s.b1)}):e,t,s.spb);s.i++}
    if(s.kind=='count'||st.met)while(s.g<s.gb.length){const b=s.gb[s.g],t=s.t0+(b-s.b0)*s.spb;if(t>H)break;if(t>now-.03)click(Math.max(t,now),s.kind=='count'?s.g==0:P.ms.some(m=>Math.abs(m[0]-b)<1e-3));s.g++}
    else while(s.g<s.gb.length&&s.t0+(s.gb[s.g]-s.b0)*s.spb<now)s.g++}}
function here(){if(!T)return cur;const s=segAt(ctx.currentTime);return s.kind=='count'?s.at:clamp(beatOf(s,ctx.currentTime),0,P.end)}
function rebase(){if(!T)return;const s=segAt(ctx.currentTime);if(s.kind=='count')return begin(s.at,true);const b=here();if(loop&&(b<loop.s-.01||b>=loop.e-.01))return begin(loop.s,true);
  hush(false);const n=seg('play',ctx.currentTime,b,loop?loop.e:P.end);T=[n];tick()}
function stop(at){if(T)cur=at??here();T=null;clearInterval(timer);if(ctx)hush(true);bump=0;prog();speed();draw(true)}
async function play(){if(T){stop();return}if(waiting)return;
  if(!ctx)graph();ctx.resume();waiting=true;prog();
  try{await Promise.all(need().map(load))}catch{waiting=false;prog();toast('소리를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 눌러주세요.');return}
  waiting=false;if(cur>=P.end-.01)cur=0;bump=0;if(loop&&(cur<loop.s-.01||cur>=loop.e-.01))cur=loop.s;begin(cur,true)}
function go(b){b=clamp(b,0,P.end-.01);if(loop&&(b<loop.s-.01||b>=loop.e-.01))setLoop(null,null,true);if(T)begin(b,false);else{cur=b;draw(true)}}
// ---------- cover art ----------
const ART={
flute:'<rect width="100" height="100" fill="#2a63ee"/><path d="M-10 0H60L-10 78z" fill="#4d82ff"/><g transform="rotate(-38 50 50)"><rect x="-30" y="50" width="160" height="22" rx="11" fill="#173fae"/><rect x="-30" y="37" width="160" height="22" rx="11" fill="#dfe8ff"/><rect x="-30" y="51" width="160" height="8" fill="#a9bdf0"/><rect x="-30" y="40" width="160" height="3.5" rx="1.7" fill="#fff"/><g fill="#a9bdf0"><circle cx="15" cy="47" r="10.5"/><circle cx="41" cy="47" r="10.5"/><circle cx="67" cy="47" r="10.5"/><circle cx="93" cy="47" r="10.5"/></g><g fill="#f6f9ff"><circle cx="15" cy="45.5" r="8.5"/><circle cx="41" cy="45.5" r="8.5"/><circle cx="67" cy="45.5" r="8.5"/><circle cx="93" cy="45.5" r="8.5"/></g></g>',
violin:'<rect width="100" height="100" fill="#ffb48a"/><path d="M-6 -6H70C96 8 90 34 80 44c-9 9-7 20 4 28 14 10 14 26 8 40H-6z" fill="#d9480f"/><path d="M-6 -6H58C84 10 78 32 69 43c-9 10-7 22 3 30 13 11 12 24 8 40H-6z" fill="#ee6327"/><g stroke="#ffe3d3" stroke-width="1.3"><path d="M8-2v104M16-2v104M24-2v104"/></g><path d="M61 22c-9-3-16 4-13 14 3 11 10 18 9 31-1 10-8 15-15 11" fill="none" stroke="#5a1703" stroke-width="5" stroke-linecap="round"/><circle cx="60" cy="25" r="5" fill="#5a1703"/><circle cx="43" cy="75" r="5.5" fill="#5a1703"/><path d="M46 51l14-3" stroke="#5a1703" stroke-width="2.5"/>',
cello:'<rect width="100" height="100" fill="#9b1c5e"/><path d="M0 100V60C30 44 70 44 100 60v40z" fill="#7a114a"/><path d="M12 88c2-12 8-15 9-26C22 47 34 36 50 36s28 11 29 26c1 11 7 14 9 26H70c-1-9-7-13-20-13s-19 4-20 13z" fill="#f3c9a5"/><path d="M50 50c-6-7-15-1-11 6 2 4 7 6 11 10 4-4 9-6 11-10 4-7-5-13-11-6z" fill="#7a114a"/><g stroke="#ffe9f3" stroke-linecap="round"><path d="M32-4V104" stroke-width="2.8"/><path d="M44-4V104" stroke-width="2.2"/><path d="M56-4V104" stroke-width="1.7"/><path d="M68-4V104" stroke-width="1.2"/></g>'};
const art=n=>`<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" style="display:block">${ART[n]}</svg>`;
let tt;const toast=m=>{const t=$('toast');t.textContent=m;t.style.bottom=$('pl').offsetHeight+34+'px';t.classList.add('s');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('s'),5200)};
// ---------- score ----------
const PW=[900,1300,1800,2400,3000];let layout='',seen={};
async function open(id){if(T)stop();P=D.pieces.find(p=>p.id==id)||D.pieces[0];st.piece=P.id;save();loop=null;cur=0;
  if(!P.grid){P.grid=[];P.ms.forEach((m,i)=>{for(let b=m[0];b<mend(i)-1e-4;b+=P.unit)P.grid.push(b)});
    const low=[...new Set(P.ev.filter(e=>e[3]==2).map(e=>e[0]))];for(const e of P.ev){const n=low.find(b=>b>e[0]+1e-3)??P.end;e.ped=Math.min(n-.06,mend(mi(e[0]))-.06,e[0]+P.bar/2)}}
  document.documentElement.dataset.c=P.ins;$('art').innerHTML=art(P.ins);$('ti').textContent=P.title;$('by').textContent=P.by;$('img').src=P.id+'.jpg';layout='';anc=[];await fit();ui();if(ctx)need().forEach(n=>load(n).catch(()=>{}))}
async function fit(){const w=$('score').clientWidth,ideal=w/.42;let k=0;PW.forEach((x,i)=>{if(Math.abs(x-ideal)<Math.abs(PW[k]-ideal))k=i});k=clamp(k-st.z,0,PW.length-1);const key=P.id+'-'+PW[k];
  $('zi').disabled=k==0;$('zo').disabled=k==PW.length-1;
  if(layout!=key){layout=key;const t=await(await fetch(key+'.svg')).text();if(layout!=key)return;const d=new DOMParser().parseFromString(t,'image/svg+xml').documentElement;$('score').querySelector(':scope>svg')?.remove();$('score').prepend(document.importNode(d,true));$('main').scrollTop=0}
  $('score').style.paddingBottom=$('pl').offsetHeight+50+'px';measure();roll()}
function measure(){const s=$('score');if(!s.querySelector(':scope>svg'))return;const o=s.getBoundingClientRect(),R=e=>{const r=e.getBoundingClientRect();return{l:r.left-o.left,r:r.right-o.left,t:r.top-o.top,b:r.bottom-o.top}},E=i=>document.getElementById(i),sys=[];
  seen={};vis=[];
  P.ms.forEach(([,id])=>{if(seen[id])return;const m=E(id),y=[...m.querySelectorAll('.staff')],a=R(y[0].querySelector(':scope>path')),z=R(y.at(-1).querySelectorAll(':scope>path')[4]),g=m.closest('.system');let k=sys.indexOf(g);if(k<0)k=sys.push(g)-1;const v={id,i:vis.length,n:vis.length+(P.pick?0:1),l:a.l,r:a.r,t:a.t,b:z.b,sys:k};seen[id]=v;vis.push(v)});
  const cx={};anc=P.ms.map(([q,id],i)=>{const v=seen[id],e=mend(i),A=[];for(const[k,on]of P.marks){if(k<q-1e-6||k>=e-1e-6)continue;let x=1e9;for(const n of on){if(!(n in cx)){const el=E(n);cx[n]=!el||el.classList.contains('mRest')||el.classList.contains('measure')?1e9:R(el.querySelector('.notehead')||el).l+4}x=Math.min(x,cx[n])}if(x<1e9&&(!A.length||x>A.at(-1)[1]))A.push([k,x])}
    if(!A.length||A[0][0]>q+1e-6)A.unshift([q,Math.min(v.l+14,A[0]?.[1]??1e9)]);A.push([e,v.r]);return{v,A}});
  paint();draw(true)}
function paint(){const p=20,S=new Set;if(loop)for(let i=loop.i;i<=loop.j;i++)S.add(seen[P.ms[i][1]].i);
  $('lay').innerHTML=vis.map((v,i)=>{const on=S.has(i),a=!S.has(i-1)||vis[i-1].sys!=v.sys,z=!S.has(i+1)||vis[i+1]?.sys!=v.sys;return`<button class="m${on?' lp'+(a?' a':'')+(z?' z':''):''}" data-i="${i}" tabindex="-1" aria-label="${v.n||'시작'}마디" style="left:${v.l}px;top:${v.t-p}px;width:${v.r-v.l}px;height:${v.b-v.t+p*2}px"></button>`}).join('')}
// the whole piece as a small piano roll
function roll(){const W=$('roll').clientWidth,H=$('roll').clientHeight,p=P.ev.map(e=>e[2]),lo=Math.min(...p),hi=Math.max(...p),h=Math.max(2.5,H/(hi-lo+3)*1.7);
  const n=P.ev.map(([q,d,k,s])=>`<rect class="p${s}" x="${(q/P.end*W).toFixed(1)}" y="${((hi-k+.5)/(hi-lo+2)*(H-h)).toFixed(1)}" width="${Math.max(2,d/P.end*W-1.2).toFixed(1)}" height="${h.toFixed(1)}" rx="${(h/2).toFixed(1)}"/>`).join('');
  $('r1').innerHTML=P.ms.slice(1).map(m=>`<line x1="${m[0]/P.end*W}" x2="${m[0]/P.end*W}" y1="-2" y2="${H+2}"/>`).join('')+n;$('r2').innerHTML=n;region()}
function region(){const r=$('reg');r.style.display=loop?'block':'none';if(loop){r.style.left=loop.s/P.end*100+'%';r.style.width=(loop.e-loop.s)/P.end*100+'%'}}
let lastSys=-1,lit=[],lastMark=-1,lastCap='';
function draw(force){if(!P||!anc.length)return;let b=cur,c=0;
  if(T){const lat=(ctx.outputLatency||ctx.baseLatency||0)+st.lat/1000,t=ctx.currentTime-lat,s=segAt(t);if(s.kind=='count'){b=s.at;c=clamp(Math.floor((t-s.t0)/(P.unit*s.spb)),0,3)+1}else b=clamp(beatOf(s,t),s.b0,Math.max(s.b0,s.b1-.001))}
  const cn=$('count');cn.classList.toggle('s',!!c);if(c&&cn.textContent!=c)cn.textContent=c;document.body.classList.toggle('go',!!T&&!c);
  const i=mi(b),{v,A}=anc[i];let k=0;while(k+2<A.length&&A[k+1][0]<=b)k++;const f=clamp((b-A[k][0])/(A[k+1][0]-A[k][0]),0,1),x=A[k][1]+f*(A[k+1][1]-A[k][1]);
  const bar=$('bar');bar.style.transform=`translate(${x}px,${v.t-14}px)`;bar.style.height=v.b-v.t+28+'px';
  $('ph').style.left=b/P.end*100+'%';$('r2').style.clipPath=`inset(-4px ${100-b/P.end*100}% -4px 0)`;
  const cap=nm(i)+'마디';if(cap!=lastCap||force){lastCap=cap;$('now').innerHTML=`<b>${cap}</b> / ${vis.at(-1).n}`;const r=$('roll');r.setAttribute('aria-valuemax',P.ms.length);r.setAttribute('aria-valuenow',i+1);r.setAttribute('aria-valuetext',cap)}
  if(v.sys!=lastSys||force){lastSys=v.sys;const m=$('main'),top=$('score').offsetTop,see=m.clientHeight-$('pl').offsetHeight-30;if(v.t+top-90<m.scrollTop||v.b+top+20>m.scrollTop+see)m.scrollTop=Math.max(0,v.t+top-110)}
  let mk=0;while(mk+1<P.marks.length&&P.marks[mk+1][0]<=b+1e-4)mk++;if(c||!T)mk=-1;
  if(mk!=lastMark||force){lastMark=mk;const S=new Set;if(mk>=0)for(let j=Math.max(0,mk-60);j<=mk;j++){P.marks[j][2].forEach(n=>S.delete(n));P.marks[j][1].forEach(n=>S.add(n))}
    lit.forEach(n=>document.getElementById(n)?.classList.remove('on'));lit=[...S];lit.forEach(n=>{const e=document.getElementById(n);if(e?.classList.contains('note'))e.classList.add('on')})}}
(function frame(){if(T)draw();requestAnimationFrame(frame)})();
// ---------- loop: a range i..j of bars in playing order ----------
const nm=i=>seen[P.ms[i][1]].n||'시작 ';
function span(a,z){let r=null;P.ms.forEach(([q,id],i)=>{if(id!=vis[a].id)return;for(let j=i;j<P.ms.length;j++)if(P.ms[j][1]==vis[z].id){if(!r||mend(j)-q<mend(r[1])-P.ms[r[0]][0]-1e-6)r=[i,j];break}});return r}
function setLoop(i,j,quiet){loop=i==null?null:{i,j,s:P.ms[i][0],e:mend(j)};bump=0;paint();region();loopUI();if(!quiet){if(T)rebase();else if(loop&&(cur<loop.s-.01||cur>=loop.e-.01)){cur=loop.s;draw(true)}}}
function loopUI(){$('lp').setAttribute('aria-pressed',!!loop);$('lc').innerHTML=loop?`<button id="lx" aria-label="반복 해제">${loop.i==loop.j?nm(loop.i)+'마디':String(nm(loop.i)).trim().replace('시작','처음')+'–'+nm(loop.j)+'마디'} 반복<svg class="i" viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg></button>`:''}
$('lc').onclick=()=>setLoop(null);
$('lp').onclick=()=>{if(loop)return setLoop(null);const i=mi(here()),k=anc[i].v.sys;let a=i,z=i;while(a&&anc[a-1].v.sys==k&&anc[a-1].v.i<anc[a].v.i)a--;while(z+1<anc.length&&anc[z+1].v.sys==k&&anc[z+1].v.i>anc[z].v.i)z++;if(P.pick&&!a&&!z)z=1;setLoop(a,z);toast('지금 줄을 반복합니다. 아래 색칠된 칸의 양끝을 끌면 구간이 바뀝니다.')};
let rd=null;const rb=e=>{const r=$('roll').getBoundingClientRect();return clamp((e.clientX-r.left)/r.width,0,.9999)*P.end};
$('roll').addEventListener('pointerdown',e=>{if(!P||e.button)return;$('roll').setPointerCapture(e.pointerId);const h=e.target.dataset?.h;rd={h};if(h)rd.i=loop.i,rd.j=loop.j;else{rd.b=rb(e);rd.x=e.clientX}});
$('roll').addEventListener('pointermove',e=>{if(!rd)return;const m=mi(rb(e));if(rd.h){if(rd.h=='i')rd.i=Math.min(m,rd.j);else rd.j=Math.max(m,rd.i);if(rd.i!=loop.i||rd.j!=loop.j){loop={i:rd.i,j:rd.j,s:P.ms[rd.i][0],e:mend(rd.j)};paint();region();loopUI()}}
  else if(Math.abs(e.clientX-rd.x)>8){const a=mi(rd.b);rd.sel=[Math.min(a,m),Math.max(a,m)];loop={i:rd.sel[0],j:rd.sel[1],s:P.ms[rd.sel[0]][0],e:mend(rd.sel[1])};paint();region();loopUI()}});
$('roll').addEventListener('pointerup',e=>{if(!rd)return;const d=rd;rd=null;if(d.h||d.sel)setLoop(loop.i,loop.j);else go(P.ms[mi(d.b)][0])});
$('roll').addEventListener('pointercancel',()=>{rd=null});
let drag=null;const hit=e=>{const m=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('.m');return m?+m.dataset.i:null};
$('lay').addEventListener('pointerdown',e=>{const i=hit(e);if(i==null||e.button)return;drag={i,j:i,p:e.pointerType=='mouse'}});
addEventListener('pointermove',e=>{if(!drag?.p)return;const j=hit(e);if(j!=null&&j!=drag.j){drag.j=j;const a=Math.min(drag.i,j),z=Math.max(drag.i,j);document.querySelectorAll('.m').forEach((m,k)=>m.className='m'+(k>=a&&k<=z?' lp':'')+(k==a?' a':'')+(k==z?' z':''))}});
addEventListener('pointercancel',()=>{drag=null});
addEventListener('pointerup',e=>{if(!drag)return;const{i,j}=drag;drag=null;if(i!=j){const r=span(Math.min(i,j),Math.max(i,j));return setLoop(...r)}if(hit(e)!=i)return;
  const now=here(),q=P.ms.filter(m=>m[1]==vis[i].id).map(m=>m[0]).sort((a,b)=>Math.abs(a-now)-Math.abs(b-now))[0];go(q)});
// ---------- controls ----------
const TG=[['solo',()=>P.ko],['rh',()=>'오른손'],['lh',()=>'왼손']];
const OPT=[['tone','피아노 음색',[['soft','부드럽게'],['clear','또렷하게']]],['room','울림',[['none','없음'],['room','연습실'],['hall','연주홀']]],['a4','기준음',[[440,'440'],[441,'441'],[442,'442'],[443,'443']]]];
const RG=[['pv','반주 크기',0,100,'%'],['sv','솔로 크기',0,100,'%'],['lat','화면 늦추기',0,400,'ms','블루투스 스피커에서 바가 소리보다 앞서면 올리세요.']];
const SW=[['cnt','예비박 넷 세고 시작'],['ramp','반복할 때마다 5%씩 원래 속도까지'],['ped','페달 자동으로 밟기']];
const val=k=>k=='ped'?!!st.ped[P.id]:st[k],fill=r=>r.style.setProperty('--v',(r.value-r.min)/(r.max-r.min)*100+'%');
const NOTE=u=>`<svg class="nt" viewBox="0 0 ${u==1?13:20} 26" aria-hidden="true"><ellipse cx="6" cy="21.5" rx="5.4" ry="3.9" transform="rotate(-22 6 21.5)"/><path d="M10 20V2" fill="none" stroke="currentColor" stroke-width="1.7"/>${u==.5?'<path d="M10 2c.6 4.5 7.5 6 5.5 13 .2-4-2.500-5.500-5.500-6z"/>':''}${u==1.5?'<circle cx="16.5" cy="21" r="1.9"/>':''}</svg>`;
const NN=u=>u==1?'4분음표':u==.5?'8분음표':'점4분음표';
function speed(){const n=bpm(),p=Math.round(n/base()*100);$('sp').innerHTML=`${NOTE(P.unit)}<span>= ${n}</span>`;$('sp').setAttribute('aria-label',`템포 ${NN(P.unit)} 1분에 ${n}번. 바꾸기`);
  $('bn').innerHTML=NOTE(P.unit);if(document.activeElement!=$('bp')){$('bp').value=n;$('bp').style.width=String(n).length*.65+'em'}$('bp').setAttribute('aria-label',`템포, ${NN(P.unit)} 1분에 몇 번`);
  $('so').textContent=p+'%';$('sb').textContent=p==100?'':`기준 템포 ${base()}`;$('sr').value=pct();fill($('sr'));$('pre').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.v==p))}
function parts(){$('pt').innerHTML=TG.map(([k,f])=>`<button data-k="${k}" aria-pressed="${!!st[k]}"><i></i>${f()}</button>`).join('');$('roll').className=TG.map(([k],i)=>st[k]?'':'no'+i).join(' ')}
const rg=([k,l,a,b,u,h])=>`<div class="f"><label for="r-${k}">${l}<output id="o-${k}">${st[k]}${u}</output></label><input id="r-${k}" data-r="${k}" type="range" min="${a}" max="${b}" step="5" value="${st[k]}">${h?`<small>${h}</small>`:''}</div>`;
function ui(){parts();speed();loopUI();prog();$('met').setAttribute('aria-pressed',st.met);
  $('ls').innerHTML=D.pieces.map(p=>`<button data-p="${p.id}"><span class="art">${art(p.ins)}</span><b>${p.title}</b><span>${p.by}</span></button>`).join('');
  $('opts').innerHTML=RG.slice(0,2).map(rg).join('')+OPT.map(([k,l,o])=>`<div class="f"><span>${l}</span><div class="sg" role="group" aria-label="${l}">${o.map(([v,t],i)=>`<button data-o="${k}" data-i="${i}" aria-pressed="${val(k)===v}">${t}</button>`).join('')}</div></div>`).join('')+SW.map(([k,l])=>`<button class="sw" role="switch" data-s="${k}" aria-checked="${val(k)}">${l}<i></i></button>`).join('')+rg(RG[2]);$('opts').querySelectorAll('input').forEach(fill)}
$('pt').onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=b.dataset.k;st[k]=!st[k];b.setAttribute('aria-pressed',st[k]);$('roll').classList.toggle('no'+TG.findIndex(t=>t[0]==k),!st[k]);save();mix()};
$('met').onclick=()=>{st.met=!st.met;$('met').setAttribute('aria-pressed',st.met);save()};
$('opts').onclick=e=>{const s=e.target.closest('[data-s]'),b=e.target.closest('[data-o]');
  if(s){const k=s.dataset.s,v=!val(k);if(k=='ped')st.ped[P.id]=v;else st[k]=v;s.setAttribute('aria-checked',v);if(k=='ramp'){bump=0;speed()}}
  else if(b){const k=b.dataset.o;st[k]=OPT.find(o=>o[0]==k)[2][b.dataset.i][0];b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x==b))}else return;save();mix()};
$('opts').oninput=e=>{const k=e.target.dataset.r;if(!k)return;st[k]=+e.target.value;fill(e.target);$('o-'+k).textContent=st[k]+RG.find(r=>r[0]==k)[4];save();mix()};
const changed=()=>{bump=0;save();speed();rebase()};
const setSpd=v=>{if(v==pct())return;st.spd[P.id]=v;changed()};                                   // practice ratio, %
const setBase=n=>{st.bpm[P.id]=n;st.spd[P.id]=100;changed()};                                    // typed tempo becomes the new 100%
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
$('song').onclick=()=>{if(D)$('lib').showModal()};$('ls').onclick=e=>{const b=e.target.closest('button');if(!b)return;$('lib').close();if(b.dataset.p!=P.id)open(b.dataset.p)};
document.querySelectorAll('dialog').forEach(d=>{const f=d.showModal;d.showModal=function(){$('toast').classList.remove('s');f.call(d)}});
const zoom=d=>{st.z=clamp(st.z+d,-4,4);save();fit()};$('zi').onclick=()=>zoom(1);$('zo').onclick=()=>zoom(-1);
$('sp').onclick=()=>{hint();speed();$('spd').showModal();lift()};$('set').onclick=()=>$('dlg').showModal();$('photo').onclick=()=>{if(T)stop();$('shot').showModal()};
document.querySelectorAll('dialog').forEach(d=>d.onclick=e=>{if(e.target==d||e.target.closest('[data-x]'))d.close()});
addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||!P||e.metaKey||e.ctrlKey)return;const k=e.key,step=d=>go(P.ms[clamp(mi(here())+d,0,P.ms.length-1)][0]);
  if(k==' '){e.preventDefault();e.target.blur?.();play()}else if(k=='PageDown'){e.preventDefault();play()}else if(k=='PageUp'){e.preventDefault();lineStart()}
  else if(k=='ArrowLeft')step(-1);else if(k=='ArrowRight')step(1);else if(k=='ArrowUp'||k=='ArrowDown'){e.preventDefault();nudge(k=='ArrowUp'?1:-1)}else if(k=='Escape'&&loop)setLoop(null)});
(async()=>{try{D=await(await fetch('data.json')).json();await open(st.piece);const ro=new ResizeObserver(()=>{if(P)fit()});ro.observe($('main'));document.fonts?.ready.then(()=>fit());graph();need().forEach(n=>load(n).catch(()=>{}))}
catch(e){$('ti').textContent='악보를 열지 못했습니다';$('by').textContent='새로고침해 주세요.';console.error(e)}})();
}
