# Supabase 設定步驟（Rush Slash）

## 1. 建立專案與執行 SQL

1. 至 https://supabase.com 建立免費專案。
2. 左側 **SQL Editor** → 貼上 [001_init.sql](./migrations/001_init.sql) 並執行。

## 2. 開啟 Auth 設定

### 2.1 基本設定（必開）

1. **Authentication → Sign In / Providers**：
   - 開啟 **Anonymous Sign-Ins**（讓玩家點開網址免登入即可玩並上榜）。
   - 保持 **Email** 開啟（給 Admin 登入 `#/admin` 使用）。
2. **Authentication → URL Configuration**：
   - **Site URL**：填入正式網址（例如 `https://<你的帳號>.github.io/<repo-name>/`）。
   - **Redirect URLs** 加入（直接貼上網址，不要帶括號備註）：
     - `http://127.0.0.1:5173`（本地開發請用 `npm run dev -- --host 127.0.0.1` 開啟，Supabase Dashboard 部分版本驗證會擋掉 `localhost`）
     - `https://<你的帳號>.github.io/<repo-name>/`
3. 在 **Authentication → Users → Add User** 建立你的管理員帳號（Email + Password）。
4. 在 **SQL Editor** 將自己設為 `admin`：
   ```sql
   update public.profiles
   set role = 'admin', nickname = 'Admin'
   where id = (select id from auth.users where email = '你的管理員信箱');
   ```

### 2.2 第三方 OAuth 登入（Google / Facebook / GitHub / Discord）

四家都共用同一個 Supabase Callback URL，先記下來：

```text
https://<你的專案-ref>.supabase.co/auth/v1/callback
```

至 **Authentication → Sign In / Providers** 依序開啟並填入各家憑證：

- **Google**

  1. 到 [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → OAuth consent screen** 設定應用程式名稱與聯絡信箱（測試階段記得加測試使用者，上線後切換為 Published）。
  2. 到 **Credentials → Create Credentials → OAuth client ID**（類型選 **Web application**）。
  3. **Authorized JavaScript origins** 填入 `https://<你的帳號>.github.io`（**不要帶子路徑** `/<repo-name>/`）與 `http://localhost:5173`（Google 不允許填 `127.0.0.1` 裸 IP）；**Authorized redirect URIs** 填入上方的 Supabase Callback URL。
  4. 將取得的 **Client ID** 與 **Client Secret** 貼回 Supabase 的 **Google** Provider 並啟用。
- **Facebook**

  1. 到 [Meta for Developers](https://developers.facebook.com/) 建立應用程式（類型選 **Consumer** / 消費者），新增 **Facebook Login** 產品。
  2. 到 **Facebook Login → Settings** 的 **Valid OAuth Redirect URIs** 填入上方的 Supabase Callback URL。
  3. 到 **App Settings → Basic** 複製 **App ID** 與 **App Secret**，貼回 Supabase 的 **Facebook** Provider 並啟用（上線前記得填隱私權政策網址並切換為 **Live** 模式）。
- **GitHub**

  1. 到 [GitHub Developer Settings](https://github.com/settings/developers) → **OAuth Apps → New OAuth App**。
  2. **Homepage URL** 填入正式網址；**Authorization callback URL** 填入上方的 Supabase Callback URL。
  3. 建立後產生 **Client Secret**，將 **Client ID** 與 **Client Secret** 貼回 Supabase 的 **GitHub** Provider 並啟用。
- **Discord**

  1. 到 [Discord Developer Portal](https://discord.com/developers/applications) → **New Application**。
  2. 左側 **OAuth2 → Redirects** 加入上方的 Supabase Callback URL。
  3. 複製 **Client ID** 與 **Client Secret**，貼回 Supabase 的 **Discord** Provider 並啟用。

> **跨裝置綁定注意事項**：請在 Supabase 的 **Authentication → Sign In / Providers → Anonymous Sign-Ins** 下確認有開啟 **Manual Linking**（**Authentication → Settings / Auth → Allow manual linking**），前端的 `supabase.auth.linkIdentity()` 才能把匿名玩家無痛升級成正式帳號並保留原本最高分與評價。
> 前端已啟用 `flowType: 'pkce'`（改用 `?code=` 回傳），不會與 GitHub Pages 的 Hash Routing（`#/...`）衝突。

## 3. 環境變數設定

- 本地開發：建立 `.env.local`（已列入 `.gitignore`）：
  ```env
  VITE_SUPABASE_URL=https://你的專案.supabase.co
  VITE_SUPABASE_ANON_KEY=你的-anon-key
  ```
- GitHub Pages 部署：至 repo 的 **Settings → Secrets and variables → Actions**，切到 **Secrets** 分頁，在 **Repository secrets** 區塊點 **New repository secret** 新增以下兩筆：
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_ANON_KEY`

  > 為什麼選 **Repository secrets** 而不是其他的？
  > - **Secrets vs Variables**：我們的工作流（[deploy.yml](../.github/workflows/deploy.yml) 與 [supabase-keepalive.yml](../.github/workflows/supabase-keepalive.yml)）使用的是 `${{ secrets.* }}`，不是 `${{ vars.* }}`，所以要放 **Secrets** 分頁。
  > - **Repository vs Environment**：`build` 與 `ping` job 沒有設定 `environment:`（只有 `deploy` job 有 `github-pages` environment），放在 **Environment secrets** 會讀不到。
  > - （補充：`VITE_SUPABASE_URL` 與 `VITE_SUPABASE_ANON_KEY` 都會被打包進前端 JS，屬於公開設定；真正保護資料安全的是 Supabase 的 RLS 與 RPC。放 Repository secrets 只是方便管理與避免寫死在程式碼。）

> 未設定上述變數時，前端會自動優雅降級為純本地 `idb-keyval` 模式，不會報錯或白畫面。

## 4. 關卡機制與分數備忘（BOSS / 障礙物 / 測試）

### 4.1 擊殺 BOSS 結算規則
- 擊敗 `boss_shogun`（鬼將軍）或 `boss_oni`（紅蓮妖鬼）後**不會直接結束關卡**，改為發送 `boss_defeated` 專屬事件，給與大額加分與大招能量後繼續推進至終點：
  - `boss_shogun`：額外加分 **`+1000`**
  - `boss_oni`：額外加分 **`+1500`**
  - 大招能量：補 **`+50`**（上限 `MAX_ULTIMATE_ENERGY = 100`）
  - 頓幀：`HITSTOP_ULTIMATE_FRAMES`（5 幀），並觸發專屬震動、閃光、粒子爆發與合成音效（`SynthAudio.playBossDefeated()`）。
- 備註：若後端排行榜啟用分數上限校驗（anti-cheat），計算合理最高分時需將關卡內 BOSS 額外加分納入考量。

### 4.2 障礙物傷害規則
- **尖刺 (`spike`)**：`1` HP
- **毒池 (`poison`)**：初次接觸扣 `0.5` HP，並附加 `3.0s` 中毒 DoT（每 `0.9s` 扣 `0.5` HP，重複接觸刷新時間）
- **火山 (`volcano`)**：週期 `3.2s`（`0~1.5s` 休眠、`1.5~2.2s` 蓄力、`2.2~3.2s` 向上噴發 `160px` 岩漿柱），噴發期間觸碰扣 `2` HP

### 4.3 單元測試覆蓋（`src/engine/engine.test.ts`）
- `poison` 半血 DoT：驗證初次扣血 `0.5`、離開後定時扣血、逾期停止、浮點精度與毒死 `gameover`。
- `volcano` 相位傷害：驗證 `idle` / `warning` 不扣血、`erupting` 岩漿柱扣 `2` HP。
- `boss_shogun` / `boss_oni` 行為：驗證持續向右追擊、始終面向左（`facing === -1`）、週期性發射 1 顆 / 2 顆扇形彈幕。
- `boss_defeated` 結算：驗證額外加分、大招能量增加、拋出 `boss_defeated` 事件且關卡保持 `playing`。
