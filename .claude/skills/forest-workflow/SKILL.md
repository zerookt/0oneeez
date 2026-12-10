---
name: forest-workflow
description: 晶靈樹醫森林（p5.js WEBGL）的開發流程：改 forest/ 裡的活版本、依 M1/M2 世界觀設計、用無頭 Chrome 截圖驗證、更新 AI 揭露、把 forest/ 存檔到某一站、push 並確認 GitHub Pages。使用者說「改森林」「改棲地／生物」「測試畫面／截圖」「交這一站」「存檔到 mX」「更新網站」時使用。
---

# 森林工作流

這個 repo 的作品是一座 p5.js 3D 森林。先讀 `AGENTS.md`（課堂公約：繁中、逐段解釋、研究先行、AI 揭露、反思由使用者自己寫）。

## 1. 改哪裡

| 位置 | 用途 |
|---|---|
| `index.html`（repo 根目錄） | 網站首頁＝森林本身，https://zerookt.github.io/0oneeez/ |
| `forest/` | **活的版本，平常只改這裡** |
| `m0-outfit/`～`m6-zoo/` | 各站交作業時的存檔，**交出去後不要再改** |
| `archive.html` | 歷程存檔頁 |

`forest/` 的檔案分工（載入順序就是這個順序，全部是 p5 全域模式，頂層 `const`/`let` 互相看得到）：

- `world.js` 棲地：地形、母樹、林冠、光柱、光斑、溪、霧、`sunExposure()`、`lights3()`
- `voice.js` Web Audio 合成的叫聲（`speak()`、`playVoice()`）
- `creature.js` `Creature` 類別：外觀、表情、天性、能量／水分、死亡與重生狀態機
- `designer.js` 孵育介面（訪客設計生物，存 localStorage）
- `life.js` 地震落木、菌絲路徑、根洞露卵位置
- `sketch.js` setup/draw、鏡頭、操作、觀察卡、森林日誌

## 2. 設計前：對照世界觀

新東西先對照 `m1-world/notes.md`（環境五參數）與 `m2-species/notes.md`（物種設定書五欄），說明「這個設計對應世界觀哪一段」。使用者說過介面和畫面「太 AI」的方向不要：毛玻璃膠囊按鈕、emoji 標題、高飽和霓虹綠、一次列出十種操作的提示列。現在的風格是野外觀察筆記（墨色底、米白字、蜜色重點、細線）。

**不要改生物外觀**，除非使用者明說。原本五隻（皮皮、暮暮、瀾瀾、苗苗、幽幽）的預設外觀要保持一致。

## 3. 測試：無頭 Chrome 截圖

本機用 `scripts/serve.js` 開伺服器（`file://` 加網址參數會失敗），再用 `scripts/shot.ps1` 截圖並抓 console 錯誤：

```powershell
$sk = ".claude/skills/forest-workflow/scripts"
Start-Process (Get-Command node).Source -ArgumentList @("$sk/serve.js", "`"$PWD`"") -WindowStyle Hidden
& "$sk/shot.ps1" -Page "" -Query "?shot" -Out "$env:TEMP/day.png"
& "$sk/shot.ps1" -Page "" -Query "?sel=1" -Out "$env:TEMP/card.png"
```

然後用 Read 看截圖。網址參數：`?shot` 隱藏介面、`?night` `?dusk`、`?sel=1` 開場選中 1 號、`?design` 直接開孵育介面。測完記得關掉 8765 port 的 node。

**無頭 Chrome 一次只畫 1～2 幀**，需要時間推進的狀態（鏡頭飛過去、孵化、死亡、落木）要另外寫一個暫時的 `_debug.html`（複製 index.html，在最後加一段腳本），在 load 後 `noLoop()`，用迴圈呼叫 `updateWorld()` 快轉邏輯、再 `redraw()` 幾次出圖，並 `console.log` 關鍵狀態。測完一定刪掉 `_debug.html`，不要 commit。

## 4. 踩過的坑（p5 1.9.4 WEBGL）

- **不能用 `noTint()`**，會讓 uTint 變 null 而報錯，改用 `tint(255)`。
- **函式不要取 p5 已有的名字**（例如 `describe`），p5 全域模式會把它蓋掉，症狀是函式「沒反應」或回傳空。
- 加法混色（`ADD`）的貼圖要做成**黑底**，黑＝不加光。
- 半透明的東西要在不透明的之後畫，並 `drawingContext.depthMask(false)`；貼地的線要抬高幾單位，不然會被地面深度吃掉。
- **p5 每次在不透明／透明之間切換時會自己 `depthMask(true)`**（`_applyColorBlend`），所以光寫 `depthMask(false)` 不一定有效。生物身體用 `creature.js` 的 `beginGlass()`（先畫一個看不見的透明點再關深度），之後要維持全部半透明（例如透明度用 254 不用 255）。半透明的生物要由遠到近排序再畫。
- 用 `emissiveMaterial()` 之後，下一個物件會沿用同樣的自發光，要記得重設；p5 的自發光不會乘上透明度。
- 世界地形用固定 `randomSeed(11)`；`buildWorld()` 最後會換回真亂數，生物的生活才會每次不同。
- 聲音要等使用者第一次點擊／按鍵才能開（`Voice.unlocked`）。
- `reduce` 在空陣列會出錯（例如所有生物都死了），要先檢查長度。

## 5. 收尾

1. 在當站資料夾的 `README.md` AI 揭露欄補一列：工具、日期、prompt 摘要、採用範圍；**反思欄留給使用者自己寫**，只能幫調整文句。
2. 交作業時，把 `forest/` 的 js 與 `index.html` 複製到該站資料夾，並把 `index.html` 裡的 `forest/xxx.js` 改回 `xxx.js`、p5 改成 `../m3-creature/p5.min.js` 或該資料夾自己的一份。
3. 報告站（M1/M2/M3/M6）提醒簡報三件事（見 AGENTS.md）。
4. commit 用清楚的訊息；push 前先確認使用者同意。push 後確認部署：
   ```powershell
   gh api repos/zerookt/0oneeez/pages/builds/latest
   ```
   status 變成 `built` 再打開網址確認。
5. 回報時說清楚：測了什麼、**沒辦法測的是什麼**（聲音實際效果、真實 fps、手機觸控），提醒使用者自己跑過才算數。
