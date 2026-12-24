// ============================================================================
// 晶靈樹醫的森林 — 鏡頭感應 sense.js（M5 棲地與觀眾：ml5 handPose）
//
// 觀眾把手伸到鏡頭前，手心就在森林裡變成一團「手心光」：
//   張開手 → 手心光亮起。牠們把它當成一塊會移動的光斑（M2 第 1 欄：在光斑下充能）。
//            好奇、樹醫、領航的會靠過來充能；害羞的會躲開；愛睡的要靠很近才會醒。
//            光斑也會曬乾身體（M1：移動光斑的局部脫水壓力），所以待太久水分會掉。
//   捏指（拇指碰食指）→ 摸摸手心光旁邊的那一隻
//   握拳 → 把光收起來
//   手伸進來／離開 → 森林日誌會記下來，附近的生物會轉頭看
//
// 影像只在這台電腦的瀏覽器裡辨識（ml5 是在瀏覽器裡跑的），不會上傳。
// ml5 很大，所以只有按下「感應」時才下載。
// 網址加 ?fakehand 會用一隻假的手測試（沒有鏡頭也能看效果，開發用）。
// ============================================================================

const ML5_SRC = 'https://unpkg.com/ml5@1.4.0/dist/ml5.min.js';
const FAKE_HAND = /fakehand/.test(location.search);

const Sense = {
  on: false, ready: false, loading: false,
  stream: null, video: null, model: null,
  hands: [], gotAt: 0,
  present: false, goneT: 999,
  sx: 0, sy: 0, open: 0, pinch: false, petted: false,
  demo: false, t0: 0,   // demo＝示範中用假手代替鏡頭（demo.js）；t0＝假手的動作從哪一幀開始算
  light: { x: 0, y: -100, z: 0, k: 0 }
};

function setSenseBtn(text) {
  const b = document.getElementById('senseBtn');
  if (!b) return;
  b.textContent = text || (Sense.on ? '感應 · 開' : '感應 · 關');
  b.classList.toggle('on', Sense.on);
}

function loadScript(src) {
  return new Promise((res, rej) => {
    if (window.ml5) { res(); return; }
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = () => rej(new Error('ml5 下載失敗，請確認網路'));
    document.head.append(s);
  });
}

function toggleSense() {
  audioReady();
  if (Sense.on || Sense.loading) stopSense();
  else startSense();
}

async function startSense() {
  if (FAKE_HAND) { Sense.on = Sense.ready = true; setSenseBtn(); setHint(); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    logEvent('這個瀏覽器沒辦法使用鏡頭');
    return;
  }
  Sense.loading = true;
  setSenseBtn('感應 · 開鏡頭…');
  try {
    // 1. 打開鏡頭（瀏覽器會先問你允不允許）
    // ★ 12/24：從 320×240 提高到 640×480，手離鏡頭遠一點也還認得出來
    Sense.stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
    if (!Sense.loading) throw new Error('cancel');
    const v = document.getElementById('senseCam');
    v.srcObject = Sense.stream;
    await v.play();
    Sense.video = v;
    document.getElementById('sensePanel').hidden = false;
    document.body.classList.add('sensing');
    setSenseState('正在下載手部辨識模型……第一次大約要十幾秒');

    // 2. 下載 ml5，載入 handPose 模型
    setSenseBtn('感應 · 載入中…');
    await loadScript(ML5_SRC);
    Sense.model = await new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error('模型載入太久了，請重新試一次')), 60000);
      const m = ml5.handPose({ maxHands: 1, flipped: true }, () => { clearTimeout(timer); res(m); });
    });
    if (!Sense.loading) throw new Error('cancel');

    // 3. 開始持續辨識：每辨識完一張畫面，就把結果放進 Sense.hands
    // ★ 12/24：只在「有認到手」的時候更新。偶爾一幀沒認到，就沿用上一次的手（見 updateSense 的寬限時間），
    //          手心光才不會一閃一閃。
    Sense.model.detectStart(v, (results) => {
      if (results && results.length) {
        Sense.hands = results;
        Sense.gotAt = millis();
      }
    });
    Sense.on = Sense.ready = true;
    setSenseState('把手掌對著鏡頭');
    logEvent('鏡頭感應打開了：把手伸到鏡頭前面試試看');
  } catch (e) {
    if (e.message !== 'cancel') {
      logEvent('鏡頭沒有打開：' + (e.name === 'NotAllowedError' ? '你沒有允許使用鏡頭' : e.name === 'NotFoundError' ? '找不到鏡頭' : e.message));
    }
    stopSense();
  } finally {
    Sense.loading = false;
    setSenseBtn();
    setHint();
  }
}

function stopSense() {
  Sense.loading = false;
  if (Sense.model && Sense.model.detectStop) { try { Sense.model.detectStop(); } catch (e) {} }
  if (Sense.stream) for (const t of Sense.stream.getTracks()) t.stop();
  Sense.stream = null;
  Sense.on = Sense.ready = false;
  Sense.hands = [];
  Sense.present = false;
  Sense.light.k = 0;
  const p = document.getElementById('sensePanel');
  if (p) p.hidden = true;
  document.body.classList.remove('sensing');
  setSenseBtn();
  setHint();
}

function setSenseState(t) {
  const el = document.getElementById('senseState');
  if (el && el.textContent !== t) el.textContent = t;
}

// 假的手（開發測試用）：一隻慢慢畫圈的手，每隔幾秒握拳、捏一下
function fakeHand() {
  const f = frameCount - Sense.t0;
  const t = f * 0.01;
  const cxp = 160 + Math.sin(t) * 50, cyp = 130 + Math.sin(t * 1.3) * 30;
  const phase = (f % 600) / 600;
  const fist = phase > 0.75 && phase < 0.85;
  const pinch = phase > 0.55 && phase < 0.6;
  const kp = [];
  kp[0] = { x: cxp, y: cyp + 40 };
  const fingers = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  fingers.forEach((f, i) => {
    const a = -Math.PI / 2 + (i - 2) * 0.35;
    f.forEach((idx, j) => {
      // 握拳時手指折回掌心：指尖比中間的關節更靠近手腕
      const r = fist ? [18, 26, 22, 14][j] : 18 + j * 14;
      kp[idx] = { x: cxp + Math.cos(a) * r, y: cyp + 10 + Math.sin(a) * r };
    });
  });
  if (pinch) kp[4] = { ...kp[8] };
  return { keypoints: kp, fake: true };
}

const kd = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ============================================================================
// 每一幀（sketch.js 的 updateWorld 呼叫）
// ============================================================================
function updateSense() {
  const L = Sense.light;
  if (!Sense.on && !Sense.demo) { L.k = lerp(L.k, 0, 0.1); return; }
  const fake = FAKE_HAND || Sense.demo;
  let hand = null;
  if (fake) hand = fakeHand();
  else if (Sense.ready && millis() - Sense.gotAt < 350) hand = Sense.hands[0] || null; // 0.35 秒內沒認到都還算「手還在」

  const vw = fake ? 320 : (Sense.video && Sense.video.videoWidth) || 320;
  const vh = fake ? 240 : (Sense.video && Sense.video.videoHeight) || 240;

  if (hand && hand.keypoints && hand.keypoints.length >= 21) {
    const kp = hand.keypoints;
    // 手掌中心＝手腕和四根手指根部的平均
    const ids = [0, 5, 9, 13, 17];
    const px = ids.reduce((s, i) => s + kp[i].x, 0) / ids.length;
    const py = ids.reduce((s, i) => s + kp[i].y, 0) / ids.length;
    // ★ 12/24：鏡頭畫面中間 80% 就對應到整個森林畫面（手伸到鏡頭邊緣最容易認不到，不用伸那麼遠）
    const sx = constrain((px / vw - 0.1) / 0.8, 0, 1) * width;
    const sy = constrain((py / vh - 0.1) / 0.8, 0, 1) * height;
    const first = !Sense.present;
    Sense.sx = first ? sx : lerp(Sense.sx, sx, 0.35);
    Sense.sy = first ? sy : lerp(Sense.sy, sy, 0.35);

    // ★ 12/24 改：一根一根手指看「伸直還是彎起來」。
    //   伸直的手指，指尖會比中間的關節離手腕更遠；彎起來的手指，指尖會折回來、反而比較近。
    //   這樣手斜斜的、轉個角度也判斷得出來（以前只看指尖離手腕多遠，手一斜就不準）。
    const base = kd(kp[0], kp[9]) || 1;
    const straight = (tip, mid) => kd(kp[tip], kp[0]) > kd(kp[mid], kp[0]) * 1.12;
    const idx = straight(8, 6), mid = straight(12, 10), ring = straight(16, 14), pinky = straight(20, 18);
    const nUp = idx + mid + ring + pinky;
    Sense.open = lerp(Sense.open, nUp >= 3 ? 1 : nUp <= 1 ? 0 : Sense.open, 0.25);

    // 捏指＝拇指尖碰食指尖，而且中指、無名指、小指至少兩根還伸直（像「OK」的手勢）。
    // 握拳時拇指也會壓在食指上，多了這個條件就不會被誤認成捏指。
    // 碰到 0.28 算捏下去，要分開到 0.45 才算放開，手抖一下不會連摸好幾次。
    const pd = kd(kp[4], kp[8]) / base;
    const okShape = mid + ring + pinky >= 2;
    const pinchNow = okShape && (Sense.pinch ? pd < 0.45 : pd < 0.28);

    // 手伸進來了
    if (first) {
      Sense.present = true;
      if (Sense.goneT > 120) {
        logEvent('有一隻手伸進了森林，手心亮起一團光');
        for (const c of creatures) if (c.alive && Math.hypot(c.x - tx, c.z - tz) < 500) c.react = max(c.react, 30);
        const near = creatures.find((c) => c.alive && c.trait === 'curious');
        if (near) speak(near, 'greet', 0.6);
      }
    }
    Sense.goneT = 0;

    // 捏一下＝摸摸手心光旁邊的那一隻
    if (pinchNow && !Sense.pinch && L.k > 0.2) {
      let best = null, bd = 150; // ★ 12/24：95 → 150，手心光不用對得那麼準
      for (const c of creatures) {
        if (!c.alive) continue;
        const d = Math.hypot(c.x - L.x, c.y - L.y, c.z - L.z);
        if (d < bd) { bd = d; best = c; }
      }
      if (best) {
        best.pet();
        if (!Sense.petted) { logEvent(`你用手指摸了摸 ${shortName(best)}`); Sense.petted = true; }
      }
    }
    Sense.pinch = pinchNow;

    setSenseState(pinchNow ? '捏指 · 摸摸牠' : Sense.open > 0.5 ? '張開的手 · 手心光亮著' : '握拳 · 光收起來了');
    const dot = document.getElementById('senseDot');
    if (dot) { dot.style.left = (px / vw * 100) + '%'; dot.style.top = (py / vh * 100) + '%'; dot.hidden = false; }
  } else {
    Sense.goneT++;
    Sense.open = lerp(Sense.open, 0, 0.08);
    if (Sense.present && Sense.goneT > 90) {
      Sense.present = false;
      logEvent('手離開了，手心光慢慢散去');
    }
    if (Sense.ready) setSenseState('把手掌對著鏡頭');
    const dot = document.getElementById('senseDot');
    if (dot) dot.hidden = true;
  }

  // 手心光在森林裡的位置：從鏡頭沿著手所在的方向，往前一段距離
  const kTarget = Sense.present ? Sense.open : 0;
  if (Sense.present) {
    const ray = screenRay(Sense.sx, Sense.sy);
    const D = constrain(camEff * 0.7, 80, 260);
    const wx = ex + ray.x * D, wz = ez + ray.z * D;
    const wy = min(ey + ray.y * D, -18 - groundY(wx, wz));
    const snap = L.k < 0.03;
    L.x = snap ? wx : lerp(L.x, wx, 0.3);
    L.y = snap ? wy : lerp(L.y, wy, 0.3);
    L.z = snap ? wz : lerp(L.z, wz, 0.3);
  }
  L.k = lerp(L.k, kTarget, 0.12);

  // 待在手心光旁邊：充能，但也會被曬乾一點（★ 12/24：範圍 75 → 100）
  if (L.k > 0.3) {
    for (const c of creatures) {
      if (!c.alive) continue;
      const d = Math.hypot(c.x - L.x, c.y - L.y, c.z - L.z);
      if (d > 100) continue;
      c.en = min(1, c.en + 0.0012 * L.k);
      c.hyd = max(0, c.hyd - 0.00025 * L.k);
      if (frameCount % 10 === 0) flow.push({ x: L.x, y: L.y, z: L.z, target: c, c: [255, 214, 140] });
    }
  }
}

// creature.js 的自主行為會問這裡：手心光在附近的話，要怎麼反應（依個性）
function senseSteer(c) {
  const L = Sense.light;
  if (L.k < 0.25) return null;
  const dx = L.x - c.x, dy = L.y - c.y, dz = L.z - c.z;
  const d = Math.hypot(dx, dy, dz) || 1;
  // ★ 12/24：感覺得到的範圍 380 → 520，拉力 0.3 → 0.6。
  //   以前的拉力比牠們平常「回家、找同伴」的力還小，所以看起來像沒反應。
  if (d > 520) return null;
  if (c.trait === 'shy') return d < 170 ? [(-dx / d) * 0.3, 0, (-dz / d) * 0.3] : null; // 害羞：躲開
  if (c.trait === 'sleepy') {
    if (d > 200) return null; // 愛睡：要靠很近才會醒
    c.curl = max(0, c.curl - 0.05);
  }
  const k = (d > 55 ? 0.6 : -0.08) * L.k; // 靠過來，停在旁邊
  return [(dx / d) * k, (dy / d) * k, (dz / d) * k];
}

// 示範用：開始／結束假手（不會打開鏡頭）
function senseDemo(on) {
  Sense.demo = on;
  Sense.t0 = frameCount;
  Sense.petted = false;
  if (!on && !Sense.on) { Sense.present = false; Sense.goneT = 999; Sense.open = 0; }
}

function senseNear(c) {
  const L = Sense.light;
  return L.k > 0.3 && Math.hypot(c.x - L.x, c.y - L.y, c.z - L.z) < 100;
}

// 手心光也會照亮旁邊的東西（sketch.js 在畫生物之前呼叫）
function senseLights() {
  const L = Sense.light;
  if (L.k < 0.08) return;
  lightFalloff(1, 0.0038, 0.000028);
  pointLight(255 * L.k, 214 * L.k, 140 * L.k, L.x, L.y, L.z);
}

// 畫手心光：幾層加法混色的光暈
function drawSenseLight() {
  const L = Sense.light;
  if (L.k < 0.02) return;
  push();
  translate(L.x, L.y, L.z);
  drawingContext.depthMask(false);
  blendMode(ADD);
  noStroke();
  const pulse = 1 + 0.06 * Math.sin(frameCount * 0.1);
  // 由外往內一層比一層亮一點點，邊緣才會像霧一樣暈開（跟生物的核心同一個做法）
  for (const [r, e] of [[15, 0.025], [12.5, 0.04], [10, 0.06], [8, 0.1], [6, 0.18], [4.2, 0.35], [2.8, 0.8]]) {
    const q = e * L.k;
    emissiveMaterial(255 * q, 214 * q, 140 * q);
    fill(0, 0, 0, 0);
    sphere(r * pulse * (0.6 + 0.4 * L.k), 12, 9);
  }
  emissiveMaterial(0, 0, 0);
  blendMode(BLEND);
  drawingContext.depthMask(true);
  pop();
  if (frameCount % 5 === 0) {
    const a = random(TWO_PI);
    sparks.push({ x: L.x + Math.cos(a) * 8, y: L.y, z: L.z + Math.sin(a) * 8, vx: Math.cos(a) * 0.3, vy: random(-0.7, -0.2), vz: Math.sin(a) * 0.3, life: 0.8, r: random(1.2, 2), c: [255, 220, 150] });
  }
}

document.getElementById('senseBtn')?.addEventListener('click', toggleSense);
document.getElementById('senseOff')?.addEventListener('click', stopSense);
if (FAKE_HAND) window.addEventListener('load', () => setTimeout(startSense, 50));
