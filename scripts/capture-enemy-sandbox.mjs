// npm run build && node scripts/capture-enemy-sandbox.mjs --stills
// --demo encodes 1,800 native 1080p frames with in-game sound via ffmpeg.
// --proof runs the same 30-second input sequence and saves keyframes only.
// --heads checks the helmet-only masks at 20 m at both target aspect ratios.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';
import { drive } from './annex-capture/driver.mjs';
import { inspect } from './annex-capture/inspection.mjs';

const mode = process.argv[2] ?? '--stills';
assert.ok(['--demo','--proof','--stills','--heads'].includes(mode));
assert.ok(mode==='--heads' || existsSync('dist/index.html'),'Run npm run build before recording');
const root='test-results/enemy-sandbox';
mkdirSync(root,{recursive:true});
const app=mode==='--heads' ? null : await preview({preview:{host:'127.0.0.1',port:5286,strictPort:true}});
const browser=await chromium.launch({channel:'chrome',chromiumSandbox:true,
  args:['--enable-gpu','--use-angle=vulkan','--autoplay-policy=no-user-gesture-required']});
try {
  if(mode==='--heads'){
    const dir=root+'/head-study';
    mkdirSync(dir,{recursive:true});
    const bundle=await build({configFile:false,logLevel:'error',build:{write:false,
      lib:{entry:'scripts/annex-capture/head-study.mjs',name:'helmets',formats:['iife']}}});
    const script=[bundle].flat()[0].output.find(item=>item.type==='chunk').code;
    const page=await browser.newPage();
    await page.addScriptTag({content:script});
    const key=[];
    for (const [width,height] of [[1280,720],[1024,768]]) {
      const {native,enlarged,...meta}=await page.evaluate(([w,h])=>window.helmets.study(w,h),[width,height]);
      for (const [size,url] of Object.entries({native,enlarged})) {
        writeFileSync(dir+'/'+width+'x'+height+'-'+size+'.png',Buffer.from(url.split(',')[1],'base64'));
      }
      key.push(meta);
      for(const row of meta.rows) {
        console.log(width,height,row.yaw,row.mesh,row.distinct,'distinct masks');
        assert.ok(row.counts.every(n=>n>0));
        assert.equal(row.distinct,9);
      }
    }
    writeFileSync(dir+'/key.json',JSON.stringify(key,null,2));
    await page.close();
  } else if(mode==='--stills'){
    const driver=await drive(browser,app.resolvedUrls.local[0],root,false);
    await inspect(driver);
    await driver.close();
  } else {
    const { record }=await import('./annex-capture/demo.mjs');
    await record(browser,app.resolvedUrls.local[0],root,mode==='--demo');
  }
} finally {
  await browser.close();
  await app?.close();
}
