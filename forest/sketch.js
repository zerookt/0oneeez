// ============================================================================
// 晶靈樹醫的森林 — M5 棲地　主程式 sketch.js
//
// 檔案分工：
//   world.js     棲地：地形、母樹、清溪、林冠、光斑、霧
//   creature.js  生物：Creature 類別（外觀、能量、個性）
//   sketch.js    這裡：setup／draw、鏡頭、操作方式、畫面上的介面
// ============================================================================

const NIGHT0 = /night/.test(location.search);
const DUSK0 = /dusk/.test(location.search);
const SHOT = /shot/.test(location.search);
const CYCLE = 90; // 一整天幾秒

let night = DUSK0 ? 0.5 : NIGHT0 ? 1 : 0;
let nightLock = NIGHT0 ? 1 : DUSK0 ? 0.5 : null;

// 個性
const TRAITS = {
  guide:   { label: '活潑領航', desc: '沿著清溪與林間巡遊，會帶動附近同伴一起滑翔' },
  sleepy:  { label: '慵懶愛睡', desc: '縮在樹根陰影打盹，被同伴靠近叫醒時會伸懶腰' },
  curious: { label: '好奇親人', desc: '看見附近有生物就主動飛過去打招呼、繞圈觀察' },
  healer:  { label: '溫柔樹醫', desc: '特別照顧真菌與虛弱的同伴，會主動分享核心微光' },
  shy:     { label: '害羞內向', desc: '有誰靠太近就悄悄退開，安靜時會吐出微光泡泡' }
};

const creatures = [];

// ---------- 鏡頭 ----------
// 鏡頭繞著一個「注視點」(tx,ty,tz) 轉；yaw＝左右角度、pitch＝俯仰、camD＝距離
let yaw = 0.68, pitch = 0.2, camD = 420;
let tx = 180, ty = -105, tz = 90;
let ex = 0, ey = 0, ez = 0;
let shake = 0;
const VIEW0 = { tx: 180, ty: -105, tz: 90, yaw: 0.68, pitch: 0.2, camD: 420 };

// ---------- 觀察與操控 ----------
let selectedId = null;
let guideUntil = 0;     // 在這一幀之前，被選的生物聽你的；之後牠回去過自己的生活
let faceCam = false;
let globalQuakeT = 0;
let showDebug = false, workMs = 0;

// 觸控用的虛擬方向鍵
const vin = { f: 0, b: 0, l: 0, r: 0, u: 0, d: 0 };

// ---------- 介面元素 ----------
const $ = (id) => document.getElementById(id);
const ui = {
  phase: $('phase'), fps: $('fps'), hint: $('hint'),
  card: $('card'), cName: $('cName'), cTrait: $('cTrait'), cStatus: $('cStatus'),
  cEn: $('cEn'), cMeta: $('cMeta'), cMode: $('cMode'),
  timeBtn: $('timeBtn'), helpBtn: $('helpBtn'), soundBtn: $('soundBtn'), intro: $('intro')
};

function getSelectedCreature() {
  return creatures.find((c) => c.id === selectedId) || null;
}
function isGuiding() {
  return !!getSelectedCreature() && frameCount < guideUntil;
}

// 用白話描述這隻生物「現在在做什麼」，讓觀眾看得懂牠的天性
function whatIsItDoing(c) {
  if (c.hatchT > 0) return '還在露卵裡，快要孵出來了';
  if (c.state === 'dying') return `${DEATH_TEXT[c.deathCause] || '散成了霧'}……`.replace(/^的/, '');
  if (c.state === 'seed') return c.stateT <= REACH_FRAMES ? '只剩下晶核。母樹的菌絲正從根洞伸過來接牠' : '晶核正沿著菌絲，被送回母樹的根洞';
  if (c.state === 'egg') return `在根洞的露卵裡重新凝聚（${Math.floor(c.eggP * 100)}%）· 點牠可以分一點光給牠`;
  if (globalQuakeT > 0) return '地在震動，牠把自己縮成一顆果凍球';
  if (branches.some((b) => b.state === 'warn' && b.t > 0 && Math.hypot(b.x - c.x, b.z - c.z) < b.len / 2 + 40)) return '頭上有枝幹要掉下來了！快帶牠飛開';
  if (c.dryT > 0) return '身體快乾掉了，撐不了多久';
  if (c.starveT > 0) return '核心的光熄了，撐不了多久';
  if (c.sun > 0.15 && c.hyd < 0.5) return '被光柱曬著，身體越來越乾';
  if (isGuiding() && c.id === selectedId) return c.hyd < 0.3 ? '好渴……帶牠去溪面補水吧' : '正跟著你的方向飛';
  if (c.hyd < 0.3 && c.hyd < c.en) return '好渴，正下降到溪面補水';
  if (c.en <= 0.05) return '光快熄了，幾乎沒有力氣動';
  if (c.en < 0.28) return '肚子餓了，正在找真菌吃';
  if (c.react > 0) return '被摸了一下，很開心';
  if (c.treatT > 0) return '正在把自己的光分給別人';
  switch (c.trait) {
    case 'sleepy': return c.curl > 0.35 ? '縮在樹根邊打瞌睡' : '剛被叫醒，伸個懶腰';
    case 'guide': return '沿著溪流巡遊';
    case 'healer':
      if (creatures.some((o) => o.state === 'egg')) return '去根洞照顧正在重生的露卵';
      return creatures.some((o) => o !== c && o.alive && o.en < 0.45) ? '去照顧虛弱的同伴' : '在母樹附近巡診';
    case 'shy': return '在遺跡附近躲躲藏藏';
    default: return '在林間閒晃，看看有沒有誰可以打招呼';
  }
}

function refreshCard() {
  const c = getSelectedCreature();
  if (!c) {
    ui.card.hidden = true;
    setHint();
    return;
  }
  ui.card.hidden = false;
  const tr = TRAITS[c.trait] || TRAITS.curious;
  ui.cName.textContent = c.name;
  ui.cTrait.textContent = tr.label;
  ui.cTrait.title = tr.desc;
  ui.cStatus.textContent = whatIsItDoing(c);
  const gone = !c.alive;
  if (c.state === 'egg') {
    // 露卵：第一條改成「凝聚」進度
    $('cEnLabel').textContent = '凝聚';
    ui.cEn.style.width = (c.eggP * 100).toFixed(1) + '%';
    ui.cEn.style.background = `rgb(${c.coreColor.join(',')})`;
  } else {
    $('cEnLabel').textContent = '核心光';
    const en = gone ? 0 : c.en;
    ui.cEn.style.width = (en * 100).toFixed(1) + '%';
    ui.cEn.style.background = en < 0.25 ? '#c9775f' : `rgb(${c.coreColor.join(',')})`;
  }
  $('cHydRow').hidden = gone;
  $('cHyd').style.width = (c.hyd * 100).toFixed(1) + '%';
  $('cHyd').style.background = c.hyd < 0.3 ? '#c9775f' : '#8fc7c9';
  ui.cMeta.textContent = `設計者：${c.creator} · 第 ${c.lives} 生`;
  ui.cMode.textContent = gone
    ? '牠現在沒辦法飛'
    : isGuiding() ? '你正帶著牠飛 · 放開按鍵幾秒後牠會自己生活' : '按 W A S D／方向鍵 帶牠飛';
  setHint();
}

function setHint() {
  if (!ui.hint) return;
  const sel = getSelectedCreature();
  const touch = matchMedia('(pointer: coarse)').matches;
  let t;
  if (designerOpen) {
    t = touch ? '點預覽中的牠可以聽牠的聲音 · 拖曳轉個角度看看' : '點預覽中的牠可以聽牠的聲音 · 拖曳畫面轉個角度看看 · Esc 取消';
  } else if (sel) {
    t = touch
      ? '用右下方向鍵帶牠飛 · 再點牠一下＝摸摸牠 · 點空地＝放開'
      : 'W S 前後 · A D／← → 左右 · ↑ ↓ 升降 · 再點牠＝摸摸牠 · Esc 放開';
  } else {
    t = touch
      ? '拖曳轉視角 · 點一隻生物觀察牠 · 點樹上的菇＝餵食'
      : '拖曳轉視角 · 滾輪遠近 · W A S D 走動 · 點一隻生物觀察牠 · 點樹上的菇＝餵食';
  }
  if (ui.hint.textContent !== t) ui.hint.textContent = t;
}

function selectCreature(c) {
  selectedId = c ? c.id : null;
  guideUntil = 0;
  if (c) camD = constrain(camD, 160, 340);
  refreshCard();
}

function cycleCreature(dir) {
  if (creatures.length === 0) return;
  const idx = creatures.findIndex((c) => c.id === selectedId);
  const next = creatures[(idx + dir + creatures.length) % creatures.length];
  selectCreature(next);
}

function toggleFace() {
  faceCam = !faceCam;
}

function cycleTime() {
  nightLock = nightLock === null ? 0 : nightLock === 0 ? 0.5 : nightLock === 0.5 ? 1 : null;
  ui.timeBtn.textContent = { null: '時間 · 自動', 0: '時間 · 白天', 0.5: '時間 · 黃昏', 1: '時間 · 夜晚' }[String(nightLock)];
  ui.timeBtn.classList.toggle('on', nightLock !== null);
}

function showIntro(show, remember = true) {
  ui.intro.hidden = !show;
  if (!show && remember) {
    try { localStorage.setItem('pippa-intro-seen', '1'); } catch (e) {}
  }
}

// 森林日誌：右下角出現一行字，過一陣子淡出
function logEvent(text) {
  const box = $('log');
  if (!box) return;
  const li = document.createElement('li');
  const when = document.createElement('span');
  when.textContent = night > 0.75 ? '夜' : night > 0.25 ? '黃昏' : '白晝';
  li.appendChild(when);
  li.appendChild(document.createTextNode(' ' + text));
  box.prepend(li);
  while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => li.classList.add('fade'), 14000);
  setTimeout(() => li.remove(), 16000);
}

function toggleSound() {
  Voice.on = !Voice.on;
  ui.soundBtn.textContent = Voice.on ? '聲音 · 開' : '聲音 · 關';
  ui.soundBtn.classList.toggle('on', !Voice.on);
  if (Voice.on) audioReady();
}

function resetView() {
  selectCreature(null);
  ({ tx, ty, tz, yaw, pitch, camD } = VIEW0);
}

// 介面按鈕
$('cClose').addEventListener('click', () => selectCreature(null));
$('cPrev').addEventListener('click', () => cycleCreature(-1));
$('cNext').addEventListener('click', () => cycleCreature(1));
$('cFace').addEventListener('click', toggleFace);
ui.timeBtn.addEventListener('click', cycleTime);
ui.soundBtn.addEventListener('click', toggleSound);
ui.helpBtn.addEventListener('click', () => showIntro(ui.intro.hidden));
$('introGo').addEventListener('click', () => showIntro(false));

document.querySelectorAll('[data-move]').forEach((b) => {
  const k = b.dataset.move;
  const on = (e) => { e.preventDefault(); vin[k] = 1; b.classList.add('on'); };
  const off = () => { vin[k] = 0; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on);
  b.addEventListener('pointerup', off);
  b.addEventListener('pointerleave', off);
  b.addEventListener('pointercancel', off);
});

function isUI(ev) {
  return !!(ev && ev.target && ev.target.closest && ev.target.closest('.ui'));
}

// ============================================================================
// setup
// ============================================================================
function setup() {
  createCanvas(innerWidth, innerHeight, WEBGL);
  pixelDensity(min(1.25, devicePixelRatio));
  textureMode(NORMAL);
  if (SHOT) document.body.classList.add('shot');

  buildWorld();

  // 森林原本就住著的五隻
  const seeds = [
    { id: 1, name: '皮皮 Pippa', bodyColor: [248, 245, 234], coreColor: [255, 206, 110], glowPower: 1.0, size: 0.95, trait: 'curious', home: { x: 255, y: -125, z: 110 }, voice: { kind: 'chime', pitch: 0 } },
    { id: 2, name: '暮暮', bodyColor: [242, 236, 224], coreColor: [255, 185, 90], glowPower: 0.85, size: 0.78, trait: 'sleepy', home: { x: -145, y: -65, z: -155 }, voice: { kind: 'coo', pitch: -2 } },
    { id: 3, name: '瀾瀾', bodyColor: [232, 246, 250], coreColor: [110, 215, 255], glowPower: 1.0, size: 0.80, trait: 'guide', home: { x: cx(240), y: -38, z: 240 }, voice: { kind: 'drop', pitch: 2 } },
    { id: 4, name: '苗苗', bodyColor: [236, 248, 238], coreColor: [115, 245, 165], glowPower: 0.95, size: 0.74, trait: 'healer', home: { x: Math.cos(PI * 0.75) * (R + 36), y: -185, z: Math.sin(PI * 0.75) * (R + 36) }, voice: { kind: 'bubble', pitch: 0 } },
    { id: 5, name: '幽幽', bodyColor: [244, 240, 248], coreColor: [235, 215, 255], glowPower: 0.85, size: 0.68, trait: 'shy', home: { x: R + 75, y: -32, z: 50 }, voice: { kind: 'chirp', pitch: 3 } }
  ];
  for (const cfg of seeds) creatures.push(new Creature({ creator: '原始森林', ...cfg }));
  restoreGuests();  // 把之前訪客孵化的生物放回森林
  initDesignerUI();

  let seen = false;
  try { seen = !!localStorage.getItem('pippa-intro-seen'); } catch (e) {}
  showIntro(!seen && !SHOT, false);

  // 網址加 ?sel=1 會一開場就選中 1 號（截圖、簡報示範用）
  const selQ = location.search.match(/sel=(\d+)/);
  if (selQ) {
    showIntro(false, false);
    selectCreature(creatures.find((c) => c.id === +selQ[1]) || null);
  }
  // 網址加 ?design 會直接打開孵育介面
  if (/design/.test(location.search)) { showIntro(false, false); openDesigner(); }
  refreshCard();
}

// ============================================================================
// 每一幀
// ============================================================================
function readInput() {
  // W S 前後、A D 或 ← → 左右、↑ ↓ 升降（照 M3 時定下的操作）
  let ix = 0, iz = 0, iy = 0;
  if (keyIsDown(87) || vin.f) iz += 1;
  if (keyIsDown(83) || vin.b) iz -= 1;
  if (keyIsDown(65) || keyIsDown(LEFT_ARROW) || vin.l) ix -= 1;
  if (keyIsDown(68) || keyIsDown(RIGHT_ARROW) || vin.r) ix += 1;
  if (keyIsDown(UP_ARROW) || vin.u) iy -= 1;
  if (keyIsDown(DOWN_ARROW) || vin.d) iy += 1;
  if (!ix && !iz && !iy) return null;
  return { x: ix, y: iy, z: iz };
}

function updateWorld() {
  if (globalQuakeT > 0) globalQuakeT--;

  updateDesigner();
  // 說明頁開著、正在設計、或正在輸入名字時，按鍵不拿來移動
  const input = ui.intro.hidden && !designerOpen && !isTyping() ? readInput() : null;
  const sel = getSelectedCreature();
  if (sel && input) guideUntil = frameCount + 150; // 放開按鍵約 2.5 秒後，牠回去過自己的生活
  const guiding = sel && frameCount < guideUntil;

  for (const c of creatures) {
    const manual = guiding && c === sel;
    c.update(creatures, manual, manual ? input : null);
  }
  updateLife(); // 落木、地震（life.js）

  for (const f of fungi) {
    f.s = min(1, f.s + 0.0003);
    if (f.s > 0.5) f.hl = max(0, f.hl - 0.0004);
  }
  for (const d of drops) d.s = min(1, d.s + 0.0012);

  if (designerOpen) {
    // 設計中：鏡頭交給 updateDesigner()
  } else if (sel) {
    // 有選生物：鏡頭跟著牠
    tx = lerp(tx, sel.x, 0.08);
    ty = lerp(ty, sel.y, 0.08);
    tz = lerp(tz, sel.z, 0.08);
    // 牠散成霧之後：鏡頭往下看，跟著地上的晶核與菌絲
    if (sel.state === 'seed') {
      camD = lerp(camD, 210, 0.03);
      pitch = lerp(pitch, 0.62, 0.03);
    }
  } else if (input) {
    // 沒選生物：W A S D 是在森林裡走動
    const fl = Math.hypot(tx - ex, tz - ez) || 1;
    const fx = (tx - ex) / fl, fz = (tz - ez) / fl;
    tx = constrain(tx + (fx * input.z - fz * input.x) * 7.5, -1300, 1300);
    tz = constrain(tz + (fz * input.z + fx * input.x) * 7.5, -1300, 1300);
    ty = constrain(ty + input.y * 6, -780, -18);
  }
}

function draw() {
  noStroke();
  const t0 = millis();

  const cyc = (millis() * 0.001 / CYCLE) % 1;
  night += ((nightLock !== null ? nightLock : nightCurve(cyc)) - night) * 0.08;

  if (frameCount % 12 === 0 || frameCount < 3) {
    const p = night > 0.75 ? '夜 · 真菌的微光' : night > 0.25 ? '黃昏 · 斜照穿林' : '白晝 · 林下漫射光';
    if (ui.phase.textContent !== p) ui.phase.textContent = p;
  }
  if (frameCount % 10 === 0) refreshCard();
  if (showDebug && frameCount % 15 === 0) ui.fps.textContent = Math.round(frameRate()) + ' fps · ' + workMs.toFixed(1) + ' ms';

  updateWorld();

  ex = tx + camD * Math.cos(pitch) * Math.sin(yaw);
  ey = min(ty - camD * Math.sin(pitch), -12);
  ez = tz + camD * Math.cos(pitch) * Math.cos(yaw);

  if (globalQuakeT > 0) shake = max(shake, (globalQuakeT / 40) * 9);
  shake *= 0.93;

  const sky = skyColor();
  background(sky[0], sky[1], sky[2]);
  perspective(PI / 3, width / height, 5, 14000);
  camera(ex + random(-shake, shake), ey + random(-shake, shake), ez, tx, ty, tz, 0, 1, 0);

  lights3();
  drawSun();
  drawMoon();
  drawLandscape();
  drawBranches();
  drawStream();
  drawAtmosphere();

  lights3();
  for (const c of creatures) c.render();
  if (designerOpen && draft) draft.render();

  drawFog();

  workMs = workMs * 0.85 + (millis() - t0) * 0.15;
}

// ============================================================================
// 點擊：射線判斷點到什麼
// ============================================================================
function screenRay(sx, sy) {
  const mx = sx == null ? mouseX : sx;
  const my = sy == null ? mouseY : sy;
  const f = createVector(tx - ex, ty - ey, tz - ez).normalize();
  const r = p5.Vector.cross(f, createVector(0, 1, 0)).normalize();
  const d = p5.Vector.cross(r, f);
  const th = Math.tan(PI / 6);
  const nx = (mx / width - 0.5) * 2;
  const ny = (my / height - 0.5) * 2;
  return f.copy().add(r.mult(nx * th * width / height)).add(d.mult(ny * th)).normalize();
}

function creatureHit(sx, sy, list = creatures) {
  const ray = screenRay(sx, sy);
  let best = null, bd = 1e9;
  for (const c of list) {
    const ox = c.x - ex, oy = c.y - ey, oz = c.z - ez;
    const t = ox * ray.x + oy * ray.y + oz * ray.z;
    if (t <= 0) continue;
    const dd = Math.hypot(c.x - (ex + ray.x * t), c.y - (ey + ray.y * t), c.z - (ez + ray.z * t));
    // 遠的生物在畫面上比較小，判定範圍給寬一點，比較好點
    const tol = 30 * c.size + t * 0.02;
    if (dd < tol && dd < bd) { bd = dd; best = c; }
  }
  return best;
}

function fungusHit(sx, sy) {
  const ray = screenRay(sx, sy);
  let best = null, bd = 1e9;
  for (const f of fungi) {
    if (f.s < 0.06) continue;
    const p = fpos(f);
    const ox = p[0] - ex, oy = p[1] - ey, oz = p[2] - ez;
    const t = ox * ray.x + oy * ray.y + oz * ray.z;
    if (t <= 0) continue;
    const dd = Math.hypot(p[0] - (ex + ray.x * t), p[1] - (ey + ray.y * t), p[2] - (ez + ray.z * t));
    if (dd < 26 + 18 * f.s && dd < bd) { bd = dd; best = f; }
  }
  return best;
}

function tapGround(sx, sy) {
  const ray = screenRay(sx, sy);
  if (ray.y <= 0.03) return;
  const t = -ey / ray.y;
  if (t <= 0 || t > 2200) return;
  const gx = ex + ray.x * t, gz = ez + ray.z * t;
  const water = onStream(gx, gz, 20);
  ripples.push({ x: gx, z: gz, t: 0, water });
  for (let i = 0; i < 6; i++) {
    const a = random(TWO_PI);
    sparks.push({ x: gx, y: -4, z: gz, vx: Math.cos(a) * 0.6, vy: random(-0.9, -0.3), vz: Math.sin(a) * 0.6, life: 0.9, r: random(1.2, 2), c: water ? [170, 230, 250] : [180, 235, 190] });
  }
}

function feedFungus(f) {
  f.hl = 1;
  f.s = max(0.05, f.s - 0.35);
  const p = fpos(f);
  // 誰來吃：正在看的那隻（如果牠活著），不然就是離菇最近、還活著的那隻
  let receiver = getSelectedCreature();
  if (!receiver || !receiver.alive) {
    const dist = (c) => Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2]);
    const living = creatures.filter((c) => c.alive);
    receiver = living.length ? living.reduce((a, b) => (dist(a) < dist(b) ? a : b)) : null;
  }
  if (receiver) {
    receiver.en = min(1, receiver.en + 0.18);
    receiver.react = 65;
    receiver.treatT = 36;
  }
  for (let i = 0; i < 14; i++) {
    flow.push({ x: p[0] + random(-14, 14), y: p[1] + random(-14, 14), z: p[2], target: receiver, c: random() < 0.5 ? [255, 215, 90] : [160, 255, 180] });
  }
}

function quake() {
  globalQuakeT = 55;
  shake = 12;
  for (let i = 0; i < 20; i++) {
    leaves.push({ x: tx + random(-450, 450), y: random(-950, -300), z: tz + random(-450, 450), vy: random(0.8, 1.8), ph: random(6), c: random() < 0.6 ? [96, 128, 70] : [176, 140, 80] });
  }
}

// 點一下（不是拖曳）時要做的事
function handleTap(sx, sy) {
  audioReady(); // 第一次點畫面時把聲音打開（瀏覽器規定要使用者先互動）
  if (designerOpen) {
    if (draft && creatureHit(sx, sy, [draft])) draft.pet();
    return;
  }
  const hitC = creatureHit(sx, sy);
  if (hitC) {
    if (hitC.id === selectedId) hitC.pet();  // 已經在看牠了：摸摸牠
    else { selectCreature(hitC); hitC.pet(); }
    return;
  }
  const f = fungusHit(sx, sy);
  if (f) { feedFungus(f); return; }
  tapGround(sx, sy);
  if (getSelectedCreature() && !isGuiding()) selectCreature(null); // 點空地＝放開
}

// ============================================================================
// 滑鼠、觸控、鍵盤
// ============================================================================
let press = null; // { x, y, moved, f }

function mousePressed(ev) {
  if (isUI(ev) || !ui.intro.hidden) return;
  press = { x: mouseX, y: mouseY, moved: 0, f: frameCount };
}
function mouseDragged(ev) {
  if (!press) return;
  yaw -= (mouseX - pmouseX) * 0.006;
  pitch = constrain(pitch + (mouseY - pmouseY) * 0.006, -0.45, 1.35);
  press.moved += Math.abs(mouseX - pmouseX) + Math.abs(mouseY - pmouseY);
  return false;
}
function mouseReleased() {
  if (!press) return;
  if (press.moved < 6) handleTap();
  press = null;
}
function mouseWheel(e) {
  if (isUI(e)) return;
  camD = constrain(camD * Math.exp(e.delta * 0.001), 120, 1200);
  return false;
}

let tPrev = null, pinch = null;
function touchStarted(ev) {
  if (isUI(ev) || !ui.intro.hidden) return;
  const ts = ev.touches;
  if (ts && ts.length === 2) {
    pinch = Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
    press = null;
    return false;
  }
  const t = ts && ts[0];
  if (!t) return;
  tPrev = { x: t.clientX, y: t.clientY };
  press = { x: t.clientX, y: t.clientY, moved: 0, f: frameCount };
  return false;
}
function touchMoved(ev) {
  if (isUI(ev)) return;
  const ts = ev.touches;
  if (ts && ts.length === 2 && pinch) {
    const d = Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
    camD = constrain(camD * (pinch / d), 120, 1200);
    pinch = d;
    return false;
  }
  const t = ts && ts[0];
  if (!t || !tPrev) return false;
  yaw -= (t.clientX - tPrev.x) * 0.006;
  pitch = constrain(pitch + (t.clientY - tPrev.y) * 0.006, -0.45, 1.35);
  if (press) press.moved += Math.abs(t.clientX - tPrev.x) + Math.abs(t.clientY - tPrev.y);
  tPrev = { x: t.clientX, y: t.clientY };
  return false;
}
function touchEnded(ev) {
  if (isUI(ev)) return;
  const t = ev.changedTouches && ev.changedTouches[0];
  if (press && press.moved < 8 && t) handleTap(t.clientX, t.clientY);
  press = null; tPrev = null; pinch = null;
  return false;
}

function isTyping() {
  const a = document.activeElement;
  return !!a && (a.tagName === 'INPUT' && a.type === 'text');
}

function keyPressed() {
  if (isTyping()) {
    if (keyCode === ESCAPE) document.activeElement.blur();
    return; // 正在輸入名字：不要觸發快捷鍵
  }
  if (designerOpen) {
    if (keyCode === ESCAPE) { closeDesigner(true); return false; }
    return;
  }
  if (!ui.intro.hidden) {
    if (keyCode === ESCAPE || keyCode === ENTER || key === ' ') { showIntro(false); return false; }
    return;
  }
  if (key === 'n' || key === 'N') { cycleTime(); return false; }
  if (key === 'm' || key === 'M') { toggleSound(); return false; }
  if (key === 'b' || key === 'B') { openDesigner(); return false; }
  if (key === 'f' || key === 'F') { toggleFace(); return false; }
  if (key === 'q' || key === 'Q') { treefallQuake(); return false; }
  if (key === 'r' || key === 'R') { resetView(); return false; }
  if (key === 'h' || key === 'H' || key === '?') { showIntro(true); return false; }
  if (key === 'i' || key === 'I') {
    showDebug = !showDebug;
    ui.fps.hidden = !showDebug;
    return false;
  }
  if (keyCode === TAB) { cycleCreature(keyIsDown(SHIFT) ? -1 : 1); return false; }
  if (keyCode === ESCAPE) { selectCreature(null); return false; }
  if (keyCode >= 37 && keyCode <= 40) return false;
}

function windowResized() {
  resizeCanvas(innerWidth, innerHeight);
}
