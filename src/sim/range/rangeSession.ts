import { GameSim } from '../gameSim';
import type { SimInput } from '../types';
import { ANNEX_SPAWN } from './annexGeometry';
import { Airlock, inPassage } from './airlock';
import { CombatAnnex } from './combatAnnex';

/** Exactly one clock runs. A quick trip back to the range resumes the frozen
 * session, including the player's location and partially counted can timer. */
export class RangeSession {
  readonly airlock = new Airlock();
  readonly range: GameSim;
  private pit?: GameSim;
  current: GameSim;

  constructor(reducedShake = false) {
    this.range = this.current = new GameSim({ reducedShake, airlock: this.airlock });
  }

  get inAnnex() { return this.current === this.pit; }

  switchBay(walk = false) {
    const leaving = this.current;
    const entering = !this.inAnnex;
    if (entering) {
      this.pit ??= new GameSim({ airlock: this.airlock, annex: new CombatAnnex(), practiceKit: leaving.copyKit() });
    }
    this.current = entering ? this.pit! : this.range;
    this.current.reducedShake = leaving.reducedShake;
    this.current.setPaused(false);
    if (walk) {
      this.current.walkIn(leaving);
    } else {
      this.airlock.close();
      if (entering) this.current.moveTo(ANNEX_SPAWN, 0, -0.066);
      else if (inPassage(this.current.position) || this.current.position.x > 9.62) {
        this.current.moveTo({ x: 8.7, y: 0, z: 1 }, Math.PI/2);
      }
    }
    leaving.setPaused(true);
  }

  step(input: SimInput = {}) {
    const gateMoved = this.airlock.step(this.current.position);
    const result = this.current.step(input);
    const changed = this.airlock.crossed(this.current.position, this.inAnnex);
    if (changed) this.switchBay(true);
    return { ...result, gateMoved, changed };
  }
}
