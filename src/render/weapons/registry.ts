import * as T from 'three';
import { registerPart, type PartDefinition, type WeaponId } from '../../sim';
import { ScrapKit, disposeHardware } from './frames';
import { registerRifleParts } from './parts/rifleParts';
import { registerRevolverParts } from './parts/revolverParts';
import { registerSpearParts, SPEAR_CROSS_SECTION } from './parts/spearParts';
import type { BuiltPartModel, DetailTier, PartModelFactory, PartRegistrar, RegisterPartModel, WeaponFrame } from './types';

const factories = new Map<string, PartModelFactory>();

export const registerPartModel: RegisterPartModel = (id, factory) => {
  if (factories.has(id)) throw new Error('Duplicate part model: ' + id);
  factories.set(id, factory);
};

export function unregisterPartModel(id: string) { return factories.delete(id); }

/** One call for a new fitting. Keep Three.js out of the headless catalog. */
export function registerAttachment(def: PartDefinition, draw: Parameters<PartRegistrar>[3]) {
  if (factories.has(def.id)) throw new Error('Duplicate part model: ' + def.id);
  const part = registerPart(def);
  registrar(part.weapon)(part.socket, part.id, part.origin, draw);
  return part;
}

export function getPartModelFactory(id: string) { return factories.get(id); }
export function listRegisteredPartModels() { return [...factories.keys()]; }

function registrar(weapon: WeaponId): PartRegistrar {
  return (socket, id, origin, draw) => registerPartModel(id, ({ kit }) =>
    ({ weapon, socket, origin, ...draw(kit) }));
}

let initialized = false;
export function ensureDefaultPartModelsRegistered() {
  if (initialized) return;
  registerRifleParts(registrar('rifle'));
  registerRevolverParts(registrar('revolver'));
  registerSpearParts(registrar('spear'));
  initialized = true;
}
ensureDefaultPartModelsRegistered();

export function countTriangles(root: T.Object3D) {
  let triangles = 0;
  root.traverse(node => {
    if (node instanceof T.Mesh) {
      const geometry = node.geometry;
      triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
    }
  });
  return triangles;
}

export function buildPartModel(id: string, tier: DetailTier = '1x'): BuiltPartModel {
  const factory = getPartModelFactory(id);
  if (!factory) throw new Error('Unknown part model: ' + id);
  const kit = new ScrapKit(tier);
  const { weapon, socket, origin, ...mounts } = factory({ id, kit });
  if (weapon === 'spear') kit.crossSection = SPEAR_CROSS_SECTION;
  const root = kit.finish();
  root.name = id;
  const meta = { weapon, socket, origin, triangleCount: countTriangles(root),
    localBounds: new T.Box3().setFromObject(root, true) };
  let disposed = false;
  return {
    id, root, meta, ...mounts,
    dispose() {
      if (disposed) return;
      disposed = true;
      mounts.hooks?.dispose?.();
      disposeHardware(root);
    },
  };
}

/** Owns one frame and its current tuple. Refit only changed sockets, retaining
 * animation state and GPU buffers of the rest (including a carried-over muzzle). */
export class WeaponAssembly {
  readonly parts = new Map<number, BuiltPartModel>();
  constructor(readonly frame: WeaponFrame) {}

  get sight() {
    return this.parts.get(this.frame.weapon === 'rifle' ? 5 : 2);
  }

  get adsEyeAnchor() {
    return this.sight?.adsEyeAnchor ?? this.frame.adsEyeAnchor;
  }

  get muzzleTip() {
    const barrel = this.parts.get(2);
    return this.parts.get(6)?.muzzleTip ?? barrel?.muzzleTip ?? barrel?.frontCollar ?? this.frame.root;
  }

  fit(ids: readonly string[]) {
    const { sockets, weapon } = this.frame;
    if (ids.length !== sockets.size) throw new Error('Incomplete loadout for ' + weapon);
    if (ids.every((id, i) => this.parts.get(i + 1)?.id === id)) return;

    const next = new Map<number, BuiltPartModel>();
    try {
      for (let i = 0; i < ids.length; i++) {
        const socket = i + 1;
        const previous = this.parts.get(socket);
        const model = previous?.id === ids[i] ? previous : buildPartModel(ids[i], this.frame.tier);
        next.set(socket, model);
        if (!sockets.has(socket) || model.meta.weapon !== weapon || model.meta.socket !== socket) {
          throw new Error('Invalid socket for ' + ids[i]);
        }
      }
      if (weapon === 'rifle' && !next.get(2)?.frontCollar) throw new Error('Missing frontCollar');
      if (weapon === 'revolver' && !next.get(2)?.muzzleTip) throw new Error('Missing muzzleTip');
    } catch (error) {
      for (const [socket, model] of next) if (model !== this.parts.get(socket)) model.dispose();
      throw error;
    }

    // Move the named adapter first. A retained muzzle must be out of the
    // retiring barrel subtree before that barrel's geometry is released.
    const collar = next.get(2)?.frontCollar;
    if (weapon === 'rifle' && collar && this.parts.get(2) !== next.get(2)) {
      const adapter = sockets.get(6)!;
      adapter.position.set(0, 0, 0);
      collar.add(adapter);
    }
    if (weapon === 'spear' && this.parts.get(1) !== next.get(1)) {
      const carrier = next.get(1)?.tipCarrier ?? this.frame.root;
      carrier.add(sockets.get(2)!);
    }
    for (const [socket, model] of next) {
      const previous = this.parts.get(socket);
      if (model === previous) continue;
      previous?.dispose();
      sockets.get(socket)!.add(model.root);
      this.parts.set(socket, model);
    }
  }

  dispose() {
    for (const model of this.parts.values()) model.root.removeFromParent();
    for (const model of this.parts.values()) model.dispose();
    this.parts.clear();
    disposeHardware(this.frame.root);
  }
}
