# 專案技術棧（TechStack）

> 整理自 `game-mm3`（2026-12），可作為純 Web 互動應用／遊戲＋編輯器雙模式專案的技術選型模板。

---

## 1. 核心執行環境與建置工具

| 項目 | 技術 / 套件 | 版本 | 用途說明 |
| :--- | :--- | :--- | :--- |
| **建置工具** | Vite | `^8.4.0` | 開發伺服器（HMR）、生產環境打包（Rolldown `manualChunks` 拆包） |
| **前端框架** | React / React DOM | `^19.3.1` | 宣告式 UI、條件渲染與懶加載（`React.lazy` 分離編輯器與執行期） |
| **程式語言** | TypeScript | `~7.0.2` | 嚴格型別檢查（`tsc -b && vite build`） |
| **Vite React 插件** | `@vitejs/plugin-react` | `^6.3.0` | JSX 轉換與 Fast Refresh |
| **Linter** | Oxlint | `^1.94.0` | 極速靜態程式碼檢查（`npm run lint`） |
| **單元測試** | Node.js Native Test Runner (`node:test`) | 內建 | 零額外測試框架依賴，直接執行 `.test.ts` 純邏輯單元測試（`npm test`） |

---

## 2. 狀態管理、資料驗證與持久化

| 項目 | 技術 / 套件 | 版本 | 用途說明 |
| :--- | :--- | :--- | :--- |
| **狀態管理** | Zustand | `^5.1.0` | 單一全域 Store 管理遊戲進度、戰鬥狀態與專案編輯資料 |
| **Undo / Redo（可選）** | Zundo | `^2.3.0` | 搭配 Zustand 的狀態歷史還原機制 |
| **Schema 與型別推導** | Zod | `^4.6.7` | **單一真實來源**：同時負責執行期 JSON 匯入驗證、預設值補齊與 `z.infer` TS 型別推導 |
| **本地持久化** | `idb-keyval` | `^6.3.0` | 瀏覽器端 IndexedDB 自動暫存與還原，支援零後端離線運作／快取 |
| **雲端後端 / BaaS** | `@supabase/supabase-js` | `^2.x` | PostgreSQL、Anonymous Auth（點開即玩）、Email/Password Admin 登入、RLS 權限控管與防作弊 `SECURITY DEFINER` RPC |
| **路由機制** | 自訂 `useHashRoute` | 內建 | Hash Routing（`#/`、`#/play/...`、`#/editor`、`#/admin`），相容 GitHub Pages sub-path 不 404 |
| **Dev 直寫 JSON 插件** | 自訂 Vite Middleware Plugin | 內建 | 開發模式下透過 `POST /__dev/*` 將編輯器異動直接寫回專案內預設 JSON 範本 |

---

## 3. 3D / 2.5D 渲染與 UI 圖示

| 項目 | 技術 / 套件 | 版本 | 用途說明 |
| :--- | :--- | :--- | :--- |
| **3D 渲染引擎** | Three.js | `^0.187.0` | WebGL 第一人稱網格場景、Billboard 紙片人精靈、3D 天象（日月雲層）與霧氣系統 |
| **Three.js 型別** | `@types/three` | `^0.187.0` | Three.js 完整 TypeScript 型別定義 |
| **程序化像素素材** | HTML5 Canvas 2D API | 瀏覽器內建 | 於記憶體動態繪製像素風貼圖／圖示，並透過 `THREE.CanvasTexture` + `NearestFilter` 保持銳利像素感；支援 Base64 自訂貼圖覆寫 |
| **UI 圖示庫** | `lucide-react` | `^1.88.0` | 乾淨輕量的向量介面圖示 |

---

## 4. 專案架構設計模式（可複用至新專案）

1. **三層單向依賴分層**
   - `core/`：純 TypeScript 資料模型（Zod Schemas）與無副作用公式，**零 React / Three.js 依賴**，可直接以 `node:test` 高速單元測試。
   - `engine/`：純邏輯引擎（移動、碰撞、戰鬥、事件直譯器、任務追蹤），輸入舊狀態與指令、輸出新狀態。
   - `ui/`、`renderer/`、`editor/`：僅負責畫面渲染與操作派發，透過 `store/`（Zustand）串接。
2. **執行期與編輯器共用同一份 Schema**
   - 前台遊玩與後台編輯器讀取同一份 `ProjectData`，編輯後可即時「從當前格位試玩」，大幅降低維護成本與資料不一致風險。
3. **效能拆包策略（`vite.config.ts`）**
   - `EditorView` 使用 `React.lazy` 延遲載入，避免一般使用者載入編輯器程式碼。
   - `manualChunks` 將 `three`、`react`/`zustand`/`zod`（`vendor`）、`lucide-react`（`icons`）拆為獨立快取 chunk。
4. **常用指令**
   - `npm run dev`：啟動本地開發伺服器
   - `npm test`：執行 `node --test` 核心邏輯單元測試
   - `npm run build`：`tsc -b && vite build` 型別檢查與生產建置
   - `npm run lint`：`oxlint` 靜態檢查

---

## 5. 雲端資料、權限與防作弊模式（Rush Slash 擴充）

1. **優雅降級（Graceful Degradation）**
   - 未設定 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` 時，前端自動退回純本地 `idb-keyval` 模式，維持單機可玩與開發測試能力。
2. **漸進式身分與 RLS 權限**
   - 一般玩家自動透過 Anonymous Sign-In 取得 `user_id`，免登入即可遊玩。
   - Admin 透過 Email/Password 登入取得 `profiles.role = 'admin'`，所有寫入與敏感查詢強制由 PostgreSQL RLS 與 `SECURITY DEFINER` RPC 控管。
3. **純前端遊戲防作弊（Nonce + Server Check + Shadow Flagging）**
   - 開局由 `start_run` 簽發一次性 `run_id` 與 server `started_at`；結算強制走 `submit_score` RPC（含 rate limit、時間誤差、距離／分數合理上限）。
   - 可疑紀錄標記 `is_flagged = true` 隱藏於公開榜並送入 `#/admin` 待審佇列，避免報錯洩漏門檻。
4. **靜態部署與路由**
   - 使用 GitHub Pages + `.github/workflows/deploy.yml` 自動部署，搭配 Hash Routing（`#/editor`、`#/admin`）與 GitHub Actions Keep-Alive 排程避免免費版資料庫 7 天休眠。
