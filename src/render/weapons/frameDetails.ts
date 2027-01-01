import { PALETTE as P, surface } from '../lowPolyFactory';
import type { ScrapKit } from './frames';
import { billet, brass, ferrule, gunmetal, knurl, left, nickel, plate, screw, spring, turned, up, weld, wire } from './machining';

// The socket sits at (0,-95,-55). Cut the bottom of the receiver away
// between the two shoulders so the feed lips enter an actual blind pocket.
export function magazineWell(k: ScrapKit) {
  billet(k, P.darkSteel, [0,-6,0],156,74,476,12);
  billet(k, P.darkSteel, [0,-66,-191],156,58,94,12);
  billet(k, P.darkSteel, [0,-66,136],156,58,204,12);

  // Four overlapping forgings return around a 128 × 164 throat. Flare
  // both faces of the mouth, with a lower heel on the far side.
  for (const s of [-1,1]) {
    const heel = s < 0 ? -99 : -115;
    plate(k,gunmetal,[0,0,-55],[
      [67*s,-37],[79*s,-37],[80*s,heel+20],[92*s,heel+6],
      [91*s,heel],[75*s,heel],[67*s,heel+10],
    ],184,3);
    plate(k,gunmetal,[0,0,-55],[
      [85*s,-37],[98*s,-37],[99*s,-93],[111*s,-107],
      [110*s,-115],[94*s,-115],[85*s,-103],
    ],161,3,left);
    // Polished guide strips below the carrier run alongside the feed lips.
    billet(k,nickel,[s*54,-61,-55],13,42,136,4);
    billet(k,brass,[s*53,-83,-55],9,4,117,1);
    billet(k,P.wornEdge,[s*64,-92,-55],4,10,144,2);
    for (const z of [-106,-55,-4]) billet(k,nickel,[s*64,-71,z],5,45,10,2);
  }
  // Striker plate and two bright feed ramps on the forward return.
  billet(k,P.darkSteel,[0,-83,-140],118,57,6,4);
  for (const x of [-37,37]) {
    billet(k,P.wornEdge,[x,-84,-137],19,54,6,4);
    billet(k,brass,[x,-84,-134],10,47,3,2);
  }
  billet(k,P.steel,[0,-44,-55],90,14,149,6);
  billet(k,brass,[0,-52,-55],45,6,131,3);
  billet(k,nickel,[0,-55,-56],25,3,97,1);
  // A broad serrated release sits proud of the left cheek, behind the lip.
  plate(k,P.darkSteel,[-100,-82,27],[[-24,14],[-12,23],[15,21],[34,-12],
    [28,-27],[-17,-27],[-24,-19]],15,3,left);
  screw(k,[-108,-74,24],10,left,brass);
  billet(k,brass,[-111,-98,32],11,25,48,4);
  for (const z of [17,27,37,47]) billet(k,nickel,[-117,-98,z],5,21,4,1);
}

export function rifleArmor(k: ScrapKit) {
  // The wrist and cocking arm occlude the upper left side. Let the yellow
  // cheek hang below them and return over the back lip of the magazine.
  plate(k, P.oil, [-82,-40,0], [
    [-178,-20], [-178,32], [-151,46], [-67,46], [-42,36], [107,36], [119,46],
    [157,46], [174,32], [174,-42], [138,-58], [-96,-58],
  ], 13, 3, left);
  plate(k, P.pipe, [-93,-42,0], [
    [-171,-16], [-171,30], [-150,42], [-76,42], [-51,32], [107,32], [121,42],
    [154,42], [166,30], [166,-13], [155,-23], [161,-39], [130,-50], [-92,-50],
  ], 13, 3, left, surface.yellow);
  // A single square of yellow enamel carries the cut tally atlas cell.
  plate(k, P.pipe, [-100,-50,31], [[-73,34],[74,34],[74,-32],[60,-39],[-68,-39]],
    2, 0, left, surface.tally);
  for (const [z,y] of [[-133,-27], [136,-21], [127,-72]]) screw(k, [-99.5,y,z], 11, left, P.darkSteel);

  for (const side of [-1, 1]) screw(k, [side*52,62,240], 10);
  billet(k, P.steel, [0,91,0], 134, 22, 458, 7);
  // Folded stock tang with a polished return visible just behind the sight.
  plate(k, gunmetal, [0,85,186], [[-59,-29],[-59,26],[55,26],[65,-18],
    [48,-54],[28,-64],[-46,-64]], 9, 2, up);
  for (const s of [-1, 1]) billet(k, gunmetal, [s*74,43,-177], 20, 93, 87, 7);
  if (!k.detailed) return;
  billet(k, P.darkSteel, [0,97,-31], 102, 17, 346, 6);
  for (const s of [-1, 1]) {
    billet(k, nickel, [s*58,98,-4], 9, 10, 418, 3, undefined, surface.polished);
  }
  plate(k, gunmetal, [-85,-17,190], [[-14,73],[13,63],[28,42],[28,-52],[-14,-67]],
    13, 3, left);
  screw(k, [-92,26,191], 8, left);
  // Gusset supports the tool rail. Leave the channel outboard of the chute.
  plate(k, P.steel, [-145,-45,-190], [[-53,9],[-35,-10],[42,-10],[62,18],
    [62,38],[47,38],[30,10]], 18, 2);
  screw(k, [-111,-40,-181], 8);
  weld(k, [-199,-29,-187], [-149,-29,-187], 4.3, 6);
  if (!k.machined) return;
  for (const s of [-1, 1]) {
    screw(k, [s*33,90,208], 7, up);
    billet(k, P.oil, [s*46,110,-38], 8, 18, 240, 3);
  }
  weld(k, [-85,69,-214], [-85,69,-149], 4, 12);
  weld(k, [-93,-24,173], [-93,-72,173], 3.2, 8);
  for (const z of [-201, -162]) screw(k, [-84,50,z], 9, left);
  // A pair of pinned straps return around the rail carrier.
  for (const z of [-229,-284]) {
    billet(k, P.steel, [-228,-48,z], 59, 55, 15, 9);
    screw(k, [-228,-20,z], 7, up);
  }
  wire(k, P.oldOxide, [[-84,35,-201],[-103,14,-212],[-148,-18,-209],[-190,-19,-215],
    [-212,-11,-237],[-232,-26,-258]], 5.7, 17, 7, surface.rust);
}

export function revolverLock(k: ScrapKit, hammer: ScrapKit) {
  // Join the cylinder arbor to the recoil shield and bridge the gap under
  // the rear notch. Only these centre pieces pass through the rotating drum.
  k.pipe(gunmetal,0,0,-123,32,27,k.facets);
  k.pipe(gunmetal,0,0,150,26,28,k.facets);
  plate(k,gunmetal,[0,0,0],[[91,152],[126,169],[157,165],[181,127],
    [178,78],[158,78],[141,125],[101,143]],52,3,left);
  // Sheet guard bent around the index finger. Coloured primer shows where
  // the leading corner was cut down and brazed back onto the strap.
  wire(k,gunmetal,[[0,-176,-73],[0,-258,-44],[0,-269,29],[0,-267,94],[0,-231,139]],
    12,k.machined ? 28 : 12,k.detailed ? 10 : 7,surface.steel);
  plate(k,brass,[0,0,0],[[39,-174],[73,-174],[67,-198],[78,-221],[62,-222],[41,-202]],
    12,2,left,surface.polished);
  for (const s of [-1,1]) {
    billet(k,gunmetal,[s*48,158,32],12,22,208,4);
    const side: [number, number, number] = [0,s*Math.PI/2,0];
    for (const z of [-46,110]) screw(k,[54*s,158,z],6.4,side);
  }
  // Rounded shoulders stop short of the visible brass case heads.
  plate(k, P.darkSteel, [0,0,165], [[-17,122],[18,119],[19,37],[36,9],[28,-57],
    [57,-134],[39,-160],[-45,-160],[-48,-119],[-28,-72],[-32,15],[-17,46]], 17, 3);
  for (const s of [-1, 1]) {
    billet(k, P.darkSteel, [s*37,186,122], 31, 42, 34, 6);
    k.box(P.tape, s*29,195,140, 6,11,3);
    billet(k, gunmetal, [s*55,0,-146], 39, 301, 33, 12);
    screw(k, [s*44,126,-129], 10);
  }
  screw(k, [0,0,187], 13, undefined, brass);
  // All of the articulated spur, including the thumb ridges, pivots together.
  plate(hammer, gunmetal, [0,0,6], [[-8,-14],[24,-13],[29,33],[47,59],[40,65],
    [6,55],[-8,19]], 35, 3, left);
  billet(hammer, nickel, [0,57,25], 47,16,58,5, [-0.24,0,0], surface.polished);
  for (let i = 0; i < 4; i++) hammer.box(P.darkSteel, 0,60+i*2.6,6+i*11,39,4,5,[-0.24,0,0]);
  if (!k.detailed) return;
  billet(k, gunmetal, [0,-145,164], 132, 49, 52, 12);
  for (const s of [-1, 1]) {
    screw(k, [s*46,-145,190], 10);
    screw(k, [s*37,178,139], 6);
    k.box(nickel, s*34,171,-4, 9,6,286);
    k.rod(P.darkSteel, [s*24,-97,174], [s*41,-140,178], 7, 12, 8);
  }
  screw(hammer, [-20,9,12], 9, left);
  if (!k.machined) return;
  // Back the open crane with a solid recoil shield. The firing-pin
  // bushing is centred on the top chamber, clear of the moving case heads.
  plate(k,gunmetal,[0,0,149],[[-34,-87],[-58,-54],[-61,37],[-44,97],
    [-21,122],[21,122],[44,97],[61,37],[58,-54],[34,-87]],21,4);
  k.pipe(nickel,0,80,146,28,25,32);
  k.ring(brass,0,80,160,29,11,9,24);
  k.pipe(P.oil,0,80,161,11,6,20);
  k.pipe(nickel,0,80,164,6,4,16);
  for (const s of [-1,1]) {
    screw(k,[s*43,12,160],8);
    screw(k,[s*39,-42,160],7,undefined,brass);
  }
  // Seat the forcing cone in the front strap behind the swung-out drum.
  k.pipe(P.darkSteel,0,78,-130,48,9,32);
  k.ring(nickel,0,78,-125,43,29,8,32);
  k.ring(brass,0,78,-123,30,24,5,24);
  k.ring(P.steel,0,0,-126,43,29,9,24);
  screw(k,[0,0,-109],17,undefined,brass);
  // Exposed return spring and cable guard inside the lower frame. Both rods
  // land in flanged sockets, with a bright end nut next to the loading gate.
  for (const z of [-102,96]) {
    billet(k,gunmetal,[-62,-161,z],35,47,36,7);
    screw(k,[-79,-161,z],10,left,brass);
  }
  spring(k,nickel,[-69,-160,-83],12.2,163,8.5,3.25);
  k.rod(P.oil,[-69,-160,-96],[-69,-160,89],8,8,18);
  for (const s of [-1,1]) {
    const side: [number, number, number] = [0,s*Math.PI/2,0];
    screw(k,[s*23,121,151],13,side);
    weld(k,[s*52,153,-63],[s*52,153,-5],2.1,15);
    for (const z of [-12,0,12,24,36]) {
      billet(k,gunmetal,[s*54,159,z],4,18,4,1,[0.32,0,0]);
    }
  }
  ferrule(hammer,brass,[-18,9,12],16,5,32,left,surface.polished);
  for (const z of [-64,-31,21,53]) screw(k, [33,174,z], 6,up);
  weld(k, [-43,170,106], [-43,170,139], 3.2, 6);
  for (const y of [-101,-71,-41]) screw(k, [0,y,183], 8);
  for (const z of [-120,-84,72]) screw(k, [-33,174,z], 6, up);
  knurl(hammer, [0,9,12], 15, 35, 20, left);
}

export function spearSocket(k: ScrapKit) {
  // Frame dimensions are already in mm. Only the removable haft and head
  // receive the additional cross-section scale when fitted.
  turned(k, [0,0,-1019], k.facets, [
    [69,-31], [92,-31], [102,-27], [102,-17,nickel,surface.polished], [94,-12],
    [94,17], [89,29], [61,29], [61,-31], [69,-31],
  ], P.darkSteel);
  for (const s of [-1,1]) {
    billet(k, P.steel, [s*78,0,-1009], 31,63,51,8);
    screw(k, [s*78,0,-983.5], 12);
  }
  ferrule(k, P.oldOxide, [0,0,736], 83, 28, k.facets, undefined, surface.rust);
  turned(k,[0,0,749], k.facets, [
    [76,-4], [82,-3,nickel,surface.polished], [83,1], [80,7],
    [67,14], [49,14,brass,surface.polished], [45,9], [33,9], [30,4], [0,4],
  ], P.darkSteel);
  screw(k,[0,0,753],21);
  if (!k.detailed) return;
  ferrule(k, brass, [0,0,-1008], 96, 13);
  for (const s of [-1,1]) {
    screw(k, [s*37,57,-990], 8);
    weld(k, [s*69,64,-1033], [s*69,64,-991], 4.5, 7);
  }
  if (k.machined) {
    for (const x of [-56,56]) screw(k,[x,0,763],7);
    knurl(k, [0,0,-1011], 96, 10, 48);
    for (const y of [-77,77]) screw(k, [0,y,-990], 10);
  }
}
