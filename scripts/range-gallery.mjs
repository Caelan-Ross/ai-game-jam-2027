// Regenerate the offline viewer with node scripts/range-gallery.mjs.
// The historical comparison, inspection movie and audio audit are optional.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const dir='test-results/poly-compare/';
const json = name => JSON.parse(readFileSync(dir+name+'.json','utf8'));
const archive=existsSync(dir+'1x-baseline.json');
const tiers=archive ? ['1x','2x','3x','10x'] : ['2x','3x','10x'];
const poses={};
const points=tiers.map(tier=>{
  const p=json(tier+(tier==='1x'?'-baseline':'-metrics'));
  if (tier!=='1x') poses[tier]=json(tier+'-poses');
  return [tier,p.weapon??p.activeWeaponTriangles,p.scene??p.sceneTriangles,p.calls??p.drawCalls,+p.fps.toFixed(2),+p.p95Ms.toFixed(1)];
});
const names={
  yard:'Firing line · Starter Rifle','closeup-rifle':'Starter Rifle · inspection',revolver:'Gate Six',
  'closeup-revolver':'Gate Six · inspection',spear:'Track Haft','closeup-spear':'Track Haft · inspection',
  'ads-tube':'Tube Sight · aim','ads-sawblade':'Sawblade Wide Sight · aim',
  'idle-rifle':'Rifle · inspection cant','idle-revolver':'Six-Shooter · cylinder roll','idle-spear':'Spear · re-grip',
  pile_driver:'Pile Driver · Split Chute',ratchet:'Ratchet · Survey Barrel',bolt:'Bolt · Widow’s Mirror',
  slag_three:'Slag Three · Ripcord Grip',fan_wheel:'Fan Wheel · Knuckle Bow',flash_drum:'Flash Drum · Palm Brake',
  slide_pole:'Slide Pole · Stove Fork',piston_haft:'Piston Haft · Crook Barb',dock_haft:'Dock Haft · Breaker Wedge',
  'solo-rifle':'Rifle · solo','solo-revolver':'Six-Shooter · solo','solo-spear':'Spear · solo',
  'solo-closeup-track_haft':'Track Haft · solo inspection',
  'solo-closeup-piston_haft':'Piston Haft · solo inspection',
  'solo-closeup-slide_pole':'Slide Pole · solo inspection',
  'solo-closeup-dock_haft':'Dock Haft · solo inspection',
};
const list=Object.keys(poses['10x']).map(name=>{
  const paths={};
  for(const tier of tiers){
    const file=tier+'-'+name+'.png';
    const path=name.startsWith('solo-')?'solo/'+tier+'-'+name.slice(5)+'.png':existsSync(dir+file)?file:'fittings/'+file;
    if(existsSync(dir+path)) paths[tier]=path;
    else if(tier!=='1x') throw new Error('Missing capture '+path);
  }
  const title=names[name]??(names[name.slice(8)]+' · inspection');
  return {name,paths,title};
});
const reference='../../docs/design/concept-art/01-style-target-yard.jpg';
const shafts=['track_haft','piston_haft','slide_pole','dock_haft'];
const actions=Object.fromEntries(shafts.map(id=>[id,json('actions/10x-'+id)]));
const movie='10x-weapons-inspection-30s.mp4', audition='../range-audit/bl2-tuned-foley';
const hasAudio=existsSync(dir+audition+'.wav') && existsSync(dir+audition+'.json');
const audio=hasAudio ? json(audition).results.audition : null;
const gpu=json('10x-metrics').gpu;
const html=String.raw`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Firing range comparison</title><style>
*{box-sizing:border-box}body{--gold:#fac459;--ink:#171a1a;--light:#f7f0e3;--muted:#c1b8a9;background:#101314;color:var(--light);margin:0 auto;padding:clamp(12px,2.2vw,40px);font:16px/1.45 system-ui,sans-serif;max-width:2350px}
main,section,header,nav{display:grid;gap:12px}main{gap:21px}header{grid-template-columns:1fr auto;align-items:center}h1,h2,p,figure{margin:0}h1{font-size:clamp(21px,2.4vw,38px);line-height:1.15;letter-spacing:-.025em}h2{font-size:18px}
small,label,.kicker,th,button,figcaption{font:600 12px/1.4 ui-monospace,monospace;text-transform:uppercase;letter-spacing:.035em}
.kicker{color:var(--gold);margin-bottom:6px}nav{display:flex;flex-wrap:wrap;align-items:flex-end}label{display:grid;gap:4px;color:var(--muted)}
button,select,.movie{border:1px solid #66665d;border-radius:5px;color:var(--light);background:#222626;padding:10px;min-height:42px;cursor:pointer}
.movie{font-weight:650;color:var(--ink);background:var(--gold);text-decoration:none;padding:10px 16px}
button[aria-pressed=true],button:hover,select:hover{background:#443926;border-color:var(--gold)}
select{font:500 15px system-ui;color:var(--light);width:100%}#point{flex:1 1 270px;max-width:520px}a{color:var(--gold);text-underline-offset:3px}
#stage{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:12px;--cut:50%}
#stage img,#hands img{display:block;width:100%;aspect-ratio:16/9;background:#202323}
#hands{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#hands img{margin-bottom:6px}#hands a{text-decoration:none}#hands figure,#stage figure{min-width:0}
#actions,#audio,#benchmark{border-top:1px solid #393c3a;padding-top:18px}
#audio{grid-template-columns:1fr auto;align-items:center}audio{max-width:100%}
#audio p{font-size:14px;color:var(--muted);margin-top:4px}
#action-buttons{display:flex;flex-wrap:wrap;gap:6px}
#stage.wipe{display:block;cursor:ew-resize;touch-action:pan-y;user-select:none}#stage.wipe img{pointer-events:none}#stage.wipe figure:nth-child(2){position:absolute;inset:0;clip-path:inset(0 0 0 var(--cut))}
#stage.wipe:after{content:'';position:absolute;top:0;bottom:0;left:var(--cut);width:2px;background:var(--gold);box-shadow:0 0 5px #000}
#scrub{width:100%;accent-color:var(--gold);cursor:ew-resize;margin:0;height:22px}
#captions{display:grid;grid-template-columns:1fr 1fr;gap:12px}#captions a:last-child{text-align:right}
#kit,small,#methods{color:var(--muted);font-size:14px}#kit{min-height:22px}#kit b{color:#e8d19f}
#metrics{overflow:auto}table{border-collapse:collapse;width:100%;min-width:440px;font-variant-numeric:tabular-nums}th,td{border-bottom:1px solid #393c3a;text-align:right;padding:7px 10px}th{color:var(--muted)}td:first-child,th:first-child{text-align:left}td:first-child{color:var(--gold);font-weight:700}
#methods{max-width:1080px}#strip{display:flex;gap:9px;flex-wrap:wrap}#strip button{padding:7px 11px;min-height:36px}
@media(max-width:720px){header{grid-template-columns:1fr}.movie{justify-self:start}#stage:not(.wipe){grid-template-columns:1fr}#point{max-width:none;flex-basis:100%}#point select{font-size:14px}#point+label{flex:1}#point+label+label{flex:1}#point+label+label+button{flex:1}nav{gap:8px}#captions{font-size:14px}}
@media(max-width:500px){table{min-width:0;font-size:13px}th{font-size:10px}th,td{padding:8px 3px}td{white-space:nowrap}th:first-child,td:first-child{padding-left:0}th:last-child,td:last-child{padding-right:0}}
@media(max-width:360px){table{font-size:12px}th,td{padding:7px 2px}th{font-size:9px}}
@media(max-width:720px){#hands,#audio{grid-template-columns:minmax(0,1fr)}audio{width:100%}}
</style><main>
<header><div><div class="kicker">Shooting range / Take 2</div><h1>Compare the weapon models</h1></div>
__MOVIE__</header>
<section aria-label="Compare captures">
<nav><label id="point">View<select id="pose"></select></label>
<label>Left<select id="left"></select></label><label>Right<select id="right"></select></label>
<button id="compare" aria-pressed="false">Wipe</button>
<button id="prev" aria-label="Previous view">←</button><button id="next" aria-label="Next view">→</button></nav>
<div id="strip"></div>
<div id="stage"><figure><img id="a" alt=""></figure><figure><img id="b" alt=""></figure></div>
<input id="scrub" type="range" min="0" max="100" value="50" aria-label="Comparison divider" hidden>
<div id="captions"><a id="la" href="" target="_blank"></a><a id="lb" href="" target="_blank"></a></div>
<p id="kit"></p></section>
<section id="actions"><h2>10× spear · both grips through the stroke</h2>
<nav><label>Haft<select id="shaft"></select></label><div id="action-buttons"></div></nav>
<div id="hands">
<figure><a id="both-link" target="_blank"><img id="both" alt=""><figcaption id="both-caption"></figcaption></a></figure>
<figure><a id="solo-link" target="_blank"><img id="solo" alt=""><figcaption id="solo-caption"></figcaption></a></figure>
</div></section>
__AUDIO__
<section id="benchmark"><h2>Starter Rifle at the firing line</h2>
<div id="metrics"><table><thead><tr><th>Tier</th><th>Weapon + hands</th><th>Whole scene</th><th>Draws</th><th>FPS</th><th>p95</th></tr></thead><tbody></tbody></table></div>
<p id="methods">Counts include each visible instance once. Draw calls cover all passes on an active frame. Chrome at 1280 × 720, with three 3-second pans after warmup. <span id="renderer"></span> __HISTORY__ <a href="../../docs/design/concept-art/01-style-target-yard.jpg">Open Style Target Take 2</a>.</p></section>
</main>
<script>
const {list,points,poses,reference,actions,gpu}=__DATA__;
const $=id=>document.getElementById(id);
const tierText=t=>t==='art'?'Take 2':t.replace('x','×');
const num=n=>n.toLocaleString('en-US');
const options=list=>list.map(([id,label])=>new Option(label,id));
$('pose').replaceChildren(...options(list.map(({name,title})=>[name,title])));
for(const [key,label] of [['yard','Yard'],['closeup-rifle','Rifle'],['closeup-revolver','Six-Shooter'],['closeup-spear','Spear'],['ads-tube','Tube'],['ads-sawblade','Sawblade'],['idle-rifle','Cant'],['idle-revolver','Roll'],['idle-spear','Heft']]){
  const b=document.createElement('button');b.textContent=label;b.dataset.key=key;
  b.onclick=()=>{$('pose').value=key;update()};$('strip').append(b);
}
function update(){
 const {name,paths,title}=list[$('pose').selectedIndex];
 const tiers=Object.keys(paths);
 for(const b of $('strip').children)b.setAttribute('aria-pressed',b.dataset.key===name);
 for(const [id,img,caption] of [['left','a','la'],['right','b','lb']]){
   const sel=$(id);let t=sel.value;
   const available=id==='left'?[...tiers,'art']:tiers;
   if(!available.includes(t))t=id==='left'?tiers[0]:'10x';
   sel.replaceChildren(...options(available.map(v=>[v,tierText(v)])));sel.value=t;
   const url=t==='art'?reference:paths[t];
   const triangles=poses[t]?.[name]?.triangles??(t==='1x'&&['yard','closeup-rifle','ads-tube'].includes(name)?4744:null);
   $(img).src=$(caption).href=url;
   $(img).alt=t==='art'?'Style Target Take 2':tierText(t)+' '+title;
   $(caption).textContent=tierText(t)+(triangles?' · '+num(triangles)+' tris':'')+' ↗';
 }
 const shown=poses['10x'][name];
 $('kit').textContent=shown?shown.parts.map(p=>p.replaceAll('_',' ')).join('  /  '):'One-handed grip check';
}
$('compare').onclick=()=>{const on=$('stage').classList.toggle('wipe');$('scrub').hidden=!on;$('compare').setAttribute('aria-pressed',on)};
$('scrub').oninput=e=>$('stage').style.setProperty('--cut',e.target.value+'%');
function slide(e){
  const box=$('stage').getBoundingClientRect();
  $('scrub').value=100*(e.clientX-box.left)/box.width;
  $('scrub').dispatchEvent(new Event('input'));
}
$('stage').onpointerdown=e=>{
  if(!$('stage').classList.contains('wipe')) return;
  $('stage').setPointerCapture(e.pointerId);slide(e);
};
$('stage').onpointermove=e=>{if($('stage').hasPointerCapture(e.pointerId))slide(e)};
for(const id of ['pose','left','right']) $(id).onchange=update;
for(const [id,n] of [['prev',-1],['next',1]])$(id).onclick=()=>{$('pose').selectedIndex=($('pose').selectedIndex+n+list.length)%list.length;update()};
$('renderer').textContent=gpu+'.';
const title=id=>id.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
$('shaft').replaceChildren(...options(Object.keys(actions).map(key=>[key,title(key)])));
let action='carry';
function showHands(){
  const shaft=$('shaft').value;
  for(const b of $('action-buttons').children)b.setAttribute('aria-pressed',b.dataset.action===action);
  for(const [key,label] of [['both','Two hands'],['solo','Solo']]){
    const phase=key+'-'+action;
    const pose=actions[shaft][phase];
    $(key).src=$(key+'-link').href='actions/10x-'+shaft+'-'+phase+'.png';
    $(key).alt=title(shaft)+' '+action+' · '+label;
    $(key+'-caption').textContent=label+' · '+title(pose.partIds[1])+' · '+num(pose.triangles)+' tris ↗';
  }
}
for(const id of ['carry','heft','guard','charge','thrust','recovery']){
  const b=document.createElement('button');
  b.dataset.action=id; b.textContent=title(id);
  b.onclick=()=>{action=id;showHands()};$('action-buttons').append(b);
}
$('shaft').onchange=showHands;
showHands();
for(const [tier,gun,scene,calls,fps,p95] of points){
 const row=document.querySelector('tbody').insertRow();
 for(const v of [tierText(tier),num(gun),num(scene),calls,fps.toFixed(2),p95.toFixed(1)+' ms'])row.insertCell().textContent=v;
}
update();
</script></html>`;
const player=audio ? `<section id="audio"><div><h2>Range Foley · 48 kHz stereo</h2>
<p>${audio.peakDbfs} dBFS peak · ${audio.rmsDbfs} dBFS RMS · ${audio.crestDb} dB crest · ${audio.truePeakDbtp} dBTP</p>
<p><a href="${audition}.wav">Download WAV</a> · <a href="${audition}.json">Event timings and band measurements</a></p></div>
<audio controls preload="auto" src="${audition}.wav" aria-label="Range effects audition"></audio></section>` : '';
const data=JSON.stringify({list,points,poses,reference,actions,gpu}).replaceAll('<','\\u003c');
writeFileSync(dir+'index.html',html
  .replace('__AUDIO__',player)
  .replace('__MOVIE__',existsSync(dir+movie)?`<a class="movie" href="${movie}">▶ 10× inspection · 30 s</a>`:'')
  .replace('__HISTORY__',archive?'The archived 1× images show revision c969025.':'')
  .replace('__DATA__',()=>data));
console.log('Views',list.length,'PNG files',list.reduce((n,r)=>n+Object.keys(r.paths).length,0));
