// The film uses the production bundle and the real fixed-step loop. Drive
// presentation time explicitly so a slow screenshot or encoder never skips
// combat ticks. The performance spec uses a separate, unmodified browser clock.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { once } from 'node:events';

function installClock(recordSound) {
  let queued = new Map(), id = 0, origin = 0, frame = 0;
  window.requestAnimationFrame = callback => {
    origin ||= performance.now();
    queued.set(++id,callback);
    return id;
  };
  window.cancelAnimationFrame = key => queued.delete(key);
  window.advance = (count,look) => {
    if (look) window.__RANGE_DEBUG__.setLook(look[0],look[1]);
    for (let i=0; i<count; i++) {
      const delivery = queued;
      queued = new Map();
      const now = origin + (++frame+0.08)*1000/60;
      for (const cb of delivery.values()) cb(now);
    }
  };
  if (!recordSound) return;
  // Keep the actual voices, detuning, positional panning and level that the
  // game scheduled. Offline rendering keeps them synchronized to filmed time
  // even when grabbing an individual WebGL frame takes more than 16.67 ms.
  const start = AudioBufferSourceNode.prototype.start, connect = AudioNode.prototype.connect;
  const outputs = new WeakMap(), sounds = [];
  let first = 0;
  window.rollCamera = () => { first = frame; sounds.length = 0; };
  AudioNode.prototype.connect = function(...args) {
    outputs.set(this,args[0]);
    return connect.apply(this,args);
  };
  AudioBufferSourceNode.prototype.start = function(...args) {
    if (this.context instanceof AudioContext && this.buffer) {
      let node = outputs.get(this), pan=0, gain=1;
      while (node && node !== this.context.destination) {
        if (node instanceof GainNode) gain *= node.gain.value;
        if (node instanceof StereoPannerNode) pan = node.pan.value;
        node = outputs.get(node);
      }
      const offset = Math.max(0,(args[0] ?? 0)-this.context.currentTime);
      sounds.push({ buffer:this.buffer, pitch:this.playbackRate.value, when:(frame-first)/60+offset, gain, pan });
    }
    return start.apply(this,args);
  };
  window.mixFilm = async () => {
    const ctx = new OfflineAudioContext(2,48000*30,48000);
    const safety = ctx.createWaveShaper(), cap = 10**(-1/20);
    safety.curve = Float32Array.from({length:8193},(_,i) => Math.max(-cap,Math.min(cap,i/4096-1)));
    safety.oversample = '4x';
    safety.connect(ctx.destination);
    for (const sound of sounds) {
      const src = ctx.createBufferSource(), level = ctx.createGain(), pan = ctx.createStereoPanner();
      src.buffer = sound.buffer;
      src.playbackRate.value = sound.pitch;
      level.gain.value = sound.gain;
      pan.pan.value = sound.pan;
      src.connect(level).connect(pan).connect(safety);
      src.start(sound.when);
    }
    const out = await ctx.startRendering();
    const left = out.getChannelData(0), right = out.getChannelData(1);
    const samples = new Int16Array(left.length*2);
    for (let i=0; i<left.length; i++) {
      const volume = 32767*Math.min(1,(left.length-i)/2400);
      samples[i*2] = Math.round(left[i]*volume);
      samples[i*2+1] = Math.round(right[i]*volume);
    }
    const bytes=new Uint8Array(samples.buffer), chunks=[];
    for (let i=0; i<bytes.length; i+=0x6000) {
      chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+0x6000))));
    }
    return { count:sounds.length, data:chunks.join('') };
  };
}

export const sight = (eye,p) => [Math.atan2(eye.x-p.x,eye.z-p.z),
  Math.atan2(p.y-eye.y,Math.hypot(eye.x-p.x,eye.z-p.z))];
export const pos = (x,z,y=0) => ({x,y,z});
export const smooth = t => t*t*(3-2*t);

export async function drive(browser,url,output,film,encoder) {
  const page = await browser.newPage({ viewport:{width:1920,height:1080}, deviceScaleFactor:1, reducedMotion:'no-preference' });
  const cdp = await page.context().newCDPSession(page);
  const errors=[], log=[];
  let frames=0;
  page.on('pageerror',err => errors.push(err.message));
  page.on('console',msg => { if (msg.type()==='error') errors.push(msg.text()); });
  await page.route('**/*',route => {
    if (new URL(route.request().url()).origin === new URL(url).origin) return route.continue();
    errors.push('Unexpected request '+route.request().url());
    return route.abort();
  });
  await page.addInitScript(installClock,film);
  await page.goto(url+'?dev=1&space=range&detail=10x&resolution=native');
  await page.waitForFunction(() => !!window.__RANGE_DEBUG__,null,{polling:100,timeout:15000});
  await page.evaluate(() => document.fonts.ready.then(()=>true));
  const state=() => page.evaluate(()=>window.__RANGE_DEBUG__.getSnapshot());
  const pit=() => page.evaluate(()=>window.__RANGE_DEBUG__.getAnnex());
  const step=(n=1,look) => page.evaluate(([n,look]) => window.advance(n,look),[n,look]);
  const key=k=>page.keyboard.press(k);
  const down=k=>page.keyboard.down(k);
  const up=k=>page.keyboard.up(k);
  const ads=held=>held ? page.mouse.down({button:'right'}) : page.mouse.up({button:'right'});
  const click=async selector => {
    const {x,y}=await page.evaluate(s=>{
      const node=document.querySelector(s);
      if (!node || node.disabled) throw new Error('Unavailable control '+s);
      node.scrollIntoView({block:'nearest'});
      const b=node.getBoundingClientRect();
      if (!b.width || !b.height) throw new Error('Hidden control '+s);
      return {x:b.left+b.width/2,y:b.top+b.height/2};
    },selector);
    await page.mouse.click(x,y);
  };
  const action=id=>click('[data-action="annex:'+id+'"]');
  const part=id=>click('[data-part="'+id+'"]');
  const place=(p,aim=[0,0])=>page.evaluate(([p,a])=>{
    if (!window.__RANGE_DEBUG__.setAnnexPose(p,a[0],a[1])) throw new RangeError('Outside the pit');
  },[p,aim]);
  const spawn=(role,p,yaw=0)=>page.evaluate(([role,p,yaw])=>window.__RANGE_DEBUG__.spawnEnemy(role,p,yaw),[role,p,yaw]);
  const enter=async()=>{await key('KeyG');await step(3);assert.ok(await pit());};
  const deploy=(preset,role='reel_hand')=>page.evaluate(([preset,role])=>window.__RANGE_DEBUG__.deploy(preset,role),[preset,role]);
  const config=opts=>page.evaluate(o=>window.__RANGE_DEBUG__.configureAnnex(o),opts);
  const clear=()=>page.evaluate(()=>window.__RANGE_DEBUG__.clearPit());
  const gate=()=>page.evaluate(()=>window.__RANGE_DEBUG__.jumpToGate());
  const lookAt=async p=>sight((await state()).player.eye,p);
  const aim=async p=>step(2,await lookAt(p));
  const wait=async (predicate,limit=480)=>{
    for(let i=0;i<limit;i++){
      const a=await pit();
      if(predicate(a)) return a;
      await step();
    }
    throw new Error('State deadline '+String(predicate));
  };
  const capture=async (format='png')=>{
    const {data}=await cdp.send('Page.captureScreenshot',{format,...(format==='jpeg'?{quality:95}:{}),fromSurface:true});
    return Buffer.from(data,'base64');
  };
  const mark=async (name,still=true)=>{
    // Pointer lock is granted asynchronously by Chrome after a modal closes.
    if (!film && await page.evaluate(()=> !document.querySelector('.lock-hint').classList.contains('hidden') &&
        !window.__RANGE_DEBUG__.getSnapshot().overlay)) {
      await page.waitForFunction(()=>window.__RANGE_DEBUG__.getSnapshot().locked,null,{polling:25,timeout:2500});
      await step();
    }
    const s=await state();
    assert.equal(s.detailTier,'10x');
    const { position,yaw,pitch,eye }=s.player;
    const { active,plan,ammo,fit }=s.weapon;
    const ui=await page.evaluate(()=>[...document.querySelectorAll('.salvage-card,.hud-feedback.visible,.annex-interact,.overlay-backdrop.open .overlay-title')]
      .filter(n=>n.getClientRects().length).map(n=>n.innerText));
    log.push({name,frame:frames,tick:s.tick,position,yaw,pitch,eye,active,parts:plan.partIds,ammo,fit,
      overlay:s.overlay,ui,gate:s.gate,cans:s.range.cans.map(c=>c.standing),annex:s.annex,
      fx:s.fx,events:s.events,mirror:s.mirror,ads:s.weapon.ads,lastSound:s.lastSound,locked:s.locked});
    writeFileSync(output+'/'+(film?'demo':'state')+'-log.json',JSON.stringify({errors,observations:log},null,2));
    if(still) writeFileSync(output+'/'+name+'.png',await capture());
    console.log(String(frames).padStart(4),'t'+s.tick,name);
  };
  const run=async (n,look)=>{
    for(let i=1;i<=n;i++) {
      await step(1,typeof look==='function'?look(i/n,i):look);
      frames++;
      if(encoder && !encoder.stdin.write(await capture('jpeg'))) await once(encoder.stdin,'drain');
      if(frames%180===0) console.log('filmed',frames,'of 1800');
    }
  };
  const turn=async (to,n)=>{
    const {yaw,pitch}=(await state()).player;
    const angle = Math.atan2(Math.sin(to[0]-yaw),Math.cos(to[0]-yaw));
    await run(n,t=>[yaw+angle*smooth(t),pitch+(to[1]-pitch)*smooth(t)]);
  };
  const start=()=>page.evaluate(()=>window.rollCamera());
  const audio=async()=>{
    const sound=await page.evaluate(()=>window.mixFilm());
    assert.ok(sound.count>20,'Missing live audio');
    return { voices:sound.count,pcm:Buffer.from(sound.data,'base64') };
  };
  const close=async()=>{
    await page.close();
    assert.deepEqual(errors,[]);
    if(film) assert.equal(frames,1800);
  };
  await step(4);
  await page.mouse.click(960,540);
  await page.waitForFunction(()=>document.pointerLockElement!==null,null,{polling:40,timeout:5000});
  await step(3);
  return {state,pit,step,key,down,up,ads,action,part,place,spawn,enter,deploy,config,clear,gate,lookAt,aim,wait,mark,run,turn,
    start,audio,close,frames:()=>frames};
}
