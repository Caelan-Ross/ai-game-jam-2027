import * as T from 'three';
import { racks } from './targets';
import { BITE_RAIL, PLATFORM, RAMPS, RANGE, TABLE, VISE } from '../../sim';
import { COLOR_ONLY } from '../post/rangeComposer';
import { seeded, type Quality } from './steelwork';

const resolution = 2048;
type Bounds = { left: number; right: number; front: number; back: number };

/** Bake all the soft and broken edges of static dirt into one transparent
 * layer. Work in world metres, looking down; positive Z goes down the page. */
export class YardDirt {
  private readonly context?: CanvasRenderingContext2D;
  private readonly random = seeded(212);
  private readonly stones: [number, number, number, number][] = [];
  private readonly blades: number[] = [];
  private readonly bladeColors: number[] = [];

  constructor(private readonly bounds: Bounds = RANGE) {
    if (typeof document === 'undefined') return;
    const { left, right, front, back } = bounds;
    const width = right - left, depth = back - front, pixels = resolution / width;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = resolution;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.context = ctx;
    ctx.setTransform(pixels, 0, 0, resolution/depth, -left*pixels, -front*resolution/depth);
    if (bounds !== RANGE) return;

    // Dry-brush the firing lane onto the floor before scuffing it. Leave
    // holes in the paint for the concrete to show through at grazing angles.
    const brush = seeded(4981);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const x = side * 2.52, z = -i - 0.5;
        ctx.fillStyle = 'rgba(255,227,169,0.39)';
        ctx.fillRect(x-0.031, z-0.345, 0.062, 0.69);
        ctx.fillStyle = 'rgba(253,229,187,0.22)';
        ctx.fillRect(x-0.021, z-0.341, 0.024, 0.68);
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 0.53;
        for (let chip = 0; chip < 22; chip++) {
          ctx.fillRect(x-0.046+brush()*0.08,z-0.36+brush()*0.71,brush()*0.033,brush()*0.074);
        }
        ctx.restore();
      }
    }

    // Wind streaks, oil spatters and faded tire scuffs below the hardware.
    for (let i = 0; i < 320; i++) {
      this.contact(this.random()*width - 10, this.random()*depth - 14, 0.32 + this.random()*2.1,
        0.14 + this.random()*0.48, 0.069 + this.random()*0.105, this.random() * 0.88 - 0.44);
    }
    for (const x of [-6, 1.76, 7.6]) {
      for (let j = 0; j < 118; j++) {
        const z = -13 + j * 0.15;
        const cx = x - z * 0.115 + 0.38 * Math.sin(z * 0.41);
        for (const u of [-0.22, 0.22]) {
          this.contact(cx + u, z, 0.45, 0.42, 0.085);
          if (this.random() < 0.22) continue;
          ctx.save();
          ctx.translate(cx + u, z);
          ctx.rotate(-0.25 - u);
          ctx.fillStyle = 'rgba(62,37,24,' + this.random()*0.085 + ')';
          ctx.fillRect(-0.115, 0, 0.23, 0.038);
          ctx.restore();
        }
      }
    }
    for (const b of [VISE, TABLE, PLATFORM, BITE_RAIL, ...RAMPS]) {
      const w = b.max.x - b.min.x, d = b.max.z - b.min.z;
      this.contact(b.min.x + w/2, b.min.z + d/2, w*1.43, d*2.1, 0.49);
      for (const x of [b.min.x+0.18, b.max.x-0.18]) {
        this.contact(x, b.min.z + d/2, 0.64, d*1.7, 0.72);
      }
    }
    for (const { x, z, yaw } of racks) this.contact(x,z,0.71,0.58,0.79,yaw);
    for (let i = -10; i <= 10; i++) {
      for (const s of [-1, 1]) {
        this.contact(i, -4 + 10*s, 3.87, 1.9, 0.65);
        this.contact(10*s, i - 4, 2.2, 3.87, 0.59);
      }
    }
  }

  contact(x: number, z: number, w: number, d: number, alpha: number, yaw = 0) {
    const ctx = this.context;
    if (!ctx) return;
    ctx.save();
    ctx.translate(x, z);
    ctx.rotate(-yaw);
    ctx.scale(w/2, d/2);
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, '#221813');
    gradient.addColorStop(0.4, '#301a13ce');
    gradient.addColorStop(0.78, '#40221745');
    gradient.addColorStop(1, '#59301b00');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  stone(x: number, z: number, size: number, height = 0.52) {
    // Fine chips are already present in the dust map. Keep
    // larger clusters and let the sleepers show through the ballast.
    if (size < 0.025) return;
    this.stones.push([x, z, size, height]);
    this.contact(x, z, size*3.15, size*2.7, 0.46);
  }

  grass(x: number, z: number, height: number, count = 15) {
    this.contact(x, z, height*2, height*1.1, 0.46);
    const rand = this.random;
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const px = Math.cos(a), pz = Math.sin(a), spread = height * rand() * 0.38;
      const ox = x + px*spread, oz = z + pz*spread;
      const h = (0.36 + rand()*0.73) * height;
      const w = h * (0.025 + rand()*0.074);
      const lean = h * (0.13 + rand()*0.82);
      const mx = ox + px*lean*0.31, mz = oz + pz*lean*0.31;
      const root = new T.Color(0x6f4929);
      const tip = new T.Color(rand() > 0.33 ? 0xdca65e : 0xe0c48c);
      const mid = root.clone().lerp(tip, 0.52);
      const vertex = (cx: number, y: number, cz: number, offset: number, color: T.Color) => {
        this.blades.push(cx - pz*offset, y, cz + px*offset);
        this.bladeColors.push(color.r, color.g, color.b);
      };
      vertex(ox, 0, oz, -w, root);
      vertex(ox, 0, oz, w, root);
      vertex(mx, h*0.55, mz, -w*0.68, mid);
      vertex(ox, 0, oz, w, root);
      vertex(mx, h*0.55, mz, w*0.68, mid);
      vertex(mx, h*0.55, mz, -w*0.68, mid);
      vertex(mx, h*0.55, mz, -w*0.68, mid);
      vertex(mx, h*0.55, mz, w*0.68, mid);
      vertex(ox + lean*px, h, oz + lean*pz, 0, tip);
    }
  }

  finish(parent: T.Group, q: Quality) {
    if (this.context) {
      const { left, right, front, back } = this.bounds;
      const width = right-left, depth = back-front;
      const map = new T.CanvasTexture(this.context.canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 2;
      const layer = new T.Mesh(new T.PlaneGeometry(width, depth),
        new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
      layer.rotation.x = -Math.PI / 2;
      layer.position.set((left+right)/2, 0.001, (front+back)/2);
      layer.name = 'baked-contact-dirt';
      layer.layers.set(COLOR_ONLY);
      layer.renderOrder = -1;
      parent.add(layer);
    }

    const rock = q === 3 ? new T.DodecahedronGeometry(1, 0) : new T.IcosahedronGeometry(1, 0);
    const stones = new T.InstancedMesh(rock, new T.MeshStandardMaterial({ roughness: 0.93,
      metalness: 0, flatShading: true }), this.stones.length);
    const matrix = new T.Object3D();
    const colors = [0xb99574, 0x9e8067, 0xb59b81, 0x957961, 0xb99878, 0xd4b18a, 0x996f51];
    this.stones.forEach(([x, z, size, height], i) => {
      matrix.position.set(x, 0.012 * size, z);
      matrix.rotation.set(Math.sin(i) * 0.25, i*2.39996, Math.cos(i*1.5) * 0.14, 'YXZ');
      matrix.scale.set(size * 1.33, size * height, size * (0.71 + 0.22 * Math.sin(i*4.1)));
      matrix.updateMatrix();
      stones.setMatrixAt(i, matrix.matrix);
      stones.setColorAt(i, new T.Color(colors[i % colors.length]));
    });
    stones.name = 'rail-ballast';
    stones.castShadow = stones.receiveShadow = true;
    parent.add(stones);

    const grass = new T.BufferGeometry();
    grass.setAttribute('position', new T.Float32BufferAttribute(this.blades, 3));
    grass.setAttribute('color', new T.Float32BufferAttribute(this.bladeColors, 3));
    grass.computeVertexNormals();
    const straw = new T.Mesh(grass, new T.MeshStandardMaterial({
      vertexColors: true, side: T.DoubleSide, roughness: 0.94, metalness: 0,
    }));
    straw.name = 'dry-grass';
    straw.castShadow = straw.receiveShadow = true;
    // Slender individual blades already form a silhouette at subpixel size.
    straw.layers.set(COLOR_ONLY);
    parent.add(straw);
  }
}
