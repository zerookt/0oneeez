// ============================================================================
// 晶靈樹醫的森林 — 孵育介面 designer.js
// 造訪網頁的人可以設計自己的樹醫：雲霧狀的身體不變，
// 顏色、表情、聲音、個性由訪客決定，孵化後就住進這座森林。
// 訪客做的生物存在這台電腦的瀏覽器裡（localStorage），下次打開還在。
// ============================================================================

const BODY_SWATCHES = [
  ['霧白', [248, 245, 234]], ['晨粉', [250, 230, 234]], ['苔綠', [230, 244, 224]],
  ['溪藍', [226, 238, 250]], ['薰衣', [236, 230, 250]], ['杏桃', [252, 236, 218]]
];
const CORE_SWATCHES = [
  ['蜜金', [255, 206, 110]], ['琥珀', [255, 168, 78]], ['溪光', [110, 215, 255]],
  ['苔光', [120, 240, 160]], ['月白', [235, 215, 255]], ['珊瑚', [255, 140, 128]]
];
const EYE_OPTS = [['round', '圓圓'], ['big', '水汪汪'], ['smile', '彎彎笑'], ['sleepy', '瞇瞇'], ['dot', '豆豆']];
const MOUTH_OPTS = [['smile', '小微笑'], ['o', '圓圓 o'], ['cat', '貓嘴 ω'], ['none', '不用嘴']];
const BLUSH_OPTS = [['pink', '粉', [255, 155, 175]], ['apricot', '杏', [255, 180, 130]], ['lilac', '紫', [205, 170, 255]], ['none', '不要', null]];
const NAME_SYL = ['露', '霧', '芽', '苔', '汐', '螢', '絨', '棉', '泡', '漾', '朵', '嵐', '沫', '瑩', '晞', '蕨', '澄', '茸', '粼', '蒲'];

const MAX_GUESTS = 6;                       // 森林裡最多住幾隻訪客做的生物（顧及效能）
const GUEST_KEY = 'pippa-forest-guests-v1';
const CREATOR_KEY = 'pippa-forest-creator';

let designerOpen = false;
let designerT = 0;     // 打開後經過幾幀（前一秒鏡頭會自動飛過去）
let draft = null;      // 預覽中的那一隻
let dState = null;     // 目前的設計
let camBefore = null;  // 打開前的鏡頭，取消時回去

const dEl = (id) => document.getElementById(id);
const rgbHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function randomName() {
  const a = pick(NAME_SYL);
  return Math.random() < 0.5 ? a + a : a + pick(NAME_SYL);
}

function randomDesign() {
  const blush = pick(BLUSH_OPTS);
  return {
    name: randomName(),
    bodyColor: [...pick(BODY_SWATCHES)[1]],
    coreColor: [...pick(CORE_SWATCHES)[1]],
    face: { eyes: pick(EYE_OPTS)[0], mouth: pick(MOUTH_OPTS.slice(0, 3))[0], blush: blush[2] && [...blush[2]] },
    voice: { kind: pick(Object.keys(VOICES)), pitch: Math.floor(Math.random() * 9) - 4 },
    trait: pick(Object.keys(TRAITS))
  };
}

// ---------- 存取訪客的生物 ----------
function loadGuests() {
  try {
    const list = JSON.parse(localStorage.getItem(GUEST_KEY) || '[]');
    return Array.isArray(list) ? list.filter((g) => g && typeof g.name === 'string' && Array.isArray(g.bodyColor)) : [];
  } catch (e) {
    return [];
  }
}
function saveGuests(list) {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(list)); } catch (e) {}
}

// ★ 訪客的生物遠行之後，從這台電腦的紀錄裡移除（下次打開就不會再出現）
function forgetGuest(id) {
  saveGuests(loadGuests().filter((g) => g.id !== id));
}

// 依個性決定牠孵化後要住在哪裡
function homeFor(trait) {
  const a = random(TWO_PI);
  switch (trait) {
    case 'sleepy': { const g = random(gaps); return { x: Math.cos(g) * (R + 62), y: -50, z: Math.sin(g) * (R + 62) }; }
    case 'guide': { const z = random(-320, 320); return { x: cx(z), y: -40, z }; }
    case 'healer': return { x: Math.cos(a) * (R + 40), y: random(-250, -140), z: Math.sin(a) * (R + 40) };
    case 'shy': return logs.length && random() < 0.5
      ? { x: logs[0].x + random(-40, 40), y: -36, z: logs[0].z + random(-40, 40) }
      : { x: R + 80 + random(-20, 20), y: -32, z: 60 + random(-30, 30) };
    default: return { x: Math.cos(a) * random(220, 420), y: -100, z: Math.sin(a) * random(220, 420) };
  }
}

function guestToCreature(g, extra = {}) {
  return new Creature({
    id: g.id, name: g.name, creator: g.creator || '訪客',
    bodyColor: g.bodyColor, coreColor: g.coreColor, glowPower: 0.95,
    size: g.size || 0.8, trait: TRAITS[g.trait] ? g.trait : 'curious',
    face: g.face, voice: g.voice, home: g.home || homeFor(g.trait),
    ...extra
  });
}

// setup 時呼叫：把之前孵化過的生物放回森林
function restoreGuests() {
  for (const g of loadGuests()) creatures.push(guestToCreature(g));
}

// ---------- 介面 ----------
function buildChoices(boxId, opts, get, set, render) {
  const box = dEl(boxId);
  box.innerHTML = '';
  for (const o of opts) {
    const b = document.createElement('button');
    b.type = 'button';
    render(b, o);
    b.addEventListener('click', () => { set(o); syncDesigner(); });
    b._opt = o;
    box.appendChild(b);
  }
  box._get = get;
}

function buildSwatches(boxId, swatches, key) {
  const box = dEl(boxId);
  box.innerHTML = '';
  for (const [label, c] of swatches) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'sw';
    b.style.background = rgbHex(c);
    b.title = label;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => { dState[key] = [...c]; syncDesigner(); });
    b._rgb = c;
    box.appendChild(b);
  }
  // 自訂顏色
  const lab = document.createElement('label');
  lab.className = 'sw custom';
  lab.title = '自訂顏色';
  const inp = document.createElement('input');
  inp.type = 'color';
  inp.setAttribute('aria-label', '自訂顏色');
  inp.addEventListener('input', () => {
    let c = hexRgb(inp.value);
    // 身體太暗就不像雲了：把亮度拉到至少 200
    if (key === 'bodyColor') c = c.map((v) => Math.round(200 + (v / 255) * 55));
    dState[key] = c;
    syncDesigner();
  });
  lab.appendChild(inp);
  lab.appendChild(document.createTextNode('自訂'));
  box.appendChild(lab);
}

function initDesignerUI() {
  buildSwatches('dBody', BODY_SWATCHES, 'bodyColor');
  buildSwatches('dCore', CORE_SWATCHES, 'coreColor');
  buildChoices('dEyes', EYE_OPTS, () => dState.face.eyes, (o) => { dState.face.eyes = o[0]; }, (b, o) => { b.textContent = o[1]; });
  buildChoices('dMouth', MOUTH_OPTS, () => dState.face.mouth, (o) => { dState.face.mouth = o[0]; }, (b, o) => { b.textContent = o[1]; });
  buildChoices('dBlush', BLUSH_OPTS,
    () => (BLUSH_OPTS.find((o) => JSON.stringify(o[2]) === JSON.stringify(dState.face.blush)) || BLUSH_OPTS[3])[0],
    (o) => { dState.face.blush = o[2] && [...o[2]]; },
    (b, o) => {
      b.textContent = o[1];
      if (o[2]) b.style.setProperty('--dot', rgbHex(o[2]));
      b.classList.toggle('dot', !!o[2]);
    });
  buildChoices('dVoice', Object.entries(VOICES), () => dState.voice.kind,
    (o) => { dState.voice.kind = o[0]; playVoice(dState.voice, 'greet'); },
    (b, o) => { b.textContent = o[1].label; b.title = o[1].desc || ''; });
  buildChoices('dTrait', Object.entries(TRAITS), () => dState.trait, (o) => { dState.trait = o[0]; }, (b, o) => { b.textContent = o[1].label; });

  dEl('dName').addEventListener('input', (e) => { dState.name = e.target.value; syncDesigner(false); });
  dEl('dCreator').addEventListener('input', (e) => {
    try { localStorage.setItem(CREATOR_KEY, e.target.value); } catch (err) {}
  });
  dEl('dNameRand').addEventListener('click', () => { dState.name = randomName(); syncDesigner(); });
  dEl('dPitch').addEventListener('change', (e) => { dState.voice.pitch = +e.target.value; playVoice(dState.voice, 'pet'); });
  dEl('dRandom').addEventListener('click', () => {
    dState = randomDesign();
    syncDesigner();
    if (draft) draft.pet();
  });
  dEl('dCancel').addEventListener('click', () => closeDesigner(true));
  dEl('dHatch').addEventListener('click', hatchDraft);
  dEl('designBtn').addEventListener('click', () => (designerOpen ? closeDesigner(true) : openDesigner()));
}

// 把 dState 同步到畫面上的按鈕與預覽中的生物
function syncDesigner(updateName = true) {
  if (!dState) return;
  if (updateName) dEl('dName').value = dState.name;
  dEl('dPitch').value = dState.voice.pitch;
  const same = (a, b) => a && b && a.every((v, i) => Math.abs(v - b[i]) < 1);
  for (const [boxId, key] of [['dBody', 'bodyColor'], ['dCore', 'coreColor']]) {
    const box = dEl(boxId);
    let matched = false;
    for (const b of box.children) {
      if (b._rgb) { const on = same(b._rgb, dState[key]); b.classList.toggle('on', on); matched = matched || on; }
    }
    const custom = box.querySelector('.custom');
    custom.classList.toggle('on', !matched);
    custom.querySelector('input').value = rgbHex(dState[key]);
    if (!matched) custom.style.background = rgbHex(dState[key]);
    else custom.style.background = '';
  }
  for (const id of ['dEyes', 'dMouth', 'dBlush', 'dVoice', 'dTrait']) {
    const box = dEl(id);
    const cur = box._get();
    for (const b of box.children) b.classList.toggle('on', b._opt[0] === cur);
  }
  dEl('dTraitDesc').textContent = TRAITS[dState.trait].desc;

  const guests = loadGuests();
  dEl('dNote').textContent = guests.length >= MAX_GUESTS
    ? `森林已經住了 ${MAX_GUESTS} 隻訪客的生物。孵化後，最早來的「${guests[0].name}」會順著溪流遠行。`
    : `孵化後牠會留在這片森林裡（存在這台電腦的瀏覽器）。目前訪客的生物：${guests.length} / ${MAX_GUESTS}`;

  if (draft) {
    draft.name = dState.name;
    draft.bodyColor = dState.bodyColor;
    draft.coreColor = dState.coreColor;
    draft.face = { ...dState.face };
    draft.voice = { ...dState.voice };
    draft.trait = dState.trait;
  }
}

function openDesigner() {
  if (designerOpen) return;
  designerOpen = true;
  designerT = 0;
  camBefore = { tx, ty, tz, yaw, pitch, camD };
  selectCreature(null);
  if (!dState) dState = randomDesign();
  let creator = '';
  try { creator = localStorage.getItem(CREATOR_KEY) || ''; } catch (e) {}
  dEl('dCreator').value = creator;
  draft = new Creature({
    id: -1, name: dState.name, bodyColor: dState.bodyColor, coreColor: dState.coreColor,
    glowPower: 0.95, size: 0.85, trait: dState.trait, face: dState.face, voice: dState.voice,
    home: { x: NEST.x, y: NEST.y - 34, z: NEST.z }
  });
  draft.curl = 0;
  syncDesigner();
  dEl('designer').hidden = false;
  dEl('designBtn').classList.add('on');
  document.body.classList.add('designing');
  setHint();
}

function closeDesigner(restoreCam) {
  if (!designerOpen) return;
  designerOpen = false;
  draft = null;
  dEl('designer').hidden = true;
  dEl('designBtn').classList.remove('on');
  document.body.classList.remove('designing');
  if (restoreCam && camBefore) ({ tx, ty, tz, yaw, pitch, camD } = camBefore);
  setHint();
}

function hatchDraft() {
  const name = (dState.name || '').trim().slice(0, 8) || randomName();
  const creator = (dEl('dCreator').value || '').trim().slice(0, 12) || '匿名訪客';
  const guests = loadGuests();

  // 森林住滿了：最早來的那隻順著溪流遠行
  while (guests.length >= MAX_GUESTS) {
    const old = guests.shift();
    const idx = creatures.findIndex((c) => c.id === old.id);
    if (idx >= 0) { releaseNestSlot(creatures[idx]); creatures.splice(idx, 1); }
    logEvent(`${old.name} 順著溪流遠行了`);
  }

  const maxId = creatures.reduce((m, c) => Math.max(m, c.id), 99);
  const g = {
    id: Math.max(maxId, ...guests.map((x) => x.id || 0)) + 1,
    name, creator,
    bodyColor: dState.bodyColor, coreColor: dState.coreColor,
    face: { ...dState.face }, voice: { ...dState.voice },
    trait: dState.trait, size: +(random(0.72, 0.9)).toFixed(2),
    home: homeFor(dState.trait), born: Date.now()
  };
  guests.push(g);
  saveGuests(guests);

  // 先是一顆露卵，約 2 秒後破卵而出
  const c = guestToCreature(g, { hatchT: 120, en: 0.7 });
  const spot = nestSlotPos(takeNestSlot(c)); // 根洞裡找一個空位，不要跟其他露卵疊在一起
  c.x = spot.x; c.y = spot.y; c.z = spot.z;
  creatures.push(c);
  closeDesigner(false);
  dState = null;
  selectCreature(c);
  logEvent(`${name} 在母樹的根洞裡孵化了（設計者：${creator}）`);
}

// 設計中：預覽的那隻浮在苔床上方，轉頭看著鏡頭
function updateDesigner() {
  if (!designerOpen || !draft) return;
  designerT++;
  draft.x = NEST.x;
  draft.z = NEST.z;
  draft.y = NEST.y - 36 + Math.sin(frameCount * 0.04) * 3;
  draft.vx = draft.vy = draft.vz = 0;
  draft.yaw += angDiff(Math.atan2(ex - draft.x, ez - draft.z), draft.yaw) * 0.15;
  draft.pit = 0;
  draft.roll = 0;
  draft.en = 0.85;
  draft.glow = lerp(draft.glow, draft.glowPower * 0.9 + (draft.react > 0 ? 0.3 : 0), 0.08);
  if (draft.react > 0) draft.react--;
  if (draft.spin > 0) draft.spin--;

  // 鏡頭：從根洞外面看進來，讓預覽的牠出現在面板旁邊
  const wide = innerWidth > 760;
  if (designerT < 80) {
    yaw += angDiff(PI / 4, yaw) * 0.07;
    pitch = lerp(pitch, 0.06, 0.07);
    camD = lerp(camD, 112, 0.07);
  }
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const off = wide ? camD * 0.36 : 0;
  tx = lerp(tx, draft.x + rx * off, 0.1);
  ty = lerp(ty, draft.y + (wide ? 0 : camD * 0.28), 0.1);
  tz = lerp(tz, draft.z + rz * off, 0.1);
}
