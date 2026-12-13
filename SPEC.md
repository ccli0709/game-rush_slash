# Rush Slash — 2D 橫向卷軸動作跑酷遊戲與關卡編輯器規格書（SPEC）

> 本文件定義「Rush Slash（暫定）」的遊戲設計、系統架構、資料模型與開發里程碑。技術選型對齊 [TechStack.md](./TechStack.md) 的三層單向依賴架構，並針對 2D 高速動作渲染進行適配。

---

## 1. 專案願景與核心體驗

一款 **2D 橫向自動跑酷砍殺（Auto-Runner Slash）** 網頁遊戲，結合 **幾何霓虹向量美術** 與 **內建後台關卡編輯器**：
- **核心迴圈**：主角持續向右奔跑 → 跳躍閃避地形 → 揮砍擊殺怪物與收集寶物 → 雙軌強化普攻與大招 → 施放全螢幕大招清場 → 突破關卡終點或挑戰無限跑酷高分。
- **混合模式**：同時支援「自訂起終點的關卡制（Stage Mode）」與「動態 Chunk 拼接的無限跑酷（Endless Mode）」。
- **雙模式同源**：前台遊玩與後台編輯器共用同一份 Zod Schema 與模擬引擎，支援編輯中一鍵從游標位置即時試玩。

---

## 2. 技術棧定案

沿用 `TechStack.md` 核心規範，將 3D 渲染層替換為適合 2D 特效與高幀率粒子的 **PixiJS v8**，並加入 Web Audio 程序化音效：

| 類別 | 技術 / 套件 | 版本 | 用途說明 |
| :--- | :--- | :--- | :--- |
| **建置工具** | Vite | `^8.4.0` | HMR 開發、Rolldown `manualChunks` 拆包（分離 `pixi` / `vendor` / `icons`） |
| **前端框架** | React / React DOM | `^19.3.1` | 遊戲外框 HUD、選單與 `React.lazy` 懶加載的後台編輯器 |
| **程式語言** | TypeScript | `~7.0.2` | 嚴格型別檢查（`tsc -b && vite build`） |
| **Linter** | Oxlint | `^1.94.0` | 極速靜態程式碼檢查（`npm run lint`） |
| **單元測試** | `node:test` | Node 內建 | 純邏輯核心與物理/戰鬥引擎的決定性（Deterministic）單元測試 |
| **狀態管理** | Zustand + Zundo | `^5.1.0` / `^2.3.0` | 全域遊戲與編輯器狀態管理；Zundo 專責編輯器 Undo / Redo |
| **Schema 驗證** | Zod | `^4.6.7` | **單一真實來源**：關卡/Chunk JSON 驗證、預設值補齊與 `z.infer` 型別推導 |
| **本地持久化** | `idb-keyval` | `^6.3.0` | IndexedDB 儲存自訂關卡、最高分離線快取與編輯器自動暫存 |
| **雲端後端 / BaaS** | **Supabase**（`@supabase/supabase-js`） | `^2.x` | PostgreSQL、Anonymous Auth（點開即玩）、Email/Password Admin 登入、RLS 權限控管與 RPC 防作弊結算 |
| **前端路由** | 自訂 `useHashRoute` | 內建 | Hash Routing（`#/`、`#/play/...`、`#/editor`、`#/admin`），相容 GitHub Pages sub-path 不 404 |
| **Dev 直寫插件** | 自訂 Vite Middleware | 內建 | 開發模式下透過 `POST /__dev/save-level` 直接覆寫專案預設 JSON |
| **2D 渲染引擎** | **PixiJS** | `^8.x` | WebGL2 2D 渲染、`PIXI.Graphics` 幾何向量繪製、刀光拖尾、粒子與濾鏡（Glow/Shake） |
| **音效引擎** | **Web Audio API** | 瀏覽器內建 | 零外部音檔依賴，程式合成揮砍、命中、跳躍、拾寶與大招爆發音效 |
| **UI 圖示** | `lucide-react` | `^1.88.0` | 編輯器工具列與 HUD 圖示 |

---

## 3. 系統架構與分層規範

嚴格遵守 **三層單向依賴**，確保核心邏輯可脫離瀏覽器與 Canvas 獨立測試：

```text
src/
├── core/               # [層級 1] 純 TS + Zod（零 React / PixiJS 依賴）
│   ├── schemas/        # LevelSchema, ChunkSchema, EntitySchema, UpgradeConfigSchema
│   ├── constants.ts    # 固定物理參數（重力、跑速、Coyote Time、Hitstop 幀數）
│   └── formulas.ts     # 傷害計算、升級曲線、大招集氣公式、可達性校驗
├── engine/             # [層級 2] 純邏輯模擬引擎（Fixed Timestep 60Hz，零渲染依賴）
│   ├── Simulation.ts   # 主迴圈 step(state, input, dt)：輸出新狀態與音效/特效事件列表
│   ├── Physics.ts      # AABB 碰撞、單向平台穿落、Coyote Time / Jump Buffer
│   ├── Combat.ts       # 普攻連段、劍氣投射物、大招判定、無敵幀與頓幀 (Hitstop)
│   ├── EnemyAI.ts      # 怪物行為（巡邏、飛行、衝鋒、砲台彈幕）
│   └── ChunkMixer.ts   # 無限模式動態片段拼接器（依難度與入口高度錨點過濾）
├── renderer/           # [層級 3a] PixiJS v8 視覺與音效層
│   ├── PixiStage.ts    # 畫布生命週期、視差幾何背景、相機跟隨與震動
│   ├── EntityDraw.ts   # 幾何向量角色、刀光拖尾、敵人輪廓與發光特效
│   ├── ParticleFx.ts   # 斬擊火花、爆裂碎片、大招全屏幾何切片
│   └── SynthAudio.ts   # Web Audio 音效觸發器（消費 engine 產出的 AudioEvent）
├── store/              # [層級 3b] Zustand + Zundo 狀態橋接
│   ├── gameStore.ts    # 遊玩模式狀態、分數/紀錄持久化、試玩模式快照
│   └── editorStore.ts  # 編輯器畫布狀態、選取物件、Zundo 歷史堆疊
├── editor/             # [層級 3c] React.lazy 懶加載後台編輯器
│   ├── EditorView.tsx  # 工具列、網格畫布、屬性檢視器、Ghost Arc 跳躍輔助線
│   └── io.ts           # JSON 匯入/匯出、IndexedDB 同步與 Vite Dev 直寫呼叫
├── ui/                 # [層級 3d] 前台遊玩介面（HUD、選關、暫停、結算）
└── data/               # 內建預設關卡與無限模式 Chunk 範本 JSON
```

---

## 4. 核心遊戲機制設計

### 4.1 移動、平台與操作手感（Game Feel）
- **自動向右奔跑**：主角以基礎水平速度 `baseRunSpeed` 持續向右移動（碰到實心牆壁側面會阻擋或觸發攀爬/死亡判定，視設計而定：預設為**側面撞牆扣血並彈跳退後／若被鏡頭左緣擠出則死亡**）。
- **平台類型**：
  1. **實心平台（Solid）**：四面皆阻擋。
  2. **單向平台（One-Way）**：可從下方跳上站立；按下 `S` / `↓` + `跳躍` 可向下穿透。
  3. **加速帶 / 彈跳墊（可選擴充）**：短暫提升跑速或自動高跳。
- **跳躍手感優化（60Hz Fixed Timestep）**：
  - **Coyote Time**：離開平台邊緣 `90ms`（約 5 幀）內仍可執行地面跳躍。
  - **Jump Buffer**：落地前 `100ms`（約 6 幀）按下跳躍，落地瞬間自動起跳。
  - **可變高度 + 二段跳**：短按小跳、長按大跳；空中可再進行一次二段跳（每次落地重置）。
- **操作鍵位**（支援鍵盤 + 觸控虛擬按鍵）：
  - 跳躍：`Space` / `W` / `↑`
  - 下穿平台：`S` / `↓` + 跳躍
  - 一般攻擊：`J` / `Z` / 滑鼠左鍵
  - 大招：`K` / `X` / 滑鼠右鍵

### 4.2 雙軌寶物升級系統

寶物分為兩條獨立升級軌道，局內即時生效、視覺形態隨等級演變：

#### A. 武器核心（Weapon Core — 青藍色菱形）
強化 **一般攻擊**，滿級後溢出轉為固定傷害與暴擊加成：

| 等級 | 普攻形態變化 | 數值與判定強化 |
| :---: | :--- | :--- |
| **Lv.1** | 單段斜劈 | 基礎近戰扇形 AABB 判定、基礎傷害 `10` |
| **Lv.2** | 雙連斬 + 範圍擴大 | 斬擊寬度 `+35%`、冷卻時間 `-20%`、傷害 `14` |
| **Lv.3** | **附帶穿透劍氣波** | 每次揮砍向前發射 1 道高速幾何劍氣（射程半個螢幕，可穿透小怪） |
| **Lv.4+** | **極限斬擊（每 +1 級）** | 傷害 `+20%`、劍氣變為雙重交叉波且可擊碎敵方普通彈幕 |

#### B. 奧義核心（Ultimate Core — 金紫色六角晶體）
強化 **大招（能量滿 100% 時按鍵施放）**，施放期間主角進入 **無敵幀（i-frames）**：

| 等級 | 大招形態 | 效果與視覺表現 |
| :---: | :--- | :--- |
| **Lv.1** | **瞬閃居合（Dash Slash）** | 向右高速無敵突進一段距離，斬殺路徑上所有敵人，附帶殘影拖尾 |
| **Lv.2** | **裂空衝擊（Shockwave Nova）** | 突進同時觸發 **全螢幕幾何切片閃擊**，清除視野內所有普通敵人與敵方彈幕 |
| **Lv.3+** | **極限超載（Overdrive）** | 全螢幕斬擊後進入 **5 秒超載狀態**：普攻自動附帶強化劍氣、大招集氣效率 `+50%`（後續每級延長 1 秒與傷害倍率） |

#### 大招能量獲取
- 砍中怪物：`+8%` / 擊殺怪物：`+15%`
- 拾取「奧義核心」：立即 `+50%` 並永久提升奧義等級 +1
- 拾取「分數寶石」：`+5%`
- 連續擊殺（Combo）倍率：Combo ≥ 5 時集氣速度 `×1.25`

### 4.3 怪物、障礙與打擊感
- **打擊感機制**：
  - **Hitstop（頓幀）**：普攻命中凍結 `2 幀`、擊殺凍結 `3 幀`、大招爆發凍結 `5 幀`（僅凍結模擬步進或微慢動作，保留螢幕震動）。
  - **Camera Shake**：依傷害強度觸發微幅高頻隨機位移，搭配 PixiJS 瞬間閃白／色差濾鏡。
- **敵人與障礙類型**：
  1. **巡邏兵（Walker）**：在所屬平台來回移動，接觸造成傷害。
  2. **浮空機（Flyer）**：依正弦波軌跡上下浮動，無地形限制。
  3. **衝鋒體（Charger）**：進入玩家右側特定距離後發動警告閃爍並高速向左衝撞。
  4. **砲台（Turret）**：定點週期性發射能量彈（彈幕可被 Lv.4 普攻或大招消除）。
  5. **地形尖刺（Spike）**：不可被攻擊破壞的環境危害，僅能跳躍閃避或靠大招無敵幀穿過。

---

## 5. 混合模式地圖架構與資料模型

### 5.1 統一資料結構（Zod Schema 概要）

`LevelData` 同時服務「完整關卡」與「無限模式 Chunk」，透過 `mode` 區分：

```typescript
// src/core/schemas/level.ts 概念定義
const PlatformSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number().min(16),
  height: z.number().min(16),
  type: z.enum(['solid', 'oneway']),
});

const EnemySpawnSchema = z.object({
  id: z.string(),
  kind: z.enum(['walker', 'flyer', 'charger', 'turret']),
  x: z.number(),
  y: z.number(),
  hp: z.number().int().positive().default(10),
  patrolRange: z.number().nonnegative().default(120),
});

const TreasureSpawnSchema = z.object({
  id: z.string(),
  kind: z.enum(['weapon_core', 'ultimate_core', 'heal', 'gem']),
  x: z.number(),
  y: z.number(),
});

const HazardSchema = z.object({
  id: z.string(),
  kind: z.literal('spike'),
  x: z.number(),
  y: z.number(),
  width: z.number().min(16),
});

export const LevelSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  mode: z.enum(['stage', 'chunk']),
  // stage 模式使用終點 X 座標；chunk 模式固定寬度並標記出入口高度與難度
  goalX: z.number().optional(),
  chunkMeta: z
    .object({
      width: z.number().positive(),
      entryY: z.number(),
      exitY: z.number(),
      difficulty: z.number().int().min(1).max(5),
    })
    .optional(),
  theme: z.object({
    bgColor: z.string().default('#090d16'),
    accentColor: z.string().default('#00f0ff'),
  }),
  platforms: z.array(PlatformSchema),
  enemies: z.array(EnemySpawnSchema),
  treasures: z.array(TreasureSpawnSchema),
  hazards: z.array(HazardSchema),
});
```

### 5.2 無限模式 Chunk 動態拼接規則（`ChunkMixer.ts`）
1. 維護一個「當前可見區 + 預載緩衝區（至少超前螢幕右緣 1.5 倍寬度）」。
2. 當需要接續下一個 Chunk 時，根據目前跑酷總距離計算目標難度 `D`（1 → 5 階梯上升）。
3. 從 `chunks` 池中篩選符合 `difficulty <= D` 且 `|chunk.entryY - prevChunk.exitY| <= maxJumpReachY` 的片段，隨機抽選並將其內部所有座標平移接續至 `prevEndX`。
4. 回收已經完全離開鏡頭左側的舊實體，確保長時間遊玩記憶體平穩。

---

## 6. 後台管理與地圖編輯器規格

透過右上角切換進入（由 `React.lazy` 動態載入，不影響前台首屏體積）：

1. **編輯模式切換**：可建立/編輯「完整關卡（Stage）」或「無限片段（Chunk）」，並即時設定 `chunkMeta`（入口/出口高度錨點、難度星級）。
2. **網格畫布操作**：
   - 支援畫布平移（中鍵/空白鍵拖曳）、縮放（滾輪）、網格吸附（預設 `32px`）。
   - 工具箱筆刷：實心平台、單向平台、尖刺、4 種怪物、4 種寶物、關卡終點線、橡皮擦、選取與框選拖曳。
   - **Undo / Redo**：整合 Zundo，支援 `Ctrl+Z` / `Ctrl+Y`。
3. **物理輔助視覺化（Ghost Arc）**：
   - 選取任一平台或放置游標時，畫布可切換顯示主角從該點出發的 **一段跳／二段跳極限拋物線**，直接驗證平台間距與高度是否可達。
4. **即時試玩（Playtest from Cursor）**：
   - 工具列提供「從起點試玩」與「從目前畫面中心 X 座標試玩」。
   - 試玩期間編輯器狀態凍結於記憶體快照，按 `Esc` 或「返回編輯」無縫回到編輯畫面。
5. **資料持久化與匯出**：
   - 自動儲存至瀏覽器 IndexedDB（`idb-keyval`）。
   - 支援單張關卡 / 全部資料 JSON 匯出與匯入（匯入時經 Zod 嚴格驗證與錯誤提示）。
   - **Dev 直寫模式**：在 `npm run dev` 環境下，點擊「寫回專案範本」可透過 Vite Middleware 直接更新 `src/data/` 內的預設關卡 JSON。

---

## 7. 線上部署、雲端排行榜、評價與後台權限規格

### 7.1 靜態部署與 Hash Routing
- 維持 **GitHub Pages** 部署（`.github/workflows/deploy.yml`），點擊網址即可在瀏覽器遊玩。
- 為相容 `/<repo-name>/` sub-path 且避免重新整理 404，採用 **Hash Routing** 雙向同步 `gameStore.ts` 的 `screen` 狀態：
  - `#/` → 主選單（`menu`）
  - `#/play/endless`、`#/play/:stageId` → 遊玩畫面（`playing`）
  - `#/editor` → 關卡編輯器（`editor`）
  - `#/admin` → 管理後台（`admin`）

### 7.2 權限分流與編輯器唯讀展示
- **漸進式身分**：玩家進入網站時於背景呼叫 **Supabase Anonymous Sign-In** 取得持久 `user_id`，免登入即可遊玩；首次上榜或評價時再引導填寫暱稱。
- **Admin 登入**：使用 Supabase Email/Password 登入，並由資料庫 `profiles.role = 'admin'` 與 **RLS（Row Level Security）** 驗證（前端隱藏按鈕僅為 UX，真正控管由 RLS 把關）。
- **`#/editor`（關卡編輯器）**：
  - **非 Admin**：直接載入**真實關卡資料的唯讀展示版**（可檢視結構、屬性、背景主題並試玩），所有新增／修改／刪除／儲存／發布操作停用並標示「唯讀展示」。
  - **Admin**：完整編輯與儲存／發布權限。
- **`#/admin`（管理後台）**：
  - **非 Admin**：顯示「權限不足（請登入管理員）」與管理員登入表單。
  - **Admin**：管理玩家（Ban / Unban）、排行榜與 `is_flagged` 異常分數審核（放行／刪除）、關卡評價（隱藏／顯示留言）。

### 7.3 資料庫 Schema（Supabase PostgreSQL）
- `profiles`：`id (uuid)`、`nickname`、`role ('player' | 'admin')`、`is_banned`、`created_at`
- `game_runs`：`run_id (uuid)`、`user_id`、`stage_id`、`started_at`、`consumed`、`client_time_sec`、`server_elapsed_ms`、`score`、`distance`、`kills`、`max_combo`、`treasures_collected`、`is_flagged`、`flag_reason`
- `high_scores`：`user_id`、`stage_id`（無限模式為 `'endless'`）、`best_score`、`best_time_ms`、`kills`、`max_combo`、`is_flagged`、`updated_at`（複合主鍵 `(user_id, stage_id)`）
- `stage_ratings`：`user_id`、`stage_id`、`stars (1..5)`、`comment (<=300 字)`、`is_hidden`、`updated_at`（複合主鍵 `(user_id, stage_id)`）

### 7.4 純前端遊戲防作弊層級（MVP 定案）
採用 **`start_run` 一次性 nonce + server 端時間/數值上限 + Shadow Flagging**：
1. 關閉 `high_scores` 前端直接 `INSERT / UPDATE` 權限，強制透過 `SECURITY DEFINER` RPC `submit_score` 寫入。
2. 開局呼叫 `start_run(stage_id)` 簽發一次性 `run_id`（記錄 server `started_at`），結算僅能消費一次。
3. **硬檢查**：封鎖 `is_banned = true`、無效／已消費／過期 `run_id`、同玩家 5 秒 Rate Limit、負數分數。
4. **時間與數值檢查**：比對 `client_time_sec` 與 `server_elapsed_ms`、關卡理論最短通關時間與距離、依 `distance`/`kills`/`treasures`/`max_combo` 估算分數上限。
5. **影子標記（Shadow Flagging）**：介於正常與明顯不可能之間的可疑紀錄不直接報錯洩漏門檻，寫入 `is_flagged = true` 並隱藏於公開排行榜，進入 `#/admin` 待審佇列由管理員決定放行或刪除。
6. 保留 `SimulationState` 統計欄位（`maxCombo`、`kills`、`treasuresCollected`），未來若需升級至 deterministic `input replay` 重跑驗證可直接沿用。

---

## 8. 開發里程碑（Milestones）

### 核心遊戲（已完成）
- **M1｜專案骨架與 Core Schema**：初始化 Vite + React 19 + TS + Oxlint + `node:test`；完成 `core/` Zod Schemas、物理常數與單元測試。
- **M2｜純邏輯模擬引擎**：實作 `Simulation.ts`、`Physics.ts`（跳躍寬容/單向平台）、`Combat.ts`（雙軌升級/劍氣/大招/頓幀）、`EnemyAI.ts`，並以 `node:test` 跑通無頭（Headless）模擬測試。
- **M3｜PixiJS v8 渲染與音效**：建置 `PixiStage`、幾何向量繪製、刀光拖尾、粒子特效與 Web Audio 合成音效，完成完整可遊玩的關卡模式。
- **M4｜後台地圖編輯器**：實作 `React.lazy` 編輯器、網格畫布、Zundo Undo/Redo、Ghost Arc 拋物線、即時試玩與 IndexedDB + Vite Dev 直寫。
- **M5｜無限模式與打磨**：實作 `ChunkMixer.ts` 動態拼接、製作預設教學關卡與多組標準 Chunk、微調打擊感與 `npm run build` 拆包優化。

### 線上化、排行榜、評價與後台（進行中）
- **Online M0｜Supabase Schema 與 RPC**：建表（`profiles`、`game_runs`、`high_scores`、`stage_ratings`）、RLS、`is_admin()`、`start_run`、`submit_score`、`upsert_rating` 與設定說明（`supabase/migrations/001_init.sql`、`supabase/README.md`）。
- **Online M1｜Hash 路由 + 身分 + 統計欄位**：實作 `useHashRoute`、`src/lib/supabase.ts`（缺 env 優雅降級為離線模式）、背景匿名登入與 `isAdmin` 狀態；`SimulationState` 補 `maxCombo`、`kills`、`treasuresCollected`。
- **Online M2｜分數上榜 + 防作弊串接**：開局 `start_run`、結算 `submit_score`（保留 `idb-keyval` 離線快取）、`LeaderboardModal`（Top 10 + 自己名次 + 暱稱設定）。
- **Online M3｜關卡評價系統**：結算與選關頁面整合 1–5 星評價、短評與平均星等展示（`StageRatingPanel`），過濾 `is_hidden`。
- **Online M4｜編輯器唯讀展示 + 管理後台**：`EditorView` 依 `isAdmin` 切換唯讀展示／完整編輯；新增 lazy-loaded `#/admin`（未授權顯示「權限不足（請登入管理員）」＋登入表單，Admin 管理 Ban、異常分數審核、留言隱藏）。
- **Online M5｜CI/CD 與驗證**：更新 `.github/workflows/deploy.yml` 注入 `VITE_SUPABASE_*`、新增 `supabase-keepalive.yml` 防休眠排程，跑通 `npm test`、`npm run lint`、`npm run build`。
