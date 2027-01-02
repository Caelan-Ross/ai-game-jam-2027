// Diagnostic only. Project the real helmet and glass patterns without the body,
// faction colour, HUD or lighting. A centred camera crop keeps the 20 m pixel
// scale and the same view angle for every column, even at the edges of a row.
import * as T from 'three';
import { Pattern } from '../../src/render/enemies/forge';
import { helmet } from '../../src/render/enemies/helmets';
import { seeded } from '../../src/render/yard/steelwork';
import { ROLES } from '../../src/sim/enemies/types';

export function study(width,height) {
  const fov = 82, distance = 20, tile = 24, zoom = 6;
  const camera = new T.PerspectiveCamera(fov,width/height,0.025,80);
  camera.position.z = distance;
  camera.setViewOffset(width,height,(width-tile)/2,(height-tile)/2,tile,tile);
  const renderer = new T.WebGLRenderer({ antialias:false, preserveDrawingBuffer:true });
  renderer.setSize(tile,tile);
  const scene = new T.Scene(), ink = new T.MeshBasicMaterial({ color:0x000000 });
  const shapes = new Map();
  scene.background = new T.Color(0xe5e7e8);
  for (const near of [true,false]) for (const role of ROLES) {
    const pattern = new Pattern(near);
    helmet(pattern,role);
    shapes.set(role+near,new T.Mesh(pattern.finish(),ink));
  }

  function board(w,h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#e5e7e8';
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle = '#adb1b2';
    return ctx;
  }
  const native = board(width,height), enlarged = board(tile*zoom*9,tile*zoom*6);
  const random = seeded(width);
  const rows = [];
  for (const yaw of [0,45,90]) {
    const roles = [...ROLES];
    for (let i=roles.length-1;i>0;i--) {
      const j = Math.floor(random()*(i+1));
      [roles[i],roles[j]] = [roles[j],roles[i]];
    }
    for (const near of [true,false]) {
      const row = rows.length;
      const y = Math.round((row+0.5)*height/6)-tile/2;
      const signatures = [];
      roles.forEach((role,col) => {
        const x = Math.round((col+0.5)*width/9)-tile/2;
        const mesh = shapes.get(role+near);
        mesh.rotation.y = yaw*Math.PI/180;
        scene.add(mesh);
        renderer.render(scene,camera);
        scene.remove(mesh);
        native.drawImage(renderer.domElement,x,y);
        // Place the lip below the chin. Only the helmet geometry is present.
        native.fillRect(x,y+tile-5,tile,2);
        enlarged.drawImage(native.canvas,x,y,tile,tile,col*tile*zoom,row*tile*zoom,tile*zoom,tile*zoom);
        const pixels = native.getImageData(x,y,tile,tile).data;
        const mask = Array.from({ length:tile*tile },(_,i)=>pixels[i*4]<64);
        signatures.push(mask);
      });
      const counts = signatures.map(bits=>bits.filter(Boolean).length);
      const distinct = new Set(signatures.map(bits=>bits.map(Number).join(''))).size;
      rows.push({ yaw, mesh:near?'close':'distant', roles, counts, distinct });
    }
  }
  for (const obj of shapes.values()) obj.geometry.dispose();
  ink.dispose();
  renderer.dispose();
  return { width,height,fov,distance,zoom,rows, native:native.canvas.toDataURL(), enlarged:enlarged.canvas.toDataURL() };
}
