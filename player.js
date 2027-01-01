// Settings, sound and transport
const $=i=>document.getElementById(i), clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const ICON={play:'<svg class="i" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',stop:'<svg class="i" viewBox="0 0 24 24"><path d="M7 5h3v14H7zM14 5h3v14h-3z"/></svg>'};
// ---------- settings, remembered on this device ----------
const st={piece:'bach',spd:{},bpm:{},solo:true,rh:true,lh:true,cnt:true,met:false,tone:'clear',room:'room',pv:80,sv:70,a4:440,ped:{arioso:true},lat:0,ramp:false,z:0,zp:0,min:false,ok:{}};
try{Object.assign(st,JSON.parse(localStorage.getItem('lesson-v1')||'{}'))}catch{}
const save=()=>{try{localStorage.setItem('lesson-v1',JSON.stringify(st))}catch{}};
// D: samples and sounds, P: the piece on screen {id,mine,title,by,ins,bpm,ms,marks,ev,end,grid,bar,unit,pick,solo,num}
let D,P,vis=[],anc=[],loop=null,cur=0;          // cur: position in beats while stopped
// ---------- sound ----------
let ctx,G={},buf={},voices=[],loading={};
function ir(t,lp){const n=ctx.sampleRate*t|0,b=ctx.createBuffer(2,n,ctx.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let y=0,e=0;for(let i=0;i<n;i++){const k=i/n,a=lp*(1-.7*k);y+=a*((Math.random()*2-1)-y);d[i]=i<.012*ctx.sampleRate?0:y*Math.exp(-6.9*k);e+=d[i]*d[i]}e=Math.sqrt(e);for(let i=0;i<n;i++)d[i]/=e}return b}
// An iPhone on silent mutes Web Audio unless the page counts as a music player. Two ways to become one, both used because one alone was
// not enough on a real iPhone: say so (audioSession, before any sound is set up), and keep an <audio> element with silence playing.
const VERSION='2027-01-02 · 6',IOS=/iP(hone|ad|od)|Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>0;let silent;
const session=()=>{try{if(navigator.audioSession&&navigator.audioSession.type!='playback')navigator.audioSession.type='playback'}catch{}};session();
function loud(){session();if(!IOS)return;
  if(!silent){const n=44100,b=new DataView(new ArrayBuffer(44+n*2)),w=(o,s)=>[...s].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');b.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,n,true);b.setUint32(28,n*2,true);b.setUint16(32,2,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,n*2,true);
    silent=document.createElement('audio');silent.src=URL.createObjectURL(new Blob([b],{type:'audio/wav'}));silent.loop=true;silent.preload='auto';silent.setAttribute('playsinline','');silent.setAttribute('x-webkit-airplay','deny');silent.disableRemotePlayback=true;document.body.append(silent);
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&!T)silent.pause()})}
  if(silent.paused)silent.play().catch(e=>console.warn('silent',e))}
// Called inside a tap: starts the sound, and builds it again if the phone has shut it down (a call, another app)
function wake(){loud();if(!ctx||ctx.state=='closed'||wake.stuck){const old=ctx;wake.stuck=false;graph();old?.close?.().catch(()=>{})}
  ctx.resume().catch(()=>{});const c=ctx;clearTimeout(wake.t);wake.t=setTimeout(()=>{if(c==ctx&&c.state!='running'&&!document.hidden){wake.stuck=true;toast('휴대폰이 소리를 막고 있습니다. 재생을 한 번 더 눌러 주세요.')}},1500)}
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
const need=()=>['piano5','piano8','piano11',...(P.solo?[P.ins]:[])],SIZE={piano5:1279417,piano8:1279417,piano11:1279417,flute:701903,violin:1092799,cello:947349};
const ready=()=>need().every(n=>buf[n]);
function prog(){const b=$(document.body.classList.contains('ed')?'eplay':'play');if(waiting&&!ready()){const n=need(),t=n.reduce((a,x)=>a+SIZE[x],0),h=n.reduce((a,x)=>a+Math.min(SIZE[x],got[x]||0),0);b.setAttribute('aria-busy',true);b.textContent=Math.min(99,Math.round(h/t*100))+'%'}else{b.removeAttribute('aria-busy');b.innerHTML=T?ICON.stop:ICON.play;b.setAttribute('aria-label',T?'멈춤':'재생')}}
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
const pct=()=>st.spd[P.id]??100,base=()=>P.mine?P.bpm||80:st.bpm[P.id]??P.bpm,LO=20,HI=300,
  bpm=()=>clamp(Math.round(base()*(pct()+(T&&loop&&st.ramp?bump:0))/100),LO,HI),spb=()=>60/(bpm()*P.unit);
const mi=b=>{let i=0;while(i+1<P.ms.length&&P.ms[i+1][0]<=b+1e-6)i++;return i},mend=i=>P.ms[i+1]?.[0]??P.end;
const low=b=>{let i=0;while(i<P.ev.length&&P.ev[i][0]<b-1e-4)i++;return i};
const beatOf=(s,t)=>s.b0+(t-s.t0)/s.spb,segAt=t=>{let r=T[0];for(const s of T)if(s.t0<=t)r=s;return r};
function seg(kind,t0,b0,b1){const s={kind,t0,b0,b1,spb:spb()};s.t1=t0+(b1-b0)*s.spb;s.i=low(b0);s.g=0;s.gb=[];
  if(kind=='count')for(let k=0;k*P.unit<b1-b0-1e-6;k++)s.gb.push(b0+k*P.unit);
  else P.grid.forEach(b=>{if(b>=b0-1e-4&&b<b1-1e-4)s.gb.push(b)});return s}
// the count-in: one bar (two if a bar has one or two beats, half a bar if it has eight), or what is missing before an upbeat
function count(t,b){const n=Math.round(P.bar/P.unit),up=P.pick&&b<.01?P.bar-P.pick:0,l=up?up+(up/P.unit<2?P.bar:0):P.unit*(n<3?n*2:n>7?n/2:n),s=seg('count',t,0,l);s.at=b;s.n=n>7?n/2:n;return s}
function begin(b,withCount){hush(true);const t=ctx.currentTime+.08,e=loop?loop.e:P.end;T=[];let t0=t;if(withCount&&st.cnt&&!P.ed){const c=count(t,b);T.push(c);t0=c.t1}T.push(seg('play',t0,b,e));clearInterval(timer);timer=setInterval(tick,25);tick();prog()}
function tick(){if(!T)return;const now=ctx.currentTime,H=now+.18;
  while(T.length>1&&T[1].t0<now-1.2)T.shift();
  let l=T.at(-1);while(l.t1<H+.1){if(!loop){if(now>l.t1+.35)return stop(0);break}bump=Math.min(100-Math.min(100,pct()),bump+5);let t=l.t1;if(st.cnt){const c=count(t,loop.s);T.push(c);t=c.t1}T.push(l=seg('play',t,loop.s,loop.e));speed()}
  for(const s of T){
    if(s.kind=='play')while(s.i<P.ev.length&&P.ev[s.i][0]<s.b1-1e-4){const e=P.ev[s.i],t=s.t0+(e[0]-s.b0)*s.spb;if(t>H)break;const q=Math.min(e[1],s.b1-e[0]+.05);note(q<e[1]?Object.assign([e[0],q,e[2],e[3],e[4]],{ped:Math.min(e.ped,s.b1)}):e,t,s.spb);s.i++}
    if(s.kind=='count'||st.met)while(s.g<s.gb.length){const b=s.gb[s.g],t=s.t0+(b-s.b0)*s.spb;if(t>H)break;if(t>now-.03)click(Math.max(t,now),s.kind=='count'?s.g%s.n==0:P.ms.some(m=>Math.abs(m[0]-b)<1e-3));s.g++}
    else while(s.g<s.gb.length&&s.t0+(s.gb[s.g]-s.b0)*s.spb<now)s.g++}}
function here(){if(!T)return cur;const s=segAt(ctx.currentTime);return s.kind=='count'?s.at:clamp(beatOf(s,ctx.currentTime),0,P.end)}
function rebase(){if(!T)return;const s=segAt(ctx.currentTime);if(s.kind=='count')return begin(s.at,true);const b=here();if(loop&&(b<loop.s-.01||b>=loop.e-.01))return begin(loop.s,true);
  hush(false);const n=seg('play',ctx.currentTime,b,loop?loop.e:P.end);T=[n];tick()}
function stop(at){if(T)cur=at??here();T=null;clearInterval(timer);if(ctx)hush(true);bump=0;prog();speed();draw(true)}
async function play(){if(T){stop();return}if(waiting)return;
  wake();waiting=true;prog();
  try{await Promise.all(need().map(load))}catch{waiting=false;prog();toast('소리를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 눌러주세요.');return}
  waiting=false;if(cur>=P.end-.01)cur=0;bump=0;if(loop&&(cur<loop.s-.01||cur>=loop.e-.01))cur=loop.s;begin(cur,true)}
function go(b){b=clamp(b,0,P.end-.01);if(loop&&(b<loop.s-.01||b>=loop.e-.01))setLoop(null,null,true);if(T)begin(b,false);else{cur=b;draw(true)}}
// one short sound, to hear a note that was just corrected
function blip(ms,part){if(!ctx||T||!ready())return;wake();const t=ctx.currentTime+.01;for(const m of ms)voice(part?'piano8':P.ins,m,t,.35,part?.9:.8,G.p[part],part?0:.02,.09)}
