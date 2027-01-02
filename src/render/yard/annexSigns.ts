import * as T from 'three';
import { createScrapMaterial } from '../lowPolyFactory';
import { COLOR_ONLY } from '../post/rangeComposer';
import { seeded } from './steelwork';

// Lettering is printed onto battered steel. Cut through the ink at the punch
// holes and wear the high edges, preserving a solid middle at playing distance.
export function stencil(parent: T.Object3D, text: string, x: number, y: number, z: number,
  width: number, height: number, yaw = 0, paint = '#f5dfb7', ground = '#293637') {
  if (typeof document === 'undefined') return;
  const board = document.createElement('canvas');
  board.width = Math.ceil(192*width/height);
  board.height = 192;
  const ctx = board.getContext('2d')!;
  const w = board.width, h = board.height;
  const rng = seeded(985 + text.length);
  ctx.fillStyle = ground;
  ctx.fillRect(0,0,w,h);
  ctx.strokeStyle = paint;
  ctx.lineWidth = 4;
  ctx.strokeRect(9,10,w-18,h-20);
  ctx.fillStyle = paint;
  ctx.font = '900 151px "Arial Black", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.translate(w/2,0);
  ctx.scale((w-73)/ctx.measureText(text).width,1);
  ctx.fillText(text,0,151);
  ctx.resetTransform();
  ctx.fillStyle = '#402d22';
  for (let i = 0; i < w*0.75; i++) {
    ctx.globalAlpha = rng()*0.55;
    const v = rng()**3 * 104;
    ctx.fillRect(w*rng(),i%2 ? v : h-v,2+12*rng(),1+5*rng());
  }
  ctx.globalAlpha = 1;
  for (const u of [22,w-22]) for (const v of [23,h-23]) {
    ctx.fillStyle = '#191c1b';
    ctx.fillRect(u-5,v-5,10,10);
    ctx.fillStyle = '#a9916e';
    ctx.fillRect(u-4,v-5,8,3);
  }
  const ink = createScrapMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.11 });
  ink.map = new T.CanvasTexture(board);
  ink.map.colorSpace = T.SRGBColorSpace;
  ink.map.anisotropy = 4;
  ink.emissiveMap = ink.map;
  ink.emissive.setScalar(0.42);
  const face = new T.Mesh(new T.PlaneGeometry(width,height), ink);
  face.name = 'stencil-' + text;
  face.layers.set(COLOR_ONLY);
  face.receiveShadow = true;
  face.position.set(x,y,z);
  face.rotation.y = yaw;
  parent.add(face);
}
