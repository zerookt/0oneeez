// ============================================================================
// 晶靈樹醫的森林 — 自動示範 demo.js
//
// 按右上的「示範」，森林會一步一步自己把所有玩法演一次（簡報、導覽時用）。
// 每一步是一個物件：
//   text   字幕（上面那行是在做什麼，下面那行是觀眾實際要怎麼操作）
//   hl     要用蜜色框起來提示的介面元素
//   start  這一步開始時做的事
//   tick   每一幀做的事（t＝這一步過了幾幀）
//   done   提早結束的條件
//   dur    最多幾幀（60 幀約 1 秒，實際會再乘上 DEMO_PACE）
//   try    （可以沒有）示範完換觀眾自己試：
//            how   告訴觀眾要做什麼
//            start 開始試之前先把場面準備好
//            check 觀眾做到了就回傳 true
//            ok    做到之後顯示的話；wait＝做到之後再停留幾幀
// 示範中按「下一步」可以跳過，按「結束示範」或 Esc 停止；
// 「跟著做」關掉時，就只看示範、不停下來等觀眾。
// ============================================================================

// 節奏：每一步最多停留的時間 ×1.5，而且至少讓觀眾讀 4 秒字幕才會提早換下一步
const DEMO_PACE = 1.5;
const DEMO_MIN_READ = 240;

const Demo = {
  on: false, i: 0, t: 0, steps: [], guest: null, timeBefore: null, hl: null,
  phase: 'show',  // show＝示範中、try＝換觀眾試
  act: {},        // 試的時候，觀眾做了哪些事（次數）
  okAt: 0,        // 觀眾在第幾幀做到
  tryOn: true     // 「跟著做」開關
};
try { Demo.tryOn = localStorage.getItem('forest.demoTry') !== 'off'; } catch (e) { /* 私密模式讀不到就用預設 */ }

// 偷偷看觀眾做了什麼：把原本的函式包一層，只在「換你試試」的時候記一筆，
// 示範自己呼叫時不算（那時 phase 是 show）
function demoWatch(owner, name, key) {
  const f = owner[name];
  if (typeof f !== 'function' || f._demoWatched) return;
  const w = function (...a) {
    if (Demo.on && Demo.phase === 'try') Demo.act[key] = (Demo.act[key] || 0) + 1;
    return f.apply(this, a);
  };
  w._demoWatched = true;
  owner[name] = w;
}
demoWatch(Creature.prototype, 'pet', 'pet');   // 點生物（摸摸）
demoWatch(window, 'lookCloser', 'look');       // 名冊、數字鍵
demoWatch(window, 'feedFungus', 'feed');       // 點層孔菌
const tried = (k) => Demo.act[k] || 0;

// 分光那一步的場面：皮皮光很足，旁邊放一隻比較暗的同伴（示範和試都用）
function setupGift() {
  const p = byId(1);
  const o = p && nearestOther(p);
  if (!p || !o) return;
  // giftCD：20 秒內牠不會自己主動分光，把「分光」留給示範／觀眾來按
  p.en = 0.9; p.giftCD = 1200;
  o.en = 0.2;
  o.x = p.x + 55; o.y = p.y; o.z = p.z + 10; o.vx = o.vy = o.vz = 0;
  selectCreature(p);
  camD = NORMAL_D;
  refreshCard();
}

const byId = (id) => creatures.find((c) => c.id === id);
const nearestOther = (c) => {
  const others = creatures.filter((o) => o !== c && o.alive);
  if (!others.length) return null;
  const d = (o) => Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z);
  return others.reduce((a, b) => (d(a) < d(b) ? a : b));
};
// 把時間切到指定的狀態（null＝自動、0＝白天、1＝夜晚）
function setTimeLock(v) {
  for (let k = 0; k < 4 && nightLock !== v; k++) cycleTime();
}

function buildDemoSteps() {
  const S = [];

  S.push({
    text: ['這是皮皮，一隻好奇親人的晶靈樹醫', '人類消失五千年後，牠們住在巨木林下，替樹清除真菌、用光換取蜜露'],
    start: () => focusStart(),
    dur: 300
  });

  S.push({
    text: ['從名冊直接靠近觀察', '點左上名冊裡的名字（或按 1～9），鏡頭會飛到牠面前'],
    hl: () => document.querySelectorAll('#roster button')[2],
    start: () => lookCloser(byId(3)),
    dur: 300,
    try: {
      how: '點左上名冊裡任何一個名字，或按數字鍵 1～9',
      check: () => tried('look') > 0,
      ok: '鏡頭飛過去了，這樣就能近看牠'
    }
  });

  S.push({
    text: ['摸摸牠', '點牠一下；連點三下牠會開心地翻滾'],
    start: () => lookCloser(byId(1)),
    tick: (t) => { if (t === 70 || t === 95 || t === 120) { const p = byId(1); if (p && p.alive) p.pet(); } },
    dur: 300,
    try: {
      how: '用滑鼠（或手指）點皮皮一下；快速連點三下，看牠翻滾',
      start: () => lookCloser(byId(1)),
      check: () => tried('pet') > 0,
      ok: '牠感覺到了！想看翻滾就再快速連點三下',
      wait: 240
    }
  });

  S.push({
    text: ['帶牠飛', '選中之後，W A S D 帶牠前後左右飛，↑ ↓ 升降；放開幾秒牠會回去過自己的生活'],
    start: () => { camD = NORMAL_D; },
    tick: (t) => {
      vin.f = t > 30 && t < 150 ? 1 : 0;
      vin.l = t > 80 && t < 130 ? 1 : 0;
      vin.u = t > 150 && t < 190 ? 1 : 0;
    },
    dur: 300,
    try: {
      how: '按住 W 往前飛，再試試 A D 轉向、↑ ↓ 升降（手機用畫面上的方向鍵）',
      start: () => { const p = byId(1); if (p && p.alive && getSelectedCreature() !== p) selectCreature(p); camD = NORMAL_D; },
      // 有選中生物、而且方向鍵累積按住超過 1.5 秒才算
      check: () => {
        if (getSelectedCreature() && readInput()) Demo.act.fly = tried('fly') + 1;
        return tried('fly') > 90;
      },
      ok: '飛得不錯！放開幾秒，牠會回去過自己的生活',
      wait: 180
    }
  });

  S.push({
    text: ['餵食', '點樹上的層孔菌，正在看的那隻（或最近的一隻）會吃到'],
    start: () => {
      const p = byId(1);
      if (!p || !p.alive) return;
      p.en = 0.35;
      let best = null, bd = 1e9;
      for (const f of fungi) {
        if (f.s < 0.2) continue;
        const q = fpos(f);
        const d = Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z);
        if (d < bd) { bd = d; best = f; }
      }
      if (best) setTimeout(() => Demo.on && Demo.phase === 'show' && feedFungus(best), 900);
    },
    dur: 270,
    try: {
      how: '點一朵長在樹幹上的層孔菌（半圓形、一層一層的菇）',
      check: () => tried('feed') > 0,
      ok: '吃到了！光點會飛進牠的核心'
    }
  });

  S.push({
    text: ['分光：把核心的光分給比較暗的同伴', '觀察卡上的「分光」或按 E；被幫過的同伴，之後也會回送'],
    hl: () => $('cGift'),
    start: setupGift,
    tick: (t) => { if (t === 90) doGift(); },
    done: () => Demo.t > 120 && !byId(1).gift,
    dur: 600,
    try: {
      how: '換你：按觀察卡上的「分光」（或按 E），把光分給旁邊比較暗的那隻',
      start: () => {
        // 示範那一次（或誰自己發起的）如果還沒分完，先收掉，觀眾才按得下去
        for (const c of creatures) c.gift = null;
        setupGift();
      },
      // 「分光」按鈕直接接在 doGift 上，所以改看結果：有一筆「訪客按的」分光正在進行
      check: () => creatures.some((c) => c.alive && c.gift && c.gift.visitor),
      ok: '牠飛過去分光了，被幫過的同伴之後也會回送',
      wait: 300
    }
  });

  S.push({
    text: ['傳遞菌種：吃過真菌的樹醫身上會沾到菌種', '牠飛到別棵巨木旁邊時，會留下新的菌落（你也可以帶著牠飛過去）'],
    start: () => {
      const p = byId(1);
      if (!p || !p.alive) return;
      selectCreature(p);
      guideUntil = 0;
      Demo.sownAt = 0;
      p.en = 0.85; p.hyd = 1; p.giftCD = 99999;
      p.spore = { from: 0 };
      p.sowTo = p.pickSowTree();
      p.sowT = 0;
      camD = 260;
    },
    done: () => {
      // 種下去之後再停留約 4 秒，讓觀眾看到新的菌落
      const p = byId(1);
      if (p && !p.spore && !Demo.sownAt) Demo.sownAt = Demo.t;
      return Demo.sownAt && Demo.t > Demo.sownAt + 240;
    },
    dur: 1200
  });

  S.push({
    text: ['夜晚', '按 N（或右上「時間」）切換白天、黃昏、夜晚；夜裡核心的光和菇的冷光最明顯'],
    hl: () => ui.timeBtn,
    start: () => { setTimeLock(1); focusStart(); camD = NORMAL_D; },
    dur: 330,
    try: {
      how: '按 N 或右上「時間」，切換白天、黃昏、夜晚',
      start: () => { Demo.tryNight = nightLock; },
      check: () => nightLock !== Demo.tryNight,
      ok: '換過來了，可以多按幾次比較看看',
      wait: 240
    }
  });

  // ★ 地震危機：影子出現在皮皮頭上，示範自動帶牠飛開
  S.push({
    text: ['地震危機：林冠的枝幹要掉下來了！', '地上出現影子時，用 W A S D 帶牠飛開（按 Q 可以自己搖一次）'],
    start: () => {
      setTimeLock(0);
      Demo.escaped = false;
      const p = byId(1);
      if (!p || !p.alive) return;
      selectCreature(p);
      guideUntil = 0;
      camD = 280;
      pitch = 0.5; // 從高一點的地方看，才看得到地上的影子
      const before = branches.length;
      treefallQuake();
      // 示範只留一根，影子正好落在皮皮身上
      const mine = branches.splice(before);
      Demo.branch = mine[0] || null;
      if (Demo.branch) {
        const b = Demo.branch;
        b.x = p.x; b.z = p.z; b.t = 0;
        branches.push(b);
        // 逃跑方向：先試跟枝幹垂直的兩個方向（最快離開影子），再試沿著枝幹的方向；
        // 選第一條往前飛一段都不會撞到樹幹或板根的路
        const px = Math.sin(b.rot), pz = Math.cos(b.rot);
        const tries = [[px, pz], [-px, -pz], [pz, -px], [-pz, px]];
        const clear = ([dx, dz]) => {
          for (let s = 30; s <= 260; s += 20) if (camBlocked(p.x + dx * s, p.y, p.z + dz * s)) return false;
          return true;
        };
        const pick = tries.find(clear) || tries[0];
        Demo.escDir = { x: pick[0], z: pick[1] };
      }
    },
    tick: (t) => {
      // 地震剛開始的一秒，牠會縮成果凍球、帶不動；之後才開始帶牠飛開。
      // 把「想往哪個方向逃」換算成要按哪些方向鍵（方向鍵是跟著鏡頭的前後左右）
      for (const k of ['f', 'b', 'l', 'r']) vin[k] = 0;
      const d = Demo.escDir;
      if (d && t > 60 && t < 115) {
        const fl = Math.hypot(tx - ex, tz - ez) || 1;
        const fx = (tx - ex) / fl, fz = (tz - ez) / fl;
        const gz = d.x * fx + d.z * fz;    // 往前的份量
        const gx = -d.x * fz + d.z * fx;   // 往右的份量
        if (gz > 0.35) vin.f = 1; else if (gz < -0.35) vin.b = 1;
        if (gx > 0.35) vin.r = 1; else if (gx < -0.35) vin.l = 1;
      }
      if (t === 75) $('demoHow').textContent = '影子出現了！快帶牠飛開……';
      const b = Demo.branch, p = byId(1);
      if (b && b.state === 'down' && !Demo.escaped && p && p.alive) {
        Demo.escaped = true;
        Demo.escapedAt = t;
        $('demoHow').textContent = '呼，皮皮及時飛開了。沒來得及閃開的，會被砸散成霧';
        logEvent('皮皮及時飛開，枝幹砸在空地上');
      }
    },
    done: () => Demo.escaped && Demo.t > Demo.escapedAt + 150,
    dur: 520,
    try: {
      how: '按 Q 自己搖一次；地上出現影子時，用 W A S D 帶皮皮飛開',
      start: () => {
        setTimeLock(0);
        const p = byId(1);
        if (p && p.alive) { selectCreature(p); guideUntil = 0; camD = 280; pitch = 0.5; }
        Demo.tryBranches = branches.length;
      },
      check: () => branches.length > Demo.tryBranches,
      ok: '影子出現了！快用 W A S D 帶牠飛開……',
      wait: 420
    }
  });

  S.push({
    text: ['又震了一次：這次愛睡的暮暮來不及閃', '被落下的枝幹砸中，牠的身體會散成霧'],
    start: () => {
      setTimeLock(0);
      const m = byId(2);
      if (!m) return;
      if (!m.alive) return;
      lookCloser(m);
      camD = 240;
      pitch = 0.35;
      const before = branches.length;
      treefallQuake();
      // 示範只留一根，而且正好落在暮暮身上
      const mine = branches.splice(before);
      const b = mine[0];
      if (b) {
        b.x = m.x; b.z = m.z; b.t = 0;
        b.dodge.set(m.id, false);
        branches.push(b);
      }
    },
    tick: (t) => {
      const m = byId(2);
      if (t === 330 && m && m.alive) m.die('treefall'); // 萬一沒砸中，示範還是要繼續
    },
    done: () => { const m = byId(2); return !m || m.state !== 'alive'; },
    dur: 340
  });

  S.push({
    text: ['死去與回家', '牠散成霧，只剩一顆晶核；母樹的菌絲從根洞伸過來，把晶核接回家'],
    start: () => { const m = byId(2); if (m) selectCreature(m); },
    done: () => { const m = byId(2); return !m || m.state === 'egg' || m.alive; },
    dur: 1500
  });

  S.push({
    text: ['在露卵裡重生', '點根洞裡的露卵，可以分一點光給牠，牠會比較快醒來'],
    start: () => { const m = byId(2); if (m) { selectCreature(m); camD = 170; } },
    tick: (t) => { const m = byId(2); if (m && m.state === 'egg' && t > 40 && t % 12 === 0) m.pet(); },
    done: () => { const m = byId(2); return !m || (m.alive && Demo.t > 60); },
    dur: 900
  });

  // ★ M4 族群與演化
  S.push({
    text: ['突變：菇的顏色不一樣，吃了可能被改寫晶核', '溪邊青色的溪苔菌、樹頂金色的光斑菌、遺跡旁灰紫的鈦鏽菌；右上「族群」（G）看整個族群'],
    hl: () => $('evoBtn'),
    start: () => {
      setTimeLock(0);
      toggleEvo(true);
      const p = byId(1);
      if (!p || !p.alive) return;
      Demo.genesBefore = { ...p.genes };
      selectCreature(p);
      camD = NORMAL_D;
      const d = (f) => { const q = fpos(f); return Math.hypot(q[0] - p.x, q[1] - p.y, q[2] - p.z); };
      Demo.evoF = fungi.filter((f) => f.strain === 'stream').sort((a, b) => d(a) - d(b))[0] || null;
    },
    tick: (t) => {
      const p = byId(1), f = Demo.evoF;
      if (t === 80 && p && p.alive && f) {
        f.s = max(f.s, 0.6);
        feedFungus(f);
        if (p.genes.hydro === Demo.genesBefore.hydro) mutate(p, 'hydro', f); // 示範一定要看到突變
      }
    },
    dur: 420,
    try: {
      how: '按 G 或右上「族群」，把族群紀錄關上、再打開看看',
      start: () => { Demo.tryEvo = evoOpen; },
      check: () => evoOpen !== Demo.tryEvo,
      ok: '族群紀錄裡看得到每種基因有幾隻帶著'
    }
  });

  S.push({
    text: ['遺傳：常互相分光的兩隻，會一起回根洞產下露卵', '牠們沒有性別，兩隻親代是平等的；孩子的每個基因隨機從其中一隻拿一份，觀察卡上寫著牠是第幾代、帶著哪些基因'],
    start: () => {
      Demo.child = null;
      Demo.pair = null;
      const a = byId(1), b = byId(4);
      if (!a || !b || !a.alive || !b.alive || loadBrood().length >= MAX_BROOD) return;
      for (const c of [a, b]) {
        c.en = 0.9; c.hyd = 1; c.gift = null; c.sowTo = -1; c.spore = null;
        c.x = NEST.x + random(60, 90); c.y = NEST.y - 60; c.z = NEST.z + random(40, 80); c.vx = c.vy = c.vz = 0;
      }
      selectCreature(a);
      guideUntil = 0;
      camD = 200;
      Demo.pair = startNesting(a, b);
    },
    tick: () => {
      const p = Demo.pair;
      if (p && p.child && !Demo.child) { Demo.child = p.child; selectCreature(p.child); camD = 150; }
    },
    done: () => !Demo.pair || (Demo.child && Demo.child.alive && Demo.child.react < 20),
    dur: 1800
  });

  S.push({
    text: ['演化：越適應這片森林的，基因就越多', '保水膜比較不會乾死、硬膜比較不會被砸死，活得好的就常有孩子；「族群」紀錄看得到每個基因有幾隻帶著'],
    hl: () => $('evo'),
    start: () => { toggleEvo(true); focusStart(); camD = NORMAL_D; },
    dur: 420
  });

  // ★ M5 鏡頭感應：示範時不開鏡頭，用一隻假手代替
  S.push({
    text: ['鏡頭感應：把手伸到鏡頭前，手心會變成一團光', '右上「感應」（C）打開鏡頭；示範用一隻假手代替'],
    hl: () => $('senseBtn'),
    start: () => {
      toggleEvo(false);
      const p = byId(1);
      if (p && p.alive) { p.en = 0.5; p.hyd = 1; selectCreature(p); guideUntil = 0; camD = 240; }
      senseDemo(true);
    },
    tick: (t) => {
      // 假手的動作：0～330 幀張開手、330～360 捏指、450～510 握拳（sense.js 的 fakeHand）
      const how = t < 330 ? '張開手：好奇的靠過來充能、害羞的躲開；待太久身體會被曬乾'
        : t < 380 ? '捏指（拇指碰食指）：摸摸手心光旁邊的那一隻'
        : t < 450 ? '張開手：光又亮起來了'
        : '握拳：把光收起來';
      if ($('demoHow').textContent !== how) $('demoHow').textContent = how;
    },
    dur: 560
  });

  S.push({
    text: ['孵育一隻新的樹醫', '右上「孵育新生物」：顏色、表情、聲音和個性由訪客決定，牠會從根洞的露卵裡孵出來'],
    hl: () => $('designBtn'),
    start: () => {
      Demo.guest = null;
      if (loadGuests().length >= MAX_GUESTS) {
        // 住滿了：孵化會讓最早的訪客生物離開，示範不要動到別人的生物
        Demo.skipHatch = true;
        logEvent('森林裡的訪客生物已經住滿，示範略過孵化');
        return;
      }
      Demo.skipHatch = false;
      openDesigner();
    },
    tick: (t) => {
      if (Demo.skipHatch) return;
      if (t === 80 || t === 150) $('dRandom').click();
      if (t === 240) {
        $('dHatch').click();
        Demo.guest = getSelectedCreature();
      }
    },
    done: () => Demo.skipHatch || (Demo.guest && Demo.guest.alive && Demo.t > 330),
    dur: 600
  });

  S.push({
    text: ['讓牠遠行（刪除訪客的生物）', '觀察卡下方「讓牠遠行」，按兩次確認；牠會化成霧順著溪流離開。原本的五隻不能刪'],
    hl: () => $('cLeave'),
    start: () => {
      const g = Demo.guest;
      if (!g || g.gone) return;
      lookCloser(g);
      camD = 170;
    },
    tick: (t) => {
      const g = Demo.guest;
      if (!g || g.gone || getSelectedCreature() !== g) return;
      // 第一次：按鈕變成「確定？」；第二次：真的離開。
      // 電腦比較慢時兩下之間可能超過 3 秒，確認過期了就先補按一次
      if (t === 100) askLeave();
      if (t === 200) {
        if (millis() >= leaveArmUntil) askLeave();
        askLeave();
      }
    },
    done: () => !Demo.guest || (Demo.guest.gone && Demo.t > 240) || (Demo.skipHatch && Demo.t > 120),
    dur: 600
  });

  S.push({
    text: ['示範結束', '接下來換你：點一隻生物，陪牠飛一段吧'],
    start: () => { setTimeLock(Demo.timeBefore); focusStart(); },
    dur: 240
  });

  return S;
}

// ---------------------------------------------------------------- 播放控制
function startDemo() {
  if (Demo.on) { stopDemo(); return; }
  if (designerOpen) closeDesigner(true);
  showIntro(false);
  audioReady();
  Demo.steps = buildDemoSteps();
  Demo.on = true;
  Demo.i = -1;
  Demo.timeBefore = nightLock;
  $('demoBar').hidden = false;
  $('demoBtn').classList.add('on');
  $('demoBtn').textContent = '結束示範';
  nextDemoStep();
}

function nextDemoStep() {
  if (!Demo.on) return;
  for (const k in vin) vin[k] = 0;
  if (designerOpen) closeDesigner(false); // 在孵育那一步按「下一步」時，把孵育介面收起來
  if (Sense.demo) senseDemo(false);        // 感應那一步的假手，換步時收起來
  Demo.i++;
  Demo.t = 0;
  Demo.phase = 'show';
  Demo.okAt = 0;
  if (Demo.i >= Demo.steps.length) { stopDemo(); return; }
  const s = Demo.steps[Demo.i];
  $('demoBar').classList.remove('trying');
  $('demoNext').textContent = '下一步';
  $('demoCount').textContent = `${Demo.i + 1} / ${Demo.steps.length}`;
  $('demoTitle').textContent = s.text[0];
  $('demoHow').textContent = s.text[1];
  setDemoHighlight(null);
  if (s.start) s.start();
  refreshCard();
}

// 示範完這一步，換觀眾自己試；一直等到觀眾做到，或按「跳過」
function startTry(s) {
  for (const k in vin) vin[k] = 0;   // 示範按住的方向鍵先放開，免得被當成觀眾按的
  if (s.try.start) s.try.start();
  Demo.act = {};                     // 準備場面時呼叫到的不算
  Demo.okAt = 0;
  Demo.t = 0;
  Demo.phase = 'try';
  $('demoBar').classList.add('trying');
  $('demoCount').textContent = `${Demo.i + 1} / ${Demo.steps.length} · 換你`;
  $('demoTitle').textContent = '換你試試';
  $('demoHow').textContent = s.try.how;
  $('demoNext').textContent = '跳過';
  refreshCard();
}

// 「下一步」：示範中→如果這步可以試，就先換觀眾試；試的時候→直接下一步
function advanceDemo() {
  if (!Demo.on) return;
  const s = Demo.steps[Demo.i];
  if (s && s.try && Demo.tryOn && Demo.phase === 'show') startTry(s);
  else nextDemoStep();
}

function setDemoTry(on) {
  Demo.tryOn = on;
  try { localStorage.setItem('forest.demoTry', on ? 'on' : 'off'); } catch (e) { /* 存不了就算了 */ }
  const b = $('demoTry');
  b.textContent = on ? '跟著做 · 開' : '跟著做 · 關';
  b.classList.toggle('on', on);
  b.setAttribute('aria-pressed', String(on));
  // 正在等觀眾試的時候關掉，就直接往下走
  if (!on && Demo.on && Demo.phase === 'try') nextDemoStep();
}

function setDemoHighlight(el) {
  if (Demo.hl) Demo.hl.classList.remove('demo-hit');
  Demo.hl = el || null;
  if (Demo.hl) Demo.hl.classList.add('demo-hit');
}

function stopDemo() {
  if (!Demo.on) return;
  Demo.on = false;
  for (const k in vin) vin[k] = 0;
  if (designerOpen) closeDesigner(false);
  // 示範孵出來的生物如果還沒遠行，也讓牠離開，不留在訪客的紀錄裡
  const g = Demo.guest;
  if (g && !g.gone && g.state !== 'leaving') { forgetGuest(g.id); g.leave(); }
  Demo.guest = null;
  // ★ M4：示範裡的突變和孩子也還原，不改到這台電腦真正的族群紀錄
  const ch = Demo.child;
  if (ch && !ch.gone && ch.state !== 'leaving') { forgetBrood(ch.id); ch.leave(); }
  if (Demo.pair) { endNesting(Demo.pair); Demo.pair = null; }
  Demo.child = null;
  const p = byId(1);
  if (p && Demo.genesBefore) { p.genes = { ...Demo.genesBefore }; saveLineage(); }
  Demo.genesBefore = null;
  toggleEvo(false);
  if (Sense.demo) senseDemo(false);
  setTimeLock(Demo.timeBefore);
  setDemoHighlight(null);
  Demo.phase = 'show';
  $('demoBar').classList.remove('trying');
  $('demoBar').hidden = true;
  $('demoBtn').classList.remove('on');
  $('demoBtn').textContent = '示範';
}

// 每一幀由 sketch.js 的 updateWorld() 呼叫
function demoTick() {
  if (!Demo.on) return;
  const s = Demo.steps[Demo.i];
  if (!s) return;
  Demo.t++;
  // 要提示的按鈕可能晚一點才出現（例如觀察卡），每幾幀重新找一次
  if (s.hl && Demo.t % 10 === 1) {
    const el = s.hl();
    if (el !== Demo.hl) setDemoHighlight(el);
  }

  // 換你試試：不跑劇本，只看觀眾有沒有做到；做到之後停一下讓他看結果，再下一步
  if (Demo.phase === 'try') {
    if (!Demo.okAt && s.try.check()) {
      Demo.okAt = Demo.t;
      $('demoTitle').textContent = '做到了！';
      $('demoHow').textContent = s.try.ok || '';
      $('demoNext').textContent = '下一步';
    }
    if (Demo.okAt && Demo.t > Demo.okAt + (s.try.wait || 150)) nextDemoStep();
    return;
  }

  if (s.tick) s.tick(Demo.t);
  if (Demo.t >= s.dur * DEMO_PACE || (s.done && Demo.t > DEMO_MIN_READ && s.done())) advanceDemo();
}

$('demoBtn').addEventListener('click', startDemo);
$('demoNext').addEventListener('click', advanceDemo);
$('demoStop').addEventListener('click', stopDemo);
$('demoTry').addEventListener('click', () => setDemoTry(!Demo.tryOn));
setDemoTry(Demo.tryOn);
