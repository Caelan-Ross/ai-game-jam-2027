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
  const latch = find('harpoon-latch');
  const action = kit.parts.get(1)?.root;
  const ram = action?.getObjectByName('cheek-piston');
  const gland = action?.getObjectByName('ram-gland'), heel = action?.getObjectByName('ram-heel');
  const wheel = action?.getObjectByName('ratchet-wheel');
  const pawl = action?.getObjectByName('ratchet-pawl');
  const tooth = pawl?.getObjectByName('brake-tooth');
  const ball = find('clamp-ball'), socket = find('clamp-socket'), bearing = find('jaw-bearing');
  const separation = (a: T.Object3D, b: T.Object3D) =>
    a.getWorldPosition(new T.Vector3()).distanceTo(b.getWorldPosition(new T.Vector3()));
  return {
    needle: needle?.userData.level as number | undefined, angle: needle?.rotation.z,
    latch: latch?.rotation.z, grip: projectile?.visible ? point(find('harpoon-grip')) : null,
    loaded: projectile?.visible && (!latch || !latch.rotation.z),
    progress: projectile && tip ? projectile.position.z-tip.position.z : null,
    tip: point(tip), gauge: point(needle), pilot: find('pilot-light')?.scale.y,
    column: find('fuel-column')?.scale.y, heat: find('nozzle-heat')?.userData.heat as number | undefined,
    reel: reel?.rotation.z, paidOut: reel?.userData.paidOut as number | undefined,
    joint: point(ball), jointRotation: ball?.quaternion.toArray(), socketPitch: socket?.rotation.x,
    bearing: point(bearing), seams: ball && socket && bearing ? [separation(ball,socket),
      separation(find('clamp-knuckle')!,find('clamp-link')!),separation(find('clamp-link-end')!,bearing)] : null,
    jaw: point(find('jaw-contact')), gap: find('moving-jaw')?.position.y,
    lever: find('clamp-lever')?.rotation.z, sparks: find('clamp-sparks')?.visible,
    engagement: gland && ram && heel ? gland.position.z - ram.position.z - heel.position.z : null,
    ram: ram?.position.z, wheel: wheel?.rotation.z, shudder: wheel?.rotation.y,
    pawl: pawl?.rotation.z, tooth: tooth && wheel ? wheel.worldToLocal(tooth.getWorldPosition(new T.Vector3())).toArray() : null,
  };
}
