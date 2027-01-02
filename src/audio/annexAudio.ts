import type { CombatCue, Strike } from '../sim/enemies/types';
import type { Vec3 } from '../sim/types';
import type { AnnexSoundId, SpatialCue } from './rangeAudio';

const warning: Record<Strike,AnnexSoundId> = {
  hook:'pipeTell', bell:'bellTell', pole:'poleTell', barb:'barbTell',
  lance:'flameTell', fan:'fanTell', choke:'chokeTell',
  punch:'punchTell', survey:'surveyTell', hammer:'railTell',
};

export function annexSound(cue: CombatCue): AnnexSoundId | undefined {
  switch (cue.kind) {
    case 'telegraph': return cue.strike && warning[cue.strike];
    case 'attack': return cue.strike === 'lance' ? 'enemyFlare' : cue.strike === 'hook' ? 'enemyHook'
      : cue.strike === 'pole' || cue.strike === 'barb' ? 'enemyThrust' : 'enemyShot';
    case 'death': return 'collapse';
    case 'impact': return cue.zone === 'weak' ? 'critPing' : 'armorHit';
    case 'block': return 'guardBlock';
    case 'break': return 'guardBreak';
    case 'status': return cue.status === 'rust' ? 'rustTick' : cue.status === 'scorch' ? 'scorchTick' : 'shear';
    case 'hurt': return 'hurt';
    // These accompany a weapon launch, a contact, or an already voiced hit.
    case 'pull': case 'impale': case 'interrupt': return;
  }
}

export function balance(cue: CombatCue, listener: Vec3, yaw: number): SpatialCue {
  const alert = cue.kind === 'telegraph' || cue.kind === 'attack';
  const source = alert && cue.origin ? cue.origin : cue.point;
  const x = source.x-listener.x, z = source.z-listener.z, metres = Math.hypot(x,z);
  const direction = (x*Math.cos(yaw)-z*Math.sin(yaw))/Math.max(1,metres);
  const playerHit = cue.actor === 0 || cue.victim === 0;
  return {
    pan: Math.max(-0.89,Math.min(0.89,direction*0.89)),
    gain: (playerHit ? 1 : 0.58) / (1+Math.max(0,metres-3)*(alert ? 0.035 : 0.071)),
  };
}
