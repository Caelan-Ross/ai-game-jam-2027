import { MathUtils, type Object3D } from 'three';
import type { SimSnapshot } from '../../sim';

const { damp, smoothstep } = MathUtils;

// A single distance clock drives foot contacts, the hips and the hands. The
// lateral weight crosses midway through a step, the low point lands on a boot.
export class WeaponStride {
  private weight = 0;
  private run = 0;
  private load = 0;
  private ready = 1;
  private lateral = 0;

  apply(root: Object3D, { player: p, weapon: w, reducedShake }: SimSnapshot, dt: number) {
    if (reducedShake) {
      this.weight = this.run = this.load = this.lateral = 0;
      this.ready = 1;
      return;
    }

    const speed = p.grounded ? Math.hypot(p.velocity.x, p.velocity.z) : 0;
    const moving = Math.min(1, speed / 4.1);
    const lateral = (p.velocity.x * Math.cos(p.yaw) - p.velocity.z * Math.sin(p.yaw)) / 6.1;
    const busy = w.reloadTicks || w.fit || w.thrust || w.guarding || w.charging || w.clamped;
    const raise = busy || (w.active === 'revolver' && w.cycleTicks) || w.ads;
    this.weight = damp(this.weight, moving, 15, dt);
    this.run = damp(this.run, Number(p.sprinting && p.grounded && !raise), raise ? 32 : 13, dt);
    this.ready = damp(this.ready, busy ? 0 : 1, 22, dt);
    this.lateral = damp(this.lateral, p.grounded ? lateral : 0, 11, dt);
    this.load = damp(this.load, moving, 6.5, dt);

    const step = Math.cos(2 * p.walkPhase);
    const pump = Math.sin(2 * p.walkPhase);
    const swing = Math.sin(p.walkPhase - 0.52);
    const roll = Math.sin(p.walkPhase + 0.19);
    const walk = this.weight * this.ready;
    const run = this.run * walk;
    const inertia = (this.load - this.weight) * this.ready;
    const { position, rotation } = root;
    position.x -= this.lateral * this.ready * 0.023;
    if (w.active === 'rifle') {
      // Shoulder stays behind the stock. At speed, fold the fore-end across
      // the chest, bringing the breech closer as it rises with the stride.
      position.x += 0.021*swing*walk + (0.04*swing - 0.071)*run;
      position.y += 0.015*step*walk + (0.03*step - 0.081)*run;
      position.z += (0.012*pump - 0.008)*walk + (0.05 + 0.037*pump)*run - 0.044*inertia;
      rotation.x += 0.011*pump*walk + (0.04*step - 0.058)*run;
      rotation.y += 0.012*swing*walk + (0.44 + 0.052*roll)*run;
      rotation.z += 0.024*roll*walk + (-0.406 + 0.052*swing)*run;
    } else if (w.active === 'revolver') {
      // The wrist leads the short barrel and draws in under the sternum.
      position.x += 0.03*swing*walk + (-0.071 + 0.072*roll)*run;
      position.y += 0.019*step*walk + (-0.118 + 0.039*pump)*run;
      position.z += 0.027*pump*walk + (0.11 - 0.061*step)*run;
      rotation.x += 0.026*pump*walk + (0.087 + 0.103*step)*run;
      rotation.y += 0.018*swing*walk + (0.29 + 0.113*swing)*run;
      rotation.z += 0.04*roll*walk + (-0.46 + 0.09*roll)*run;
    } else {
      // The lead hand guides the point downrange as the rear hand pumps.
      position.x += 0.02*swing*walk + (0.029*swing + 0.011)*run;
      position.y += 0.014*step*walk + (-0.06 + 0.026*step)*run;
      position.z += 0.025*pump*walk - (0.05 + 0.052*pump)*run;
      rotation.y += 0.019*roll*walk - (0.282 + 0.064*swing)*run;
      rotation.z -= 0.025*swing*walk + (0.16 + 0.049*roll)*run;
    }
  }

  snapshot() { return { walk: this.weight, sprint: this.run }; }
}

/** Reversible, finite travel so the sights and reticle finish together. */
export class SightBlend {
  private phase = 0;
  get value() { return smoothstep(this.phase, 0, 1); }

  update(aiming: boolean, dt: number) {
    this.phase = MathUtils.clamp(this.phase + (aiming ? dt : -dt) / 0.15, 0, 1);
    return this.value;
  }

  reset() { this.phase = 0; }
}
