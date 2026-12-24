// ============================================================================
// 晶靈樹醫的森林 — 聲音 voice.js
// 每隻生物都有自己的「聲音」：用瀏覽器內建的 Web Audio API 即時合成，不需要音檔。
// 參考：https://developer.mozilla.org/zh-TW/docs/Web/API/Web_Audio_API
//
// ★ 12/24 重新設計：「後生物感」
//   牠沒有聲帶、也沒有嘴（M2 第 2、3 欄：凝膠囊泡、晶核、體表吸收），
//   所以聲音不是「唱」出來的，而是身體本身在響：
//     晶鳴 晶核被光撥動時的共鳴（泛音不是整數倍，像玻璃碗）
//     囊泡 凝膠囊泡一顆顆脹縮、破開
//     腔鳴 身體空腔裡的低吟，母音慢慢變形
//     光訊 跟著核心光閃爍節奏的顫音（M2：光是牠們的語言）
//     露滴 露水落進凝膠裡的濕潤回響
//   另外：每一隻的音高都有一點點自己的偏差（聲紋）；突變會改變聲音（M4）；
//   聲音會從牠在畫面上的那一側傳出來。
//   五種聲音的代號（chime、bubble…）沒有改，訪客之前孵的生物會直接換成新的聲音。
// ============================================================================

const VOICES = {
  chime:  { label: '晶鳴', base: 520, gap: 0.22, desc: '晶核被光撥動時的共鳴，像玻璃碗' },
  bubble: { label: '囊泡', base: 380, gap: 0.12, desc: '凝膠囊泡一顆顆脹縮、破開' },
  coo:    { label: '腔鳴', base: 150, gap: 0.36, desc: '身體空腔裡的低吟，母音慢慢變形' },
  chirp:  { label: '光訊', base: 880, gap: 0.22, desc: '跟著核心光閃爍節奏的顫音' },
  drop:   { label: '露滴', base: 700, gap: 0.16, desc: '露水落進凝膠裡的濕潤回響' }
};

const Voice = { ctx: null, out: null, on: true, unlocked: false, noise: null };

// 瀏覽器規定：要等使用者點過畫面或按過鍵，聲音才能開始播放
for (const ev of ['pointerdown', 'keydown', 'touchstart']) {
  window.addEventListener(ev, () => { Voice.unlocked = true; audioReady(); }, { once: true, passive: true });
}

function audioReady() {
  if (!Voice.on || !Voice.unlocked) return false;
  if (!Voice.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    const ac = new AC();
    Voice.ctx = ac;
    Voice.out = ac.createGain();
    Voice.out.gain.value = 0.4;
    Voice.out.connect(ac.destination);
    // 一點點回聲，像聲音在樹幹之間來回
    const delay = ac.createDelay(1);
    delay.delayTime.value = 0.19;
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    const fb = ac.createGain();
    fb.gain.value = 0.28;
    const wet = ac.createGain();
    wet.gain.value = 0.35;
    Voice.out.connect(delay);
    delay.connect(lp);
    lp.connect(fb);
    fb.connect(delay);
    lp.connect(wet);
    wet.connect(ac.destination);
  }
  if (Voice.ctx.state === 'suspended') Voice.ctx.resume();
  return true;
}

// ---------------------------------------------------------------- 基本的發聲零件
// 音量包絡：很快變大聲，再慢慢消失
function envelope(g, t0, vol, attack, dur) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

// 1. 單純的音：波形、起始與結束頻率、長度、音量
function tone(t0, o, dest) {
  const ac = Voice.ctx;
  const { type = 'sine', f0, f1 = f0, dur = 0.3, vol = 0.3, attack = 0.006, glide = dur, vib = 0, vibRate = 6 } = o;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + glide);
  const g = ac.createGain();
  envelope(g, t0, vol, attack, dur);
  if (vib) {
    const lfo = ac.createOscillator();
    lfo.frequency.value = vibRate;
    const lg = ac.createGain();
    lg.gain.value = vib;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + dur + 0.05);
  }
  osc.connect(g);
  g.connect(dest);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// 2. 濾過的雜訊：像氣流、水、凝膠的質感。q 越大，越像有音高的共鳴
function noiseBuffer() {
  if (Voice.noise) return Voice.noise;
  const ac = Voice.ctx;
  const buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  Voice.noise = buf;
  return buf;
}
function noiseHit(t0, o, dest) {
  const ac = Voice.ctx;
  const { f0, f1 = f0, q = 1, dur = 0.2, vol = 0.2, attack = 0.004 } = o;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer();
  src.loop = true;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = q;
  bp.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  const g = ac.createGain();
  envelope(g, t0, vol, attack, dur);
  src.connect(bp);
  bp.connect(g);
  g.connect(dest);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.05);
}

// 3. FM 合成：一個音去搖晃另一個音的頻率。比例不是整數時，會出現不像任何樂器的泛音
//    trem＝音量一明一暗的速度（像光在閃）
function fmTone(t0, o, dest) {
  const ac = Voice.ctx;
  const { f0, f1 = f0, ratio = 1.41, index = 1, index1 = index, dur = 0.3, vol = 0.2, attack = 0.01, trem = 0, tremDepth = 0.8 } = o;
  const car = ac.createOscillator();
  const mod = ac.createOscillator();
  car.frequency.setValueAtTime(f0, t0);
  mod.frequency.setValueAtTime(f0 * ratio, t0);
  if (f1 !== f0) {
    car.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    mod.frequency.exponentialRampToValueAtTime(f1 * ratio, t0 + dur);
  }
  const mg = ac.createGain();
  mg.gain.setValueAtTime(f0 * index, t0);
  mg.gain.linearRampToValueAtTime(f1 * index1, t0 + dur);
  mod.connect(mg);
  mg.connect(car.frequency);
  const g = ac.createGain();
  envelope(g, t0, vol, attack, dur);
  let node = car;
  if (trem) {
    const tg = ac.createGain();
    tg.gain.value = 1 - tremDepth / 2;
    const lfo = ac.createOscillator();
    lfo.type = 'square';
    lfo.frequency.value = trem;
    const lg = ac.createGain();
    lg.gain.value = tremDepth / 2;
    lfo.connect(lg);
    lg.connect(tg.gain);
    car.connect(tg);
    node = tg;
    lfo.start(t0);
    lfo.stop(t0 + dur + 0.05);
  }
  node.connect(g);
  g.connect(dest);
  car.start(t0); mod.start(t0);
  car.stop(t0 + dur + 0.05); mod.stop(t0 + dur + 0.05);
}

// 4. 共鳴腔：粗糙的鋸齒波穿過兩個「母音」濾波器，母音從 a 慢慢變到 b（像 oo → ah）
function formantTone(t0, o, dest) {
  const ac = Voice.ctx;
  const { f0, f1 = f0, dur = 0.5, vol = 0.3, attack = 0.06, a = [320, 860], b = [680, 1200], vib = 3 } = o;
  const osc = ac.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
  const lfo = ac.createOscillator();
  lfo.frequency.value = 4.3;
  const lg = ac.createGain();
  lg.gain.value = vib;
  lfo.connect(lg);
  lg.connect(osc.frequency);
  const g = ac.createGain();
  envelope(g, t0, vol, attack, dur);
  for (let k = 0; k < 2; k++) {
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 7;
    bp.frequency.setValueAtTime(a[k], t0);
    bp.frequency.exponentialRampToValueAtTime(b[k], t0 + dur * 0.8);
    osc.connect(bp);
    bp.connect(g);
  }
  g.connect(dest);
  osc.start(t0); lfo.start(t0);
  osc.stop(t0 + dur + 0.05); lfo.stop(t0 + dur + 0.05);
}

// ---------------------------------------------------------------- 五種聲音
// 玻璃碗的泛音比例（不是 2、3、4 倍，所以聽起來像透明的固體，不像樂器）
const GLASS = [[1, 0.16, 1.7], [2.32, 0.07, 1.0], [4.25, 0.035, 0.55], [6.63, 0.016, 0.3]];

function voiceNote(kind, t, f, v, dest) {
  switch (kind) {
    case 'bubble': {
      // 3～4 顆小囊泡在很短的時間裡接連脹開、破掉，每顆音高都不太一樣
      const n = 3 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) {
        const tt = t + i * (0.025 + Math.random() * 0.03);
        const ff = f * (0.75 + Math.random() * 0.5);
        tone(tt, { f0: ff, f1: ff * 2.4, glide: 0.045, dur: 0.07, vol: (0.34 - i * 0.05) * v }, dest);
        noiseHit(tt, { f0: ff * 3, q: 14, dur: 0.035, vol: 0.08 * v }, dest);
      }
      break;
    }
    case 'coo':
      // 低沉的空腔嗡鳴＋更低的一個音墊底，母音從 oo 慢慢張開成 ah
      formantTone(t, { f0: f * 1.04, f1: f * 0.94, dur: 0.6, vol: 0.62 * v }, dest);
      tone(t, { f0: f / 2, dur: 0.55, attack: 0.08, vol: 0.12 * v }, dest);
      break;
    case 'chirp':
      // 光訊：FM 的金屬感泛音，音量跟著「光的閃爍」快速一明一暗
      fmTone(t, { f0: f, f1: f * 1.35, ratio: 1.414, index: 2.6, index1: 0.4, dur: 0.24, trem: 26, vol: 0.32 * v }, dest);
      noiseHit(t, { f0: f * 5, q: 6, dur: 0.02, vol: 0.07 * v }, dest);
      break;
    case 'drop':
      // 露滴：一下撞擊敲進很窄的共鳴裡，音高往下滑，像水滴沉進凝膠；後面跟著一圈小小的漣漪
      noiseHit(t, { f0: f * 1.7, f1: f * 0.7, q: 38, dur: 0.28, vol: 2.2 * v }, dest);
      tone(t, { f0: f * 1.7, f1: f * 0.75, glide: 0.15, dur: 0.2, vol: 0.22 * v }, dest);
      tone(t + 0.08, { f0: f * 2.6, f1: f * 1.9, glide: 0.06, dur: 0.08, vol: 0.07 * v }, dest);
      break;
    default: // chime 晶鳴：輕輕一敲，玻璃般的泛音；最低的音有兩個差一點點的，會慢慢「拍」出光暈般的晃動
      noiseHit(t, { f0: f * 4, q: 9, dur: 0.035, vol: 0.05 * v }, dest);
      for (const [m, vol, dur] of GLASS) tone(t, { f0: f * m, dur, attack: 0.004, vol: vol * 0.75 * v }, dest);
      tone(t, { f0: f + 3.5, dur: 1.5, attack: 0.02, vol: 0.05 * v }, dest);
  }
}

// ★ M4：突變也會改變聲音（evolution.js 的基因）
//   亮核：多一道很高的光暈；硬膜：多一點金屬的低鳴；保水膜：多一顆濕濕的小泡
function geneColor(genes, t, f, v, dest) {
  if (!genes) return;
  if (genes.lumen > 0) tone(t + 0.02, { f0: f * 8.1, dur: 0.3, attack: 0.01, vol: 0.022 * genes.lumen * v }, dest);
  if (genes.shell > 0) fmTone(t, { f0: f * 0.5, ratio: 3.7, index: 1.3, index1: 0.2, dur: 0.35, vol: 0.06 * genes.shell * v }, dest);
  if (genes.hydro > 0) tone(t + 0.05, { f0: f * 1.3, f1: f * 2.8, glide: 0.04, dur: 0.06, vol: 0.09 * genes.hydro * v }, dest);
}

// mood：pet 被摸、joy 開心翻滾、greet 打招呼、sad 難過（死亡）、wake 重生／孵化
//   音程刻意不用一般的大三度、五度（那會像人類的旋律），用稍微偏一點的比例
const MOODS = {
  pet:   { seq: [1], gap: 1 },
  joy:   { seq: [1, 1.17, 1.37], gap: 0.75 },
  greet: { seq: [1, 1.12], gap: 1 },
  sad:   { seq: [1, 0.89, 0.74], gap: 1.5, dark: 900 },
  wake:  { seq: [0.74, 0.89, 1, 1.17], gap: 1, breath: true }
};

// opt：{ pan: -1～1 左右聲道, detune: 這一隻自己的音高偏差, genes: 基因 }
function playVoice(voice, mood = 'pet', vol = 1, opt = {}) {
  if (!voice || vol <= 0.02 || !audioReady()) return;
  const ac = Voice.ctx;
  const v = VOICES[voice.kind] || VOICES.chime;
  const M = MOODS[mood] || MOODS.pet;
  const f = v.base * Math.pow(2, (voice.pitch || 0) / 12) * (1 + (opt.detune || 0));

  // 這一聲專用的小通道：難過時聲音變悶、硬膜讓聲音暗一點，再決定從左邊還是右邊出來
  const bus = ac.createGain();
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  const shell = opt.genes ? opt.genes.shell : 0;
  lp.frequency.value = (M.dark || 9000) * (1 - 0.35 * shell);
  bus.connect(lp);
  let last = lp;
  if (ac.createStereoPanner) {
    const pn = ac.createStereoPanner();
    pn.pan.value = constrain(opt.pan || 0, -0.8, 0.8);
    lp.connect(pn);
    last = pn;
  }
  last.connect(Voice.out);

  let t = ac.currentTime + 0.01;
  if (M.breath) {
    // 重生：先是一口氣般的霧聲，慢慢凝結成聲音
    noiseHit(t, { f0: f * 2, f1: f * 4, q: 0.8, dur: 0.5, attack: 0.3, vol: 0.06 * vol }, bus);
    t += 0.3;
  }
  M.seq.forEach((m, i) => {
    const ti = t + i * v.gap * M.gap;
    voiceNote(voice.kind, ti, f * m, vol, bus);
    if (i === 0) geneColor(opt.genes, ti, f * m, vol, bus);
  });
  // 聲音播完之後，把這個小通道拆掉
  const total = (M.seq.length * v.gap * M.gap + 2.5) * 1000;
  setTimeout(() => { try { last.disconnect(); } catch (e) {} }, total);
}

// 讓一隻生物出聲：離鏡頭越遠越小聲，同一種聲音不會連續一直叫
function speak(c, mood = 'pet', vol = 1) {
  if (!c || !c.voice) return;
  const cooldown = mood === 'greet' ? 180 : 6;
  if (frameCount - (c.lastVoice != null ? c.lastVoice : -9999) < cooldown) return;
  c.lastVoice = frameCount;
  const dx = c.x - ex, dy = c.y - ey, dz = c.z - ez;
  const d = Math.hypot(dx, dy, dz);
  const fall = Math.pow(constrain(1 - d / 1100, 0, 1), 1.5);
  // 牠在畫面的左邊還是右邊（跟 sketch.js 的 screenRay 用同一個「右方」）
  const fx = tx - ex, fz = tz - ez, fl = Math.hypot(fx, fz) || 1;
  const pan = d > 1 ? ((-fz / fl) * dx + (fx / fl) * dz) / Math.max(40, Math.hypot(dx, dz)) : 0;
  // 聲紋：每一隻都有一點點自己的音高偏差（±3%），同一種聲音也聽得出是不同隻
  const detune = Math.sin((c.ph || 0) * 7.3) * 0.03;
  playVoice(c.voice, mood, vol * fall, { pan, detune, genes: c.genes });
}
