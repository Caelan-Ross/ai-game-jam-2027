import * as T from 'three';
import { ROLES, type EnemyFrame, type Role, type Zone } from '../../sim/enemies/types';
import { disposeSurface, weatheredMaterial } from '../lowPolyFactory';
import { COLOR_ONLY } from '../post/rangeComposer';
import { buildEnemy } from './body';
import { EnemyEffects } from './effects';
import { joints } from './forge';
import { Motion } from './motion';

// Keep the yard's shared base, normal and packed ORM atlas. The two luminous
// surfaces are rigid joints, so no mask texture or extra draw is needed.
function enamel(hit: boolean) {
  const mat = weatheredMaterial(), atlas = mat.onBeforeCompile;
  mat.name = hit ? 'enemy-hit' : 'enemy-enamel';
  if (hit) mat.emissive.setRGB(0.235,0.052,0.012);
  mat.onBeforeCompile = function(shader,renderer) {
    atlas.call(this,shader,renderer);
    shader.vertexShader = 'varying vec3 lamp;\n'+shader.vertexShader.replace('#include <skinbase_vertex>',`
      #include <skinbase_vertex>
      lamp = skinIndex.x == ${joints.indexOf('pin')}.0 ? vec3(2.0,0.83,0.07)
           : skinIndex.x == ${joints.indexOf('glass')}.0 ? color.rgb * 1.5 : vec3(0.0);
    `);
    shader.fragmentShader = 'varying vec3 lamp;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += lamp;');
  };
  return mat;
}

// Hatched cyan on the actual skinned silhouette. Fixed screen-space spacing
// keeps the face and fastener visible between wires even when fully exposed.
function wire() {
  const mat = new T.MeshBasicMaterial({color:0x78ffff,depthTest:false,depthWrite:false,fog:false});
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>',`
      if (mod(gl_FragCoord.x+gl_FragCoord.y,7.0) >= 2.0) discard;
      #include <opaque_fragment>
    `);
  };
  return mat;
}

function skin(m: Motion, geometry: T.BufferGeometry, material: T.Material) {
  const mesh = new T.SkinnedMesh(geometry,material);
  mesh.bind(m.skeleton,new T.Matrix4());
  // Includes a fully extended captain thrust, without re-skinning the entire
  // geometry on the CPU to recompute animated bounds every frame.
  mesh.boundingSphere = new T.Sphere(new T.Vector3(0,1,0),m.role === 'pipe_captain' ? 4.6 : 2.55);
  m.root.add(mesh);
  return mesh;
}

type Actor = {
  motion: Motion;
  body: T.SkinnedMesh;
  mark: T.SkinnedMesh;
  near: boolean;
  distance: number;
  seen: number;
};

export class EnemyRenderer {
  private readonly actors = new Map<number,Actor>();
  private readonly patterns = new Map<Role,{near: T.BufferGeometry; far: T.BufferGeometry}>();
  private readonly ordered: Actor[] = [];
  private readonly offset = new T.Vector3();
  private readonly look = new T.Vector3();
  private readonly paint = enamel(false);
  private readonly flash = enamel(true);
  private readonly cage = wire();
  private readonly effects: EnemyEffects;
  private revision = 0;

  constructor(private readonly parent: T.Object3D) {
    this.effects = new EnemyEffects(parent);
  }

  anchor(id: number): T.Object3D | undefined {
    return this.actors.get(id)?.motion.root;
  }

  attachment(id: number, zone: Zone) {
    const bones = this.actors.get(id)?.motion.bones;
    return bones?.[zone === 'body' ? 'chest' : zone];
  }

  private remove(id: number, actor: Actor) {
    actor.motion.root.removeFromParent();
    actor.motion.skeleton.dispose();
    this.actors.delete(id);
  }

  private pattern(role: Role) {
    let kit = this.patterns.get(role);
    if (!kit) {
      kit = { near: buildEnemy(role,true), far: buildEnemy(role,false) };
      this.patterns.set(role,kit);
    }
    return kit;
  }

  // Build one stencil per idle deadline while the operator uses the console.
  // Actual deployment can synchronously fill in any missing role.
  prepareOne() {
    const next = ROLES.find(role => !this.patterns.has(role));
    if (next) this.pattern(next);
    return this.patterns.size < ROLES.length;
  }

  reset() {
    for (const [id,actor] of this.actors) this.remove(id,actor);
    this.ordered.length = 0;
    this.effects.reset();
  }

  update(frame: EnemyFrame, alpha: number, camera: T.Camera) {
    this.revision++;
    this.ordered.length = 0;
    this.look.set(0,0,-1).applyQuaternion(camera.quaternion);
    const zoom = Math.max(1,camera.projectionMatrix.elements[5]/1.15);
    for (const e of frame.enemies) {
      let actor = this.actors.get(e.id);
      if (actor && actor.motion.role !== e.role) {
        this.remove(e.id,actor);
        actor = undefined;
      }
      const kit = this.pattern(e.role);
      if (!actor) {
        const motion = new Motion(e.role);
        const body = skin(motion,kit.near,this.paint), mark = skin(motion,kit.far,this.cage);
        body.name = 'armour';
        body.receiveShadow = true;
        mark.name = 'wire-cage';
        mark.layers.set(COLOR_ONLY);
        mark.renderOrder = 10;
        motion.root.name = e.role;
        this.parent.add(motion.root);
        actor = { motion, body, mark, near: false, distance: 0, seen: this.revision };
        this.actors.set(e.id,actor);
      }
      actor.seen = this.revision;
      const {motion,body,mark} = actor;
      this.offset.subVectors(e.position,camera.position);
      actor.distance = this.offset.length()/zoom - (actor.near ? 2 : 0);
      if (this.offset.dot(this.look) < -1) actor.distance += 20;
      this.ordered.push(actor);
      body.material = e.flashUntil > frame.tick ? this.flash : this.paint;
      mark.visible = e.markedUntil > frame.tick && e.state !== 'dead';
      motion.update(e,frame.tick,alpha);
    }
    // Keep sub-centimetre rivets and welds on the three nearest bodies.
    // Both distances retain the same 10× weapon assemblies and helmet profile.
    this.ordered.sort((a,b) => a.distance-b.distance);
    for (let i = 0; i < this.ordered.length; i++) {
      const actor = this.ordered[i];
      const kit = this.patterns.get(actor.motion.role)!;
      actor.near = i < 3 && actor.distance < 13;
      actor.body.geometry = actor.near ? kit.near : kit.far;
    }
    for (const [id,actor] of this.actors) {
      if (actor.seen !== this.revision) this.remove(id,actor);
    }
    this.effects.begin(frame,alpha,id => this.actors.get(id)?.motion);
    for (const e of frame.enemies) this.effects.actor(e,this.actors.get(e.id)!.motion,frame.tick+alpha);
    this.effects.submit();
  }

  dispose() {
    this.reset();
    for (const kit of this.patterns.values()) {
      kit.near.dispose();
      kit.far.dispose();
    }
    this.patterns.clear();
    this.ordered.length = 0;
    for (const mat of [this.paint,this.flash,this.cage]) disposeSurface(mat);
    this.effects.dispose();
  }
}
