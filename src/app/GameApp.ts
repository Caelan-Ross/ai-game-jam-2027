import * as T from 'three';
import { FixedTimestepLoop } from '@toolkit/loop/FixedTimestepLoop';
import { InputManager } from '@toolkit/input/InputManager';
import { FirstPersonCamera3D } from '@toolkit/camera/FirstPersonCamera3D';
import { CameraShake } from '@toolkit/camera/CameraShake';
import { spearGripSnapshot } from '../render/weapons/hands';
import { instrumentSnapshot } from '../render/weapons/instrumentSnapshot';
import { firingTrauma } from '../render/weapons/recoil';
import { PerfOverlay } from '@toolkit/debug/PerfOverlay';
import { RangeAudio, type RangeSoundId, type AnnexSoundId } from '../audio/rangeAudio';
import { annexSound, balance } from '../audio/annexAudio';
import { RangeScene } from '../render/rangeScene';
import { PlayerBody } from '../render/playerBody';
import { RearMirror } from '../render/rearMirror';
import { ViewmodelRenderer } from '../render/viewmodelRenderer';
import { FxRenderer } from '../render/fxRenderer';
import type { DetailTier } from '../render/weapons';
import { initialDetail, isDetailTier } from '../render/detailTier';
import { isSoftwareWebGL, RangeComposer } from '../render/post/rangeComposer';
import { bakeSky } from '../render/post/environment';
import { RenderMetrics } from '../render/renderMetrics';
import { CAN_HEIGHT, EYE_HEIGHT, FIXED_HZ, PARTS, PRESETS, TABLE,
  type Preset, type SimEvent, type SimInput, type Vec3 } from '../sim';
import { RangeSession } from '../sim/range/rangeSession';
import { ANNEX_SPAWN, PIT } from '../sim/range/annexGeometry';
import { inPassage } from '../sim/range/airlock';
import type { Encounter, Settings } from '../sim/range/combatAnnex';
import type { Role, Hostility } from '../sim/enemies/types';
import { RangeHud, choices, slots, type Overlay } from '../ui/hud';
import type { AdminTool } from '../ui/adminMenu';
import type { SpaceId } from '../config/devFlags';

type Bay = Exclude<SpaceId, 'demo'>;
const jumps = [
  ['firing-line','Firing Line'], ['at-bite-rail','Bite Rail'], ['at-vise','Vise Bench'],
  ['spear-line','Spear Line'], ['at-ramp','Walk Ramp'],
] as const;
const BASE_FOV = 82;
const SPRINT_FOV_BONUS = 4;
const heldActions = ['sprint', 'aim', 'KeyW', 'KeyA', 'KeyS', 'KeyD'];

const sounds: Partial<Record<SimEvent['type'], RangeSoundId | AnnexSoundId>> = {
  playerJump: 'jump', playerLand: 'land', reloadStart: 'reloadStart',
  dryClick: 'dryClick', weaponSwitch: 'weaponSwitch', ammoPickup: 'ammoPickup', cansReset: 'cansReset',
  ratchetJam: 'ratchetJam', ratchetVent: 'ratchetVent', spearSwing: 'spearSwing', spearGuard: 'spearGuard',
  guardHit: 'spearGuard', pistolPickup: 'pistolPickup',
  lootClatter: 'salvageClatter', salvage: 'salvageTake', pitReset: 'benchClamp', respawn: 'uiDetent',
};

function sound(e: SimEvent) {
  switch (e.type) {
    case 'playerStep': return e.sprinting ? 'sprintStep' : 'footstep';
    case 'shot': return e.audioCue ?? (e.weapon === 'revolver' ? 'gate_six' : 'boltShot');
    case 'anchorChange': return e.state === 'miss' ? 'dryClick' : e.state === 'ripping' ? 'clampStrain' : 'benchClamp';
    case 'reloadSeat': return e.final ? 'reloadSeat' : 'roundSeat';
    case 'altFire': return e.action === 'flameCone' ? 'flamePulse' : e.action === 'pull' ? 'altTowHook' : e.action === 'impale' ? 'altHarpoon' : 'spearSwing';
    case 'partSwapped': return PARTS[e.partId].mode === 'bench' ? 'benchClamp' : 'fieldFit';
    case 'canHit': return e.weapon === 'spear' ? 'spearHit' : 'canHit';
    default: return sounds[e.type];
  }
}

function bind(canvas: HTMLCanvasElement) {
  const input = new InputManager(canvas);
  for (const key of ['KeyW','KeyA','KeyS','KeyD','KeyF','KeyR','KeyT','Space','Digit1','Digit2','Digit3',
    'ArrowUp','ArrowDown','ArrowLeft','ArrowRight']) input.bindAction(key, { keys: [key] });
  input.bindAction('sprint', { keys: ['ShiftLeft', 'ShiftRight'] });
  input.bindAction('fire', { keys: ['Enter'], mouseButtons: [0] });
  input.bindAction('aim', { mouseButtons: [2] });
  return input;
}

function createWebGLRenderer(canvas: HTMLCanvasElement): T.WebGLRenderer {
  const attempts: T.WebGLRendererParameters[] = [
    { canvas, antialias: false, powerPreference: 'high-performance' },
    { canvas, antialias: false },
    { canvas, antialias: false, failIfMajorPerformanceCaveat: false },
  ];
  let lastError: unknown;
  for (const params of attempts) {
    try {
      return new T.WebGLRenderer(params);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Failed to initialize WebGL context.');
}

export class GameApp {
  private tier = initialDetail(location.search);
  private rangeTier = this.tier;
  private readonly bays = new RangeSession(matchMedia('(prefers-reduced-motion: reduce)').matches);
  private get sim() { return this.bays.current; }
  private readonly world = new RangeScene(this.tier);
  private readonly body = new PlayerBody();
  private mirror?: RearMirror;
  private readonly weapon = new ViewmodelRenderer(this.tier);
  private readonly metrics = new RenderMetrics();
  private readonly composer: RangeComposer;
  private readonly sky: T.WebGLRenderTarget;
  private readonly audio = new RangeAudio();
  private readonly camera = new T.PerspectiveCamera(BASE_FOV, 1, 0.025, 80);
  private readonly fx = new FxRenderer(this.world,this.weapon,this.camera,id => this.audio.play(id));
  private readonly fps = new FirstPersonCamera3D(this.camera, { shake: new CameraShake({
    seed: 'hydraulic-press', frequency: 28, decayRate: 4.3,
    maxOffset: { x: 0.052, y: 0.067, z: 0.058 },
    maxRotation: { pitch: 0.044, yaw: 0.017, roll: 0.032 },
  }) });
  private readonly perf = new PerfOverlay();
  private readonly eye = new T.Vector3();
  private readonly renderer: T.WebGLRenderer;
  private readonly loop: FixedTimestepLoop;
  private readonly hud: RangeHud;
  private readonly listeners = new AbortController();
  private prepareId = 0;
  private input: InputManager;
  private overlay: Overlay = null;
  private engaged = false;
  private redrawUntil = 0;
  private interruptIdle = false;
  private lastZoom = 1;
  private resizePending = false;
  private lastGuard = false;
  private lastAds = false;
  private locked = false;
  private look?: { yaw: number; pitch: number };
  private effects: { events: SimEvent[]; eye: T.Vector3 }[] = [];

  get id(): Bay { return this.bays.inAnnex ? 'annex' : 'range'; }

  constructor(private readonly canvas: HTMLCanvasElement, environment: T.DataTexture,
    initial: Bay, private readonly markSpace: (id: Bay) => void) {
    this.weapon.onHarpoonSeat = () => this.audio.play('harpoonSeat');
    this.weapon.onBrassClink = count => this.audio.play(count > 1 ? 'brassSpill' : 'brassClink');
    this.world.scene.add(this.body.rig.root);
    this.renderer = createWebGLRenderer(canvas);
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    const native = new URLSearchParams(location.search).get('resolution') === 'native';
    this.renderer.shadowMap.enabled = native || !isSoftwareWebGL(this.renderer);
    // Three r188 folds the former PCFSoftShadowMap into filtered PCF.
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.NoToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.sky = bakeSky(this.renderer, environment);
    this.world.scene.environment = this.weapon.scene.environment = this.sky.texture;
    this.composer = new RangeComposer(this.renderer, this.world.scene, this.camera, this.weapon.scene, this.weapon.camera);
    this.hud = new RangeHud(canvas.parentElement!, this.action);
    this.input = bind(canvas);
    this.loop = new FixedTimestepLoop({ fixedHz: FIXED_HZ, onFixedUpdate: this.tick, onRender: this.render });
    const options = { signal: this.listeners.signal };
    window.addEventListener('resize', this.resize, options);
    window.addEventListener('keydown', this.key, options);
    window.addEventListener('blur', this.pause, options);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); }, options);
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === canvas;
      this.input.clearDeltas();
      if (this.locked && this.overlay) this.releasePointer();
      else if (wasLocked && !this.locked && !this.overlay) this.pause();
    }, options);
    canvas.addEventListener('contextmenu', e => e.preventDefault(), options);
    canvas.addEventListener('pointerdown', e => {
      this.count();
      if (this.overlay || this.locked) return;
      // Engagement enables keyboard controls even if the host denies lock. Every
      // unlocked click retries. Suppress compatibility mousedown for the trigger,
      // but keep right-drag look available in a sandbox without pointer lock.
      if (e.button !== 2) e.preventDefault();
      this.engage();
    }, options);
    this.resize();
    if (initial === 'annex') this.switchBay();
    else this.jump('firing-line');
    this.tick();
    this.render(1, 0);
    this.loop.start();
  }

  readonly debug = {
    getSnapshot: () => ({ ...this.sim.getSnapshot(), engaged: this.engaged, locked: this.locked,
      detailTier: this.tier, idle: this.weapon.getIdleSnapshot(),
      adsBlend: this.weapon.adsBlend, pose: this.weapon.getPose(),
      spearGrip: spearGripSnapshot(this.weapon.assembly.frame),
      instruments: instrumentSnapshot(this.weapon.assembly,this.weapon.camera),
      reload: this.weapon.getReloadSnapshot(),
      body: this.body.snapshot(),
      mirror: this.mirror?.snapshot() ?? null,
      camera: { position: this.camera.position.toArray(), orientation: this.camera.quaternion.toArray() },
      lastSound: this.audio.lastPlayed, lastShot: this.audio.lastShot,
      flameActive: this.audio.flameActive, soundsPlayed: this.audio.totalPlayed,
      fx: this.fx.snapshot(), flameParticles: this.fx.flameParticles,
      overlay: this.overlay, muted: this.audio.isMuted, fov: this.camera.fov }),
    jumpToState: (preset: Preset) => this.jump(preset),
    jumpToGate: () => {
      if (this.bays.inAnnex) this.switchBay();
      this.sim.moveTo({ x: 7, y: 0, z: 1 }, -Math.PI/2, 0);
      this.look = undefined;
      this.resizePending = true;
    },
    getAnnex: () => this.sim.annex?.getSnapshot(this.sim.position) ?? null,
    configureAnnex: (settings: Partial<Settings>) => this.sim.annex?.configure(settings),
    deploy: (preset: Encounter, role: Role = 'reel_hand') => {
      if (!this.sim.annex) return;
      this.sim.annex.deploy(preset,role,this.sim.position);
      this.clearSceneEffects();
    },
    spawnEnemy: (role: Role, position: Vec3, yaw = 0, squad?: number) =>
      this.sim.annex?.spawn(role,position,yaw,squad) ?? null,
    clearPit: () => {
      if (!this.sim.annex) return;
      this.sim.resetRange();
      this.clearSceneEffects();
    },
    setAnnexPose: (position: Vec3, yaw = 0, pitch = 0) => {
      if (!this.sim.annex || ![position.x,position.y,position.z,yaw,pitch].every(Number.isFinite) ||
        position.x < PIT.left || position.x > PIT.right || position.z < PIT.front || position.z > PIT.back) return false;
      this.sim.moveTo(position,yaw,pitch);
      this.look = undefined;
      this.resizePending = true;
      return true;
    },
    triggerIdleFlourish: () => {
      if (!this.overlay && !this.sim.reducedShake) this.weapon.triggerIdleFlourish();
    },
    setDetailTier: (tier: DetailTier) => {
      if (!isDetailTier(tier)) throw new RangeError('Unknown detail tier');
      if (this.bays.inAnnex || tier === this.tier) return;
      this.rangeTier = tier;
      this.applyTier(tier);
      this.render(1, 0);
    },
    setInspection: (amount: boolean | number) => {
      if (!Number.isFinite(+amount)) throw new RangeError('Invalid inspection pose');
      this.weapon.inspect = T.MathUtils.clamp(+amount, 0, 1);
      this.hud.setInspecting(this.weapon.inspect > 0);
      this.resizePending = true;
    },
    setDualWield: (enabled: boolean) => {
      this.weapon.setDualWield(enabled);
      this.resizePending = true;
    },
    getBodyProjection: () => this.body.projection(this.camera),
    getRenderMetrics: () => ({
      ...this.metrics.snapshot(this.tier, this.renderer, this.world.scene, this.weapon.scene),
      ...this.composer.renderSize,
    }),
    // Project the actual simulated targets through the world lens. Use the
    // same screen coordinates for the second, independently projected rig.
    getSightClearance: () => {
      const ray = new T.Raycaster();
      return this.sim.getSnapshot().range.cans.map(({ id, position }) => {
        const point = new T.Vector3(position.x, position.y + CAN_HEIGHT * 0.5, position.z).project(this.camera);
        ray.setFromCamera(new T.Vector2(point.x, point.y), this.weapon.camera);
        const intersections: T.Intersection[] = [];
        this.weapon.assembly.frame.root.traverseVisible(node => {
          if (node instanceof T.Mesh) ray.intersectObject(node, false, intersections);
        });
        return { id, x: point.x, y: point.y, clear: !intersections.length };
      });
    },
    setLook: (yaw: number, pitch: number) => { this.look = { yaw, pitch }; },
    setAutoReset: (enabled: boolean) => this.sim.setAutoReset(enabled),
    setEngaged: (engaged: boolean) => {
      this.engaged = engaged;
      if (!engaged) this.releasePointer();
      this.clearControls();
    },
    getCanvasMetrics: () => ({
      width: this.canvas.width, height: this.canvas.height, cssWidth: this.canvas.clientWidth,
      cssHeight: this.canvas.clientHeight, dpr: this.renderer.getPixelRatio(), aspect: this.camera.aspect,
    }),
  };

  private count() {
    this.canvas.dataset.inputCount = String(Number(this.canvas.dataset.inputCount) + 1);
  }

  private applyTier(tier: DetailTier) {
    if (this.tier === tier) return;
    this.weapon.setDetailTier(tier);
    this.world.setDetailTier(tier);
    this.tier = tier;
    this.metrics.reset();
    this.composer.setSize();
    this.resizePending = true;
  }

  private clearSceneEffects() {
    this.mirror?.dispose();
    this.mirror = undefined;
    this.fx.reset();
    this.fps.shake.reset();
    this.hud.clearFeedback();
    this.metrics.reset();
    this.effects.length = 0;
    this.audio.silence();
    this.resizePending = this.interruptIdle = true;
    this.redrawUntil = this.sim.ticks + 30;
  }

  private onCrossing() {
    this.markSpace(this.id);
    this.look = undefined;
    this.applyTier(this.bays.inAnnex ? '10x' : this.rangeTier);
    this.clearSceneEffects();
    this.audio.play('benchClamp');
  }

  private switchBay() {
    this.bays.switchBay();
    this.clearControls();
    this.onCrossing();
  }

  private jump(preset: Preset) {
    if (this.bays.inAnnex) this.switchBay();
    this.bays.airlock.close();
    this.sim.jumpToState(preset);
    this.redrawUntil = this.sim.ticks + 2;
    if (this.overlay !== 'pause') this.overlay = null;
    this.clearControls();
    const targetZ = (TABLE.min.z + TABLE.max.z) / 2;
    const pitch = Math.atan2(TABLE.max.y + CAN_HEIGHT / 2 - EYE_HEIGHT, PRESETS[preset].z - targetZ);
    const yaw = Math.atan2(PRESETS[preset].x, PRESETS[preset].z - targetZ);
    this.look = preset === 'at-bite-rail' ? { yaw, pitch: Math.atan(Math.tan(pitch) * Math.cos(yaw)) }
      : { yaw: 0, pitch: preset === 'at-ramp' || preset === 'at-vise' ? 0 : pitch };
  }

  private resize = () => {
    this.resizePending = true;
    const w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    this.hud.resize(w, h);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(w, h, false);
    this.composer.setSize();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private clearControls() {
    this.audio.stopFlame();
    // Rebind at modal boundaries to discard even press/release edges queued between ticks.
    this.interruptIdle = true;
    this.redrawUntil = this.sim.ticks + 30;
    this.input.dispose();
    this.input = bind(this.canvas);
  }

  private engage() {
    this.engaged = true;
    this.canvas.focus({ preventScroll: true });
    void this.audio.unlock();
    this.input.clearDeltas();
    // Opaque sandbox frames can log a policy error before the promise even rejects.
    const frame = window.frameElement;
    if (document.pointerLockElement || window.origin === 'null' ||
      (frame instanceof HTMLIFrameElement && frame.hasAttribute('sandbox') && !frame.sandbox.contains('allow-pointer-lock'))) return;
    try {
      void Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {});
    } catch { /* Arrow keys remain available under restrictive browser policies. */ }
  }

  private releasePointer() {
    this.locked = false;
    this.input.exitPointerLock();
  }

  private pause = () => {
    if (this.overlay === 'pause' || this.overlay === 'admin') return;
    if (this.overlay === 'vise') this.sim.undockVise();
    this.sim.onBlur();
    this.overlay = 'pause';
    this.loop.setPaused(true);
    this.releasePointer();
    this.clearControls();
    this.refreshHud();
  };

  openAdmin() {
    if (this.overlay === 'vise') this.sim.undockVise();
    this.overlay = 'admin';
    this.sim.setPaused(true);
    this.loop.setPaused(true);
    this.releasePointer();
    this.clearControls();
    this.refreshHud();
  }

  closeAdmin() {
    this.overlay = null;
    this.sim.setPaused(false);
    this.loop.setPaused(false);
    this.clearControls();
    this.refreshHud();
    if (this.engaged) this.engage();
    else this.canvas.focus({ preventScroll: true });
  }

  teleport(id: Bay) {
    if (id === 'range') this.jump('firing-line');
    else if (!this.bays.inAnnex) this.switchBay();
    else {
      this.bays.airlock.close();
      this.sim.moveTo(ANNEX_SPAWN, 0, -0.066);
      this.look = undefined;
      this.clearSceneEffects();
    }
    this.closeAdmin();
  }

  adminTools(): AdminTool[] {
    const annex = this.sim.annex;
    if (annex) {
      const { mode, liveDamage, guaranteed } = annex.settings;
      return [
        { id: 'ai', label: 'Enemy AI', shortcut: 'I', enabled: mode !== 'passive', run: () => this.toggleAi() },
        { id: 'console', label: 'Open Pit Console', shortcut: 'N', run: () => this.openConsole() },
        { id: 'invulnerable', label: 'Invulnerable', enabled: !liveDamage,
          run: () => annex.configure({ liveDamage: !liveDamage }) },
        { id: 'drops', label: 'Guaranteed Drops', enabled: guaranteed,
          run: () => annex.configure({ guaranteed: !guaranteed }) },
        { id: 'clear', label: 'Clear Pit', run: () => { this.debug.clearPit(); this.closeAdmin(); } },
      ];
    }
    const auto = this.sim.getSnapshot().range.autoResetEnabled;
    return [
      ...jumps.map(([id,label]) => ({ id, label, run: () => { this.jump(id); this.closeAdmin(); } })),
      { id: 'reset', label: 'Reset Cans', run: () => { this.sim.resetRange(); this.closeAdmin(); } },
      { id: 'auto-reset', label: 'Auto-Reset', enabled: auto, run: () => this.sim.setAutoReset(!auto) },
    ];
  }

  private refreshHud() {
    this.hud.update(this.sim.getSnapshot(), this.overlay, this.locked, this.audio.isMuted);
  }

  private toggleAi() {
    this.sim.annex?.toggleAi();
    this.audio.play('uiDetent');
    this.redrawUntil = this.sim.ticks + 30;
    this.refreshHud();
  }

  private openConsole() {
    this.sim.setPaused(true);
    this.sim.setPaused(false);
    if (this.overlay === 'admin') this.loop.setPaused(false);
    this.overlay = 'console';
    if (window.requestIdleCallback && !this.prepareId) this.prepareId = window.requestIdleCallback(this.prepareEnemy);
    this.audio.play('uiDetent');
    this.releasePointer();
    this.clearControls();
    this.refreshHud();
  }

  private prepareEnemy = () => {
    this.prepareId = 0;
    if (this.overlay === 'console' && this.world.prepareEnemy()) {
      this.prepareId = window.requestIdleCallback(this.prepareEnemy);
    }
  };

  private close() {
    if (this.overlay === 'pause') {
      this.sim.setPaused(false);
      this.loop.setPaused(false);
    } else if (this.overlay === 'vise') this.sim.undockVise();
    this.overlay = null;
    this.clearControls();
    this.engage();
  }

  private action = (id: string) => {
    if (id === 'help') return this.pause();
    if (id === 'shake' || id.startsWith('kit:')) this.audio.play('uiDetent');
    if (id === 'close' || id === 'resume') this.close();
    else if (id.startsWith('annex:') && this.overlay === 'console' && this.sim.annex) {
      const [,key,value] = id.split(':');
      const annex = this.sim.annex;
      switch (key) {
        case 'preset': annex.selectPreset(value as Encounter); break;
        case 'role': annex.selectRole(value as Role); break;
        case 'mode': annex.configure({ mode: value as Hostility }); break;
        case 'damage': annex.configure({ liveDamage: !annex.settings.liveDamage }); break;
        case 'drops': annex.configure({ guaranteed: !annex.settings.guaranteed }); break;
        case 'clear': this.debug.clearPit(); break;
        case 'deploy':
          this.clearSceneEffects();
          annex.deploySelected(this.sim.position);
          this.close();
          break;
      }
      this.audio.play(key === 'deploy' ? 'benchClamp' : 'uiDetent');
    } else if (id === 'reset') this.sim.resetRange();
    else if (id === 'mute') {
      if (!this.audio.toggleMute()) this.audio.play('uiDetent');
    }
    else if (id === 'shake') this.sim.reducedShake = !this.sim.reducedShake;
    else if (id.startsWith('kit:')) {
      const selected = slots.find(w => w === id.slice(4));
      if (selected) this.hud.selected = selected;
    } else if (id.startsWith('fit:')) {
      id = id.slice(4);
      const part = PARTS[id];
      if (!part) return;
      if (part.mode === 'bench') this.sim.equipBenchPart(part.weapon, part.socket, id);
      else {
        // Keep the bench menu open through the field fit, then dock again on seating.
        if (this.overlay === 'vise') this.sim.undockVise();
        this.sim.equipFieldPart(part.weapon, part.socket, id);
      }
    }
    this.refreshHud();
  };

  private key = (event: KeyboardEvent) => {
    if (this.overlay === 'admin') return;
    const code = event.code;
    if (!this.overlay && (code === 'Space' || code.startsWith('Arrow'))) event.preventDefault();
    if (event.repeat) return;
    this.count();
    if (code === 'KeyM') return this.action('mute');
    if (code === 'KeyP' || code === 'Escape' || code === 'KeyH' && (!this.overlay || this.overlay === 'pause')) {
      if (this.overlay) this.close();
      else this.pause();
      return;
    }
    if (this.overlay === 'pause') return;
    if (this.overlay === 'console') {
      if (code === 'KeyN' || code === 'KeyE') return this.close();
      if (code === 'KeyI' && this.sim.annex) return this.toggleAi();
      if (code === 'Enter') {
        event.preventDefault();
        this.action('annex:deploy');
      }
      return;
    }
    if (this.overlay) {
      if (code === (this.overlay === 'vise' ? 'KeyE' : 'KeyQ')) return this.close();
      if (this.sim.annex && this.overlay === 'vise') return;
      if (!code.startsWith('Digit')) return;
      const s = this.sim.getSnapshot();
      const socket = Number(code.slice(5));
      const ids = choices(this.hud.selected, socket);
      const current = s.weapon.plans[this.hud.selected].partIds[socket - 1];
      const id = ids[(ids.indexOf(current) + 1) % ids.length];
      if (id && !s.weapon.fit && (this.overlay === 'vise' || PARTS[id].mode === 'field')) this.action('fit:' + id);
      return;
    }
    if (code === 'KeyG') return this.switchBay();
    const { position, annex } = this.sim;
    if (code === 'KeyE' && this.bays.airlock.toggle(position)) {
      this.audio.play('shutter');
      return;
    }
    if (inPassage(position)) return;
    if (code === 'KeyI' && annex) return this.toggleAi();
    if (code === 'KeyE' && annex && this.sim.takeLoot()) return;
    if (annex && (code === 'KeyN' || code === 'KeyE' && annex.nearConsole(position))) return this.openConsole();
    if (code === 'KeyQ' || code === 'KeyE') {
      const { weapon } = this.sim.getSnapshot();
      if (weapon.clamped) return;
      this.hud.selected = weapon.active;
      if (code === 'KeyE' && !this.sim.dockVise()) return;
      if (code === 'KeyQ') {
        // Clear held sim actions without advancing the world or cancelling a reload.
        this.sim.setPaused(true);
        this.sim.setPaused(false);
      }
      this.overlay = code === 'KeyE' ? 'vise' : 'field';
      this.resizePending = true; // Stow a hand-carried spare before the annex freezes.
      this.audio.play(this.overlay === 'vise' ? 'benchClamp' : 'uiDetent');
      this.releasePointer();
      this.clearControls();
    }
  };

  private controls(): SimInput {
    const i = this.input;
    const p = i.getPointerState();
    const wheel = Math.sign(p.wheelDeltaY);
    const switchTo = wheel ? slots[(slots.indexOf(this.sim.activeWeapon) + wheel + slots.length) % slots.length]
      : slots.find((_, n) => i.wasActionPressed('Digit' + (n + 1)));
    // A right-button drag also works when a host has disabled pointer lock.
    const mouse = this.engaged && (p.isLocked || i.isActionDown('aim')) ? this.fps.sensitivity : 0;
    return {
      moveX: i.getDigitalAxis('KeyA', 'KeyD'), moveZ: i.getDigitalAxis('KeyS', 'KeyW'),
      lookYaw: (i.getDigitalAxis('ArrowRight', 'ArrowLeft') * 0.024 - p.deltaX * mouse) / this.sim.zoom,
      lookPitch: (i.getDigitalAxis('ArrowDown', 'ArrowUp') * 0.018 - p.deltaY * mouse) / this.sim.zoom,
      sprint: i.isActionDown('sprint'), ads: i.isActionDown('aim'),
      jumpPressed: i.wasActionPressed('Space'), jumpReleased: i.wasActionReleased('Space'), jumpHeld: i.isActionDown('Space'),
      primaryPressed: this.engaged && i.wasActionPressed('fire'), primaryHeld: this.engaged && i.isActionDown('fire'),
      primaryReleased: i.wasActionReleased('fire'), altPressed: i.wasActionPressed('KeyF'), altHeld: i.isActionDown('KeyF'),
      reloadPressed: i.wasActionPressed('KeyR'), resetRange: i.wasActionPressed('KeyT'), switchTo,
    };
  }

  private tick = () => {
    if (this.overlay === 'console' || this.sim.annex && this.overlay === 'vise') return;
    this.input.poll();
    const input: SimInput = this.overlay ? {} : this.controls();
    // Preserve a press across multiple fixed steps in one rendered frame,
    // even when the action is rejected (e.g. reload with a full magazine).
    this.interruptIdle ||= Object.values(input).some(Boolean) ||
      heldActions.some(action => this.input.wasActionPressed(action));
    this.input.clearDeltas();
    if (this.look) {
      const { yaw, pitch } = this.sim.getSnapshot().player;
      input.lookYaw = this.look.yaw - yaw;
      input.lookPitch = this.look.pitch - pitch;
      this.look = undefined;
    }
    const { events, changed, gateMoved } = this.bays.step(input);
    if (changed) return this.onCrossing();
    if (gateMoved) {
      this.redrawUntil = this.sim.ticks + 30;
      this.world.sun.shadow.needsUpdate = true;
    }
    // Only accepted fuel pulses start the loop. Release, an interrupted
    // action or an empty tank can shut the valve on an otherwise quiet tick.
    if (this.audio.flameActive && (!input.altHeld || !this.sim.flamePulseActive)) this.audio.stopFlame();
    const remaining = this.sim.ripTicks;
    if (remaining === 96 || remaining === 54 || remaining === 9) this.audio.play('clampStrain');
    if (this.overlay === 'vise') {
      const s = this.sim.getSnapshot();
      if (!s.docked && !s.weapon.fit && !this.sim.dockVise()) this.overlay = null;
    }
    if (input.lookYaw || input.lookPitch || events.length) this.redrawUntil = this.sim.ticks + 30;
    if (!events.length) return;
    for (const e of events) {
      if (e.type === 'combat') {
        const cue = annexSound(e.cue);
        if (cue) this.audio.play(cue,balance(e.cue,this.sim.position,this.sim.yaw));
        continue;
      }
      if (e.type === 'shot') {
        const trauma = firingTrauma(e, this.sim.reducedShake, this.sim.clamped);
        if (trauma) this.fps.addTrauma(trauma);
      }
      // Delayed contacts play alongside the physical impact.
      if (e.type === 'canHit' && (e.contactTick ?? e.tick) > e.tick) continue;
      const id = sound(e);
      if (id) this.audio.play(id);
    }
    this.hud.notify(events);
    if (events.some(e => e.type === 'shot' || e.type === 'altFire' || e.type === 'canHit' || e.type === 'ammoPickup'
      || e.type === 'guardHit' || e.type === 'ratchetJam' || e.type === 'cansReset' || e.type === 'combat'
      || e.type === 'pitReset')) {
      const { player } = this.sim.getSnapshot();
      this.effects.push({ events, eye: new T.Vector3().copy(player.eye) });
    }
  };

  private render = (alpha: number, dt: number) => {
    this.perf.begin();
    if (this.renderer.getPixelRatio() !== window.devicePixelRatio) this.resize();
    const s = this.sim.getSnapshot();
    const { player: p, weapon: w } = s;
    this.hud.update(s, this.overlay, this.locked, this.audio.isMuted);
    // Pause the GPU with the game. Reduced motion also freezes ambient dust
    // and lets the compositor retain the frame once all actions have settled.
    if (this.lastZoom !== w.zoom || this.lastGuard !== w.guarding || this.lastAds !== w.ads ||
      Math.abs(this.camera.fov - BASE_FOV/w.zoom) > 0.02 || w.charging || w.lockTicks ||
      w.active === 'rifle' && (w.toolCooldowns[w.plan.partIds[6]] ||
        w.plans.rifle.alt.action === 'flameCone' && w.fuel < w.plans.rifle.alt.maxFuel) ||
      w.ripTicks || w.fit || w.drawTicks || w.reloadTicks || w.cycleTicks || w.jamTicks || w.heat ||
      s.annex && (s.annex.enemies.length || s.annex.loot.drops.length || s.annex.tick-s.annex.hitAt < 60) ||
      p.velocity.x || p.velocity.z || !p.grounded || s.range.cans.some(c => !c.standing && !c.settled || c.markedUntil >= s.tick || c.scorchUntil >= s.tick || c.rustUntil >= s.tick)) {
      this.redrawUntil = s.tick + 30;
    }
    this.lastZoom = w.zoom;
    this.lastGuard = w.guarding;
    if (this.lastAds !== w.ads && this.engaged && !this.overlay && !w.drawTicks && !w.fit && w.active !== 'spear') {
      this.audio.play(w.ads ? 'adsIn' : 'adsOut');
    }
    this.lastAds = w.ads;
    const stationary = !this.resizePending && s.tick > this.redrawUntil && !this.effects.length && !this.fx.active;
    const suspended = s.paused || this.overlay === 'console' || s.annex && this.overlay === 'vise';
    if ((!this.resizePending && suspended) || (s.reducedShake && stationary && !this.composer.needsRefinement)) {
      this.metrics.pause();
      this.perf.end();
      return;
    }
    this.resizePending = false;
    this.eye.copy(p.previousPosition).lerp(p.position, alpha);
    this.eye.y += p.eye.y - p.position.y;
    const press = !s.reducedShake && w.active === 'rifle' && w.plan.partIds[0] === 'pile_driver';
    if (!press) this.fps.shake.reset();
    this.fps.yaw = p.yaw;
    this.fps.pitch = p.pitch + (press ? w.recoil.pitch : 0);
    this.fps.update(dt, this.eye);
    const widen = p.sprinting && !s.reducedShake && !w.ads ? SPRINT_FOV_BONUS : 0;
    this.camera.fov = T.MathUtils.damp(this.camera.fov, (BASE_FOV + widen) / w.zoom, 16, dt);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    this.world.updateBay(s,alpha,this.camera);
    this.hud.drawCombat(s,this.camera);
    if (this.body.update(s, alpha, dt)) this.world.sun.shadow.needsUpdate = true;
    this.weapon.lightFrom(this.camera);
    this.weapon.update(s, this.camera.aspect, dt, this.interruptIdle || !!this.overlay,
      this.overlay === 'field' || this.overlay === 'vise');
    this.hud.setSightBlend(this.weapon.adsBlend, w.active === 'rifle' && w.plan.partIds[4] === 'tube_sight');
    this.interruptIdle = false;
    this.fx.update(dt,s.tick,s.reducedShake,this.effects);
    this.effects.length = 0;
    this.renderer.info.reset();
    const mirror = this.weapon.assembly.sight?.rearMirror;
    if (mirror !== this.mirror?.mount) {
      this.mirror?.dispose();
      this.mirror = mirror && new RearMirror(mirror,this.world.scene,this.weapon.scene);
    }
    this.mirror?.render(this.renderer,this.world.scene,this.camera,this.weapon.camera,dt,
      s.annex?.enemies.find(e => e.id === s.annex?.rearTarget)?.head);
    const animateHands = !s.reducedShake && !w.ads && !this.overlay && this.weapon.inspect < 1;
    this.composer.render(dt, stationary, s.reducedShake, animateHands);
    if (dt > 0) this.metrics.record(Number(document.timeline.currentTime ?? performance.now()));
    this.perf.end();
  };

  dispose() {
    this.loop.stop();
    if (this.prepareId) window.cancelIdleCallback(this.prepareId);
    this.listeners.abort();
    this.releasePointer();
    this.input.dispose();
    this.hud.dispose();
    this.composer.dispose();
    this.sky.dispose();
    this.world.dispose();
    this.mirror?.dispose();
    this.weapon.dispose();
    this.renderer.resetState();
    this.renderer.dispose();
    this.audio.dispose();
    this.perf.dispose();
  }
}
