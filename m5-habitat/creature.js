// ============================================================================
// 晶靈樹醫 — 生物類別 Creature
// 每一隻生物都是這個類別做出來的「物件」：有自己的外觀、能量、個性與行為。
// ============================================================================

// 生物外觀基礎幾何常數（雲霧身體的 11 顆囊泡、4 條觸鬚的方向）
const LOBES = [
  [0, 0, -11, 12], [-10, -1, -9, 9], [10, 0, -9, 9], [-5, 15, -5, 8],
  [8, 14, -5, 7], [-17, 6, -4, 8], [16, 7, -3, 8.5], [-15, -7, -3, 9],
  [14, -8, -4, 9.5], [0, -16, -4, 9], [0, 0, 0, 13.5]
];
const STR = [[-11, -5, -9], [11, -5, -9], [-9, 8, -9], [9, 8, -9]];

// ★ M5：生與死的時間（單位：幀，60 幀約 1 秒）
const STARVE_FRAMES = 1500;  // 能量歸零後撐多久（約 25 秒）
const DRY_FRAMES = 1200;     // 水分歸零後撐多久（約 20 秒）
const DIE_FRAMES = 150;      // 身體散成霧的時間
const REACH_FRAMES = 100;    // 菌絲從母樹伸過來接晶核的時間
const EGG_FRAMES = 2700;     // 露卵自己重新凝聚要多久（約 45 秒）
const DEATH_TEXT = {
  treefall: '被落下的枝幹砸散了',
  starve: '的核心光熄滅了，身體散成了霧',
  dry: '的身體乾掉了，散成了霧'
};

// ============================================================================
// 物件導向生物類別：Creature（每隻生物平等獨立，擁有外觀、發光與個性）
// ============================================================================
class Creature {
  constructor(cfg) {
    this.id = cfg.id;
    this.name = cfg.name;
    this.creator = cfg.creator || '原始森林';
    this.bodyColor = cfg.bodyColor || [246, 244, 236];
    this.coreColor = cfg.coreColor || [255, 210, 110];
    this.glowPower = cfg.glowPower != null ? cfg.glowPower : 1.0;
    this.size = cfg.size != null ? cfg.size : 0.85;
    this.trait = cfg.trait || 'curious';

    this.home = cfg.home ? { ...cfg.home } : { x: 220, y: -110, z: 100 };
    this.x = cfg.x != null ? cfg.x : this.home.x;
    this.y = cfg.y != null ? cfg.y : this.home.y;
    this.z = cfg.z != null ? cfg.z : this.home.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;

    this.yaw = random(TWO_PI);
    this.pit = 0;
    this.roll = 0;

    this.en = cfg.en != null ? cfg.en : 0.72;
    this.hyd = 1.0;
    this.glow = this.trait === 'sleepy' ? 0.15 : 0.6;
    this.curl = this.trait === 'sleepy' ? 0.6 : 0;

    this.react = 0;
    this.spin = 0;
    this.treatT = 0;
    this.pets = 0;
    this.petT = -999;
    this.greetT = 0;
    this.ph = random(TWO_PI);
    this.wanderAng = random(TWO_PI);

    // ★ M5：訪客可以自訂的部分。預設值＝皮皮原本的樣子，所以原本的五隻長相不變。
    //   eyes：round 圓圓／big 水汪汪／smile 彎彎笑／sleepy 瞇瞇／dot 豆豆
    //   mouth：smile 小微笑／o 圓圓／cat 貓嘴／none 不用嘴
    //   blush：腮紅顏色，null＝不要腮紅
    this.face = { eyes: 'round', mouth: 'smile', blush: [255, 155, 175], ...(cfg.face || {}) };
    this.voice = { kind: 'chime', pitch: 0, ...(cfg.voice || {}) };

    // ★ M5：從露卵孵化。hatchT > 0 表示還在卵裡；grow 是剛孵出來時的體型比例，會慢慢長回 1
    this.hatchT = cfg.hatchT || 0;
    this.hatchTotal = this.hatchT || 1;
    this.grow = this.hatchT > 0 ? 0.55 : 1;

    // ★ M5：生命狀態。alive 活著 → dying 散成霧 → seed 晶核被菌絲送回家 → egg 露卵重生 → alive
    this.state = 'alive';
    this.stateT = 0;
    this.lives = 1;       // 第幾生
    this.starveT = 0;     // 能量歸零多久了
    this.dryT = 0;        // 水分歸零多久了
    this.sun = 0;         // 現在被光柱曬到的程度
    this.eggP = 0;        // 露卵重新凝聚的進度 0→1
    this.path = null;     // 晶核回家的菌絲路徑
    this.pathS = 0;
    this.slot = -1;       // 在根洞的第幾個位置
  }

  // 真正「活著、在森林裡行動」的狀態（不在卵裡、也沒有散成霧）
  get alive() {
    return this.state === 'alive' && this.hatchT <= 0;
  }

  // ---------------------------------------------------------------- 死亡與重生
  die(cause) {
    if (!this.alive) return;
    this.state = 'dying';
    this.stateT = 0;
    this.deathCause = cause;
    this.vx = this.vy = this.vz = 0;
    this.react = 0;
    this.spin = 0;
    this.treatT = 0;
    speak(this, 'sad', 1);
    logEvent(`${this.name}${DEATH_TEXT[cause] || '散成了霧'}`);
  }

  updateAfterlife() {
    this.stateT++;
    if (this.state === 'dying') {
      // 身體一顆顆囊泡鬆開、往上飄散，晶核慢慢往下沉
      this.y = min(this.y + 0.2, -6 - groundY(this.x, this.z));
      if (frameCount % 3 === 0) {
        sparks.push({
          x: this.x + random(-14, 14), y: this.y + random(-10, 10), z: this.z + random(-14, 14),
          vx: random(-0.3, 0.3), vy: random(-0.9, -0.3), vz: random(-0.3, 0.3),
          life: 0.9, r: random(2, 3.4), c: [...this.bodyColor]
        });
      }
      if (this.stateT >= DIE_FRAMES) this.becomeSeed();
    } else if (this.state === 'seed') {
      // 先等菌絲從母樹那頭伸過來，再沿著菌絲被送回去
      if (this.stateT > REACH_FRAMES) {
        this.pathS = min(this.pathLen, this.pathS + 3);
        const p = pointOnPath(this.path, this.pathS);
        this.x = p.x; this.y = p.y - 2; this.z = p.z;
        if (this.pathS >= this.pathLen) this.becomeEgg();
      }
    } else if (this.state === 'egg') {
      this.eggP = min(1, this.eggP + 1 / EGG_FRAMES);
      if (this.eggP >= 1) this.revive();
    }
  }

  becomeSeed() {
    this.state = 'seed';
    this.stateT = 0;
    this.y = -3 - groundY(this.x, this.z);
    this.slot = takeNestSlot(this);
    const goal = nestSlotPos(this.slot);
    this.path = myceliumPath(this.x, this.z, goal.x, goal.z);
    this.pathLen = this.path[this.path.length - 1].s;
    this.pathS = 0;
  }

  becomeEgg() {
    this.state = 'egg';
    this.stateT = 0;
    this.eggP = 0;
    const p = nestSlotPos(this.slot);
    this.x = p.x; this.y = p.y; this.z = p.z;
    logEvent(`${this.name} 的晶核回到了母樹的根洞，正在露卵裡重新凝聚`);
  }

  // 分一點光給露卵（訪客點牠、或樹醫同伴靠過來）
  shareLight(amount) {
    if (this.state !== 'egg') return;
    this.eggP = min(1, this.eggP + amount);
    this.react = 20;
  }

  revive() {
    releaseNestSlot(this);
    this.state = 'alive';
    this.stateT = 0;
    this.lives++;
    this.en = 0.45;
    this.hyd = 1;
    this.starveT = this.dryT = 0;
    this.curl = 0;
    this.grow = 0.6;
    this.glow = 0.3;
    this.path = null;
    this.hatch();
    logEvent(`${this.name} 醒來了，這是牠的第 ${this.lives} 生`);
  }

  // 晶核＋接牠回家的菌絲
  renderSeed() {
    const P = this.path;
    if (!P) return;
    const n = P.length;
    // 菌絲：一開始從母樹那頭長過來，之後只留晶核前方還沒走完的那段
    let from;
    if (this.stateT <= REACH_FRAMES) from = Math.floor((n - 1) * (1 - this.stateT / REACH_FRAMES));
    else from = indexOnPath(P, this.pathS);
    push();
    drawingContext.depthMask(false);
    blendMode(ADD);
    noFill();
    const fl = 0.8 + 0.2 * Math.sin(frameCount * 0.1);
    // 主菌絲
    stroke(130, 240, 160, 200 * fl);
    strokeWeight(3);
    beginShape();
    for (let i = from; i < n; i++) vertex(P[i].x, P[i].y, P[i].z);
    endShape();
    // 旁邊分岔出去的細菌絲
    strokeWeight(1.4);
    stroke(130, 240, 160, 120 * fl);
    beginShape(LINES);
    for (let i = Math.max(from, 1); i < n - 1; i++) {
      if (!P[i].br) continue;
      const a = P[i - 1], b = P[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z, dl = Math.hypot(dx, dz) || 1;
      const L = 14 + (i % 3) * 6;
      vertex(P[i].x, P[i].y, P[i].z);
      vertex(P[i].x - (dz / dl) * L * P[i].br + (dx / dl) * 6, P[i].y, P[i].z + (dx / dl) * L * P[i].br + (dz / dl) * 6);
    }
    endShape();
    // 沿著菌絲往母樹流的光點
    stroke(200, 255, 190, 230);
    strokeWeight(7);
    beginShape(POINTS);
    for (let k = 0; k < 5; k++) {
      const s = ((frameCount * 4 + k * 70) % Math.max(1, this.pathLen));
      if (indexOnPath(P, s) < from) continue;
      const q = pointOnPath(P, s);
      vertex(q.x, q.y - 1, q.z);
    }
    endShape();
    noStroke();
    // 晶核：失去光的石英，只剩一點點核心色在呼吸
    translate(this.x, this.y - 2, this.z);
    blendMode(BLEND);
    fill(190, 198, 202);
    sphere(3.6, 9, 7);
    blendMode(ADD);
    const cc = this.coreColor, k = 0.45 + 0.25 * Math.sin(frameCount * 0.08);
    fill(cc[0], cc[1], cc[2], 120 * k);
    sphere(8, 9, 7);
    blendMode(BLEND);
    drawingContext.depthMask(true);
    pop();
  }

  // 破卵而出
  hatch() {
    releaseNestSlot(this); // 離開根洞，把位置讓出來
    this.react = 60;
    this.vy = -2.2;
    for (let i = 0; i < 26; i++) {
      const a = random(TWO_PI), s = random(0.6, 2.2);
      sparks.push({
        x: this.x, y: this.y, z: this.z,
        vx: Math.cos(a) * s, vy: random(-2.2, -0.3), vz: Math.sin(a) * s,
        life: 1.1, r: random(1.4, 2.8), c: random() < 0.6 ? [...this.coreColor] : [235, 245, 240]
      });
    }
    speak(this, 'wake');
  }

  // 互動者輕撫生物
  pet() {
    // 點根洞裡的露卵＝分一點光給牠
    if (this.state === 'egg') {
      this.shareLight(0.06);
      speak(this, 'pet', 0.6);
      for (let i = 0; i < 8; i++) {
        sparks.push({ x: this.x + random(-8, 8), y: this.y - 10, z: this.z + random(-8, 8), vx: 0, vy: random(-0.6, -0.2), vz: 0, life: 0.9, r: random(1.2, 2.2), c: [...this.coreColor] });
      }
      return;
    }
    if (!this.alive) return;
    this.react = 72;
    this.glow = min(1.3, this.glowPower + 0.3);
    this.pets = (frameCount - this.petT < 80) ? this.pets + 1 : 1;
    this.petT = frameCount;
    speak(this, this.pets >= 3 ? 'joy' : 'pet');
    if (this.pets >= 3) {
      this.pets = 0;
      this.spin = 48;
      this.en = min(1, this.en + 0.05);
      for (let i = 0; i < 14; i++) {
        const a = random(TWO_PI), s = random(1, 2.3);
        sparks.push({
          x: this.x, y: this.y, z: this.z,
          vx: Math.cos(a) * s, vy: random(-2, -0.4), vz: Math.sin(a) * s,
          life: 1, r: random(1.5, 2.8), c: [...this.coreColor]
        });
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = random(TWO_PI), s = random(0.6, 1.8);
      sparks.push({
        x: this.x + random(-6, 6), y: this.y + random(-6, 6), z: this.z + random(-6, 6),
        vx: Math.cos(a) * s, vy: random(-1.5, -0.2), vz: Math.sin(a) * s,
        life: 1, r: random(1.2, 2.4),
        c: random() < 0.5 ? [...this.coreColor] : [220, 250, 235]
      });
    }
  }

  update(all, isManual, guideVec) {
    // 還在露卵裡：不動，等時間到破卵
    if (this.hatchT > 0) {
      this.hatchT--;
      this.vx = this.vy = this.vz = 0;
      if (this.hatchT === 0) this.hatch();
      return;
    }
    // ★ M5：死去之後（散霧 → 晶核回家 → 露卵重生）走另一套流程
    if (this.state !== 'alive') { this.updateAfterlife(); return; }
    if (this.grow < 1) this.grow = min(1, this.grow + 0.0025);

    // 能量緩慢消耗
    const speedNow = Math.hypot(this.vx, this.vy, this.vz);
    this.en = max(0, this.en - (0.00003 + min(8, speedNow) * 0.000008));
    const vigor = 0.38 + 0.62 * min(1, this.en * 2);

    // ★ M5：水分。平常慢慢蒸散；待在光柱裡會乾得很快（M1：移動光斑的局部脫水壓力）
    this.sun = sunExposure(this.x, this.y, this.z);
    this.hyd = max(0, this.hyd - (0.00006 + this.sun * 0.0006));

    // ★ M5：能量或水分歸零太久，就撐不下去了
    this.starveT = this.en <= 0.001 ? this.starveT + 1 : max(0, this.starveT - 3);
    this.dryT = this.hyd <= 0.001 ? this.dryT + 1 : max(0, this.dryT - 3);
    if (this.starveT > STARVE_FRAMES) { this.die('starve'); return; }
    if (this.dryT > DRY_FRAMES) { this.die('dry'); return; }

    // 1. 地震防禦狀態
    if (globalQuakeT > 0) {
      this.curl = min(1, this.curl + 0.22);
      this.vx *= 0.85; this.vy *= 0.85; this.vz *= 0.85;
    } else if (isManual) {
      // 2. 被選取時：完全人為操控（停下自主亂跑，沒有按鍵就乖乖原地懸浮等待）
      this.curl = max(0, this.curl - 0.06);
      if (guideVec) {
        const fl = Math.hypot(tx - ex, tz - ez) || 1;
        const fx = (tx - ex) / fl, fz = (tz - ez) / fl;
        this.vx += (fx * guideVec.z - fz * guideVec.x) * 0.85 * vigor;
        this.vz += (fz * guideVec.z + fx * guideVec.x) * 0.85 * vigor;
        this.vy += guideVec.y * 0.78 * vigor;
        this.vx *= 0.94; this.vy *= 0.94; this.vz *= 0.94;
        this.home = { x: this.x, y: this.y, z: this.z };
      } else {
        this.vx *= 0.84;
        this.vy *= 0.84;
        this.vz *= 0.84;
      }
    } else {
      // 3. 自主生命本能（依各自個性與生態需求行動）
      let ax = 0, ay = 0, az = 0;

      // 尋覓鄰近同伴（社交互動）
      let nearest = null, nearestD = 1e9;
      for (const other of all) {
        if (other === this || !other.alive) continue; // 還在卵裡、或已經散成霧的不算
        const dx = other.x - this.x;
        const dy = other.y - this.y;
        const dz = other.z - this.z;
        const d = Math.hypot(dx, dy, dz) || 1;
        if (d < nearestD) { nearestD = d; nearest = other; }
        // 柔軟防重疊推力（Separation）
        if (d < 54) {
          const pushF = (54 - d) * 0.015;
          ax -= (dx / d) * pushF;
          ay -= (dy / d) * pushF;
          az -= (dz / d) * pushF;
        }
      }

      // ★ M5：口渴而且比肚子餓更急 → 先下降到溪面補水（M2：脫水時立即下降掠過溪面）
      const thirsty = this.hyd < 0.3 && this.hyd < this.en;
      if (thirsty) {
        this.curl = max(0, this.curl - 0.05);
        const wz = this.z + Math.sin(frameCount * 0.01 + this.ph) * 40;
        ax += (cx(wz) - this.x) * 0.006;
        ay += (-24 - this.y) * 0.008;
        az += (wz - this.z) * 0.004;
      } else if (this.en < 0.28) {
        // 能量低時優先尋找最近真菌進食
        this.curl = max(0, this.curl - 0.04);
        let bestP = null, bd = 1e9;
        for (const f of fungi) {
          if (f.s < 0.15) continue;
          const p = fpos(f);
          const dd = Math.hypot(p[0] - this.x, p[1] - this.y, p[2] - this.z);
          if (dd < bd) { bd = dd; bestP = p; }
        }
        if (bestP) {
          const d = Math.hypot(bestP[0] - this.x, bestP[1] - this.y, bestP[2] - this.z) || 1;
          ax += ((bestP[0] - this.x) / d) * 0.42;
          ay += ((bestP[1] - this.y) / d) * 0.42;
          az += ((bestP[2] - this.z) / d) * 0.42;
        }
      } else {
        // 依個性展現獨特行為
        this.wanderAng += Math.sin(frameCount * 0.015 + this.ph) * 0.04;
        const roamX = this.home.x + Math.cos(this.wanderAng) * 110;
        const roamZ = this.home.z + Math.sin(this.wanderAng) * 110;
        const roamY = this.home.y + Math.sin(frameCount * 0.025 + this.ph) * 28;

        if (this.trait === 'sleepy') {
          if (nearest && nearestD < 105) {
            // 被同伴靠近叫醒，伸懶腰發亮打招呼
            this.curl = max(0, this.curl - 0.07);
            if (this.greetT <= 0) {
              this.greetT = 90;
              this.react = 60;
              this.vy -= 1.8;
              speak(this, 'greet', 0.6);
              sparks.push({ x: this.x, y: this.y, z: this.z, vx: 0, vy: -1.2, vz: 0, life: 1, r: 2.2, c: [...this.coreColor] });
            }
          } else {
            // 平常喜歡回到樹根窩打瞌睡
            this.curl = lerp(this.curl, 0.55 + night * 0.25, 0.03);
            ax += (this.home.x - this.x) * 0.004;
            ay += (this.home.y - this.y) * 0.004;
            az += (this.home.z - this.z) * 0.004;
          }
        } else if (this.trait === 'curious') {
          this.curl = max(0, this.curl - 0.04);
          if (nearest && nearestD < 260 && nearestD > 68) {
            // 主動靠近同伴打招呼
            ax += ((nearest.x - this.x) / nearestD) * 0.24;
            ay += ((nearest.y - this.y) / nearestD) * 0.2;
            az += ((nearest.z - this.z) / nearestD) * 0.24;
            if (nearestD < 105 && frameCount % 90 === 0) {
              this.react = 42;
              speak(this, 'greet', 0.5);
              flow.push({ x: this.x, y: this.y, z: this.z, target: nearest, c: [...this.coreColor] });
            }
          } else {
            ax += (roamX - this.x) * 0.0035;
            ay += (roamY - this.y) * 0.004;
            az += (roamZ - this.z) * 0.0035;
          }
        } else if (this.trait === 'shy') {
          this.curl = max(0, this.curl - 0.04);
          if (nearest && nearestD < 115) {
            // 害羞往外躲開一點，並吐出光泡
            ax -= ((nearest.x - this.x) / nearestD) * 0.26;
            az -= ((nearest.z - this.z) / nearestD) * 0.26;
            if (frameCount % 55 === 0) {
              sparks.push({ x: this.x, y: this.y, z: this.z, vx: random(-0.4, 0.4), vy: -0.7, vz: random(-0.4, 0.4), life: 1.1, r: 2.1, c: [...this.coreColor] });
            }
          } else {
            ax += (roamX - this.x) * 0.003;
            ay += (roamY - this.y) * 0.0035;
            az += (roamZ - this.z) * 0.003;
          }
        } else if (this.trait === 'healer') {
          this.curl = max(0, this.curl - 0.04);
          // 優先去照顧根洞裡正在重生的露卵（M5），其次是虛弱的同伴
          const needy = all.find((o) => o !== this && o.state === 'egg') ||
                        all.find((o) => o !== this && o.alive && o.en < 0.45);
          if (needy) {
            const dx = needy.x - this.x, dy = needy.y - this.y, dz = needy.z - this.z;
            const d = Math.hypot(dx, dy, dz) || 1;
            if (d > 65) {
              ax += (dx / d) * 0.26;
              ay += (dy / d) * 0.22;
              az += (dz / d) * 0.26;
            } else if (frameCount % 8 === 0) {
              this.treatT = 36;
              if (needy.state === 'egg') needy.shareLight(0.006); // 分光給露卵，牠會比較快醒來
              else needy.en = min(1, needy.en + 0.015);
              flow.push({ x: this.x, y: this.y, z: this.z, target: needy, c: [140, 255, 185] });
            }
          } else {
            ax += (roamX - this.x) * 0.0035;
            ay += (roamY - this.y) * 0.004;
            az += (roamZ - this.z) * 0.0035;
          }
        } else {
          // guide：沿著清溪與林間巡遊領航
          this.curl = max(0, this.curl - 0.04);
          const streamZ = Math.sin(frameCount * 0.005 + this.ph) * 320;
          const gx = cx(streamZ) + Math.cos(frameCount * 0.012 + this.ph) * 90;
          const gy = -85 + Math.sin(frameCount * 0.02 + this.ph) * 45;
          ax += (gx - this.x) * 0.0035;
          ay += (gy - this.y) * 0.004;
          az += (streamZ - this.z) * 0.0035;
          if (nearest && nearestD < 130) {
            // 與附近夥伴同步節奏（Alignment）
            ax += (nearest.vx - this.vx) * 0.04;
            az += (nearest.vz - this.vz) * 0.04;
          }
        }
      }

      this.vx = (this.vx + ax * vigor) * 0.94;
      this.vy = (this.vy + ay * vigor) * 0.94;
      this.vz = (this.vz + az * vigor) * 0.94;
    }

    // 速度上限與漂浮位移
    const maxSpd = (isManual ? 8.2 : 4.2) * vigor;
    const sp = Math.hypot(this.vx, this.vy, this.vz);
    if (sp > maxSpd) {
      this.vx *= maxSpd / sp;
      this.vy *= maxSpd / sp;
      this.vz *= maxSpd / sp;
    }

    const bobAmp = this.en <= 0.05 ? 0.03 : (0.06 + 0.1 * min(1, this.en * 2));
    this.x += this.vx;
    this.y += this.vy + Math.sin(frameCount * 0.05 + this.ph) * bobAmp;
    this.z += this.vz;

    // 樹木與邊界碰撞
    const r = Math.hypot(this.x, this.z);
    if (r < R + 28) {
      this.x *= (R + 28) / r;
      this.z *= (R + 28) / r;
    }
    for (const f of farTrees) {
      const dx = this.x - f.x, dz = this.z - f.z;
      const dd = Math.hypot(dx, dz);
      if (dd < f.r + 24) {
        this.x = f.x + (dx / dd) * (f.r + 24);
        this.z = f.z + (dz / dd) * (f.r + 24);
      }
    }
    this.y = constrain(this.y, -920, -18 - groundY(this.x, this.z));
    this.x = constrain(this.x, -1350, 1350);
    this.z = constrain(this.z, -1350, 1350);

    // 朝向姿態
    if (faceCam && this.id === selectedId) {
      const dx = ex - this.x, dy = ey - this.y, dz = ez - this.z;
      const dl = Math.hypot(dx, dy, dz) || 1;
      this.yaw += angDiff(Math.atan2(dx, dz), this.yaw) * 0.08;
      this.pit = lerp(this.pit, -Math.asin(constrain(dy / dl, -1, 1)), 0.08);
      this.roll *= 0.9;
    } else {
      const hsp = Math.hypot(this.vx, this.vz);
      if (hsp > 0.22) {
        const tYaw = Math.atan2(this.vx, this.vz);
        const dYaw = angDiff(tYaw, this.yaw);
        this.yaw += dYaw * 0.09;
        this.roll = lerp(this.roll, constrain(dYaw * 2.0, -0.5, 0.5), 0.1);
      } else {
        this.roll *= 0.9;
      }
      this.pit = lerp(this.pit, constrain(-this.vy * 0.1, -0.5, 0.5), 0.1);
    }

    if (this.react > 0) this.react--;
    if (this.spin > 0) this.spin--;
    if (this.treatT > 0) this.treatT--;
    if (this.greetT > 0) this.greetT--;

    // 發光復甦與自然取食
    let targetGlow = this.en > 0.05 ? Math.pow((this.en - 0.05) / 0.95, 1.2) * this.glowPower : 0;
    if (this.trait === 'sleepy' && this.curl > 0.4) targetGlow *= 0.3;
    if (this.react > 0) targetGlow = min(1.3, targetGlow + (this.react / 72) * 0.35);
    this.glow = lerp(this.glow, targetGlow, 0.05);

    if (this.curl < 0.35) {
      for (const f of fungi) {
        const p = fpos(f);
        if (f.s > 0.08 && Math.hypot(this.x - p[0], this.y - p[1], this.z - p[2]) < 90) {
          f.s -= 0.005;
          f.hl = min(1, f.hl + 0.01);
          this.en = min(1, this.en + 0.0028);
          if (frameCount % 3 === 0) flow.push({ x: p[0], y: p[1], z: p[2], target: this, c: [175, 245, 195] });
        }
      }
      for (const d of drops) {
        const p = dpos(d);
        if (d.s > 0.25 && Math.hypot(this.x - p[0], this.y - p[1], this.z - p[2]) < 75) {
          d.s -= 0.01;
          this.en = min(1, this.en + 0.004);
          this.hyd = min(1, this.hyd + 0.005);
          if (frameCount % 3 === 0) flow.push({ x: p[0], y: p[1], z: p[2], target: this, c: [255, 205, 80] });
        }
      }
      if (this.y > -34 && Math.abs(this.x - cx(this.z)) < hw(this.z) + 10) {
        this.hyd = min(1, this.hyd + 0.008);
        if (frameCount % 20 === 0) ripples.push({ x: this.x, z: this.z, t: 0, water: true });
      }
    }
  }

  strandPos(i, u, T, spd) {
    const t = STR[i];
    const sag = (1 - constrain(this.en * 2.5, 0, 1)) * u * u * 22;
    return [
      t[0] * (1 + u * 1.45) + Math.sin(T * 0.1 + u * 5 + i * 1.7 + this.ph) * u * 6.5 * (0.5 + spd),
      t[1] * (1 + u * 1.1) + Math.cos(T * 0.08 + u * 4 + i) * u * 5.5 + u * u * 9 + sag,
      t[2] - u * (1 - this.curl * 0.8) * 46
    ];
  }

  // 平常（沒有特別情緒時）的眼睛：依設計者選的樣式畫
  drawCalmEye(s, lookX, lookY) {
    const st = this.face.eyes;
    if (st === 'smile') { rotateZ(s * -0.22); scale(1.35, 0.28, 1); fill(36, 40, 50); sphere(1.25, 6, 5); return; }
    if (st === 'sleepy') { scale(1.25, 0.5, 1); fill(36, 40, 50); sphere(1.2, 7, 5); return; }
    if (st === 'dot') { fill(30, 34, 44); sphere(0.85, 6, 5); return; }
    const big = st === 'big';
    scale(big ? 1.3 : 1.05, big ? 1.55 : 1.2, 1);
    fill(32, 36, 46);
    sphere(1.24, 7, 6);
    if (this.en > 0.08) {
      push();
      translate(s * 0.36 + lookX * 0.35, -0.4 + lookY * 0.35, 0.94);
      fill(255, 255, 255, 240);
      sphere(0.4, 5, 4);
      pop();
      if (big) {
        push();
        translate(-s * 0.4, 0.45, 0.9);
        fill(255, 255, 255, 200);
        sphere(0.22, 4, 3);
        pop();
      }
    }
  }

  // 嘴巴：開心、受驚時的表情優先，平常依設計者選的樣式
  drawMouth(happy, shocked) {
    const st = this.face.mouth;
    if (st === 'none') return; // M2 設定：牠其實用體表吸收養分，不一定需要嘴
    push();
    translate(0, 4.1, 12.6);
    if (happy) { scale(1.7, 1.3, 0.45); fill(235, 105, 130); sphere(1.1, 6, 5); }
    else if (shocked) { scale(1.1, 1.2, 0.5); fill(195, 95, 115); sphere(0.9, 6, 5); }
    else if (st === 'o') { scale(0.9, 1.05, 0.45); fill(205, 105, 125); sphere(0.85, 6, 5); }
    else if (st === 'cat') {
      for (const s of [-1, 1]) {
        push();
        translate(s * 0.85, 0, 0);
        scale(1, 0.62, 0.4);
        fill(215, 115, 135);
        sphere(0.82, 6, 4);
        pop();
      }
    } else { scale(1.4, 0.55, 0.4); fill(220, 120, 140); sphere(0.95, 5, 4); }
    pop();
  }

  // 透明的露卵（M2：直徑約 3 公分的透明晶球，卵內有微弱的金光）。p＝0→1 的孵化進度
  renderEgg(p) {
    push();
    translate(this.x, this.y, this.z);
    drawingContext.depthMask(false);
    const wob = 1 + (0.03 + p * 0.05) * Math.sin(frameCount * (0.06 + p * 0.3));
    const r = 15 * this.size * wob;
    fill(228, 238, 234, 80);
    sphere(r, 16, 12);
    blendMode(ADD);
    const cc = this.coreColor, k = 0.2 + 0.8 * p;
    fill(cc[0], cc[1], cc[2], 55 * k);
    sphere(r * 0.6, 12, 8);
    fill(cc[0], cc[1], cc[2], 140 * k);
    sphere(r * 0.2 * (1 + 0.15 * Math.sin(frameCount * 0.12)), 8, 6);
    blendMode(BLEND);
    drawingContext.depthMask(true);
    pop();
  }

  render() {
    if (this.hatchT > 0) { this.renderEgg(1 - this.hatchT / this.hatchTotal); return; }
    if (this.state === 'seed') { this.renderSeed(); return; }
    if (this.state === 'egg') { this.renderEgg(this.eggP); return; }
    // ★ M5：dis＝散成霧的進度（0＝完好）；dry＝乾燥程度（M2：缺水時蒼白、略微縮小）
    const dis = this.state === 'dying' ? constrain(this.stateT / DIE_FRAMES, 0, 1) : 0;
    const dry = constrain(1 - this.hyd / 0.3, 0, 1);
    const c = this.curl;
    const spd = min(Math.hypot(this.vx, this.vy, this.vz) / 6, 1);
    const T = frameCount;
    const isExhausted = this.en < 0.12;
    const flick = this.en <= 0.05 ? 0 : this.en < 0.25 ? constrain(0.35 + 0.65 * Math.sin(T * 0.35), 0, 1) : 1;
    const g = constrain(this.glow * flick, 0, 1.3) * (1 - dis);
    const happy = this.react > 0;
    const bounce = happy ? 1 + 0.2 * Math.sin((72 - this.react) * 0.45) * (this.react / 72) : 1;
    const isSel = this.id === selectedId;

    push();
    translate(this.x, this.y, this.z);

    // 被選中觀察時，腳下淡淡的識別光圈
    if (isSel) {
      push();
      rotateX(HALF_PI);
      noFill();
      stroke(this.coreColor[0], this.coreColor[1], this.coreColor[2], 145);
      strokeWeight(1.8);
      circle(0, 0, 44 * this.size + Math.sin(T * 0.08) * 3);
      noStroke();
      pop();
    }

    rotateY(this.yaw);
    rotateX(this.pit);
    rotateZ(this.roll + (this.spin > 0 ? (1 - this.spin / 48) * TWO_PI : 0));

    const breatheAmp = isExhausted ? 0.018 : 0.04;
    const sc = this.size * this.grow * bounce * (1 - 0.2 * c) * (1 - 0.12 * dry);
    scale(
      sc * (1 + 0.04 * Math.sin(T * 0.9) * c),
      sc * (1 + breatheAmp * Math.sin(T * 0.05 + this.ph)),
      sc * (1 + 0.06 * spd)
    );

    // 觸鬚尾巴（從 4 顆精簡為 3 顆維持 60fps）
    // 乾燥時身體往蒼白的灰白靠
    const bc = dry > 0 ? this.bodyColor.map((v, i) => lerp(v, [232, 232, 226][i], dry * 0.7)) : this.bodyColor;
    const cc = this.coreColor;
    for (let i = 0; i < 4; i++) {
      for (let k = 1; k < 4; k++) {
        push();
        translate(...this.strandPos(i, k / 4, T, spd));
        fill(bc[0], bc[1], bc[2], 235 * (1 - dis));
        sphere(0.75, 4, 4);
        pop();
      }
      const endP = this.strandPos(i, 1, T, spd);
      push();
      translate(...endP);
      if (g > 0.05) {
        emissiveMaterial(cc[0] * g, cc[1] * g, cc[2] * g);
        fill(cc[0], cc[1], cc[2]);
      } else {
        fill(128, 138, 144, 185 * (1 - dis));
      }
      sphere(2.6, 6, 5);
      pop();
    }

    // 半透明雲霧身體
    drawingContext.depthMask(false);
    for (let i = 0; i < LOBES.length; i++) {
      const l = LOBES[i];
      const v = (i % 4) * 3 - 4;
      const r = l[3] * (1 + 0.045 * Math.sin(T * 0.05 + i * 1.3 + this.ph));
      // 散成霧時：每顆囊泡往外、往上飄開，越來越淡
      const m = (1 - c * 0.5) * (1 + dis * 2.2);
      push();
      translate(
        l[0] * m + Math.sin(T * 0.03 + i) * 0.7,
        l[1] * m + Math.cos(T * 0.025 + i * 2) * 0.7 - dis * dis * 26,
        l[2] * m
      );
      fill(
        constrain(bc[0] + v, 0, 255),
        constrain(bc[1] + v, 0, 255),
        constrain(bc[2] + v, 0, 255),
        (150 + 28 * night - 30 * dry) * (1 - dis)
      );
      sphere(r, 11, 8);
      pop();
    }

    // 治療波紋
    if (this.treatT > 0) {
      blendMode(ADD);
      const trP = 1 - this.treatT / 36;
      push();
      rotateX(HALF_PI);
      stroke(140, 255, 190, 150 * (1 - trP));
      strokeWeight(2.2);
      noFill();
      circle(0, 0, 22 + trP * 58);
      pop();
      noStroke();
      blendMode(BLEND);
    }

    // 表情（雙眼高光、腮紅、嘴巴）
    const isShocked = globalQuakeT > 0;
    const blink = ((T + this.id * 37) % 230) < 7;
    const lookX = constrain(this.vx * 0.12, -0.5, 0.5);
    const lookY = constrain(this.vy * 0.12, -0.4, 0.4);

    // 散成霧的前段：閉上眼睛；之後臉也跟著淡去
    for (const s of (dis < 0.35 ? [-1, 1] : [])) {
      push();
      translate(s * 4.4 + lookX * 0.3, -1 + lookY * 0.3, 11.9);
      if (dis > 0) {
        rotateZ(s * 0.15); scale(1.15, 0.12, 1); fill(45, 50, 58); sphere(1.15, 5, 4);
      } else if (happy) {
        rotateZ(s * -0.22); scale(1.35, 0.28, 1); fill(36, 40, 50); sphere(1.25, 6, 5);
      } else if (isShocked) {
        rotateZ(s * 0.35); scale(1.25, 0.18, 1); fill(36, 40, 50); sphere(1.2, 6, 5);
      } else if (this.en <= 0.05 || (this.trait === 'sleepy' && c > 0.35)) {
        rotateZ(s * 0.15); scale(1.15, 0.12, 1); fill(45, 50, 58); sphere(1.15, 5, 4);
      } else if (blink || this.en < 0.25) {
        scale(1.2, this.en < 0.25 ? 0.36 : 0.18, 1); fill(36, 40, 50); sphere(1.2, 6, 5);
      } else {
        this.drawCalmEye(s, lookX, lookY);
      }
      pop();

      // 腮紅（顏色由設計者決定，null＝沒有腮紅）
      const bl = this.face.blush;
      if (bl) {
        push();
        translate(s * 8.2, 3.1, 8.6);
        scale(happy ? 1.35 : 1, 0.65, 0.35);
        fill(bl[0], max(0, bl[1] - (happy ? 20 : 0)), bl[2], happy ? 240 : 170);
        sphere(2.8, 6, 5);
        pop();
      }
    }

    if (dis < 0.35) this.drawMouth(happy, isShocked);

    // 正中心發光核心＋層層光暈
    const gr = 1 + 0.06 * Math.sin(T * 0.07 + this.ph);
    push();
    if (g <= 0.04) {
      fill(108, 118, 125, 95);
      sphere(0.18 * gr, 5, 4);
    } else {
      emissiveMaterial(cc[0] * g, cc[1] * g, cc[2] * g);
      fill(cc[0], cc[1], cc[2], 42);
      sphere(0.15 * gr, 5, 4);
      blendMode(ADD);
      if (g > 0.08) { const l1 = constrain((g - 0.08) / 0.35, 0, 1); fill(cc[0], cc[1], cc[2], 165 * l1); sphere(2.0 * gr * l1, 7, 5); }
      if (g > 0.28) { const l2 = constrain((g - 0.28) / 0.35, 0, 1); fill(cc[0], cc[1], cc[2], 85 * l2); sphere(3.8 * gr * l2, 7, 5); }
      if (g > 0.55) { const l3 = constrain((g - 0.55) / 0.35, 0, 1); fill(cc[0], cc[1], cc[2], 40 * l3); sphere(6.2 * gr * l3, 8, 6); }
      blendMode(BLEND);
    }
    pop();

    drawingContext.depthMask(true);
    pop();
  }
}
