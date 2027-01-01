import * as T from 'three';
import type { WeaponAssembly } from './registry';

/** Read actual animated nodes. Called only by the opt-in range inspector. */
export function instrumentSnapshot(kit: WeaponAssembly, camera: T.Camera) {
  if (kit.frame.weapon !== 'rifle') return null;
  const root = kit.parts.get(7)?.root;
  const find = (name: string) => root?.getObjectByName(name);
  const point = (node?: T.Object3D) => node?.getWorldPosition(new T.Vector3()).project(camera).toArray() ?? null;
  const needle = find('fuel-needle') ?? find('tension-needle') ?? find('jaw-tension');
  const projectile = find('loaded-projectile'), tip = find('launch-tip'), reel = find('cable-reel');
  const action = kit.parts.get(1)?.root;
  const ram = action?.getObjectByName('cheek-piston');
  const gland = action?.getObjectByName('ram-gland'), heel = action?.getObjectByName('ram-heel');
  const wheel = action?.getObjectByName('ratchet-wheel');
  return {
    needle: needle?.userData.level as number | undefined, angle: needle?.rotation.z,
    loaded: projectile?.visible, progress: projectile && tip ? projectile.position.z-tip.position.z : null,
    tip: point(tip), gauge: point(needle), pilot: find('pilot-light')?.scale.y,
    column: find('fuel-column')?.scale.y, heat: find('nozzle-heat')?.userData.heat as number | undefined,
    reel: reel?.rotation.z, paidOut: reel?.userData.paidOut as number | undefined,
    jaw: point(find('jaw-contact')), gap: find('moving-jaw')?.position.y,
    lever: find('clamp-lever')?.rotation.z, sparks: find('clamp-sparks')?.visible,
    engagement: gland && ram && heel ? gland.position.z - ram.position.z - heel.position.z : null,
    ram: ram?.position.z, wheel: wheel?.rotation.z, shudder: wheel?.rotation.y,
  };
}
