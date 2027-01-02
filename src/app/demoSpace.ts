import * as T from 'three';
import { SKY_ROTATION, SUN } from '../render/post/environment';
import '../styles/demo.css';

// A cylindrical panorama keeps the skyline level and the sun in the gap
// above the ironworks, even when the viewport gets very wide.
function basinSky(sky: T.DataTexture) {
  return new T.ShaderMaterial({
    uniforms: {
      radiance: { value: sky },
      toSky: { value: new T.Matrix3().setFromMatrix4(
        new T.Matrix4().makeRotationFromQuaternion(SKY_ROTATION.clone().invert())) },
      sun: { value: SUN },
      aspect: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 uvSky;
      void main() {
        uvSky = uv;
        gl_Position = vec4(position.xy, 0., 1.);
      }`,
    fragmentShader: `
      #include <common>
      uniform sampler2D radiance;
      uniform mat3 toSky;
      uniform vec3 sun;
      uniform float aspect;
      varying vec2 uvSky;
      void main() {
        float altitude = max(.012, (uvSky.y - .27) * 1.76);
        float bearing = atan(sun.z, sun.x) + (uvSky.x - .57) * aspect * 1.76;
        vec3 ray = vec3(cos(bearing) * cos(altitude), sin(altitude), sin(bearing) * cos(altitude));
        vec3 light = texture2D(radiance, equirectUv(toSky * ray)).rgb;
        vec3 sky = light / (light + .78);
        float d = distance(ray, sun);
        float haze = 1. - smoothstep(.02, .87, altitude);
        sky = mix(sky * vec3(.82, .99, 1.04), vec3(1., .69, .4), haze * .91);
        sky += vec3(1., .81, .48) * (.29 * exp(-4. * d) + .38 * exp(-21. * d));
        gl_FragColor = vec4(sky, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

function chimney(x: number, y: number, scale: number) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path d="M-12 0H12V7H10L16 230H-16L-10 7H-12ZM-14 58H14V62H-14Z"/>
    <path fill="#f3c18f" opacity=".56" d="M-10 13H10V25H-10ZM-11 36H11V48H-11Z"/>
  </g>`;
}

// The boom pivots up and left from the slewing deck. Keep the hoist
// separate so its small idle swing doesn't move the latticework.
const crane = `<g fill="#283237">
  <path d="M1228 592L1170 819H1204L1258 592ZM1298 596L1343 812H1388L1336 596Z"/>
  <path fill="none" stroke="#283237" stroke-width="11" d="M1201 693H1350L1205 755M1225 627L1350 700"/>
  <path d="M1201 562H1368V589H1330V607H1214V589H1201ZM1275 540L1304 393H1317L1360 536H1347L1312 417L1290 540Z"/>
  <path fill="none" stroke="#30393a" stroke-width="3" d="M1014 303L1308 394L1409 538M1014 302L1308 402L1398 542M1231 543L1310 399"/>
  <g transform="translate(1014 302) rotate(49)">
    <path d="M-5 -9H351V-1H-5ZM-5 16H350V25H-5Z"/>
    <path fill="none" stroke="#293235" stroke-width="5" d="M0 17L16 -3${'l16 20 16 -20'.repeat(10)}"/>
    <path fill="#b3663c" d="M0 -9H341V-6H0Z"/>
  </g>
  <circle cx="1014" cy="302" r="13"/>
  <circle cx="1014" cy="302" r="6" fill="#c68249"/>
  <path d="M1184 522H1272V495H1377L1389 519H1415V570H1185Z"/>
  <path fill="#ae5836" d="M1273 502H1371L1380 522V558H1273Z"/>
  <path fill="#dc8945" d="M1273 502H1294V558H1273ZM1184 483H1243V552H1195Z"/>
  <path d="M1181 480H1246V487H1181ZM1191 490H1214V516H1195ZM1218 490H1238V516H1218ZM1351 515H1371V522H1351ZM1351 527H1371V534H1351Z"/>
  <path stroke="#2b3234" fill="none" stroke-width="3" d="M1190 551H1159V527H1190M1174 551V527M1377 500H1412V524M1392 500V524M1343 498V460"/>
  <path fill="#ffd385" d="M1307 391H1315V384H1307ZM1188 483H1242V486H1188Z"/>
  <path fill="#d15532" d="M1341 460L1387 465L1374 471L1383 478L1341 474Z"/>
  <g class="basin-hoist">
    <path fill="none" stroke="#2b3437" stroke-width="2.5" d="M1009 306V446M1019 306V446M1014 450L992 476H1036L1014 450"/>
    <path d="M1004 437H1024V453L1014 459L1004 453ZM980 475H1048L1053 495H975Z"/>
    <path fill="#df9543" d="M982 479H1046L1048 487H980Z"/>
    <path d="M996 478H1004L998 489H990ZM1014 478H1022L1016 489H1008ZM1032 478H1040L1034 489H1026Z"/>
  </g>
</g>`;

const landscape = `<svg class="basin-landscape" aria-hidden="true" viewBox="0 0 1600 900" preserveAspectRatio="none">
  <path fill="#434443" opacity=".8" d="M428 380Q436 378 441 384Q447 377 456 377L441 388ZM476 362Q481 360 487 365Q492 358 499 359L487 369ZM503 391L512 393L520 388L512 396Z"/>
  <path fill="#c59776" opacity=".54" d="M0 489L135 542L174 521L216 533L277 489L326 487L345 501L382 502L487 571L552 565L587 572L704 528L756 527L778 509L831 512L915 565L975 557L1029 574L1120 492L1173 482L1211 500L1260 492L1352 541L1507 435L1552 447L1600 414V900H0Z"/>
  <path fill="#9e7e6d" opacity=".69" d="M0 519L89 531L162 556L289 538L319 559L349 561L439 603L515 595L623 615L682 586L708 591L780 564L832 591L901 592L962 619L1087 563L1156 579L1295 552L1521 474L1600 501V900H0Z"/>
  <g fill="#887369">
    ${chimney(536, 489, .62)}${chimney(565, 518, .55)}${chimney(866, 564, .4)}
    <path d="M0 639H389V556H438V618H514V582H578V608L625 588V608L669 588V619H735V632H798V608H830V598H891V631H962V612H1159V556H1600V900H0Z"/>
  </g>
  <g fill="#534e4b">
    ${chimney(185, 363, 1.36)}${chimney(251, 417, 1.1)}
    <path d="M0 491H119V525H166V554H284V606L353 573V605L423 573V647H507V669H752V694H1074V622H1111V603H1163V632H1377V576H1448V535H1600V900H0Z"/>
    <path stroke="#534e4b" stroke-width="8" fill="none" d="M92 548L438 652H655M92 573L438 677H655M472 647V695M598 648V710"/>
    <path fill="none" stroke="#534e4b" stroke-width="4" d="M423 651l19 25 19 -25 19 25 19 -25 19 25 19 -25 19 25 19 -25 19 25 19 -25 19 25 19 -25"/>
    <path d="M645 637H663V716H645ZM641 634H668V641H641Z"/>
    <path fill="#e2a05b" d="M291 613H308V619H291ZM313 613H330V619H313ZM367 613H384V619H367ZM389 613H406V619H389Z"/>
  </g>
  ${crane}
  <path fill="#383e3e" d="M0 530H66L131 553V609H197V599H214V633H267V617H314V671H436L457 656L513 671L534 667L588 697L679 687L749 715L851 702L895 677L955 680L987 650L1028 661L1077 626L1110 641L1128 630L1169 672L1217 699L1351 660L1397 683L1441 625H1600V900H0Z"/>
  <g fill="#1c292e">
    <path d="M1494 429H1506L1518 777H1481ZM1450 446H1550V454H1450ZM1467 470H1531V477H1467ZM53 448H64L73 725H46ZM19 464H107V473H19Z"/>
    <path d="M469 612H475V713H468ZM455 625H487V630H455ZM457 635H486V640H457Z"/>
    <path stroke="#1c292e" fill="none" stroke-width="3" d="M-5 461Q31 473 58 467Q292 704 472 627M55 470Q267 718 473 639M1458 449Q1568 477 1610 442M1502 472Q1561 499 1610 477M1500 449Q1373 602 1268 548"/>
    <path d="M0 623L94 660L144 647L170 675L266 686L291 674L369 700L477 703L551 722L578 713L733 742L783 735L816 752L894 745L995 719L1046 731L1097 692L1115 710L1135 686L1268 720L1330 683L1386 678L1384 646L1444 655L1494 609L1600 577V900H0Z"/>
  </g>
  <g fill="#101a20">
    <path d="M1082 813L1206 731L1199 720L1212 712L1233 744L1221 752L1214 742L1105 828ZM1325 772L1450 688L1467 706L1368 786ZM1423 728L1586 667L1590 677L1430 740Z"/>
    <circle fill="none" cx="1331" cy="772" r="32" stroke="#101a20" stroke-width="16"/>
    <path fill="#b56e43" d="M1082 813L1206 731L1165 762ZM1423 728L1586 667L1547 685Z"/>
  </g>
  <path fill="#101a20" d="M0 705L174 738L511 765L599 754L752 800L871 790L998 811L1168 768L1289 788L1410 723L1424 747L1600 669V900H0Z"/>
</svg>`;

const controlsMarkup = `
  <div class="demo-modal-card" role="dialog" aria-modal="true" aria-labelledby="demo-controls-title">
    <header>
      <h2 id="demo-controls-title">Controls</h2>
      <button type="button" class="demo-btn" data-demo-action="close-controls"><kbd>Esc</kbd> Close</button>
    </header>
    <div class="demo-key-grid">
      <div><kbd>WASD</kbd> Move</div>
      <div><kbd>Shift</kbd> Sprint</div>
      <div><kbd>Space</kbd> Jump</div>
      <div><kbd>Mouse</kbd> Look</div>
      <div><kbd>LMB</kbd> Fire · Thrust</div>
      <div><kbd>RMB</kbd> Aim · Guard</div>
      <div><kbd>F</kbd> Tool</div>
      <div><kbd>R</kbd> Reload</div>
      <div><kbd>1 2 3</kbd> Weapon</div>
      <div><kbd>Q</kbd> Field fit</div>
      <div><kbd>E</kbd> Use · Salvage</div>
      <div><kbd>P / Esc</kbd> Pause · Menu</div>
    </div>
  </div>`;

export type DemoScreen = 'menu' | 'play';

export class DemoSpace {
  readonly id = 'demo';
  private readonly renderer: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly camera = new T.Camera();
  private readonly geometry = new T.PlaneGeometry(2, 2);
  private readonly material: T.ShaderMaterial;
  private readonly overlay = document.createElement('div');
  private readonly observer = new ResizeObserver(() => this.draw());
  private readonly sky: T.DataTexture;
  private readonly listeners = new AbortController();
  private screen: DemoScreen = 'menu';
  private controlsOpen = false;
  private paused = false;

  constructor(private readonly canvas: HTMLCanvasElement, sky: T.DataTexture) {
    this.sky = sky;
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.material = basinSky(sky);
    this.scene.add(new T.Mesh(this.geometry, this.material));
    this.overlay.className = 'demo-basin';
    this.overlay.innerHTML = `${landscape}
      <div class="basin-menu" data-testid="main-menu">
        <div class="basin-mark">
          <span>Rag &amp; Bone</span>
          <h1>Demo Basin</h1>
        </div>
        <div class="basin-actions">
          <button type="button" class="demo-btn primary" data-demo-action="play" data-testid="main-menu-play">Play</button>
          <button type="button" class="demo-btn" data-demo-action="controls" data-testid="main-menu-controls">Controls</button>
        </div>
      </div>
      <div class="basin-play-hud" data-testid="demo-play-hud" hidden>
        <button type="button" class="demo-btn compact" data-demo-action="pause" data-testid="demo-menu-btn"><kbd>Esc</kbd> Menu</button>
        <div class="basin-stage-tag" role="status">
          <span>Demo Basin</span>
          <strong>Campaign map staging · ready for deployment</strong>
        </div>
      </div>
      <div class="demo-modal" data-demo-modal="controls" hidden>${controlsMarkup}</div>
      <div class="demo-modal" data-demo-modal="pause" hidden>
        <div class="demo-modal-card" role="dialog" aria-modal="true" aria-labelledby="demo-pause-title">
          <header>
            <h2 id="demo-pause-title">Paused</h2>
          </header>
          <div class="demo-pause-actions">
            <button type="button" class="demo-btn primary" data-demo-action="resume" data-testid="demo-resume">Resume</button>
            <button type="button" class="demo-btn" data-demo-action="controls">Controls</button>
            <button type="button" class="demo-btn" data-demo-action="main-menu" data-testid="demo-return-menu">Main Menu</button>
          </div>
        </div>
      </div>`;
    canvas.parentElement!.append(this.overlay);
    const signal = this.listeners.signal;
    this.overlay.addEventListener('click', this.onClick, { signal });
    window.addEventListener('keydown', this.onKey, { signal });
    canvas.addEventListener('pointerdown', this.onCanvasInput, { signal });
    canvas.addEventListener('webglcontextrestored', this.draw, { signal });
    this.observer.observe(canvas);
    this.syncUi();
    this.draw();
  }

  private countInput() {
    this.canvas.dataset.inputCount = String(Number(this.canvas.dataset.inputCount || 0) + 1);
  }

  private readonly onCanvasInput = () => {
    this.countInput();
  };

  private readonly onClick = (event: MouseEvent) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-demo-action]');
    if (!button) return;
    this.countInput();
    switch (button.dataset.demoAction) {
      case 'play':
        this.screen = 'play';
        this.controlsOpen = false;
        this.paused = false;
        this.syncUi();
        this.canvas.focus({ preventScroll: true });
        break;
      case 'controls':
        this.controlsOpen = true;
        this.syncUi();
        break;
      case 'close-controls':
        this.controlsOpen = false;
        this.syncUi();
        break;
      case 'pause':
        if (this.screen === 'play') {
          this.paused = true;
          this.controlsOpen = false;
          this.syncUi();
        }
        break;
      case 'resume':
        this.paused = false;
        this.controlsOpen = false;
        this.syncUi();
        this.canvas.focus({ preventScroll: true });
        break;
      case 'main-menu':
        this.screen = 'menu';
        this.paused = false;
        this.controlsOpen = false;
        this.syncUi();
        break;
    }
  };

  private readonly onKey = (event: KeyboardEvent) => {
    if (event.repeat) return;
    if (document.querySelector('[data-admin-menu][open]')) return;
    if (event.code === 'Space' && this.screen === 'play' && !this.paused && !this.controlsOpen) {
      this.countInput();
      return;
    }
    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (this.controlsOpen) {
        this.controlsOpen = false;
        this.syncUi();
      } else if (this.screen === 'play') {
        this.paused = !this.paused;
        this.syncUi();
      }
      return;
    }
    if (event.code === 'KeyH' && !this.paused) {
      this.controlsOpen = !this.controlsOpen;
      this.syncUi();
    }
  };

  private syncUi() {
    this.canvas.dataset.screen = this.screen;
    const menu = this.overlay.querySelector<HTMLElement>('.basin-menu')!;
    const hud = this.overlay.querySelector<HTMLElement>('.basin-play-hud')!;
    const controls = this.overlay.querySelector<HTMLElement>('[data-demo-modal="controls"]')!;
    const pause = this.overlay.querySelector<HTMLElement>('[data-demo-modal="pause"]')!;
    menu.hidden = this.screen !== 'menu';
    hud.hidden = this.screen !== 'play';
    controls.hidden = !this.controlsOpen;
    pause.hidden = !(this.screen === 'play' && this.paused && !this.controlsOpen);
  }

  private readonly draw = () => {
    const { clientWidth: width, clientHeight: height } = this.renderer.domElement;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.material.uniforms.aspect.value = width / height;
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.listeners.abort();
    this.observer.disconnect();
    Reflect.deleteProperty(this.canvas.dataset, 'screen');
    this.overlay.remove();
    this.geometry.dispose();
    this.material.dispose();
    this.sky.dispose();
    // Clear pixel unpack flags from the HDR upload before the next renderer.
    this.renderer.resetState();
    this.renderer.dispose();
  }
}
