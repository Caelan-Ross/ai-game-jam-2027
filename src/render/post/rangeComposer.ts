import * as T from 'three';
import { BlendFunction, CopyPass, Effect, EffectAttribute, EffectComposer, EffectPass, FXAAEffect, NormalPass,
  RenderPass, ToneMappingEffect, ToneMappingMode } from 'postprocessing';
import { SUN } from './environment';
import { makeDust } from './dust';
import { MotionResolution } from './resolution';
import inkShader from './ink.frag?raw';

// Colour-only objects (additive effects, painted ground contacts, sky)
// must not write geometry into the normal pass through its override material.
export const COLOR_ONLY = 1;

// Reuse the ink pass as an early depth test. In particular, do not shade
// all the steel and sandstone hidden behind the hands. Store the two lenses
// in disjoint depth ranges by mapping clip-space z, leaving the independent
// light projections (and therefore both shadow maps) untouched.
function placeDepth(camera: T.PerspectiveCamera, half: -1 | 1) {
  const p = camera.projectionMatrix.elements;
  p[10] = (p[10] + half*p[11])*0.5;
  p[14] *= 0.5;
}

class RangeNormals extends NormalPass {
  private readonly gunNormals: RenderPass;

  constructor(private readonly worldCamera: T.PerspectiveCamera, world: T.Scene,
    gun: T.Scene, gunCamera: T.PerspectiveCamera, private readonly output: { renderTarget: T.WebGLRenderTarget }) {
    super(world, worldCamera, output);
    this.gunNormals = new RenderPass(gun, gunCamera, new T.MeshNormalMaterial());
    this.gunNormals.clearPass.enabled = false;
    this.gunNormals.skipShadowMapUpdate = true;
  }

  override render(renderer: T.WebGLRenderer, input: T.WebGLRenderTarget) {
    const layers = this.worldCamera.layers.mask;
    try {
      this.worldCamera.layers.disable(COLOR_ONLY);
      super.render(renderer, null, null);
      this.gunNormals.render(renderer, this.output.renderTarget, this.output.renderTarget);
      // Colour-only objects must not alter the ink/depth contours.
      renderer.initRenderTarget(input);
      renderer.copyTextureToTexture(this.output.renderTarget.depthTexture!,input.depthTexture!);
    } finally {
      this.worldCamera.layers.mask = layers;
    }
  }
}

class YardInk extends Effect {
  constructor(target: T.WebGLRenderTarget, world: T.PerspectiveCamera, gun: T.PerspectiveCamera,
    axes: T.Matrix3, frustum: T.Vector2) {
    super('YardInk', inkShader, {
      attributes: EffectAttribute.CONVOLUTION,
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, T.Uniform>([
        ['surfaces', new T.Uniform(target.texture)],
        ['zBuffer', new T.Uniform(target.depthTexture)],
        ['planes', new T.Uniform(new T.Vector4(world.near, world.far, gun.near, gun.far))],
        ['cameraAxes', new T.Uniform(axes)],
        ['frustum', new T.Uniform(frustum)],
        ['eye', new T.Uniform(world.position)],
        ['sunlight', new T.Uniform(SUN)],
      ]),
    });
  }
}

export function isSoftwareWebGL(renderer: T.WebGLRenderer): boolean {
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  return !!debug && /SwiftShader|llvmpipe|lavapipe|Software Rasterizer|Microsoft Basic Render Driver/i
    .test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
}

export class RangeComposer {
  private readonly composer: EffectComposer;
  private readonly present: EffectPass | CopyPass;
  private readonly dust: ReturnType<typeof makeDust>;
  private readonly software: boolean;
  private readonly native = new URLSearchParams(location.search).get('resolution') === 'native';
  private readonly size = new T.Vector2();
  private resolution = new MotionResolution(1,false,true);
  private readonly axes = new T.Matrix3();
  private readonly frustum = new T.Vector2();

  constructor(private readonly renderer: T.WebGLRenderer, world: T.Scene, private readonly camera: T.PerspectiveCamera,
    gun: T.Scene, private readonly gunCamera: T.PerspectiveCamera) {
    camera.layers.enable(COLOR_ONLY);
    const target = new T.WebGLRenderTarget(1, 1, {
      minFilter: T.NearestFilter, magFilter: T.NearestFilter,
      depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    });
    this.dust = makeDust(target.depthTexture!);
    this.software = isSoftwareWebGL(renderer);
    const composer = this.composer = new EffectComposer(renderer, {
      frameBufferType: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    });
    composer.inputBuffer.depthTexture = new T.DepthTexture(1,1,T.UnsignedIntType);
    const yard = new RenderPass(world, camera);
    yard.clearPass.overrideClearColor = world.background as T.Color;
    yard.clearPass.setClearFlags(true, false, false);
    const fore = new RenderPass(gun, gunCamera);
    fore.clearPass.enabled = false;
    composer.addPass(new RangeNormals(camera, world, gun, gunCamera, { renderTarget: target }));
    composer.addPass(yard);
    composer.addPass(fore);
    const finish = new Effect('Print', `
      void mainImage(const in vec4 c, const in vec2 uv, out vec4 image) {
        float grey = dot(c.rgb, vec3(0.21,0.72,0.07));
        image = vec4(mix(c.rgb, vec3(grey), 0.068) * 0.974 + vec3(0.0068, 0.0052, 0.0052), 1.0);
      }`, { blendFunction: BlendFunction.SRC });
    composer.addPass(new EffectPass(camera,
      new YardInk(target, camera, gunCamera, this.axes, this.frustum),
      new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }), finish));
    // Keep the text on the DOM overlay at native resolution. Only filter the
    // resolved scene, including the inked edge of close-up moving machinery.
    const aa = new FXAAEffect();
    aa.samples = 6;
    aa.minEdgeThreshold = 0.017;
    aa.subpixelQuality = 0.68;
    this.present = this.software && !this.native ? new CopyPass() : new EffectPass(camera, aa);
    composer.addPass(this.present);
  }

  get needsRefinement() { return this.resolution.needsRefinement; }

  get renderSize() {
    const { width, height } = this.composer.inputBuffer;
    return { renderWidth: width, renderHeight: height };
  }

  setSize() {
    const { x, y } = this.renderer.getDrawingBufferSize(this.size);
    this.resolution = new MotionResolution(x*y, this.software, this.native);
  }

  private sizePasses(scale: number) {
    const { composer } = this;
    const w = Math.max(1, Math.round(this.size.x*scale)), h = Math.max(1, Math.round(this.size.y*scale));
    if (composer.inputBuffer.width === w && composer.inputBuffer.height === h) return false;
    // Resize the two colour targets and RangeNormals' depth texture together.
    // The canvas and HUD retain their native device resolution.
    composer.inputBuffer.setSize(w,h);
    composer.outputBuffer.setSize(w,h);
    for (const pass of composer.passes) pass.setSize(w,h);
    return true;
  }

  render(dt: number, stationary: boolean, reducedMotion: boolean, animateHands: boolean) {
    const { camera, composer, renderer } = this;
    // A stationary camera can still have moving foreground geometry. Refine
    // the scene at rest but only reuse a frame if the hands are still too.
    const resized = this.sizePasses(this.resolution.scale(dt, stationary && !(this.software && animateHands)));
    if (stationary && !animateHands && !resized) {
      // The single ink/tone pass writes the resolved colour into outputBuffer.
      // Keep it and its depth until the next simulation or camera change.
      this.present.render(renderer, composer.outputBuffer, null, dt, false);
    } else {
      camera.updateMatrixWorld();
      this.axes.setFromMatrix4(camera.matrixWorld);
      const p = camera.projectionMatrix.elements;
      this.frustum.set(1 / p[0], 1 / p[5]);
      placeDepth(camera, 1);
      placeDepth(this.gunCamera, -1);
      try {
        composer.render(dt);
      } finally {
        camera.updateProjectionMatrix();
        this.gunCamera.updateProjectionMatrix();
      }
    }
    if (!reducedMotion) this.dust.update(dt);
    renderer.render(this.dust.scene, camera);
  }

  dispose() {
    this.dust.dispose();
    this.composer.dispose();
  }
}
