import { describe, expect, it } from 'vitest';
import { GameSim, PARTS, PLAYER_RADIUS, type SimInput, type Vec3 } from '../../src/sim';
import { RangeSession } from '../../src/sim/range/rangeSession';
import { ANNEX_SPAWN, CATWALK, PIT, annexVisible } from '../../src/sim/range/annexGeometry';
import { ROLES } from '../../src/sim/enemies';
import { strikes } from '../../src/sim/enemies/registry';
import { annexSound, balance } from '../../src/audio/annexAudio';

function run(s: RangeSession, ticks: number, input: SimInput = {}) {
  for (let i = 0; i < ticks; i++) s.step(input);
}

function look(s: RangeSession, target: Vec3) {
  const { eye, yaw, pitch } = s.current.getSnapshot().player;
  const x = target.x - eye.x, z = target.z - eye.z;
  return { lookYaw: Math.atan2(-x, -z) - yaw, lookPitch: Math.atan2(target.y-eye.y, Math.hypot(x,z)) - pitch };
}

function start() {
  const s = new RangeSession();
  s.switchBay();
  const sim = s.current, annex = sim.annex!;
  const pit = () => sim.getSnapshot().annex!;
  return { s, sim, annex, pit };
}

describe('two isolated practice bays', () => {
  it('keeps the original spawn, five cans, fixtures, shots and first-person controls at rest', () => {
    const s = new RangeSession(), original = new GameSim();
    const inputs = [
      { lookPitch: -0.073, primaryPressed: true }, {}, { moveX: 1 }, { moveZ: 1 }, { switchTo: 'revolver' },
      ...Array.from({ length: 50 }, () => ({})), { primaryPressed: true }, { resetRange: true },
    ] satisfies SimInput[];
    for (const input of inputs) {
      s.step(input);
      original.step(input);
    }
    const { gate, ...actual } = s.current.getSnapshot();
    expect(gate).toMatchObject({ near: null, outer: 0, inner: 0 });
    expect(actual).toEqual(original.getSnapshot());
    expect(actual.annex).toBeUndefined();
    expect(actual.range.cans).toHaveLength(5);
  });

  it('keeps the pistol tins and their refill clock on the firing line', () => {
    const s = new RangeSession();
    s.step({ switchTo: 'revolver' });
    run(s, 9);
    s.step({ primaryPressed: true });
    s.step({ reloadPressed: true });
    run(s, 24);
    run(s, 18, { moveZ: 1 });
    const boxes = s.range.getSnapshot().range.pistolBoxes;
    expect(boxes[0].respawnTicks).toBeGreaterThan(0);
    s.switchBay();
    expect(s.current.getSnapshot().range.pistolBoxes).toEqual([]);
    run(s, boxes[0].respawnTicks);
    s.switchBay();
    expect(s.current.getSnapshot().range.pistolBoxes).toEqual(boxes);
    run(s, boxes[0].respawnTicks - 1);
    expect(s.step().events).toContainEqual(expect.objectContaining({ type: 'pistolRestock', box: 0 }));
  });

  it('keeps both shutters solid, interlocks them and protects the threshold from a closing shutter', () => {
    const s = new RangeSession();
    const walk = { moveX: 1 };
    expect(s.airlock.toggle(s.current.position)).toBe(false);
    s.current.moveTo({ x: 8.3, y: 0, z: 1 });
    run(s, 45, walk);
    expect(s.current.position.x).toBeCloseTo(10-PLAYER_RADIUS);
    const open = () => expect(s.airlock.toggle(s.current.position)).toBe(true);
    const gate = () => s.airlock.snapshot(s.current.position);
    open();
    run(s, 31, walk);
    expect(s.current.position.x).toBeCloseTo(10-PLAYER_RADIUS);
    run(s, 8, walk);
    expect(s.current.position.x).toBeGreaterThan(10);
    open();
    expect(s.step({ primaryPressed: true, altPressed: true }).events).toEqual([]);
    expect(gate().outer).toBe(1);
    run(s, 80, walk);
    expect(s.current.position.x).toBeCloseTo(15-PLAYER_RADIUS);
    expect(s.inAnnex).toBe(true);
    expect(gate().outer).toBe(0);
    run(s, 47, { moveZ: -1 });
    expect(s.current.position.z).toBeGreaterThan(3.5);
    run(s, 50, walk);
    expect(s.current.position.x).toBeCloseTo(17.7-PLAYER_RADIUS);
    open();
    run(s, 80, walk);
    expect(s.current.position.x).toBeGreaterThan(PIT.left);
    expect(s.current.getSnapshot().range.cans).toEqual([]);
    expect(s.range.getSnapshot().range.cans.every(c => c.standing)).toBe(true);
    expect(annexVisible(s.current.position,{ x: 14, y: 1, z: 4 })).toBe(false);
    run(s, 70, { moveX: -1 });
    expect(s.current.position.x).toBeCloseTo(18+PLAYER_RADIUS);
    open();
    run(s, 120, { moveX: -1 });
    expect(s.inAnnex).toBe(false);
    run(s, 56, { moveZ: 1 });
    run(s, 44, { moveX: -1 });
    expect(gate().near).toBe('outer');
    open();
    run(s, 65, { moveX: -1 });
    expect(s.current.position.x).toBeLessThan(10);
    expect(s.current.annex).toBeUndefined();
  });

  it.each([false, true])('seals the view behind a sprint without losing velocity (from pit %s)', fromPit => {
    const s = new RangeSession();
    if (fromPit) s.switchBay();
    const sign = fromPit ? -1 : 1;
    s.current.moveTo({ x: fromPit ? 18.5 : 9.5, y: 0, z: fromPit ? 4.3 : 1 }, -sign*Math.PI/2);
    expect(s.airlock.toggle(s.current.position)).toBe(true);
    run(s,32);
    const before = s.current;
    for (let i = 0; i < 75 && s.current === before; ++i) {
      s.step({ moveZ: 1, sprint: true });
    }
    expect(s.inAnnex).toBe(!fromPit);
    const { gate, player } = s.current.getSnapshot();
    expect(gate).toMatchObject({ outer: 0, inner: 0, passage: true });
    expect(player.velocity.x * sign).toBeCloseTo(6.1);
    expect(player.sprinting).toBe(true);
    expect(player.walkPhase).toBe(before.getSnapshot().player.walkPhase);
    s.step({ moveZ: 1, sprint: true });
    expect((s.current.position.x - before.position.x) * sign).toBeCloseTo(6.1/60);
  });

  it('keeps a visible skirmish moving while weapons, loot and enemies cannot enter the airlock', () => {
    const { s, sim, annex, pit } = start();
    sim.moveTo({ x: 16.7, y: 0, z: 4.3 }, -Math.PI/2);
    expect(s.airlock.toggle(sim.position)).toBe(true);
    annex.configure({ mode: 'skirmish', liveDamage: true });
    annex.deploy('mixed','reel_hand',sim.position);
    annex.loot.drop({ x: 18.4, y: 0, z: 4.3 }, ['split_chute'], true, []);
    run(s,180,{ primaryPressed: true, altPressed: true });
    expect(sim.getSnapshot().gate).toMatchObject({ passage: true, inner: 1, outer: 0 });
    const a = pit();
    expect(a).toMatchObject({ tick: 180, hp: 100, shots: 0, loot: { focus: null } });
    expect(a.recent.some(c => c.kind === 'attack' && c.victim > 0)).toBe(true);
    expect(a.enemies.every(e => e.position.x > PIT.left && e.targetId !== 0)).toBe(true);
    expect(a.loot.drops.some(d => d.settled)).toBe(true);
    expect(a.loot.drops.every(d => d.position.x > PIT.left)).toBe(true);
    expect(a.projectiles.every(d => d.position.x >= PIT.left)).toBe(true);
    expect(s.range.ticks).toBe(0);
  });

  it('freezes the unvisited bay including can timers, fitted parts, ammo, HP, enemies and pending loot', () => {
    const s = new RangeSession();
    s.range.jumpToState('at-vise');
    expect(s.range.dockVise()).toBe(true);
    expect(s.range.equipBenchPart('rifle',1,'pile_driver').ok).toBe(true);
    s.range.undockVise();
    s.range.jumpToState('firing-line');
    s.step({ lookPitch: -0.073, primaryPressed: true });
    const saved = s.range.getSnapshot();
    expect(saved.range.knockedCount).toBe(1);
    s.switchBay();
    const pit = s.current.annex!;
    expect(s.current.position).toEqual(ANNEX_SPAWN);
    expect(s.current.getSnapshot().weapon.plans.rifle.partIds[0]).toBe('pile_driver');
    expect(s.current.equipFieldPart('rifle',7,'tow_hook').ok).toBe(true);
    run(s, 19);
    pit.configure({ liveDamage: true });
    pit.deploy('rail','surveyor',s.current.position);
    run(s, 222);
    const frozen = s.current.getSnapshot();
    expect(frozen.annex!.hp).toBeLessThan(100);
    s.switchBay();
    expect(s.current.ticks).toBe(saved.tick);
    expect(s.current.getSnapshot().range).toEqual(saved.range);
    expect(s.current.getSnapshot().weapon).toEqual(saved.weapon);
    expect(s.current.position).toEqual(saved.player.position);
    run(s, 52);
    s.switchBay();
    expect(s.current.getSnapshot().annex).toEqual(frozen.annex);
    expect(s.current.getSnapshot().weapon.plan.partIds[6]).toBe('tow_hook');
  });

  it('allows a walk up and back down the elevated Surveyor perch without walking through the wall', () => {
    const { sim,s } = start();
    sim.moveTo({ x: 43.8, y: 0, z: -7.9 });
    run(s, 114, { moveZ: 1 });
    expect(sim.position.y).toBeCloseTo(CATWALK.max.y);
    expect(sim.getSnapshot().player.grounded).toBe(true);
    run(s, 134, { moveZ: -1 });
    expect(sim.position.y).toBeCloseTo(0);
    expect(sim.position.z).toBeGreaterThan(-8.5);
    run(s, 76, { moveX: 1 });
    expect(sim.position.x).toBeCloseTo(PIT.right-PLAYER_RADIUS);
  });
});

describe('encounter controls, player damage and salvage', () => {
  it('delivers every preset, caps free placement and refuses non-annex coordinates', () => {
    const { s,annex,sim,pit } = start();
    expect(annex.spawn('surveyor',{ x: 0, y: 0, z: -5 })).toBeNull();
    expect(annex.spawn('brakeman',{ x: 39, y: NaN, z: -5 })).toBeNull();
    for (const role of ROLES) {
      annex.selectRole(role);
      annex.deploySelected(sim.position);
      const e = pit().enemies;
      expect(e).toHaveLength(1);
      expect(e[0].role).toBe(role);
      annex.selectPreset('captain');
      annex.deploySelected(sim.position);
      expect(pit().enemies[0]).toMatchObject({ rig: 'Heavy', faction: e[0].faction });
    }
    for (const preset of ['pipe','flame','rail'] as const) {
      annex.selectPreset(preset);
      annex.deploySelected(sim.position);
      expect(pit().enemies.map(p => p.rig)).toEqual(['Light','Light','Heavy']);
      expect(pit().enemies.every(p => p.faction.toLowerCase() === preset)).toBe(true);
    }
    annex.selectPreset('mixed');
    annex.deploySelected(sim.position);
    expect(pit().settings.mode).toBe('skirmish');
    run(s, 255);
    expect(pit().recent.some(c => c.kind === 'impact' && c.faction === 'Pipe' && c.victim > 0)).toBe(true);
    expect(pit().recent.some(c => c.victim === 0)).toBe(false);
    for (let i=0; i<10; i++) annex.spawn('reel_hand',{ x: 21+i, y: 0, z: 1 });
    expect(pit().enemies).toHaveLength(9);
    s.step({ resetRange: true });
    expect(pit()).toMatchObject({ enemies: [], recent: [], projectiles: [], loot: { drops: [], kills: 0, pity: 0 } });
  });

  it.each([false,true])('pairs two real Bolt presses and measures the settled finisher independently of barrel range (ADS %s)', ads => {
    const { s,sim,annex,pit } = start();
    annex.configure({ mode:'passive' });
    annex.deploy('single','rail_captain',sim.position);
    const target = pit().enemies[0].weak;
    s.step({ ...look(s,target), ads });
    run(s,24,{ ads });
    s.step({ ads,primaryPressed:true });
    run(s,53,{ ads });
    s.step({ ads,primaryPressed:true });
    const captain = pit().enemies[0];
    expect(captain.hp).toBe(captain.maxHp-108);
    expect(captain.guard).toBe(false);
    const duration = ads ? 96 : 60;
    expect(captain.statuses.shear?.until).toBe(sim.ticks+duration);
    run(s,duration);
    expect(pit().enemies[0].guard).toBe(true);
  });

  it('lowers the player spear on a frontal deflection and restores guard exactly 48 ticks later', () => {
    const { s,sim,annex,pit } = start();
    s.step({ switchTo:'spear' });
    run(s,26,{ ads:true });
    expect(sim.getSnapshot().weapon.guarding).toBe(true);
    annex.spawn('pipe_captain',{ x:32,y:0,z:0.7 });
    for (let i=0;i<100 && !pit().cues.some(c=>c.kind==='block');i++) s.step({ ads:true });
    expect(pit().cues).toContainEqual(expect.objectContaining({ kind:'block',victim:0 }));
    expect(sim.getSnapshot().weapon.guarding).toBe(false);
    run(s,47,{ ads:true });
    expect(sim.getSnapshot().weapon.guarding).toBe(false);
    s.step({ ads:true });
    expect(sim.getSnapshot().weapon.guarding).toBe(true);
  });

  it('plays an entire live encounter, supports invulnerability and respawns in this bay after defeat', () => {
    const { s,sim,annex,pit } = start();
    annex.deploy('rail','surveyor',sim.position);
    run(s, 290);
    expect(pit().recent.some(c => c.kind === 'hurt')).toBe(true);
    expect(pit().hp).toBe(100);
    annex.configure({ liveDamage: true });
    let damaged = false, deaths = 0;
    for (let i=0; i<1800 && !deaths; i++) {
      const result = s.step();
      damaged ||= result.events.some(e => e.type === 'combat' && e.cue.kind === 'hurt') && pit().hp < 100;
      deaths += result.events.filter(e => e.type === 'respawn').length;
    }
    expect(damaged).toBe(true);
    expect(deaths).toBe(1);
    expect(sim.position).toEqual(ANNEX_SPAWN);
    expect(pit()).toMatchObject({ deaths: 1, hp: 100, safeUntil: sim.ticks+120 });
    run(s,119);
    expect(pit().hp).toBe(100);
    s.switchBay();
    expect(s.current.ticks).toBe(0);
    expect(s.current.getSnapshot().range.cans).toHaveLength(5);
  });

  it('takes one weak-point kill through a real Fit, a Carry transaction and a reversible vise exchange', () => {
    const { s,sim,annex,pit } = start();
    annex.configure({ mode: 'passive', guaranteed: true });
    annex.deploy('single','fan_gunner',sim.position);
    const shot = s.step({ ...look(s,pit().enemies[0].weak), primaryPressed: true });
    expect(shot.events).toContainEqual(expect.objectContaining({ type: 'shot', traces: [expect.objectContaining({ wall: false })] }));
    expect(pit().cues).toContainEqual(expect.objectContaining({ kind: 'impact', zone: 'weak', amount: 54, critMultiplier: 1.5 }));
    for (const hp of [66,12]) {
      expect(pit().enemies[0].hp).toBe(hp);
      expect(pit().loot.kills).toBe(0);
      run(s,53);
      s.step({ primaryPressed: true });
    }
    expect(pit().enemies[0].state).toBe('dead');
    expect(pit().loot).toMatchObject({ kills: 1, partsDropped: 2 });
    expect(pit().loot.drops.every(d => !d.settled && d.velocity.y > 0)).toBe(true);
    run(s, 110);
    expect(pit().enemies).toHaveLength(0);
    expect(pit().loot.kills).toBe(1);
    expect(pit().loot.drops.every(d => d.settled && d.bounces > 0)).toBe(true);
    for (const partId of ['sawblade_sight','split_chute']) {
      const drop = pit().loot.drops.find(d => d.kind === 'part' && d.partId === partId)!;
      const { x,z } = drop.position;
      sim.moveTo({ x, y: 0, z: z+1.35 });
      s.step(look(s,drop.position));
      expect(pit().loot.focus?.partId).toBe(partId);
      expect(sim.takeLoot()).toBe(true);
      expect(sim.takeLoot()).toBe(false);
      run(s, 19);
    }
    expect(pit().loot.roll).toContain('sawblade_sight');
    expect(sim.getSnapshot().weapon.plan.partIds[4]).toBe('sawblade_sight');
    expect(pit().loot.satchel).toEqual(['split_chute']);
    expect(sim.equipBenchPart('rifle',2,'split_chute')).toEqual({ ok: false, error: 'out-of-range' });
    const previous = sim.getSnapshot().weapon.plan.partIds[1];
    sim.moveTo({ x:28.7, y:0, z:2.8 });
    expect(sim.dockVise()).toBe(true);
    expect(sim.equipBenchPart('rifle',1,'split_chute')).toEqual({ ok: false, error: 'wrong-socket' });
    expect(sim.equipBenchPart('rifle',1,'pile_driver')).toEqual({ ok: false, error: 'unknown-part' });
    expect(sim.equipBenchPart('rifle',2,'split_chute').ok).toBe(true);
    expect(sim.getSnapshot().weapon.plan.partIds[1]).toBe('split_chute');
    expect(pit().loot.satchel).toEqual([previous]);
    expect(sim.equipBenchPart('rifle',PARTS[previous].socket,previous).ok).toBe(true);
    expect(pit().loot.satchel).toEqual(['split_chute']);
    sim.undockVise();
    s.step({ resetRange: true });
    expect(pit().loot.satchel).toEqual(['split_chute']);
    expect(pit().loot.roll).toContain('sawblade_sight');
    expect(pit().loot.drops).toEqual([]);
  });

  it('keeps a clear warning channel and spatializes by relative bearing in either direction', () => {
    const { annex,sim,s,pit } = start();
    annex.deploy('single','rail_captain',sim.position);
    run(s, 18);
    const warning = pit().recent.find(c => c.kind === 'telegraph')!;
    expect(annexSound(warning)).toBe('railTell');
    const tells = (Object.keys(strikes) as (keyof typeof strikes)[]).map(strike => annexSound({ ...warning,strike }));
    expect(new Set(tells).size).toBe(tells.length);
    expect(tells.every(id=>id?.endsWith('Tell'))).toBe(true);
    const listener = { x: 25, y:0, z: -3.4 };
    expect(balance(warning,listener,0).pan).toBeGreaterThan(0.75);
    expect(balance(warning,listener,Math.PI).pan).toBeLessThan(-0.75);
  });

  it('toggles enemy AI off into passive inspection mode and restores the prior active mode', () => {
    const { annex, sim, s, pit } = start();
    annex.deploy('single', 'pipe_captain', sim.position);
    expect(annex.settings.mode).toBe('hostile');
    expect(annex.toggleAi()).toBe(false);
    expect(annex.settings.mode).toBe('passive');
    const before = structuredClone(pit().enemies[0].position);
    run(s, 30);
    expect(pit().enemies[0].position).toEqual(before);
    expect(pit().enemies[0].state).toBe('idle');
    expect(annex.toggleAi()).toBe(true);
    expect(annex.settings.mode).toBe('hostile');
    annex.configure({ mode: 'skirmish' });
    expect(annex.toggleAi()).toBe(false);
    expect(annex.settings.mode).toBe('passive');
    expect(annex.toggleAi()).toBe(true);
    expect(annex.settings.mode).toBe('skirmish');
  });
});
