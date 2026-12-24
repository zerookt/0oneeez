// ============================================================================
// 晶靈樹醫的森林 — 生與死 life.js
//
// 森林裡的危險與回家的路：
//   1. 地震與落木（M1：古樹倒伏的局部衝擊）—— 林冠的枝幹斷落，砸到就會散成霧
//   2. 菌絲（M2 引用 Simard 1997 的「樹木之間透過共同菌絲交換養分」）——
//      死去的生物留下晶核，母樹的菌絲把它接回根洞
//   3. 根洞（M2：板根交錯的背風空腔，露卵在這裡孵化）—— 晶核在這裡變回露卵、重新凝聚
//
// 能量與水分耗盡的死亡判斷寫在 creature.js（那是生物自己身體的事）。
// ============================================================================

const WARN_FRAMES = 110;   // 枝幹掉下來之前，地上先出現影子的時間（約 2 秒，讓你來得及躲）
const LIE_FRAMES = 2400;   // 落枝躺在地上多久之後慢慢被苔蘚吞沒
const branches = [];
let nextQuakeF = 0;

// ---------- 根洞裡的位置：同時有好幾顆露卵也不會疊在一起 ----------
const NEST_SLOTS = [[0, 0], [20, 10], [-18, 14], [10, -20], [-14, -18], [26, -8], [-26, -2], [2, 24]];
const nestUsers = new Array(NEST_SLOTS.length).fill(null);

function takeNestSlot(c) {
  let i = nestUsers.indexOf(null);
  if (i < 0) i = Math.floor(Math.random() * NEST_SLOTS.length);
  nestUsers[i] = c;
  return i;
}
function releaseNestSlot(c) {
  const i = nestUsers.indexOf(c);
  if (i >= 0) nestUsers[i] = null;
}
function nestSlotPos(i) {
  const o = NEST_SLOTS[Math.max(0, i) % NEST_SLOTS.length];
  return { x: NEST.x + o[0], y: NEST.y - 13, z: NEST.z + o[1] };
}

// ---------- 菌絲路徑：從晶核所在的地方，貼著地面（會爬過板根）回到根洞 ----------
function myceliumPath(x0, z0, x1, z1) {
  const pts = [];
  const add = (x, z) => pts.push({ x, z });
  // 直線會不會穿過母樹樹幹？會的話先繞著樹走一段弧
  const segClear = (ax, az, bx, bz) => {
    const vx = bx - ax, vz = bz - az;
    const t = constrain(-(ax * vx + az * vz) / (vx * vx + vz * vz || 1), 0, 1);
    return Math.hypot(ax + vx * t, az + vz * t) > R + 30;
  };
  const line = (ax, az, bx, bz) => {
    const n = Math.max(2, Math.ceil(Math.hypot(bx - ax, bz - az) / 14));
    for (let i = 0; i <= n; i++) add(lerp(ax, bx, i / n), lerp(az, bz, i / n));
  };
  if (segClear(x0, z0, x1, z1)) {
    line(x0, z0, x1, z1);
  } else {
    const rc = R + 70;
    const a0 = Math.atan2(z0, x0), a1 = Math.atan2(z1, x1);
    const r0 = Math.hypot(x0, z0);
    const sx = Math.cos(a0) * rc, sz = Math.sin(a0) * rc;
    if (r0 > rc) line(x0, z0, sx, sz); else add(x0, z0);
    const da = angDiff(a1, a0);
    const n = Math.max(3, Math.ceil(Math.abs(da) * rc / 14));
    for (let i = 1; i <= n; i++) {
      const a = a0 + da * (i / n);
      add(Math.cos(a) * rc, Math.sin(a) * rc);
    }
    const last = pts[pts.length - 1];
    line(last.x, last.z, x1, z1);
  }
  // 加上一點彎曲，看起來像菌絲而不是尺畫的線；y 貼著地面與板根
  let s = 0;
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const w = Math.sin(i * 0.7) * 3 * Math.min(1, i / 4, (pts.length - 1 - i) / 4);
    const x = p.x + w, z = p.z - w;
    if (i > 0) s += Math.hypot(x - out[i - 1].x, z - out[i - 1].z);
    out.push({ x, z, y: -4 - groundY(x, z), s, br: i % 5 === 2 ? (i % 10 === 2 ? 1 : -1) : 0 });
  }
  return out;
}

function indexOnPath(P, s) {
  let i = 0;
  while (i < P.length - 1 && P[i + 1].s < s) i++;
  return i;
}
function pointOnPath(P, s) {
  const i = indexOnPath(P, s);
  const a = P[i], b = P[Math.min(P.length - 1, i + 1)];
  const t = b.s > a.s ? constrain((s - a.s) / (b.s - a.s), 0, 1) : 0;
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}

// ---------- 地震與落木 ----------
function scheduleQuake() {
  // 大約每 2.5～4 分鐘，森林會自己震一次
  nextQuakeF = frameCount + Math.floor(random(9000, 15000));
}

function treefallQuake() {
  quake(); // 畫面搖晃、樹葉飄落、所有生物縮成果凍球（M2：落木震動時的防禦反應）
  const alive = creatures.filter((c) => c.alive);
  const n = 2 + Math.floor(random(2));
  for (let i = 0; i < n; i++) {
    let x, z;
    if (i === 0 && alive.length) {
      // 第一根掉在某一隻生物附近，危險才有意義
      const c = random(alive);
      x = c.x + random(-45, 45);
      z = c.z + random(-45, 45);
    } else {
      x = tx + random(-380, 380);
      z = tz + random(-380, 380);
    }
    const r = Math.hypot(x, z);
    if (r < R + 45) { x *= (R + 45) / (r || 1); z *= (R + 45) / (r || 1); }
    branches.push({
      x, z, y: CANOPY_Y + 40, vy: 0,
      len: random(100, 170), r: random(5, 8),
      rot: random(TWO_PI), tilt: random(-0.3, 0.3),
      state: 'warn', t: -i * 30, dodge: new Map(), leafy: random() < 0.7
    });
  }
  logEvent('大地在震動，林冠上有枝幹斷落了');
  scheduleQuake();
}

// 枝幹中心線的兩個端點
function branchEnds(b) {
  const dx = Math.cos(b.tilt) * Math.cos(b.rot), dy = Math.sin(b.tilt), dz = -Math.cos(b.tilt) * Math.sin(b.rot);
  const h = b.len / 2;
  return [{ x: b.x - dx * h, y: b.y - dy * h, z: b.z - dz * h }, { x: b.x + dx * h, y: b.y + dy * h, z: b.z + dz * h }];
}

function distToSegment(p, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y, vz = b.z - a.z;
  const t = constrain(((p.x - a.x) * vx + (p.y - a.y) * vy + (p.z - a.z) * vz) / (vx * vx + vy * vy + vz * vz || 1), 0, 1);
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t), p.z - (a.z + vz * t));
}

// 個性決定牠會不會察覺影子、及時閃開
const DODGE_CHANCE = { shy: 0.9, guide: 0.8, curious: 0.5, healer: 0.5, sleepy: 0.1 };

function updateLife() {
  if (nextQuakeF === 0) scheduleQuake();
  if (frameCount >= nextQuakeF && !designerOpen) treefallQuake();

  for (let i = branches.length - 1; i >= 0; i--) {
    const b = branches[i];
    b.t++;
    if (b.state === 'warn') {
      if (b.t > 0 && frameCount % 5 === 0) {
        leaves.push({ x: b.x + random(-30, 30), y: random(-700, -400), z: b.z + random(-30, 30), vy: random(1.2, 2.2), ph: random(6), c: [110, 96, 64] });
      }
      // 地上影子範圍內的生物：依個性決定要不要閃
      if (b.t > 10) {
        const [a, e] = branchEnds(b);
        for (const c of creatures) {
          if (!c.alive || (c.id === selectedId && isGuiding())) continue;
          const d = distToSegment({ x: c.x, y: 0, z: c.z }, { ...a, y: 0 }, { ...e, y: 0 });
          if (d > 40) continue;
          if (!b.dodge.has(c.id)) b.dodge.set(c.id, random() < (DODGE_CHANCE[c.trait] || 0.5));
          if (b.dodge.get(c.id)) {
            const ax = c.x - b.x, az = c.z - b.z, al = Math.hypot(ax, az) || 1;
            c.x += (ax / al) * 2.6;
            c.z += (az / al) * 2.6;
          }
        }
      }
      if (b.t >= WARN_FRAMES) b.state = 'fall';
    } else if (b.state === 'fall') {
      b.vy += 0.35;
      b.y += b.vy;
      b.tilt *= 0.985;
      const floor = -b.r - groundY(b.x, b.z);
      if (b.y >= floor) {
        b.y = floor;
        b.tilt = 0;
        b.state = 'down';
        b.t = 0;
        shake = max(shake, 8);
        for (let k = 0; k < 24; k++) {
          const a = random(TWO_PI), s = random(0.5, 2.2);
          sparks.push({ x: b.x + random(-b.len / 2, b.len / 2) * Math.cos(b.rot), y: -4, z: b.z - random(-b.len / 2, b.len / 2) * Math.sin(b.rot), vx: Math.cos(a) * s, vy: random(-1.6, -0.4), vz: Math.sin(a) * s, life: 0.8, r: random(1.6, 3), c: [150, 140, 110] });
        }
        ripples.push({ x: b.x, z: b.z, t: 0, water: onStream(b.x, b.z) });
      }
      // 砸到了嗎？（★ M4：同一根枝幹只會砸同一隻一次；有硬膜的有機會擋下來）
      const [a, e] = branchEnds(b);
      if (!b.hit) b.hit = new Set();
      for (const c of creatures) {
        if (!c.alive || b.hit.has(c.id)) continue;
        if (distToSegment(c, a, e) < b.r + 13 * c.size * c.grow) {
          b.hit.add(c.id);
          if (!shellSaves(c)) c.die('treefall');
        }
      }
    } else if (b.state === 'down' && b.t > LIE_FRAMES) {
      // 慢慢沉進苔蘚裡
      b.y += 0.03;
      if (b.y > b.r + 2) branches.splice(i, 1);
    }
  }
}

function drawBranches() {
  for (const b of branches) {
    // 落下前地上的影子（越來越深、越來越清楚）
    if (b.state !== 'down') {
      const k = b.state === 'warn' ? constrain(b.t / WARN_FRAMES, 0, 1) : 1;
      if (k > 0) {
        push();
        translate(b.x, -0.9 - groundY(b.x, b.z), b.z);
        rotateY(b.rot);
        rotateX(HALF_PI);
        fill(18, 22, 16, 40 + 90 * k);
        ellipse(0, 0, b.len * (0.7 + 0.3 * k), b.r * (9 - 4 * k));
        pop();
      }
      if (b.state === 'warn') continue;
    }
    push();
    translate(b.x, b.y, b.z);
    rotateY(b.rot);
    rotateZ(HALF_PI + b.tilt);
    texture(barkTex);
    cylinder(b.r, b.len, 8, 1, true, true);
    // 分岔的小枝
    push();
    translate(0, b.len * 0.18, 0);
    rotateZ(0.7);
    translate(0, b.len * 0.14, 0);
    cylinder(b.r * 0.45, b.len * 0.3, 6, 1, true, true);
    pop();
    // 還掛著的葉團
    if (b.leafy) {
      for (let k = 0; k < 4; k++) {
        push();
        translate(Math.sin(k * 2.1) * 10, b.len * 0.42 - k * 7, Math.cos(k * 1.7) * 10);
        scale(1.1, 0.7, 1);
        fill(70 + k * 6, 98 + k * 4, 56);
        sphere(12 - k * 1.5, 8, 6);
        pop();
      }
    }
    pop();
  }
}
