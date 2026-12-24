// ============================================================================
// 晶靈樹醫的森林 — 棲地 world.js
// 依照 M1 世界觀重做：五千年後的巨木林、林冠下的漫射光與游移光斑、
// 清澈見底的溪流、被磨圓的海玻璃、被樹根吞沒的鈦環。
//
// 這個檔案只管「世界長什麼樣子」，生物在 creature.js，操作在 sketch.js。
// ============================================================================

// ---------- 世界尺度 ----------
const R = 120;            // 母樹樹幹半徑
const H0 = 210;           // 板根起始高度
const OUT = 255;          // 板根向外延伸半徑
const CANOPY_Y = -1050;   // 林冠層高度（M1：40～60 公尺的連續林冠）
const TREE_TOP = -2200;

// 溪流的中心線與半寬（隨 z 緩慢彎曲）
const cx = (z) => 420 + 60 * Math.sin(z * 0.004);
const hw = (z) => 88 + 14 * Math.sin(z * 0.011);
const fh = (t) => H0 * Math.pow(1 - t, 1.85);
// ★ 每一棵樹：trees[0] 是母樹，後面是周圍的巨木（buildWorld 裡填好）。
//   真菌與蜜露都記得自己長在哪一棵樹上（t＝第幾棵，沒寫就是母樹）
const trees = [];
const treeOf = (o) => trees[o.t || 0] || { x: 0, z: 0, r: R };
const fpos = (f) => { const T = treeOf(f); return [T.x + Math.cos(f.a) * (T.r + 4), -f.h, T.z + Math.sin(f.a) * (T.r + 4)]; };
const dpos = (d) => { const T = treeOf(d); return [T.x + Math.cos(d.a) * (T.r + 3), -d.h, T.z + Math.sin(d.a) * (T.r + 3)]; };

const MAX_FUNGI_PER_TREE = 4;
const fungiOnTree = (i) => fungi.reduce((n, f) => n + ((f.t || 0) === i ? 1 : 0), 0);

// 生物帶來的菌種在第 i 棵樹上落腳：從很小的一點開始長
// ★ M4：strain＝菌種，跟牠身上沾到的那一處菌落一樣（evolution.js）
function plantFungus(i, x, y, z, strain = 'common') {
  const T = trees[i];
  const f = { t: i, a: Math.atan2(z - T.z, x - T.x), h: constrain(-y, 70, 400), s: 0.05, hl: 0.9, fresh: true, strain };
  fungi.push(f);
  return f;
}

// 開場時，離母樹最近的幾棵巨木上已經有一些菌落和蜜露（之前的樹醫帶過去的）
function seedFarFungi() {
  const near = trees.slice(1).map((T, k) => ({ i: k + 1, d: Math.hypot(T.x, T.z) }))
    .sort((a, b) => a.d - b.d).slice(0, 6);
  for (const { i } of near) {
    const T = trees[i];
    const face = Math.atan2(-T.z, -T.x); // 朝向母樹的那一面，從母樹附近看得到
    const n = 1 + Math.floor(random(2));
    for (let k = 0; k < n; k++) fungi.push({ t: i, a: face + random(-0.9, 0.9), h: random(90, 340), s: random(0.6, 1), hl: 0 });
    drops.push({ t: i, a: face + random(-0.8, 0.8), h: random(80, 320), s: 1, ph: random(6) });
  }
}

// 板根交錯的背風空腔（M2：休息與繁殖的地方），之後孵化與重生都在這裡
const NEST = {
  x: Math.cos(Math.PI / 4) * (R + 52),
  y: -9,
  z: Math.sin(Math.PI / 4) * (R + 52)
};

// ---------- 世界物件 ----------
const finAngs = [], gaps = [], mounds = [], shrooms = [], farTrees = [];
const spores = [], leaves = [], fungi = [], drops = [], flow = [], ripples = [], sparks = [];
const glass = [], reeds = [], vines = [], logs = [], canopyGaps = [], dapples = [];

let barkTex, groundTex, canopyTex, shaftTex, softTex, causticTex;
let finGeom, farGeom, moundGeom, shroomGeom, stoneGeom, relicGeom, logGeom, fernGeom, ringGeom, nestGeom;

function angDiff(a, b) {
  let d = (a - b) % TWO_PI;
  if (d > PI) d -= TWO_PI;
  if (d < -PI) d += TWO_PI;
  return d;
}

function groundY(x, z) {
  const r = Math.hypot(x, z);
  const th = Math.atan2(z, x);
  let m = 0;
  if (r > R - 10 && r < OUT) {
    const t = (r - (R - 10)) / (OUT - R + 10);
    for (const a of finAngs) {
      const d = angDiff(th, a);
      if (Math.abs(d) < 1.2 && Math.abs(r * Math.sin(d)) < 22) m = Math.max(m, fh(t));
    }
  }
  return m;
}

const onStream = (x, z, pad = 0) => Math.abs(x - cx(z)) < hw(z) + pad;

// 光柱目前的斜度與強度（drawAtmosphere 每幀更新），生物用它判斷自己有沒有被曬到
const shaft = { offX: 0, offZ: 0, k: 0 };

// 這個位置被光柱照到的程度 0～1（白天才有；M1：移動光斑會造成局部脫水）
function sunExposure(x, y, z) {
  if (shaft.k < 0.05) return 0;
  const s = constrain((y - CANOPY_Y) / -CANOPY_Y, 0, 1);
  let best = 0;
  for (const g of canopyGaps) {
    const px = g.x + shaft.offX * s, pz = g.z + shaft.offZ * s;
    const rad = g.w * 0.5 * (1 + s * 0.5);
    const d = Math.hypot(x - px, z - pz);
    if (d < rad) best = Math.max(best, 1 - d / rad);
  }
  return best * shaft.k;
}

// ============================================================================
// 光線與空氣：白天／黃昏／夜晚三段插值
// ============================================================================
function smooth5(u) {
  u = constrain(u, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
}

// a＝白天、b＝黃昏、c＝深夜
function mixNight(a, b, c) {
  const dk = Math.min(1, night * 2);
  const nt = Math.max(0, night * 2 - 1);
  return lerp(lerp(a, b, dk), c, nt);
}

function nightCurve(t) {
  if (t < 0.40) return 0;
  if (t < 0.54) return smooth5((t - 0.40) / 0.14);
  if (t < 0.88) return 1;
  return 1 - smooth5((t - 0.88) / 0.12);
}

// 林下的霧色：白天是被葉子濾過的灰綠（M1：490–550nm 藍綠漫射光），
// 黃昏偏暖紫，夜晚是深藍黑。天空、遠景、霧都用同一個顏色，畫面才會統一。
function hazeColor() {
  return [mixNight(156, 138, 13), mixNight(172, 112, 19), mixNight(156, 108, 29)];
}
const skyColor = hazeColor;

function getOrbitTime() {
  if (nightLock === 0) return 0.2;
  if (nightLock === 1) return 0.72;
  if (nightLock === 0.5) return 0.47;
  return (millis() * 0.001 / CYCLE) % 1;
}

// 太陽與月亮在林冠之上（只會從樹葉縫隙間看到）
function sunPos() {
  const a = (getOrbitTime() - 0.2 + 0.25) * TWO_PI;
  return { x: Math.cos(a) * 1500, y: -Math.sin(a) * 2000, z: Math.sin(a * 0.6) * 500 - 300 };
}
function moonPos() {
  const a = (getOrbitTime() - 0.2 + 0.25) * TWO_PI + PI;
  return { x: Math.cos(a) * 1500, y: -Math.sin(a) * 2000, z: Math.sin(a * 0.6) * 500 - 300 };
}

function lights3() {
  const s = sunPos(), m = moonPos();
  const sl = Math.hypot(s.x, s.y, s.z) || 1;
  const ml = Math.hypot(m.x, m.y, m.z) || 1;

  // 林下以漫射光為主：環境光比較強、主光比較柔
  ambientLight(mixNight(96, 84, 18), mixNight(106, 70, 24), mixNight(96, 74, 42));
  const dirX = lerp(-s.x / sl, -m.x / ml, night);
  const dirY = lerp(-s.y / sl, -m.y / ml, night);
  const dirZ = lerp(-s.z / sl, -m.z / ml, night);
  directionalLight(mixNight(232, 236, 96), mixNight(214, 150, 118), mixNight(170, 100, 170), dirX, dirY, dirZ);
  // 從地面苔蘚反射上來的一點綠光
  directionalLight(mixNight(34, 40, 10), mixNight(48, 36, 22), mixNight(34, 34, 26), 0, -1, 0);

  // 被觀察的生物（或第一隻）用自己的核心光照亮四周
  const lit = (designerOpen && draft) || getSelectedCreature() || creatures[0];
  if (lit && lit.glow > 0.06) {
    const pl = constrain(lit.glow, 0, 1);
    lightFalloff(1, 0.0038, 0.000028);
    pointLight(lit.coreColor[0] * pl, lit.coreColor[1] * pl, lit.coreColor[2] * pl, lit.x, lit.y - 4, lit.z);
  }
}

// ============================================================================
// 建立世界（setup 時呼叫一次）
// ============================================================================
function buildWorld() {
  randomSeed(11);
  noiseSeed(5);

  for (let i = 0; i < 8; i++) if (i !== 1) finAngs.push(i * PI / 4);
  for (let k = 2; k < 8; k++) gaps.push((k + 0.5) * PI / 4);
  gaps.push(PI / 4);

  const okFromStream = (x, z) => Math.abs(x - cx(z)) > 150;
  const okFromNest = (x, z) => Math.hypot(x - NEST.x, z - NEST.z) > 60;

  // 遠處的巨木
  while (farTrees.length < 12) {
    const a = random(TWO_PI);
    const d = random(640, 1620);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x - cx(z)) < 175) continue;
    farTrees.push({ x, z, r: random(85, 165), f: constrain(d / 1800, 0, 1) });
  }
  const okFromTrees = (x, z, pad) => farTrees.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + pad);

  // 苔丘
  while (mounds.length < 34) {
    const x = random(-1500, 1500), z = random(-1500, 1500);
    if (Math.hypot(x, z) > 290 && okFromStream(x, z) && okFromTrees(x, z, 30)) {
      mounds.push({ x, z, r: random(24, 70), h: random(0.16, 0.28), k: random() });
    }
  }

  // 地面小菇（夜裡會發出微弱綠光）
  while (shrooms.length < 30) {
    const x = random(-950, 950), z = random(-950, 950);
    if (Math.hypot(x, z) > 265 && okFromStream(x, z)) shrooms.push({ x, z, s: random(2.5, 6) });
  }
  // 母樹根部、空腔旁再放一小圈
  for (let i = 0; i < 7; i++) {
    const a = PI / 4 + random(-0.35, 0.35);
    const d = R + random(70, 95);
    shrooms.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, s: random(2, 3.4) });
  }

  // 倒木（M1：古樹倒伏，現在已經長滿苔蘚，成為「保母木」）
  const logSpots = [[-420, 260, 0.4], [-260, -520, 1.9], [660, -380, 2.6], [-760, -90, 1.2], [180, 560, 0.2]];
  for (const [x, z, rot] of logSpots) {
    if (!okFromStream(x, z)) continue;
    logs.push({ x, z, rot, len: random(220, 340), r: random(16, 24) });
  }

  // 溪床上的海玻璃（M1：五千年被溪水磨圓的玻璃與陶瓷）
  const glassCols = [[168, 214, 192], [210, 168, 104], [104, 138, 196], [226, 230, 220], [160, 120, 86], [196, 216, 204]];
  glass.push({ x: cx(100) - 30, z: 100, r: 12, c: [150, 210, 180], landmark: true, rot: 0.35 });
  glass.push({ x: cx(-220) + 34, z: -220, r: 11, c: [214, 160, 92], landmark: true, rot: -0.6 });
  glass.push({ x: cx(380) - 20, z: 380, r: 10, c: [96, 132, 200], landmark: true, rot: 1.1 });
  while (glass.length < 46) {
    const z = random(-1200, 1200);
    const w = hw(z) * 0.9;
    glass.push({ x: cx(z) + random(-w, w), z, r: random(3, 6.5), c: glassCols[glass.length % glassCols.length], landmark: false, rot: random(TWO_PI) });
  }

  // 溪邊水草
  for (let i = 0; i < 46; i++) {
    const z = random(-1050, 1050);
    const side = i % 2 === 0 ? -1 : 1;
    reeds.push({ x: cx(z) + side * hw(z) * random(0.86, 1.12), z, blades: floor(random(3, 6)), h: random(16, 34), ph: random(TWO_PI), hue: random(-8, 10) });
  }

  // 從林冠垂下來的藤與苔絲
  for (let i = 0; i < 22; i++) {
    const ang = random(TWO_PI);
    const dist = i < 10 ? random(R + 40, R + 190) : random(320, 820);
    const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
    if (onStream(x, z, 25)) continue;
    vines.push({ x, z, topY: CANOPY_Y + random(0, 60), len: random(320, 620), ph: random(TWO_PI) });
  }

  // 林冠的空隙：陽光從這裡落下成為光柱與光斑
  const gapSpots = [[260, 320], [-340, 140], [520, 60], [-120, -380], [380, -420], [-620, -300], [120, 760], [-560, 560], [820, 420]];
  for (const [x, z] of gapSpots) canopyGaps.push({ x, z, r: random(55, 90), w: random(60, 120), ph: random(TWO_PI) });

  // 散落的小光斑（樹葉晃動時游移的「木漏れ日」）
  for (let i = 0; i < 46; i++) {
    const g = canopyGaps[i % canopyGaps.length];
    dapples.push({ gi: i % canopyGaps.length, ox: random(-260, 260), oz: random(-260, 260), r: random(10, 34), ph: random(TWO_PI), sp: random(0.6, 1.4) });
    if (i < canopyGaps.length) { dapples[i].ox = 0; dapples[i].oz = 0; dapples[i].r = g.r * 0.9; }
  }

  // 母樹上的真菌（可以吃的木腐真菌）與蜜露
  for (let i = 0; i < 7; i++) fungi.push({ a: random(gaps) + random(-0.08, 0.08), h: random(55, 420), s: 1, hl: 0 });
  for (let i = 0; i < 9; i++) drops.push({ a: random(gaps) + random(-0.08, 0.08), h: random(60, 420), s: 1, ph: random(6) });
  for (let i = 0; i < 110; i++) spores.push({ x: random(-850, 850), y: random(-560, -10), z: random(-850, 850), ph: random(6) });

  // 貼圖
  barkTex = makeBark();
  groundTex = makeGround();
  canopyTex = makeCanopy();
  shaftTex = makeShaftTex();
  softTex = makeSoftTex();
  causticTex = makeCausticTex();

  // 不會動的東西全部合併成少數幾塊幾何，減少每幀的繪製呼叫（M2 學到的效能解法）
  noStroke();
  finGeom = buildGeometry(buildMainFins); finGeom.computeNormals();
  farGeom = buildGeometry(buildFarFins); farGeom.computeNormals();
  moundGeom = buildGeometry(buildMounds);
  shroomGeom = buildGeometry(buildShrooms);
  stoneGeom = buildGeometry(buildStreamStones);
  relicGeom = buildGeometry(buildRelic);
  logGeom = buildGeometry(buildLogs);
  fernGeom = buildGeometry(buildFerns); fernGeom.computeNormals();
  ringGeom = buildGeometry(buildDistantTrunks);
  nestGeom = buildGeometry(buildNest);

  // 森林的地形用固定的亂數種子，每次打開都一樣；
  // 但生物的生活（新生物住哪、落木掉哪）要每次都不同，所以這裡換回真正的亂數。
  randomSeed(Math.floor(Math.random() * 1e9));

  // ★ 樹的清單：母樹＋周圍巨木。巨木上的菌落每次打開都不太一樣（用真亂數）
  //   也記下每棵樹的板根（角度、範圍、高度、厚度），讓鏡頭知道要避開
  //   fw／fc／fs＝板根底部的厚度、左右彎的幅度、形狀的亂數（跟 buildMainFins／buildFarFins 一樣），
  //   生物的碰撞（creature.js 的 avoidFins）用這些數字算出跟畫面上一樣的板根形狀
  trees.push({ x: 0, z: 0, r: R, mother: true, fins: finAngs.slice(), rIn: R - 14, rOut: OUT + 10, h0: H0, w: 38, fw: 24, fc: 14, fs: 0.9 });
  for (const f of farTrees) {
    const s = f.r / R;
    const a0 = f.x * 0.013 + f.z * 0.007;
    trees.push({
      x: f.x, z: f.z, r: f.r,
      fins: [0, 1, 2, 3, 4].map((k) => -(a0 + (k * TWO_PI) / 5)), // 跟 buildFarFins 的 rotateY 方向相反
      rIn: f.r - 12 * s, rOut: f.r + (OUT - R) * s, h0: H0 * s, w: 30 * s, fw: 20 * s, fc: 10 * s, fs: 1.1
    });
  }
  seedFarFungi();
}

// ============================================================================
// 貼圖（全部用程式算出來，不用外部圖片）
// ============================================================================
function makeBark() {
  const W = 256, H = 512;
  const g = createGraphics(W, H);
  g.pixelDensity(1);
  g.loadPixels();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const a = (x / W) * TWO_PI;
      const c1 = Math.cos(a) * 1.6, c2 = Math.sin(a) * 1.6;
      // 縱向裂紋：沿著樹幹方向拉長的紋理
      const ridge = noise(c1 * 3 + 9, c2 * 3 + 9, y * 0.006);
      const fiss = Math.pow(Math.abs(Math.sin(ridge * 30)), 0.55);
      const n = noise(c1 + 20, c2 + 20, y * 0.02);
      let r = (74 + n * 34) * (0.5 + 0.5 * fiss);
      let gg = (64 + n * 28) * (0.5 + 0.5 * fiss);
      let b = (54 + n * 22) * (0.5 + 0.5 * fiss);
      // 苔蘚：越靠近地面、越背光的那一側越多
      const mn = noise(c1 * 2 + 40, c2 * 2, y * 0.03);
      const lowY = constrain((y - 300) / 200, 0, 1);
      const side = constrain(0.5 - Math.cos(a) * 0.5, 0, 1);
      const moss = constrain((mn - 0.52) * 2.6 + lowY * (0.35 + 0.5 * side), 0, 1);
      r = lerp(r, 58 + mn * 22, moss);
      gg = lerp(gg, 84 + mn * 34, moss);
      b = lerp(b, 44 + mn * 12, moss);
      // 淡色地衣斑
      const li = noise(c1 * 7 + 5, c2 * 7 + 5, y * 0.08);
      if (li > 0.7) {
        const t = Math.min(1, (li - 0.7) * 5) * 0.7;
        r = lerp(r, 168, t); gg = lerp(gg, 172, t); b = lerp(b, 146, t);
      }
      const i = 4 * (y * W + x);
      g.pixels[i] = r; g.pixels[i + 1] = gg; g.pixels[i + 2] = b; g.pixels[i + 3] = 255;
    }
  }
  g.updatePixels();
  return g;
}

function makeGround() {
  const N = 1024;
  const g = createGraphics(N, N);
  g.pixelDensity(1);
  g.loadPixels();
  noiseDetail(3, 0.5);
  for (let py = 0; py < N; py++) {
    const z = (py / N) * 4000 - 2000;
    const c = cx(z), w = hw(z);
    for (let px = 0; px < N; px++) {
      const x = (px / N) * 4000 - 2000;
      const n1 = noise(x * 0.0035, z * 0.0035);
      const n2 = noise(x * 0.03 + 50, z * 0.03 + 50);
      // 苔蘚地：低彩度的橄欖綠，大片明暗＋細碎紋理
      let r = 50 + n1 * 30 + n2 * 16;
      let gg = 66 + n1 * 38 + n2 * 18;
      let b = 42 + n1 * 14 + n2 * 8;
      // 腐葉土與落葉
      const lit = noise(x * 0.011 + 200, z * 0.011);
      if (lit > 0.58) {
        const t = Math.min(1, (lit - 0.58) * 4) * 0.7;
        r = lerp(r, 78 + n2 * 18, t); gg = lerp(gg, 68 + n2 * 14, t); b = lerp(b, 48 + n2 * 8, t);
      }
      // 母樹腳下：比較深的腐植土
      const rr = Math.hypot(x, z);
      if (rr < 320) {
        const t = (1 - rr / 320) * 0.55;
        r = lerp(r, 56, t); gg = lerp(gg, 48, t); b = lerp(b, 36, t);
      }
      // 溪床：沙與細礫；溪岸：潮濕深色的泥
      const d = Math.abs(x - c) - w;
      if (d < 0) {
        const s = noise(x * 0.05, z * 0.05);
        const deep = constrain(-d / w, 0, 1);
        r = lerp(128 + s * 36, 96 + s * 24, deep);
        gg = lerp(120 + s * 30, 100 + s * 22, deep);
        b = lerp(96 + s * 24, 84 + s * 20, deep);
      } else if (d < 36) {
        const t = (1 - d / 36) * 0.75;
        r = lerp(r, 44, t); gg = lerp(gg, 48, t); b = lerp(b, 38, t);
      }
      const i = 4 * (py * N + px);
      g.pixels[i] = r; g.pixels[i + 1] = gg; g.pixels[i + 2] = b; g.pixels[i + 3] = 255;
    }
  }
  g.updatePixels();
  noiseDetail(4, 0.5);
  return g;
}

// 林冠：深色的葉團，中間有讓光透下來的空隙，空隙邊緣的葉子被陽光照透
function makeCanopy() {
  const N = 512, SPAN = 6000;
  const g = createGraphics(N, N);
  g.pixelDensity(1);
  g.loadPixels();
  for (let py = 0; py < N; py++) {
    const wz = (py / N) * SPAN - SPAN / 2;
    for (let px = 0; px < N; px++) {
      const wx = (px / N) * SPAN - SPAN / 2;
      // 大的葉團＋細碎的葉簇，避免看起來像迷彩
      let d = noise(wx * 0.0022, wz * 0.0022) * 0.6 + noise(wx * 0.009 + 7, wz * 0.009) * 0.3 + noise(wx * 0.04 + 3, wz * 0.04) * 0.22;
      for (const h of canopyGaps) {
        const dd = Math.hypot(wx - h.x, wz - h.z);
        if (dd < h.r * 2) d -= (1 - dd / (h.r * 2)) * 0.8;
      }
      const a = constrain((d - 0.36) * 10, 0, 1);
      const edge = 1 - constrain((d - 0.36) * 3.2, 0, 1);
      const i = 4 * (py * N + px);
      g.pixels[i] = lerp(30, 128, edge * 0.85);
      g.pixels[i + 1] = lerp(42, 150, edge * 0.85);
      g.pixels[i + 2] = lerp(28, 66, edge * 0.85);
      g.pixels[i + 3] = a * 255;
    }
  }
  g.updatePixels();
  return g;
}

// 光柱貼圖：黑底（加法混色時黑色＝不加光），中間亮、兩側柔和、上亮下淡
function makeShaftTex() {
  const W = 64, H = 256;
  const g = createGraphics(W, H);
  g.pixelDensity(1);
  g.loadPixels();
  for (let y = 0; y < H; y++) {
    const v = y / (H - 1);
    const along = smooth5(v / 0.12) * (1 - 0.6 * v) * smooth5((1 - v) / 0.08);
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      const across = Math.exp(-Math.pow((u - 0.5) / 0.24, 2));
      const streak = 0.65 + 0.35 * noise(u * 7, 3.3);
      const val = 255 * across * along * streak;
      const i = 4 * (y * W + x);
      g.pixels[i] = val; g.pixels[i + 1] = val; g.pixels[i + 2] = val; g.pixels[i + 3] = 255;
    }
  }
  g.updatePixels();
  return g;
}

// 柔和圓斑（光斑、溪面薄霧共用）
function makeSoftTex() {
  const N = 128;
  const g = createGraphics(N, N);
  g.pixelDensity(1);
  g.loadPixels();
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = x / (N - 1) - 0.5, dy = y / (N - 1) - 0.5;
      const ang = Math.atan2(dy, dx);
      const wob = 0.42 + 0.06 * noise(Math.cos(ang) + 1, Math.sin(ang) + 1);
      const r = Math.hypot(dx, dy) / wob;
      const val = 255 * Math.pow(constrain(1 - r, 0, 1), 1.6);
      const i = 4 * (y * N + x);
      g.pixels[i] = val; g.pixels[i + 1] = val; g.pixels[i + 2] = val; g.pixels[i + 3] = 255;
    }
  }
  g.updatePixels();
  return g;
}

// 溪底光紋（水面折射的亮線），沿流向可以無縫重複
function makeCausticTex() {
  const N = 256;
  const g = createGraphics(N, N);
  g.pixelDensity(1);
  g.loadPixels();
  for (let y = 0; y < N; y++) {
    const a = (y / N) * TWO_PI;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let x = 0; x < N; x++) {
      const u = x / N;
      const n1 = noise(u * 6, ca * 1.5 + 5, sa * 1.5 + 5);
      const n2 = noise(u * 11 + 20, ca * 2.8 + 9, sa * 2.8 + 9);
      const line = Math.max(0, 1 - Math.abs(n1 - 0.5) * 16) * 0.75 + Math.max(0, 1 - Math.abs(n2 - 0.5) * 20) * 0.5;
      const val = 255 * Math.min(1, line);
      const i = 4 * (y * N + x);
      g.pixels[i] = val; g.pixels[i + 1] = val; g.pixels[i + 2] = val; g.pixels[i + 3] = 255;
    }
  }
  g.updatePixels();
  textureWrap(REPEAT);
  return g;
}

// ============================================================================
// 靜態幾何
// ============================================================================
function addOrganicFin(rInner, rOuter, hStart, baseW, curveAmp, seedOffset) {
  const segs = 12;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = lerp(rInner, rOuter, t);
    const wave = Math.sin(t * PI * 2.4 + seedOffset) * 6 * (1 - t);
    const h = Math.max(0, hStart * Math.pow(1 - t, 1.85) + wave);
    const wb = baseW * (1 - 0.58 * t) * (1 + 0.1 * Math.sin(t * 8 + seedOffset));
    const wt = wb * 0.3;
    const zc = curveAmp * Math.sin(t * PI * 1.25 + seedOffset);
    pts.push({ x, h, wb, wt, zc, t });
  }
  // 側面是灰褐色樹皮，頂脊長苔
  const colBark = (t) => [lerp(62, 80, t), lerp(48, 60, t), lerp(38, 44, t)];
  const colMoss = (t) => [lerp(70, 80, t), lerp(78, 90, t), lerp(48, 52, t)];

  beginShape(TRIANGLES);
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[i + 1];
    const cBa = colBark(a.t), cBb = colBark(b.t), cMa = colMoss(a.t), cMb = colMoss(b.t);
    fill(...cBa); vertex(a.x, 1, a.zc - a.wb);
    fill(...cBb); vertex(b.x, 1, b.zc - b.wb);
    fill(...cMb); vertex(b.x, -b.h, b.zc - b.wt);
    fill(...cBa); vertex(a.x, 1, a.zc - a.wb);
    fill(...cMb); vertex(b.x, -b.h, b.zc - b.wt);
    fill(...cMa); vertex(a.x, -a.h, a.zc - a.wt);
    fill(...cBa); vertex(a.x, 1, a.zc + a.wb);
    fill(...cMa); vertex(a.x, -a.h, a.zc + a.wt);
    fill(...cMb); vertex(b.x, -b.h, b.zc + b.wt);
    fill(...cBa); vertex(a.x, 1, a.zc + a.wb);
    fill(...cMb); vertex(b.x, -b.h, b.zc + b.wt);
    fill(...cBb); vertex(b.x, 1, b.zc + b.wb);
    fill(...cMa); vertex(a.x, -a.h, a.zc + a.wt);
    fill(...cMa); vertex(a.x, -a.h, a.zc - a.wt);
    fill(...cMb); vertex(b.x, -b.h, b.zc - b.wt);
    fill(...cMa); vertex(a.x, -a.h, a.zc + a.wt);
    fill(...cMb); vertex(b.x, -b.h, b.zc - b.wt);
    fill(...cMb); vertex(b.x, -b.h, b.zc + b.wt);
  }
  endShape();
}

function buildMainFins() {
  for (let idx = 0; idx < finAngs.length; idx++) {
    push();
    rotateY(-finAngs[idx]);
    addOrganicFin(R - 14, OUT + 10, H0, 24, (idx % 2 === 0 ? 1 : -1) * 14, idx * 0.9);
    pop();
  }
}

function buildFarFins() {
  for (const f of farTrees) {
    const s = f.r / R, h0 = H0 * s, o = f.r + (OUT - R) * s;
    push();
    translate(f.x, 0, f.z);
    const a0 = f.x * 0.013 + f.z * 0.007;
    for (let k = 0; k < 5; k++) {
      push();
      rotateY(a0 + (k * TWO_PI) / 5);
      addOrganicFin(f.r - 12 * s, o, h0, 20 * s, (k % 2 === 0 ? 1 : -1) * 10 * s, k * 1.1);
      pop();
    }
    pop();
  }
}

function buildMounds() {
  for (const m of mounds) {
    const c = [lerp(54, 74, m.k), lerp(78, 98, m.k), lerp(44, 52, m.k)];
    push();
    translate(m.x, 2, m.z);
    rotateY(m.x * 0.01);
    scale(1.2, m.h, 0.95);
    fill(c[0] * 0.85, c[1] * 0.85, c[2] * 0.85);
    sphere(m.r, 10, 6);
    pop();
    push();
    translate(m.x + m.r * 0.2, 1, m.z - m.r * 0.12);
    scale(0.8, m.h * 1.2, 0.8);
    fill(c[0], c[1], c[2]);
    sphere(m.r * 0.66, 9, 6);
    pop();
  }
}

function buildShrooms() {
  for (const s of shrooms) {
    push();
    translate(s.x, 0, s.z);
    fill(214, 206, 186);
    translate(0, -s.s * 0.9, 0);
    cylinder(s.s * 0.22, s.s * 1.8, 5, 1);
    translate(0, -s.s * 0.9, 0);
    scale(1.15, 0.5, 1.15);
    fill(196, 178, 140);
    sphere(s.s, 7, 5);
    pop();
  }
}

function buildStreamStones() {
  // 溪岸大石（頂部長苔）
  for (let i = 0; i < 46; i++) {
    const z = random(-1250, 1250);
    const side = random() < 0.5 ? -1 : 1;
    const x = cx(z) + side * (hw(z) + random(-14, 22));
    const r = random(7, 20);
    const gr = random(78, 112);
    push();
    translate(x, 0, z);
    rotateY(random(TWO_PI));
    scale(1.3, 0.55, 1);
    fill(gr, gr + 4, gr - 6);
    sphere(r, 14, 9);
    translate(0, -r * 0.55, 0);
    scale(0.85, 0.35, 0.85);
    fill(70, 98, 54);
    sphere(r, 12, 6);
    pop();
  }
  // 溪底卵石
  for (let i = 0; i < 160; i++) {
    const z = random(-1300, 1300);
    const x = cx(z) + random(-1, 1) * hw(z) * 0.95;
    const r = random(2.5, 7);
    const t = random();
    push();
    translate(x, 0.2, z);
    rotateY(random(TWO_PI));
    scale(1.4, 0.45, 1);
    fill(lerp(110, 168, t), lerp(106, 158, t), lerp(96, 138, t));
    sphere(r, 6, 4);
    pop();
  }
  // 海玻璃：磨砂的淡色，扁扁地躺在溪底
  for (const g of glass) {
    push();
    translate(g.x, 0.6, g.z);
    rotateY(g.rot);
    if (g.landmark) {
      // 厚底瓶底：一圈厚環＋中間凹陷
      fill(g.c[0], g.c[1], g.c[2]);
      scale(1, 0.4, 1);
      cylinder(g.r, 8, 14, 1, true, true);
      translate(0, -4.5, 0);
      fill(g.c[0] * 0.82, g.c[1] * 0.82, g.c[2] * 0.82);
      cylinder(g.r * 0.62, 2, 12, 1, true, true);
    } else {
      scale(1.3, 0.38, 1);
      fill(g.c[0], g.c[1], g.c[2]);
      sphere(g.r, 7, 5);
    }
    pop();
  }
}

// 被板根吞沒的鈦合金環（M1：五千年不朽，表面鈍化、霧面、長滿苔）
function buildRelic() {
  // 一半埋在土裡，露出地面的部分像一道拱門，一側被板根吞進去
  push();
  translate(R + 52, 14, 34);
  rotateY(0.55);
  rotateZ(0.12);
  fill(128, 134, 136);
  torus(46, 8, 28, 10);
  for (let b = 0; b < 3; b++) {
    push();
    rotateZ(-HALF_PI + (b - 1) * 0.9);
    translate(46, 0, 0);
    fill(112, 118, 120);
    box(11, 14, 13);
    pop();
  }
  // 環頂上的苔（拱的上半段）
  for (let k = 0; k < 11; k++) {
    const a = -PI * 0.92 + k * 0.17;
    push();
    translate(Math.cos(a) * 46, Math.sin(a) * 46 - 4, 0);
    scale(1.1, 0.6, 1.2);
    fill(70 + (k % 3) * 4, 96 + (k % 4) * 4, 52);
    sphere(7 + (k % 3) * 2, 9, 6);
    pop();
  }
  pop();
  // 半埋的纜線
  for (let c = 0; c < 2; c++) {
    push();
    translate(R + 18 + c * 12, -3, 70 + c * 10);
    rotateY(0.3 + c * 0.4);
    rotateZ(HALF_PI);
    fill(96, 100, 102);
    cylinder(3.2, 70, 6, 1);
    pop();
  }
}

// 長滿苔的倒木
function buildLogs() {
  for (const l of logs) {
    push();
    translate(l.x, -l.r * 0.62, l.z);
    rotateY(l.rot);
    push();
    rotateZ(HALF_PI);
    fill(84, 68, 52);
    cylinder(l.r, l.len, 12, 1, true, true);
    pop();
    // 斷面（比較淺的木色）
    for (const e of [-1, 1]) {
      push();
      translate(e * l.len / 2, 0, 0);
      rotateZ(HALF_PI);
      fill(148, 122, 90);
      cylinder(l.r * 0.86, 1.2, 12, 1, true, true);
      pop();
    }
    // 頂上的苔被
    const n = floor(l.len / 26);
    for (let i = 0; i <= n; i++) {
      const u = -l.len / 2 + (i / n) * l.len;
      push();
      translate(u, -l.r * 0.72, random(-4, 4));
      scale(1.5, 0.42, 1.05);
      fill(random(62, 76), random(90, 108), random(46, 54));
      sphere(l.r * random(0.62, 0.8), 7, 5);
      pop();
    }
    // 倒木上冒出的小菇
    for (let i = 0; i < 5; i++) {
      push();
      translate(random(-l.len / 2.4, l.len / 2.4), -l.r * 0.2, (random() < 0.5 ? -1 : 1) * l.r * 0.95);
      scale(1, 0.4, 0.7);
      fill(190, 160, 118);
      sphere(random(3, 6), 6, 4);
      pop();
    }
    pop();
  }
}

function addFern(x, z, s) {
  const fronds = 5 + floor(random(4));
  const a0 = random(TWO_PI);
  for (let k = 0; k < fronds; k++) {
    const a = a0 + (k * TWO_PI) / fronds + random(-0.25, 0.25);
    const L = s * random(28, 44);
    const H = L * random(0.4, 0.65);
    const dx = Math.cos(a), dz = Math.sin(a);
    const px = -dz, pz = dx;
    const segs = 9;
    const P = (t) => [x + dx * L * t, -H * Math.sin(t * PI * 0.8), z + dz * L * t];
    beginShape(TRIANGLES);
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const p0 = P(t0), p1 = P(t1);
      const wl = Math.sin(t0 * PI) * L * 0.17 + 1;
      fill(lerp(50, 96, t0), lerp(80, 124, t0), lerp(40, 56, t0));
      for (const side of [-1, 1]) {
        vertex(p0[0], p0[1], p0[2]);
        vertex(p1[0], p1[1], p1[2]);
        vertex(p0[0] + px * side * wl + dx * wl * 0.35, p0[1] + wl * 0.3, p0[2] + pz * side * wl + dz * wl * 0.35);
      }
    }
    endShape();
  }
}

function buildFerns() {
  let placed = 0, tries = 0;
  while (placed < 95 && tries < 2000) {
    tries++;
    let x, z;
    const mode = placed % 3;
    if (mode === 0) {
      // 母樹周圍
      const a = random(TWO_PI), d = random(R + 60, R + 300);
      x = Math.cos(a) * d; z = Math.sin(a) * d;
    } else if (mode === 1) {
      // 溪岸
      z = random(-1200, 1200);
      x = cx(z) + (random() < 0.5 ? -1 : 1) * (hw(z) + random(26, 90));
    } else {
      x = random(-1300, 1300); z = random(-1300, 1300);
    }
    if (onStream(x, z, 18)) continue;
    if (Math.hypot(x - NEST.x, z - NEST.z) < 55) continue;
    if (!farTrees.every((t) => Math.hypot(x - t.x, z - t.z) > t.r + 10)) continue;
    if (Math.hypot(x, z) < R + 20) continue;
    addFern(x, z, random(0.7, 1.4));
    placed++;
  }
}

// 遠方一圈看不清楚的樹幹剪影，讓森林看起來沒有盡頭
function buildDistantTrunks() {
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * TWO_PI + random(-0.05, 0.05);
    const d = random(2100, 3300);
    const r = random(50, 150);
    push();
    translate(Math.cos(a) * d, -1300, Math.sin(a) * d);
    fill(52, 50, 44);
    cylinder(r, 2700, 10, 1, false, false);
    pop();
  }
}

// 板根空腔裡的苔床
function buildNest() {
  push();
  translate(NEST.x, 2, NEST.z);
  scale(1.25, 0.3, 1.25);
  fill(76, 104, 58);
  sphere(36, 12, 6);
  pop();
  // 外圈一團一團不規則的苔
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TWO_PI + random(-0.2, 0.2);
    const d = random(30, 48);
    push();
    translate(NEST.x + Math.cos(a) * d, 0, NEST.z + Math.sin(a) * d);
    scale(random(1, 1.5), random(0.3, 0.5), random(1, 1.4));
    fill(random(66, 84), random(94, 112), random(50, 58));
    sphere(random(8, 15), 10, 6);
    pop();
  }
}

// ============================================================================
// 每幀繪製
// ============================================================================
function drawSun() {
  const s = sunPos();
  if (s.y > 80) return;
  const fade = constrain(-s.y / 200, 0, 1) * (1 - constrain(night * 1.4 - 0.2, 0, 1));
  if (fade < 0.02) return;
  noLights();
  push();
  translate(s.x, s.y, s.z);
  fill(255, 246, 222, 235 * fade);
  sphere(60, 16, 12);
  drawingContext.depthMask(false);
  blendMode(ADD);
  rotateY(Math.atan2(ex - s.x, ez - s.z));
  for (let k = 0; k < 8; k++) {
    fill(255, lerp(225, 150, night * 2), 120, 16 * (1 - k / 8) * fade);
    circle(0, 0, (60 + k * 30) * 2);
  }
  blendMode(BLEND);
  drawingContext.depthMask(true);
  pop();
  lights3();
}

function drawMoon() {
  const m = moonPos();
  if (m.y > 80) return;
  const fade = constrain(-m.y / 200, 0, 1) * night;
  if (fade < 0.02) return;
  noLights();
  push();
  translate(m.x, m.y, m.z);
  fill(236, 242, 250, 245 * fade);
  sphere(56, 16, 12);
  drawingContext.depthMask(false);
  blendMode(ADD);
  rotateY(Math.atan2(ex - m.x, ez - m.z));
  for (let k = 0; k < 10; k++) {
    fill(150, 186, 255, 6 * fade * (1 - k / 10));
    circle(0, 0, (56 + k * 16) * 2);
  }
  blendMode(BLEND);
  drawingContext.depthMask(true);
  pop();
  lights3();
}

// 不透明的地景：地面、樹、石頭、倒木、蕨類
function drawLandscape() {
  fill(255);
  model(ringGeom);
  model(farGeom);
  model(moundGeom);
  model(finGeom);
  model(shroomGeom);
  model(stoneGeom);
  model(relicGeom);
  model(logGeom);
  model(fernGeom);
  model(nestGeom);

  // 地面：中間有細節貼圖，外圈一大片素色接到霧裡
  push();
  rotateX(HALF_PI);
  texture(groundTex);
  plane(4000, 4000);
  pop();
  push();
  translate(0, 0.6, 0);
  rotateX(HALF_PI);
  fill(58, 70, 48);
  plane(12000, 12000);
  pop();

  for (const f of farTrees) {
    const s = f.r / R;
    push();
    translate(f.x, 0, f.z);
    push();
    translate(0, -1100, 0);
    texture(barkTex);
    cylinder(f.r, 2200, 10, 1, false, false);
    pop();
    pop();
  }

  push();
  translate(0, TREE_TOP / 2, 0);
  texture(barkTex);
  cylinder(R, -TREE_TOP, 24, 1, false, false);
  pop();

  drawLivingPlants();
  drawTrunkLife();
}

// 會隨風晃的水草與垂藤（各用一次繪製呼叫畫完）
function drawLivingPlants() {
  beginShape(TRIANGLES);
  for (const r of reeds) {
    const sway = Math.sin(frameCount * 0.03 + r.ph) * 5;
    for (let b = 0; b < r.blades; b++) {
      const ang = (b / r.blades) * TWO_PI + r.ph;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const bh = r.h * (0.72 + (b % 3) * 0.16);
      fill(56 + r.hue, 92 + r.hue, 54);
      vertex(r.x - sa * 2.2, 0, r.z + ca * 2.2);
      vertex(r.x + sa * 2.2, 0, r.z - ca * 2.2);
      fill(104 + r.hue, 128 + r.hue, 70);
      vertex(r.x + ca * 4 + sway, -bh, r.z + sa * 4 + sway * 0.4);
    }
  }
  endShape();

  beginShape(TRIANGLES);
  for (const v of vines) {
    const sx = Math.sin(frameCount * 0.012 + v.ph) * 12;
    const sz = Math.cos(frameCount * 0.01 + v.ph) * 9;
    fill(46, 58, 40);
    vertex(v.x - 2, v.topY, v.z);
    vertex(v.x + 2, v.topY, v.z);
    fill(92, 110, 70);
    vertex(v.x + sx, v.topY + v.len, v.z + sz);
  }
  endShape();
}

// 每棵樹上的木腐真菌（層層疊疊的層孔菌）與蜜露
const SHELF = [[0, 0, 1.0], [-8, 9, 0.78], [7, 17, 0.66], [-3, -10, 0.72]];
function drawTrunkLife() {
  for (const f of fungi) {
    const T = treeOf(f);
    push();
    translate(T.x + Math.cos(f.a) * (T.r + 1), -f.h, T.z + Math.sin(f.a) * (T.r + 1));
    rotateY(HALF_PI - f.a);
    // ★ M4：不同菌種顏色不同（層孔菌棕、溪苔菌青、光斑菌金、鈦鏽菌灰紫）
    const st = typeof strainOf === 'function' ? strainOf(f) : { cap: [150, 104, 70], rim: [226, 204, 160] };
    if (f.s > 0.03) {
      for (const sh of SHELF) {
        const rr = 13 * sh[2] * f.s;
        push();
        translate(sh[0] * f.s, sh[1] * f.s, 0);
        // 薄薄的淺色菌緣（只露出一條邊）
        push();
        translate(0, 0.5, 0);
        scale(1.08, 0.06, 0.86);
        fill(st.rim[0], st.rim[1], st.rim[2]);
        sphere(rr, 12, 4);
        pop();
        // 扇形的菌蓋
        scale(1, 0.15, 0.8);
        fill(st.cap[0], st.cap[1], st.cap[2]);
        sphere(rr, 12, 6);
        pop();
      }
    }
    if (f.hl > 0.02) {
      // 吃完之後留下的癒合苔花
      for (const sh of SHELF) {
        push();
        translate(sh[0] * 1.2, sh[1] * 1.2, 3);
        fill(130, 220, 150);
        sphere(3.4 * sh[2] * f.hl * (1 + 0.12 * Math.sin(frameCount * 0.06 + sh[0])), 6, 4);
        pop();
      }
    }
    pop();
  }

  for (const d of drops) {
    push();
    translate(...dpos(d));
    const s = d.s * (1 + 0.06 * Math.sin(frameCount * 0.05 + d.ph));
    fill(240, 188, 76, 225);
    sphere((3.6 + 1.2 * night) * s + 0.01, 7, 5);
    pop();
  }
}

// 清溪：沙礫溪床 → 溪底光紋 → 幾乎透明的水面（M1：濁度 < 1 NTU，一眼見底）
function drawStream() {
  noLights();
  drawingContext.depthMask(false);

  const day = 1 - night;
  blendMode(ADD);
  texture(causticTex);
  for (let k = 0; k < 2; k++) {
    const kk = (k === 0 ? 0.2 : 0.12) * (0.1 + 0.9 * day);
    tint(150 * kk, 210 * kk, 230 * kk);
    const sp = k === 0 ? 0.0032 : -0.0021;
    const sc = k === 0 ? 300 : 210;
    beginShape(TRIANGLE_STRIP);
    for (let z = -1900; z <= 1900; z += 80) {
      const c = cx(z), h = hw(z);
      const v = z / sc - frameCount * sp;
      vertex(c - h, -0.9 - k * 0.2, z, 0, v);
      vertex(c + h, -0.9 - k * 0.2, z, 1, v);
    }
    endShape();
  }
  tint(255); // p5 1.9 的 3D 模式不能用 noTint()，會出錯
  blendMode(BLEND);

  // 水面：顏色很淡，看得到底下的石頭與海玻璃
  fill(mixNight(92, 110, 14), mixNight(150, 110, 30), mixNight(150, 132, 46), lerp(96, 175, night));
  beginShape(TRIANGLE_STRIP);
  for (let z = -1900; z <= 1900; z += 80) {
    const c = cx(z), h = hw(z);
    vertex(c - h, -1.6, z);
    vertex(c + h, -1.6, z);
  }
  endShape();

  // 順著水流漂的細碎反光
  for (let k = 0; k < 18; k++) {
    const z = ((k * 211 + frameCount * 1.1) % 3800) - 1900;
    const x = cx(z) + (((k * 37) % 100) - 50) * 1.3;
    push();
    translate(x, -2, z);
    rotateX(HALF_PI);
    fill(235, 248, 250, lerp(46, 26, night));
    ellipse(0, 0, 2.5, 22);
    pop();
  }
  drawingContext.depthMask(true);
}

// 林冠、光柱、光斑、孢子、粒子：都是半透明或發光的東西，放在不透明的世界之後畫
function drawAtmosphere() {
  noLights();
  drawingContext.depthMask(false);

  // 林冠
  push();
  translate(0, CANOPY_Y, 0);
  rotateX(HALF_PI);
  const ck = mixNight(1, 0.75, 0.16);
  tint(255 * ck, 255 * ck, 255 * ck);
  texture(canopyTex);
  plane(6000, 6000);
  tint(255); // p5 1.9 的 3D 模式不能用 noTint()，會出錯
  pop();

  blendMode(ADD);

  // 光柱：從林冠空隙順著太陽（或月亮）的方向斜斜落下
  const s = sunPos(), m = moonPos();
  const useMoon = night > 0.5;
  const src = useMoon ? m : s;
  const up = constrain(-src.y / 500, 0, 1);
  const beamK = useMoon ? night * up * 0.12 : (1 - night) * up * 0.42;
  const fleckK = useMoon ? night * up * 0.1 : (1 - night) * up * 0.4;
  const sl = Math.hypot(src.x, src.y, src.z) || 1;
  let dx = -src.x / sl, dy = Math.max(0.35, -src.y / sl), dz = -src.z / sl;
  const tanMax = 0.65;
  const hl = Math.hypot(dx, dz) / dy;
  if (hl > tanMax) { dx *= tanMax / hl; dz *= tanMax / hl; }
  const offX = (dx / dy) * -CANOPY_Y, offZ = (dz / dy) * -CANOPY_Y;
  shaft.offX = offX; shaft.offZ = offZ; shaft.k = useMoon ? 0 : (1 - night) * up;
  const tone = useMoon ? [150, 180, 255] : [mixNight(255, 255, 255), mixNight(226, 170, 200), mixNight(160, 110, 255)];

  if (beamK > 0.01) {
    textureMode(NORMAL);
    texture(shaftTex);
    tint(tone[0] * beamK, tone[1] * beamK, tone[2] * beamK);
    beginShape(TRIANGLES);
    for (const g of canopyGaps) {
      const wob = Math.sin(frameCount * 0.004 + g.ph);
      const ax = g.x, ay = CANOPY_Y + 40, az = g.z;
      const bx = g.x + offX, by = 0, bz = g.z + offZ;
      // 讓光柱永遠「面向」鏡頭：取光柱方向與視線的外積當寬度方向
      const vx = ex - (ax + bx) / 2, vz = ez - (az + bz) / 2;
      const axX = bx - ax, axY = by - ay, axZ = bz - az;
      let rx = axY * vz - axZ * 0, ry = axZ * vx - axX * vz, rz = axX * 0 - axY * vx;
      const rl = Math.hypot(rx, ry, rz) || 1;
      rx /= rl; ry /= rl; rz /= rl;
      const w0 = g.w * 0.5 * (1 + 0.1 * wob), w1 = g.w * 0.75;
      vertex(ax - rx * w0, ay - ry * w0, az - rz * w0, 0, 0);
      vertex(ax + rx * w0, ay + ry * w0, az + rz * w0, 1, 0);
      vertex(bx + rx * w1, by + ry * w1, bz + rz * w1, 1, 1);
      vertex(ax - rx * w0, ay - ry * w0, az - rz * w0, 0, 0);
      vertex(bx + rx * w1, by + ry * w1, bz + rz * w1, 1, 1);
      vertex(bx - rx * w1, by - ry * w1, bz - rz * w1, 0, 1);
    }
    endShape();
  }

  // 地面光斑：光柱落地的位置＋周圍隨風游移的小光點
  if (fleckK > 0.01) {
    texture(softTex);
    tint(tone[0] * fleckK, tone[1] * fleckK * 0.94, tone[2] * fleckK * 0.78);
    beginShape(TRIANGLES);
    for (const d of dapples) {
      const g = canopyGaps[d.gi];
      const t = frameCount * 0.004 * d.sp + d.ph;
      const x = g.x + offX + d.ox + Math.sin(t) * 16;
      const z = g.z + offZ + d.oz + Math.cos(t * 0.8) * 12;
      const r = d.r * (0.85 + 0.15 * Math.sin(t * 2.3));
      const y = -0.7 - (onStream(x, z) ? 1.2 : 0);
      vertex(x - r, y, z - r, 0, 0); vertex(x + r, y, z - r, 1, 0); vertex(x + r, y, z + r, 1, 1);
      vertex(x - r, y, z - r, 0, 0); vertex(x + r, y, z + r, 1, 1); vertex(x - r, y, z + r, 0, 1);
      d.wx = x; d.wz = z; d.wr = r;
    }
    endShape();
  }

  // 溪面的薄霧（清晨與夜裡比較明顯）
  const mistK = 0.05 + 0.08 * night;
  texture(softTex);
  tint(150 * mistK, 175 * mistK, 175 * mistK);
  beginShape(TRIANGLES);
  for (let k = 0; k < 8; k++) {
    const z = -900 + k * 260 + Math.sin(frameCount * 0.002 + k) * 60;
    const x = cx(z) + Math.sin(frameCount * 0.003 + k * 2) * 30;
    const r = 150, y = -14 - (k % 3) * 6;
    vertex(x - r, y, z - r, 0, 0); vertex(x + r, y, z - r, 1, 0); vertex(x + r, y, z + r, 1, 1);
    vertex(x - r, y, z - r, 0, 0); vertex(x + r, y, z + r, 1, 1); vertex(x - r, y, z + r, 0, 1);
  }
  endShape();
  tint(255); // p5 1.9 的 3D 模式不能用 noTint()，會出錯

  // 夜裡：月光在溪面上的倒影＋海玻璃的反光
  if (night > 0.01) {
    const mz = constrain(tz + m.z * 0.25, -1500, 1500);
    const wob = 1 + 0.06 * Math.sin(frameCount * 0.02);
    for (let k = 0; k < 2; k++) {
      push();
      translate(cx(mz), -2.1, mz);
      rotateX(HALF_PI);
      fill(180, 212, 255, (9 - k * 3) * night);
      ellipse(0, 0, hw(mz) * (1.2 + k * 0.8) * wob, 1500);
      pop();
    }
    for (let i = 0; i < glass.length; i++) {
      const g = glass[i];
      if (!g.landmark && i % 2 !== 0) continue;
      const vx = ex - g.x, vy = ey + 0.8, vz = ez - g.z;
      const vl = Math.hypot(vx, vy, vz) || 1;
      const gx = m.x - g.x, gy = m.y + 0.8, gz = m.z - g.z;
      const gl = Math.hypot(gx, gy, gz) || 1;
      const sp = Math.pow(Math.max(0, (vx * gx + vy * gy + vz * gz) / (vl * gl)), 6);
      if (sp > 0.02) {
        push();
        translate(g.x, -1.8, g.z);
        fill(205, 228, 255, 190 * night * sp);
        sphere(g.r * 0.9, 6, 5);
        pop();
      }
    }
  }

  // 地面小菇與母樹苔花的冷光（M1：夜裡真菌的 530nm 綠光）
  for (const s2 of shrooms) {
    const a = 6 + 26 * night;
    push();
    translate(s2.x, -1.4, s2.z);
    rotateX(HALF_PI);
    fill(120, 230, 170, a);
    circle(0, 0, s2.s * 8);
    pop();
  }
  for (const f of fungi) {
    if (f.hl > 0.05) {
      push();
      translate(...fpos(f));
      fill(140, 255, 170, min(50, 16 * f.hl * (1 + 1.3 * night)));
      sphere(20 + 4 * Math.sin(frameCount * 0.05), 7, 5);
      pop();
    }
  }
  for (const d of drops) {
    if (night < 0.2) continue;
    push();
    translate(...dpos(d));
    fill(255, 190, 80, 22 * night * d.s);
    sphere(10, 6, 4);
    pop();
  }

  // 火花
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s2 = sparks[i];
    s2.x += s2.vx; s2.y += s2.vy; s2.z += s2.vz;
    s2.vy += 0.012; s2.vx *= 0.97; s2.vz *= 0.97; s2.life -= 0.016;
    if (s2.life <= 0) { sparks.splice(i, 1); continue; }
    push();
    translate(s2.x, s2.y, s2.z);
    fill(s2.c[0], s2.c[1], s2.c[2], 235 * s2.life);
    sphere(s2.r * s2.life, 5, 4);
    pop();
  }

  push();
  // 孢子：白天是光柱裡的細塵，夜裡是淡綠的發光孢子
  stroke(mixNight(255, 255, 160), mixNight(244, 214, 255), mixNight(214, 170, 190), mixNight(70, 90, 170));
  strokeWeight(mixNight(2.2, 2.4, 2.8));
  beginShape(POINTS);
  for (const p of spores) {
    p.x += Math.sin(frameCount * 0.01 + p.ph) * 0.22;
    p.y += Math.cos(frameCount * 0.013 + p.ph) * 0.14 - 0.03;
    p.z += Math.cos(frameCount * 0.009 + p.ph) * 0.22;
    if (p.y < -560) p.y = -10;
    if (p.y > -6) p.y = -540;
    vertex(p.x, p.y, p.z);
  }
  endShape();

  strokeWeight(5);
  for (let i = flow.length - 1; i >= 0; i--) {
    const q = flow[i];
    const tgt = q.target || creatures[0];
    if (!tgt) { flow.splice(i, 1); continue; }
    q.x += (tgt.x - q.x) * 0.11;
    q.y += (tgt.y - q.y) * 0.11;
    q.z += (tgt.z - q.z) * 0.11;
    if (Math.hypot(tgt.x - q.x, tgt.y - q.y, tgt.z - q.z) < 12) { flow.splice(i, 1); continue; }
    stroke(q.c[0], q.c[1], q.c[2], 220);
    point(q.x, q.y, q.z);
  }

  noFill();
  strokeWeight(1.6);
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.t += 0.02;
    if (r.t > 1) { ripples.splice(i, 1); continue; }
    const col = r.water ? [200, 240, 250] : [190, 230, 190];
    stroke(col[0], col[1], col[2], 170 * (1 - r.t));
    push();
    translate(r.x, -2.8, r.z);
    rotateX(HALF_PI);
    circle(0, 0, 10 + r.t * 80);
    pop();
  }
  pop();

  blendMode(BLEND);
  for (let i = leaves.length - 1; i >= 0; i--) {
    const l = leaves[i];
    l.y += l.vy;
    l.x += Math.sin(frameCount * 0.05 + l.ph) * 0.8;
    if (l.y > -2) { leaves.splice(i, 1); continue; }
    push();
    translate(l.x, l.y, l.z);
    rotateX(frameCount * 0.05 + l.ph);
    rotateZ(frameCount * 0.03 + l.ph);
    fill(l.c[0], l.c[1], l.c[2]);
    plane(11, 6);
    pop();
  }
  drawingContext.depthMask(true);
}

// 空氣透視：以鏡頭為中心套幾層半透明的「霧筒」，越遠的東西蓋到越多層，就越淡、越融進霧色。
// （p5 沒有內建霧，這是用幾何做出來的近似）
const FOG_R = [500, 850, 1200, 1600, 2000, 2400, 2800, 3300];
function drawFog() {
  noLights();
  drawingContext.depthMask(false);
  const h = hazeColor();
  const k = mixNight(1, 1.05, 1.2);
  for (let i = 0; i < FOG_R.length; i++) {
    const r = FOG_R[i];
    // 越外圈越濃：近的東西只淡一點點，遠的幾乎融進霧裡
    fill(h[0], h[1], h[2], (22 + i * 6) * k);
    push();
    translate(ex, -800, ez);
    cylinder(r, 3600, 28, 1, false, false);
    pop();
  }
  drawingContext.depthMask(true);
}
