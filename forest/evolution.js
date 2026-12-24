// ============================================================================
// 晶靈樹醫的森林 — 族群與演化 evolution.js（M4 補做）
//
// 三件事串成一條線：
//   1. 突變：森林裡的真菌分成幾個「菌種」，長在哪裡就吸收了哪裡的環境
//      （溪水、光斑、鈦環遺跡，都是 M1 世界觀的五個參數之一）。
//      樹醫用體表吸收真菌（M2 第 3 欄），菌種偶爾會把自己的特性寫進牠的晶核。
//   2. 遺傳：兩隻常常互相分光的樹醫，身體夠健康時會一起回到母樹根洞產下露卵
//      （M2 第 5 欄）。孩子的每一個基因，隨機從兩隻親代的其中一隻拿一份（牠們沒有性別，兩隻是平等的）。
//   3. 演化：基因有好處也有代價。越適應這片森林的，越少散成霧、越常有力氣繁殖，
//      牠的基因就會在族群裡越來越多。這件事沒有寫死在程式裡，是森林自己跑出來的。
//
// 晶核＝牠的遺傳記憶：散成霧再重生時，晶核還在，所以突變會跟著到下一生。
// 網址加 ?evo 會把突變與繁殖加快（簡報示範用），加 ?fresh 會清掉這台電腦的演化紀錄。
// ============================================================================

const EVO_FAST = /evo/.test(location.search);
const EVO_SPEED = EVO_FAST ? 12 : 1;

// ---------- 菌種：長在哪裡，就帶著哪裡的環境 ----------
//   cap＝菌蓋顏色、rim＝菌緣顏色、gene＝會引起哪一種突變
const STRAINS = {
  common: { label: '層孔菌', cap: [150, 104, 70], rim: [226, 204, 160], gene: null,
    where: '一般的木腐真菌，吃了只會飽' },
  stream: { label: '溪苔菌', cap: [88, 132, 122], rim: [196, 230, 216], gene: 'hydro',
    where: '長在溪邊的樹上，吸了弱鹼富鈣的溪水（M1：水與化學物質）' },
  sun:    { label: '光斑菌', cap: [184, 140, 62], rim: [248, 222, 150], gene: 'lumen',
    where: '長在樹幹高處，天天被林冠縫隙的光斑照著（M1：光照條件）' },
  relic:  { label: '鈦鏽菌', cap: [122, 112, 120], rim: [204, 200, 210], gene: 'shell',
    where: '長在鈦環遺跡旁，菌絲裡積了金屬離子（M1：殘留的人造物）' }
};

// ---------- 基因：每一個都有好處，也有代價 ----------
//   數值 0～1：0＝沒有，1＝完全表現。一次突變大約加 0.25
const GENES = {
  hydro: { label: '保水膜', strain: 'stream', good: '水分蒸散慢一半，比較不會在光柱下乾掉', cost: '身體帶一點溪水的青色', tint: [204, 236, 230] },
  lumen: { label: '亮核',   strain: 'sun',    good: '核心更亮，用光換蜜露時換得更多',       cost: '平常消耗的能量變快' },
  shell: { label: '硬膜',   strain: 'relic',  good: '有機會擋下落下的枝幹',                 cost: '身體變重，飛得比較慢', tint: [224, 222, 236] }
};
const GENE_KEYS = Object.keys(GENES);
const MUT_RATE = 0.0008;   // 吃菌的每一幀，被菌種改寫的機率（一頓飯大約 180 幀，約一成多的機會）
const FEED_MUT = 0.3;      // 訪客親手餵的那一口，機率比較高

// 鈦環遺跡的位置（world.js 的 buildRelic）
const RELIC = { x: R + 52, z: 34 };

// ---------- 繁殖 ----------
const MAX_BROOD = 4;              // 森林裡最多住幾隻「森林自己生的」孩子（顧及效能）
const BROOD_KEY = 'pippa-forest-brood-v1';
const GENE_KEY = 'pippa-forest-genes-v1';
const LAY_HATCH = 600;            // 露卵產下後多久破卵（約 10 秒，兩隻親代會在旁邊守著）
const NEST_GIVEUP = 2400;         // 40 秒還沒一起回到根洞，就算了
let nextBreedF = 0;
const evoEvents = [];             // 族群紀錄裡「最近發生的事」

function scheduleBreed(soon = false) {
  const base = soon ? random(500, 900) : random(3000, 5400); // 平常大約 50～90 秒一次機會
  nextBreedF = frameCount + Math.floor(base / (EVO_FAST ? 6 : 1));
}

function evoNote(text) {
  evoEvents.unshift({ text, when: night > 0.75 ? '夜' : night > 0.25 ? '黃昏' : '白晝' });
  evoEvents.length = Math.min(evoEvents.length, 6);
  logEvent(text);
  evoDirty = true;
}

// ============================================================================
// 1. 菌種：開場時依真菌長的位置決定（地形是固定亂數，所以每次都一樣）
// ============================================================================
function assignStrains() {
  const info = fungi.map((f) => {
    const p = fpos(f);
    return { f, dS: Math.abs(p[0] - cx(p[2])), dR: Math.hypot(p[0] - RELIC.x, p[2] - RELIC.z), h: f.h };
  });
  for (const o of info) o.f.strain = 'common';
  const take = (key, sorted, n) => sorted.filter((o) => o.f.strain === 'common').slice(0, n).forEach((o) => { o.f.strain = key; });
  take('relic', info.slice().sort((a, b) => a.dR - b.dR), 2);   // 離遺跡最近的兩處
  take('stream', info.slice().sort((a, b) => a.dS - b.dS), 3);  // 離溪最近的三處
  take('sun', info.slice().sort((a, b) => b.h - a.h), 3);       // 長得最高的三處
}

const strainOf = (f) => STRAINS[f && f.strain] || STRAINS.common;

// ============================================================================
// 2. 突變
// ============================================================================
// 吃菌的每一幀都會呼叫（creature.js）；byVisitor＝訪客點菇餵的那一口
function eatStrain(c, f, byVisitor = false) {
  const st = strainOf(f);
  if (!st.gene) return;
  const chance = byVisitor ? Math.min(1, FEED_MUT * EVO_SPEED) : MUT_RATE * EVO_SPEED;
  if (c.genes[st.gene] >= 1 || random() >= chance) return;
  mutate(c, st.gene, f);
}

function mutate(c, key, f) {
  const G = GENES[key];
  const before = c.genes[key];
  c.genes[key] = Math.min(1, +(before + random(0.18, 0.3)).toFixed(2));
  c.mutations = (c.mutations || 0) + 1;
  c.react = 60;
  speak(c, 'joy', 0.6);
  const col = f ? strainOf(f).rim : [220, 240, 230];
  for (let i = 0; i < 22; i++) {
    const a = random(TWO_PI), s = random(0.6, 2);
    sparks.push({ x: c.x, y: c.y, z: c.z, vx: Math.cos(a) * s, vy: random(-1.8, -0.3), vz: Math.sin(a) * s, life: 1.1, r: random(1.4, 2.6), c: [...col] });
  }
  const st = STRAINS[G.strain].label;
  evoNote(before === 0
    ? `${c.name} 吃了${st}，晶核被改寫了：長出「${G.label}」（突變）`
    : `${c.name} 又吃了${st}，「${G.label}」變得更明顯了`);
  saveLineage();
}

// 硬膜擋落木（life.js 在枝幹砸到時先問這裡）
function shellSaves(c) {
  const g = c.genes ? c.genes.shell : 0;
  if (typeof Demo !== 'undefined' && Demo.on) return false; // 示範「被砸中」那一步要照劇本走
  if (g <= 0 || random() > g * 0.75) return false;
  c.curl = 1;
  c.react = 40;
  c.vy += 1.5;
  for (let i = 0; i < 16; i++) {
    const a = random(TWO_PI), s = random(0.8, 2.2);
    sparks.push({ x: c.x, y: c.y, z: c.z, vx: Math.cos(a) * s, vy: random(-1.4, -0.2), vz: Math.sin(a) * s, life: 0.9, r: random(1.4, 2.4), c: [210, 208, 220] });
  }
  evoNote(`${c.name} 的硬膜擋住了落下的枝幹，只是被震暈了一下`);
  return true;
}

// ============================================================================
// 3. 繁殖與遺傳
// ============================================================================
const bondOf = (a, b) => (a.bonds[b.name] || 0);
const healthy = (c) => c.alive && !c.nesting && !c.gift && c.breedCD <= 0 && c.en > 0.6 && c.hyd > 0.45 && c.grow >= 1 &&
  !(c.id === selectedId && isGuiding());

// 找一對：彼此交換過光（或剛好在附近）、兩隻都健康
function findPair() {
  const list = creatures.filter(healthy);
  let best = null, bs = -1;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      const bond = bondOf(a, b);
      if (!bond && d > 200) continue;
      const score = bond * 2 + (a.en + b.en) + (a.hyd + b.hyd) - d / 400;
      if (score > bs) { bs = score; best = [a, b]; }
    }
  }
  return best;
}

function startNesting(a, b) {
  const pair = { a, b, phase: 'go', t: 0, child: null };
  a.nesting = pair;
  b.nesting = pair;
  a.curl = b.curl = 0;
  logEvent(`${a.name} 和 ${b.name} 一起飛回母樹的根洞`);
  return pair;
}

function endNesting(pair) {
  for (const c of [pair.a, pair.b]) {
    if (c.nesting === pair) c.nesting = null;
    c.breedCD = 3600 / (EVO_FAST ? 6 : 1); // 一分鐘內不會再生
  }
}

// 產卵時，兩隻親代各自要停在根洞的哪裡
function nestSpotFor(c) {
  const p = c.nesting;
  const side = p.a === c ? 1 : -1;
  const o = p.child || NEST;
  return { x: o.x + side * 26, y: (p.child ? p.child.y : NEST.y) - 30, z: o.z - side * 12 };
}

// creature.js 的自主行為會問這裡：正在回巢的話，往哪裡飛
function nestSteer(c) {
  const g = nestSpotFor(c);
  const dx = g.x - c.x, dy = g.y - c.y, dz = g.z - c.z;
  const d = Math.hypot(dx, dy, dz) || 1;
  const k = d > 30 ? 0.3 : -0.02;
  // 守著露卵的時候，用觸鬚輕輕扇動（M2：兩隻一起照護，維持濕度）
  if (c.nesting.phase === 'tend' && frameCount % 24 === 0 && c.nesting.child) {
    flow.push({ x: c.x, y: c.y, z: c.z, target: c.nesting.child, c: [...c.coreColor] });
  }
  return [(dx / d) * k, (dy / d) * k, (dz / d) * k];
}

function updatePairs() {
  const pairs = new Set(creatures.map((c) => c.nesting).filter(Boolean));
  for (const p of pairs) {
    p.t++;
    if (p.phase === 'go') {
      if (!p.a.alive || !p.b.alive || p.t > NEST_GIVEUP) { endNesting(p); continue; }
      const near = (c) => { const g = nestSpotFor(c); return Math.hypot(g.x - c.x, g.y - c.y, g.z - c.z) < 55; };
      if (near(p.a) && near(p.b)) {
        p.child = layEgg(p.a, p.b);
        p.phase = 'tend';
        p.t = 0;
      }
    } else if (p.phase === 'tend') {
      if (!p.child || p.child.hatchT <= 0 || p.t > LAY_HATCH + 200) endNesting(p);
    }
  }
}

const pickOne = (x, y) => (random() < 0.5 ? x : y);

// 孩子的名字：兩隻親代的名字裡各拿一個字
//   名字不能跟森林裡的誰重複（分光的紀錄是用名字記的），重複就換一種組法
function childName(a, b) {
  const s1 = shortName(a)[0], s2 = shortName(b)[0];
  const taken = new Set([...creatures.map((c) => c.name), ...loadBrood().map((g) => g.name)]);
  const tries = [s1 === s2 ? '小' + s1 : s1 + s2, s2 + s1, '小' + s1, '小' + s2];
  for (let i = 0; i < 12; i++) tries.push(pickOne(s1, s2) + pick(NAME_SYL));
  return tries.find((n) => !taken.has(n)) || s1 + s2 + (taken.size + 1);
}

function newId() {
  const ids = [299, ...creatures.map((c) => c.id), ...loadGuests().map((g) => g.id || 0), ...loadBrood().map((g) => g.id || 0)];
  return Math.max(...ids) + 1;
}

// ★ 遺傳：每一個基因，隨機從兩隻親代的其中一隻拿一份，再加上一點點自然的誤差
function inheritGenes(a, b) {
  const g = {};
  for (const k of GENE_KEYS) {
    const v = pickOne(a.genes[k], b.genes[k]) + randomGaussian(0, 0.03);
    g[k] = +constrain(v, 0, 1).toFixed(2);
    if (g[k] < 0.05) g[k] = 0;
  }
  return g;
}

function layEgg(a, b) {
  // 森林住滿了：最早出生的孩子長大了，順著溪流去找自己的那棵樹（M2：一樹一園丁）
  const brood = loadBrood();
  while (brood.length >= MAX_BROOD) {
    const old = brood.shift();
    const c = creatures.find((x) => x.id === old.id);
    if (c && c.alive && c.state !== 'leaving') {
      c.leave();
      evoNote(`${old.name} 長大了，順著溪流去找自己的那棵樹`);
    } else if (c) {
      releaseNestSlot(c);
      creatures.splice(creatures.indexOf(c), 1);
    }
  }

  const gen = Math.max(a.gen, b.gen) + 1;
  const mix = random(0.3, 0.7);
  const rec = {
    id: newId(),
    name: childName(a, b),
    creator: `${shortName(a)} × ${shortName(b)}`,
    parents: [shortName(a), shortName(b)],
    bodyColor: a.bodyColor.map((v, i) => Math.round(lerp(v, b.bodyColor[i], mix))),
    coreColor: [...pickOne(a.coreColor, b.coreColor)],
    face: { eyes: pickOne(a.face.eyes, b.face.eyes), mouth: pickOne(a.face.mouth, b.face.mouth), blush: pickOne(a.face.blush, b.face.blush) },
    voice: { kind: pickOne(a.voice.kind, b.voice.kind), pitch: Math.round((a.voice.pitch + b.voice.pitch) / 2) + 1 },
    trait: pickOne(a.trait, b.trait),
    size: +constrain(((a.size + b.size) / 2) * random(0.94, 1.04), 0.65, 0.95).toFixed(2),
    home: {
      x: (a.home.x + b.home.x) / 2 + random(-60, 60),
      y: constrain((a.home.y + b.home.y) / 2, -200, -40),
      z: (a.home.z + b.home.z) / 2 + random(-60, 60)
    },
    genes: inheritGenes(a, b),
    gen, born: Date.now()
  };
  brood.push(rec);
  saveBrood(brood);

  const c = broodToCreature(rec, { hatchT: LAY_HATCH, en: 0.6 });
  const spot = nestSlotPos(takeNestSlot(c));
  c.x = spot.x; c.y = spot.y; c.z = spot.z;
  creatures.push(c);
  a.en -= 0.2;
  b.en -= 0.2;
  speak(a, 'joy', 0.6);
  const got = GENE_KEYS.filter((k) => rec.genes[k] > 0).map((k) => GENES[k].label);
  evoNote(`${a.name} 和 ${b.name} 在根洞產下了一顆露卵：${rec.name}，第 ${gen} 代` +
    (got.length ? `（遺傳到${got.join('、')}）` : ''));
  return c;
}

// ============================================================================
// 4. 存檔：突變寫在晶核裡，重新整理網頁也還在
// ============================================================================
function loadBrood() {
  try {
    const list = JSON.parse(localStorage.getItem(BROOD_KEY) || '[]');
    return Array.isArray(list) ? list.filter((g) => g && typeof g.name === 'string' && Array.isArray(g.bodyColor)) : [];
  } catch (e) { return []; }
}
function saveBrood(list) {
  try { localStorage.setItem(BROOD_KEY, JSON.stringify(list)); } catch (e) {}
}
function forgetBrood(id) {
  const list = loadBrood();
  if (list.some((g) => g.id === id)) saveBrood(list.filter((g) => g.id !== id));
}

function broodToCreature(g, extra = {}) {
  return new Creature({
    id: g.id, name: g.name, creator: g.creator,
    bodyColor: g.bodyColor, coreColor: g.coreColor, glowPower: 0.95,
    size: g.size || 0.8, trait: TRAITS[g.trait] ? g.trait : 'curious',
    face: g.face, voice: g.voice, home: g.home,
    genes: g.genes, gen: g.gen || 2, parents: g.parents,
    ...extra
  });
}

function saveLineage() {
  const brood = loadBrood();
  const map = {};
  for (const c of creatures) {
    const rec = brood.find((g) => g.id === c.id);
    if (rec) rec.genes = { ...c.genes };
    else map[c.id] = { genes: c.genes, mutations: c.mutations || 0 };
  }
  saveBrood(brood);
  try { localStorage.setItem(GENE_KEY, JSON.stringify(map)); } catch (e) {}
}

// setup 時呼叫（在原本五隻與訪客的生物都放進森林之後）
function restoreLineage() {
  if (/fresh/.test(location.search)) {
    try { localStorage.removeItem(BROOD_KEY); localStorage.removeItem(GENE_KEY); } catch (e) {}
  }
  let map = {};
  try { map = JSON.parse(localStorage.getItem(GENE_KEY) || '{}') || {}; } catch (e) {}
  for (const c of creatures) {
    const m = map[c.id];
    if (m && m.genes) {
      for (const k of GENE_KEYS) c.genes[k] = constrain(+m.genes[k] || 0, 0, 1);
      c.mutations = m.mutations || 0;
    }
  }
  for (const g of loadBrood()) creatures.push(broodToCreature(g));
}

// ============================================================================
// 5. 每一幀（sketch.js 的 updateWorld 呼叫）
// ============================================================================
function updateEvolution() {
  if (nextBreedF === 0) scheduleBreed(EVO_FAST);
  if (frameCount >= nextBreedF && !designerOpen && !(typeof Demo !== 'undefined' && Demo.on)) {
    const pair = findPair();
    if (pair) { startNesting(pair[0], pair[1]); scheduleBreed(); }
    else scheduleBreed(true); // 現在沒有合適的一對，過一陣子再看
  }
  updatePairs();
  if (evoOpen && frameCount % 30 === 0) evoDirty = true;
  if (evoDirty) renderEvo();
}

// ============================================================================
// 6. 介面：觀察卡上的一行，和「族群」紀錄頁
// ============================================================================
const dots = (v) => { const n = Math.round(v * 4); return '●'.repeat(n) + '○'.repeat(4 - n); };

// 觀察卡上：第幾代、親代是誰、帶著哪些基因
function geneLine(c) {
  const parts = [`第 ${c.gen} 代` + (c.parents ? `（${c.parents.join(' × ')} 的孩子）` : '')];
  const got = GENE_KEYS.filter((k) => c.genes[k] > 0);
  parts.push(got.length ? got.map((k) => `${GENES[k].label} ${dots(c.genes[k])}`).join('　') : '還沒有突變');
  return parts.join(' · ');
}

let evoOpen = false, evoDirty = true;

function toggleEvo(show = !evoOpen) {
  evoOpen = show;
  const box = document.getElementById('evo');
  if (!box) return;
  box.hidden = !show;
  const b = document.getElementById('evoBtn');
  if (b) b.classList.toggle('on', show);
  evoDirty = true;
}

function renderEvo() {
  evoDirty = false;
  if (!evoOpen) return;
  const box = document.getElementById('evo');
  if (!box) return;
  const living = creatures.filter((c) => c.state !== 'leaving' && !c.gone);
  const n = living.length || 1;
  const maxGen = living.reduce((m, c) => Math.max(m, c.gen), 1);
  document.getElementById('evoSum').textContent =
    `森林裡有 ${living.length} 隻樹醫，最年輕的是第 ${maxGen} 代 · ${fungi.length} 處菌落`;

  // 每個基因：幾隻帶著、族群平均表現多少
  const gl = document.getElementById('evoGenes');
  gl.textContent = '';
  for (const k of GENE_KEYS) {
    const G = GENES[k];
    const carriers = living.filter((c) => c.genes[k] > 0);
    const avg = living.reduce((s, c) => s + c.genes[k], 0) / n;
    const row = document.createElement('div');
    row.className = 'gene';
    const st = STRAINS[G.strain];
    row.innerHTML = '<div class="g-head"><b></b><span></span></div><div class="bar"><i></i></div><p></p>';
    row.querySelector('b').textContent = G.label;
    row.querySelector('span').textContent = `${carriers.length} / ${living.length} 隻帶著`;
    const bar = row.querySelector('i');
    bar.style.width = (avg * 100).toFixed(1) + '%';
    bar.style.background = `rgb(${st.rim.join(',')})`;
    row.querySelector('p').textContent = `吃${st.label}可能突變 · 好處：${G.good} · 代價：${G.cost}`;
    gl.append(row);
  }

  // 菌種分布（菌種會被樹醫帶到別棵樹上，分布會一直變）
  const sl = document.getElementById('evoStrains');
  sl.textContent = '';
  for (const [key, st] of Object.entries(STRAINS)) {
    const k = fungi.filter((f) => (f.strain || 'common') === key).length;
    const s = document.createElement('span');
    s.style.setProperty('--dot', `rgb(${st.cap.join(',')})`);
    s.title = st.where;
    s.textContent = `${st.label} ${k}`;
    sl.append(s);
  }

  const ol = document.getElementById('evoLog');
  ol.textContent = '';
  if (!evoEvents.length) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = '還沒有發生什麼事。試試看點溪邊、樹頂或遺跡旁的菇餵牠們。';
    ol.append(li);
  }
  for (const e of evoEvents) {
    const li = document.createElement('li');
    const w = document.createElement('span');
    w.textContent = e.when;
    li.append(w, document.createTextNode(' ' + e.text));
    ol.append(li);
  }
}

// 外觀：基因會讓身體顏色稍微改變（沒有突變的時候，跟原本完全一樣）
function geneBodyColor(c) {
  let col = c.bodyColor;
  for (const k of ['hydro', 'shell']) {
    const v = c.genes[k];
    if (v > 0) col = col.map((x, i) => lerp(x, GENES[k].tint[i], 0.45 * v));
  }
  return col;
}

document.getElementById('evoBtn')?.addEventListener('click', () => toggleEvo());
document.getElementById('evoClose')?.addEventListener('click', () => toggleEvo(false));
