import type { Vec3 } from '../types';
import { Arsenal } from './attacks';
import { disengage, expire, spawnFighter, updateGuard, type Battle, type Fighter } from './combat';
import { fall } from './navigation';
import { PlayerCombat } from './playerCombat';
import { report, think } from './tactics';
import { poseColliders } from './targeting';
import type { CombatInput, EnemyFrame, Role } from './types';

export class EnemySim {
  private fighters: Fighter[] = [];
  private tick = 0;
  private mode?: CombatInput['mode'];
  private serial = 0;
  private weapons = new Arsenal();
  private player = new PlayerCombat();
  private cues: EnemyFrame['cues'] = [];
  private sight: Pick<EnemyFrame, 'mirror' | 'rearTarget' | 'guides'> = { mirror: null, guides: [] };

  canGuard(tick: number) { return this.weapons.canGuard(tick); }

  spawn(role: Role, position: Vec3, yaw = 0, squad?: number) {
    const id = ++this.serial;
    this.fighters.push(spawnFighter(id, role, position, yaw, squad ?? 0, this.tick));
    return id;
  }

  clear() {
    this.fighters.length = 0;
    this.tick = this.serial = 0;
    this.mode = undefined;
    this.weapons = new Arsenal();
    this.player = new PlayerCombat();
    this.cues = [];
    this.sight = { mirror: null, guides: [] };
  }

  getSnapshot(): EnemyFrame {
    return structuredClone({
      tick: this.tick, enemies: this.fighters.map(f => f.pose), projectiles: this.weapons.snapshot(),
      cues: this.cues, ...this.sight,
    });
  }

  step(input: CombatInput): EnemyFrame {
    this.tick = input.tick;
    this.cues = [];
    this.fighters = this.fighters.filter(f => f.pose.hp || input.tick < f.pose.stateUntil);
    if (input.mode !== this.mode) {
      this.mode = input.mode;
      this.weapons.clearRounds();
      for (const f of this.fighters) disengage(f, input.tick);
    }
    const poses = this.fighters.map(f => f.pose);
    const battle: Battle = { input, fighters: this.fighters, poses, cues: this.cues };
    for (const p of poses) {
      p.previousPosition = { ...p.position };
      expire(battle, p);
      updateGuard(p);
    }
    if (input.attack) {
      this.player.attack(battle, input.attack);
      if (input.attack.type === 'shot') report(battle, input.position, input.attack.alertRadius);
    }
    this.weapons.step(battle);
    for (const f of this.fighters) {
      think(battle, f, this.weapons);
      f.fallSpeed = fall(f.pose.position, f.fallSpeed);
      poseColliders(f.pose, input.tick);
      updateGuard(f.pose);
    }
    for (const cue of this.cues) {
      if (cue.kind === 'attack' && cue.origin && cue.strike !== 'lance' && cue.strike !== 'pole' && cue.strike !== 'barb') {
        report(battle, cue.origin, 12, cue.actor);
      }
    }
    this.sight = this.player.sight(battle);
    return this.getSnapshot();
  }
}
