// ============================================================================
// 晶靈樹醫的森林 — 聲音 voice.js
// 每隻生物都有自己的「聲音」：用瀏覽器內建的 Web Audio API 即時合成，不需要音檔。
// 參考：https://developer.mozilla.org/zh-TW/docs/Web/API/Web_Audio_API
// ============================================================================

const VOICES = {
  chime:  { label: '風鈴', base: 660, gap: 0.14 },
  bubble: { label: '泡泡', base: 420, gap: 0.1 },
  coo:    { label: '咕嚕', base: 260, gap: 0.3 },
  chirp:  { label: '啾啾', base: 1250, gap: 0.24 },
  drop:   { label: '水滴', base: 820, gap: 0.13 }
};

const Voice = { ctx: null, out: null, on: true, unlocked: false };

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

// 發出一個音：波形、起始與結束頻率、長度、音量
function tone(t0, o) {
  const ac = Voice.ctx;
  const { type = 'sine', f0, f1 = f0, dur = 0.3, vol = 0.3, attack = 0.006, glide = dur, vib = 0, filter = 0 } = o;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + glide);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  let node = osc;
  if (filter) {
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = filter;
    osc.connect(lp);
    node = lp;
  }
  if (vib) {
    const lfo = ac.createOscillator();
    lfo.frequency.value = 6;
    const lg = ac.createGain();
    lg.gain.value = vib;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + dur + 0.05);
  }
  node.connect(g);
  g.connect(Voice.out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// 五種音色各自怎麼發聲
function voiceNote(kind, t, f, v) {
  switch (kind) {
    case 'bubble':
      tone(t, { f0: f * 0.7, f1: f * 1.8, dur: 0.13, glide: 0.1, vol: 0.34 * v });
      break;
    case 'coo':
      tone(t, { type: 'triangle', f0: f * 1.08, f1: f * 0.9, dur: 0.45, attack: 0.05, vib: 9, filter: 900, vol: 0.42 * v });
      break;
    case 'chirp':
      tone(t, { type: 'square', f0: f, f1: f * 1.45, dur: 0.09, glide: 0.07, filter: 3200, vol: 0.12 * v });
      tone(t + 0.11, { type: 'square', f0: f * 1.1, f1: f * 1.6, dur: 0.08, glide: 0.06, filter: 3200, vol: 0.1 * v });
      break;
    case 'drop':
      tone(t, { f0: f * 1.9, f1: f * 0.72, dur: 0.17, glide: 0.12, vol: 0.32 * v });
      break;
    default: // chime：鐘聲的泛音不是整數倍，聽起來才像風鈴
      tone(t, { f0: f, dur: 1.1, vol: 0.2 * v });
      tone(t, { f0: f * 2.76, dur: 0.5, vol: 0.06 * v });
      tone(t, { f0: f * 5.4, dur: 0.2, vol: 0.025 * v });
  }
}

// mood：pet 被摸、joy 開心翻滾、greet 打招呼、sad 難過（之後死亡用）、wake 重生
function playVoice(voice, mood = 'pet', vol = 1) {
  if (!voice || vol <= 0.02 || !audioReady()) return;
  const v = VOICES[voice.kind] || VOICES.chime;
  const f = v.base * Math.pow(2, (voice.pitch || 0) / 12);
  const seq = {
    pet: [1],
    joy: [1, 1.26, 1.5],
    greet: [1, 1.26],
    sad: [1, 0.84, 0.67],
    wake: [0.67, 0.84, 1, 1.26]
  }[mood] || [1];
  const t = Voice.ctx.currentTime + 0.01;
  seq.forEach((m, i) => voiceNote(voice.kind, t + i * v.gap, f * m, vol));
}

// 讓一隻生物出聲：離鏡頭越遠越小聲，同一種聲音不會連續一直叫
function speak(c, mood = 'pet', vol = 1) {
  if (!c || !c.voice) return;
  const cooldown = mood === 'greet' ? 180 : 6;
  if (frameCount - (c.lastVoice != null ? c.lastVoice : -9999) < cooldown) return;
  c.lastVoice = frameCount;
  const d = Math.hypot(c.x - ex, c.y - ey, c.z - ez);
  const fall = Math.pow(constrain(1 - d / 1100, 0, 1), 1.5);
  playVoice(c.voice, mood, vol * fall);
}
