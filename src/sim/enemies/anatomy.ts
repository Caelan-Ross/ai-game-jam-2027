import type { Rig, Role } from './types';

// The same hard points drive hit detection, pose rigging and the inspection camera.
// Faces +Z, weapon to the viewer's left. The knee hinge follows the lower leg.
const fasteners: Record<Role, [number, number, number]> = {
  reel_hand: [-0.36, 1.04, 0.43],
  bell_runner: [-0.32, 1.34, 0.5],
  pipe_captain: [-0.51, 1.7, 0.27],
  sweeper: [0.36, 0.99, 0.15],
  fan_gunner: [-0.34, 1.49, 0.54],
  flame_captain: [0.54, 1.77, 0.06],
  brakeman: [-0.21, 0.5, 0.21],
  surveyor: [-0.34, 1.3, 0.44],
  rail_captain: [0.32, 1.94, 0.25],
};

export function enemyAnatomy(role: Role) {
  const [x, y, z] = fasteners[role];
  const rig: Rig = role.endsWith('_captain') ? 'Heavy' : 'Light';
  const heavy = rig === 'Heavy';
  return {
    head: { x: 0, y: heavy ? 1.96 : 1.67, z: 0.04 },
    weak: { x, y, z }, weakRadius: heavy ? 0.135 : 0.115, rig,
  };
}
