import * as T from 'three';
import type { Role } from '../../sim/enemies/types';
import { PALETTE as P } from '../lowPolyFactory';
import { ScrapKit, disposeHardware } from '../weapons/frames';
import { BarrierClamp } from '../weapons/parts/barrierClamp';
import { buildPartModel } from '../weapons/registry';
import type { Point } from '../yard/steelwork';
import { Pattern, type Joint } from './forge';

// Weapon pivot to the axle of the component that owns the weak collider.
// Rotating the rifle about this point keeps the pin seated even during a reload.
export const axle: Partial<Record<Role,Point>> = {
  reel_hand: [-0.224,-0.178,0.119], bell_runner: [-0.125,0.016,0.084],
  fan_gunner: [-0.12,0.148,0.152], surveyor: [-0.105,0.052,0.095],
};
export const heel: Point = [0,-0.033,-0.385];
export const sight: Point = [-0.01,0.132,0.14];
export const punch: Point = [0.031,0.121,0.35];
export const clamp: Point = [-0.135,0.026,0.24];
export const bore: Record<Role,Point> = {
  reel_hand: [-0.137,-0.069,0.289], bell_runner: [0,0.059,0.38],
  pipe_captain: [0,-0.11,1.478], sweeper: [-0.065,-0.049,0.632],
  fan_gunner: [0,0,0.602], flame_captain: [0,0,0.767],
  brakeman: [0,0.059,0.45], surveyor: [0,0,0.88], rail_captain: [0,0,0.72],
};

function captainClamp() {
  const kit = new ScrapKit('10x');
  new BarrierClamp(kit,true);
  const root = kit.finish();
  return { root, dispose: () => disposeHardware(root) };
}

// The first-person registry faces -Z. Bake just the authored equipment and
// its named moving subassemblies. No first-person hands, cameras or update hooks.
function mount(m: Pattern, id: string, at: Point, joint: Joint = 'weapon', scale = 0.76) {
  const part = id === 'barrier_clamp' ? captainClamp() : buildPartModel(id,'10x');
  const flip = new T.Matrix4().makeScale(-scale,scale,-scale).setPosition(...at);
  part.root.updateMatrixWorld(true);
  part.root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    const g: T.BufferGeometry = node.geometry;
    g.applyMatrix4(node.matrixWorld).applyMatrix4(flip);
    switch (node.parent!.name) {
      case 'telescoping-section': case 'cheek-piston':
        m.attach('action',g);
        break;
      case 'hinged-spade':
        m.attach('spade',g.translate(-heel[0],-heel[1],-heel[2]));
        break;
      case 'loaded-projectile':
        m.attach('barb',g);
        break;
      case 'clamp-lever':
        m.attach('lever',g.translate(-clamp[0],-clamp[1],-clamp[2]));
        break;
      default:
        m.attach(joint,g);
    }
  });
  // The new batch owns the CPU arrays until merge. Nothing from the original
  // assembly is ever uploaded or retained by the scene.
  part.dispose();
}

export function hardware(m: Pattern, role: Role, paint: number) {
  const gun = m.on('weapon');
  if (role === 'pipe_captain') {
    mount(m,'slide_pole',[0,0,0],'weapon',1);
    mount(m,'crook_barb',[0,0,1.05],'action',1);
    // Extra concentric section bridges the captain's longer stroke.
    m.on('barb').rod([0,0,0],[0,0,1000],31,P.nickel);
    m.on('barb').disc(P.pipe,0,0,970,47,55);
    gun.disc(P.oil,0,0,-18,99,53);
    gun.disc(P.pipe,0,0,21,79,27);
    gun.rod([-48,36,-37],[-48,164,96],21,P.steel);
    return;
  }

  if (role === 'bell_runner' || role === 'brakeman') {
    const bell = role === 'bell_runner';
    mount(m,bell ? 'fan_wheel' : 'slag_three',[0,0,0],'action');
    mount(m,bell ? 'scrap_bell' : 'ticket_punch',[0,0.059,0.122]);
    gun.box(0,-129,-75,94,218,99,P.wood,-0.29);
    gun.box(0,-103,4,132,38,259,P.steel);
    gun.box(0,115,-5,132,27,242,P.darkSteel);
    gun.box(0,0,-119,119,245,36,P.oil);
    if (bell) {
      gun.rod([-122,22,73],[-54,41,3],39,P.pipe);
      const wheel = m.on('lever');
      for (let i = 0; i < 3; i++) wheel.box(0,0,0,29,291,38,P.pipe,0,0,i*Math.PI/3);
    } else {
      const tab = m.on('lever');
      tab.box(0,67,0,35,146,42,P.rail);
      tab.box(0,142,0,61,41,74,P.wornEdge);
    }
    // Three end-caps emerge as the batch swings out.
    const batch = m.on('feed');
    for (let i = -1; i <= 1; i++) batch.disc(P.brass,i*59,0,0,26,126,8);
    return;
  }

  const hammer = role === 'rail_captain', flame = role === 'flame_captain';
  gun.shell(P.darkSteel,[[-81,145,297],[74,171,396],[104,121,317]],0.13);
  gun.box(0,-130,-96,88,172,92,P.wood,-0.24);
  gun.box(0,-73,208,131,68,271,P.wood);
  gun.box(0,12,-21,162,101,279,paint);
  gun.box(0,4,-135,187,138,69,P.steel);
  gun.box(0,49,153,143,91,63,P.gunmetal);
  gun.box(0,-68,282,153,94,34,P.oldOxide);
  m.on('feed').box(0,-153,63,101,171,104,P.steel,0.16);
  if (m.near) for (const side of [-1,1]) {
    gun.box(side*87,32,0,18,21,173,P.wornEdge);
    gun.box(side*90,-14,5,16,9,121,P.oil);
  }
  switch (role) {
    case 'reel_hand':
      gun.disc(P.steel,0,0,320,68,302);
      gun.disc(P.pipe,0,0,467,81,57);
      gun.disc(P.oil,0,0,494,47,18);
      // The outboard winch now sits 308 mm off the first-person rail.
      // Align its guide to the original bore and bridge back to the stock.
      gun.box(-169,-122,105,380,99,99,P.steel);
      mount(m,'tow_hook',[-0.371,-0.162,0.069]);
      m.on('action').box(0,0,0,208,29,38,P.pipe);
      break;

    case 'sweeper': case 'flame_captain':
      if (flame) {
        mount(m,'split_chute',[0,0,0.176]);
        mount(m,'choke_cone',[0,0,0.602]);
      } else {
        gun.disc(P.copper,0,0,241,61,147);
        gun.disc(P.darkSteel,0,0,304,64,57);
      }
      // Mount the pilot outboard of the choke. The raised bell is the
      // captain's second barrel, distinct from the low-pressure lance.
      mount(m,'flame_lance',[flame ? -0.29 : -0.16,-0.128,0.136]);
      gun.box(-97,-71,202,202,102,99,P.flame);
      break;

    case 'fan_gunner':
      mount(m,'split_chute',[0,0,0.176]);
      mount(m,'sawblade_sight',[0,0,0],'lever',0.93);
      gun.box(-53,108,139,176,64,55,P.copper);
      break;

    case 'rail_captain': case 'surveyor':
      mount(m,'spade_stock',[0,-0.009,-0.146]);
      if (hammer) {
        mount(m,'pile_driver',[0,0.069,0]);
        gun.disc(P.steel,0,0,417,82,519);
        gun.disc(P.rail,0,0,615,97,96);
        gun.disc(P.oil,0,0,692,88,61);
        mount(m,'barrier_clamp',[-0.232,-0.063,0.184]);
        gun.box(-117,-41,192,268,92,86,P.steel);
        const wrench = m.on('lever');
        wrench.box(-26,116,0,76,276,71,P.rail,0,0,0.18);
        wrench.box(-49,259,0,99,76,91,P.darkSteel,0,0,0.18);
        wrench.bolt(-29,105,39,16);
      } else {
        mount(m,'survey_barrel',[0,0,0.18]);
        gun.box(-56,51,83,171,86,66,P.rail);
        for (let i = 0; i < 4; i++) gun.box(-86,79+i*25,69,69,12,23,P.rail);
        gun.box(-113,114,69,17,131,28,P.rail);
      }
      break;
  }
}
