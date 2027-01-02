import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, rmSync } from 'node:fs';
import { drive, pos, sight } from './driver.mjs';

// Each cut changes the observer position only. The same sandbox, inventory,
// status timers, actors, RNG and input bindings run from the first frame on.
async function film(d) {
  const { run,turn,mark,key,down,up,state,pit,place,lookAt,gate,action,part } = d;
  const actor = async () => (await pit()).enemies[0];
  await d.start();
  await run(23);
  await mark('01-five-cans');
  await turn([-1.71,0.021],33);
  await gate();
  await run(21);
  await mark('02-east-gate');
  await down('KeyW');
  await run(25);
  await key('KeyE');
  await run(32);
  await mark('03-airlock');
  await run(57);
  await up('KeyW');
  await turn([-Math.PI,-0.051],23);
  await mark('04-elbow');
  await down('KeyW');
  await run(48);
  await up('KeyW');
  await turn([-Math.PI/2,0.031],21);
  await down('KeyW');
  await run(42);
  await mark('05-inner-shutter');
  assert.equal((await state()).gate.near,'inner');
  await key('KeyE');
  await run(32);
  await run(49);
  await turn([-0.87,-0.03],23);
  await up('KeyW');
  await run(22);
  await mark('06-proving-pit');
  assert.ok((await state()).player.position.x>18);

  await key('KeyN');
  await run(18);
  await action('preset:mixed');
  await run(27);
  await action('drops');
  await run(32);
  await mark('07-deploy-squads');
  await action('deploy');
  await place(pos(32,3.6),[0,-0.055]);
  await run(44);
  await mark('08-crossfire');
  assert.equal((await pit()).enemies.length,6);
  await place(pos(26.77,-7.45),[-0.48,-0.203]);
  await turn([-0.647,-0.041],45);
  await mark('09-windup');
  assert.ok((await pit()).enemies.some(e=>e.state==='telegraph'));
  await place(pos(29.4,-2.24),[-0.29,-0.107]);
  await run(28);
  await mark('10-three-lanes');
  assert.ok((await pit()).projectiles.length);
  await turn([-0.42,-0.091],26);
  await mark('11-pipe-hits-flame');
  assert.ok((await pit()).recent.some(c=>c.actor>0 && c.faction==='Pipe' && c.victim>0 && c.kind==='impact'));
  await place(pos(22.32,-3.75),[-1.422,-0.30]);
  await run(43);
  await mark('12-pipe-flank');
  await place(pos(30.28,-7.44),[2.08,-0.14]);
  await run(54);
  await mark('13-firefight');
  await turn([1.686,-0.063],29);

  await place(pos(32,2.4),[0,-0.082]);
  await key('KeyN');
  await run(10);
  await action('clear');
  await action('role:fan_gunner');
  await run(16);
  await action('mode:passive');
  await run(30);
  await mark('14-test-rig');
  await action('deploy');
  await run(22);
  await key('KeyF');
  await run(25);
  assert.ok((await actor()).statuses.rust);
  await mark('15-rust');
  // Follow the barb from the side so its depth inside the chest is legible.
  await place(pos(33.37,-1.93),[0.51,-0.19]);
  await run(43);
  await mark('16-embedded');
  await key('KeyQ');
  await run(14);
  await part('tow_hook');
  await run(23);
  await key('KeyQ');
  await place(pos(32,2.4),[0,-0.082]);
  await run(13);
  await key('KeyF');
  await turn([-0.232,-0.157],21);
  const tow = await state();
  assert.ok(tow.fx.cable);
  assert.equal(tow.annex.enemies[0].state,'reeled');
  await mark('17-tow-line');
  await run(18);
  await down('KeyS');
  await run(20);
  await up('KeyS');
  await run(11);
  assert.ok((await actor()).position.z>0.4);
  await mark('18-close-contact');
  await turn(await lookAt((await actor()).weak),25);
  await run(12);
  // The lodged spike and rust leave enough HP for two critical rounds.
  // Spend the extra cycle here and shorten the later inspection holds.
  await key('Enter');
  await run(54);
  assert.equal((await actor()).hp,45);
  await key('Enter');
  await run(6);
  const kill = await pit();
  assert.equal(kill.loot.kills,1);
  assert.ok(kill.recent.some(c=>c.zone==='weak' && c.amount===54 && c.critMultiplier===1.5));
  await mark('19-critical');
  await turn([-0.196,-0.239],15);
  await mark('20-burst');
  const fallen=kill.enemies[0].position;
  await turn(await lookAt({...fallen,y:0.31}),31);
  await run(37);
  await mark('21-salvage');
  const loot=(await pit()).loot.drops;
  const find=id=>loot.find(drop=>drop.partId===id && drop.settled).position;
  const ring=find('sawblade_sight'), core=find('split_chute');
  const center=pos((ring.x+core.x)/2,(ring.z+core.z)/2,0.14);
  const angle=Math.atan2(core.z-ring.z,core.x-ring.x);
  const eye=pos(center.x-1.12*Math.sin(angle),center.z+1.12*Math.cos(angle),1.65);
  await place({...eye,y:0},sight(eye,center));
  await run(19);
  await mark('22-pull-ring-and-jaws');
  for (const [p,name,id] of [[ring,'23-fit','sawblade_sight'],[core,'24-carry','split_chute']]) {
    await turn(await lookAt({...p,y:0.15}),name==='23-fit'?21:33);
    await run(27);
    assert.equal((await pit()).loot.focus?.partId,id);
    await mark(name);
    await key('KeyE');
    await run(25);
  }
  assert.deepEqual((await pit()).loot.satchel,['split_chute']);
  assert.ok((await state()).weapon.plan.partIds.includes('sawblade_sight'));

  const vise=pos(28.7,4.05,1.24);
  const p=(await state()).player.position;
  const distance=Math.hypot(vise.x-p.x,vise.z-p.z);
  await turn(await lookAt(vise),45);
  await down('KeyW');
  await run(Math.round((distance-1.31)/4.1*60));
  await up('KeyW');
  await turn(await lookAt(pos(28.7,4.08,1.08)),17);
  await mark('25-annex-vise');
  assert.ok((await state()).nearVise);
  await key('KeyE');
  await run(31);
  assert.equal((await state()).overlay,'vise');
  await mark('26-install');
  await part('split_chute');
  await run(25);
  assert.deepEqual((await pit()).loot.satchel,['welded_pipe']);
  await mark('27-spare-core');
  await key('KeyE');
  await run(16);
  await turn(await lookAt(pos(33,-13,1.5)),42);
  assert.equal((await state()).weapon.plan.partIds[1],'split_chute');
  await mark('28-split-chute');
  await key('KeyN');
  await run(8);
  await action('preset:pipe');
  await run(15);
  await action('mode:hostile');
  await run(19);
  await action('deploy');
  await run(29);
  const captain=(await pit()).enemies.find(e=>e.role==='pipe_captain');
  await turn(await lookAt(captain.weak),21);
  assert.ok(d.frames()<=1782,'reserve the last shot');
  await run(Math.max(0,1741-d.frames()));
  await key('Enter');
  await run(4);
  await mark('29-proof-shot');
  assert.equal((await state()).weapon.ammo.rifle.loaded,15);
  await run(1800-d.frames());
  await mark('30-out');
}

export async function record(browser,url,root,encode) {
  const dir=root+'/demo-frames';
  mkdirSync(dir,{recursive:true});
  const raw=dir+'/video-only.mp4';
  const out=root+'/10x-enemy-ai-loot-demo-30s.mp4';
  // Chrome captures full-range JPEG. Convert the samples as well as the
  // stream tags so browsers and video players agree on the HD colour space.
  const hd='scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p';
  const encoder=encode ? spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',
    '-f','image2pipe','-framerate','60','-vcodec','mjpeg','-i','pipe:0',
    '-an','-c:v','libx264','-threads','4','-preset','veryfast','-crf','16',
    '-vf',hd,'-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-movflags','+faststart',raw],{stdio:['pipe','ignore','inherit']}) : undefined;
  const done=encoder && once(encoder,'close');
  try {
    const d=await drive(browser,url,dir,true,encoder);
    await film(d);
    const {voices,pcm}=await d.audio();
    console.log('Audio voices',voices,'PCM bytes',pcm.length);
    await d.close();
    if (!encoder) return;
    encoder.stdin.end();
    const [code]=await done;
    assert.equal(code,0);
    const mux=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',raw,
      '-f','s16le','-ar','48000','-ac','2','-i','pipe:0','-c:v','copy','-c:a','aac','-b:a','192k',
      '-movflags','+faststart','-shortest',out],{input:pcm});
    assert.equal(mux.status,0,mux.stderr.toString());
    console.log(out);
  } finally {
    if (encoder) {
      if (!encoder.stdin.writableEnded) encoder.stdin.end();
      await done;
      rmSync(raw,{force:true});
    }
  }
}
