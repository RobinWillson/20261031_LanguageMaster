# 🧩 SubKun Chrome Extension 架構分析報告
分析對象為 `ChromeExtension/Subkun/` 目錄，屬於 Chrome Web Store 已編譯之 Manifest V3 正式版套件（分析日期 2026-12-02）。

## 專案總覽與技術棧

  ### 基本資訊

  * 英文名稱為 YouTube Transcript, Summary, AI Chatbot - SubKun
  * 繁體中文名稱為 YouTube 雙語字幕、翻譯、AI 總結 - 字幕君
  * 簡體中文名稱為 YouTube 双语字幕、翻译、AI 总结 - 雪球双语
  * 內部專案代號為 `snowplay`，品牌延續自 `itoytoy` 與 `snowball`
  * Chrome Web Store 項目 ID 為 `nbeghbnelcdncbbgniiokocdinabgofp`
  * 版本號為 `1.9.121`，採用 Manifest V3，作者為 `will@itoytoy.com`
  * 檔案總數共 60 個（59 個簽章檔案與 1 個校驗清單），解壓總體積為 68 MB
  * 商店語系 `_locales/` 支援 9 種語言，JS 內部 `~/i18n` 打包 16 種以上 UI 語系

  ### 核心技術棧與第三方函式庫

  * 建置與框架採用 Plasmo `0.90.5`、Parcel 2、TypeScript `5.3.3`、React `18.2.0` 與 Tailwind CSS `3.4.10`
  * 狀態管理未使用 Redux 或 Zustand，改以 React Hooks、`chrome.storage` 與 IndexedDB 維護
  * 根目錄 JS/CSS、`static/background/` 與 `tabs/` 皆為 Parcel 壓縮後的生產環境 bundle
  * `assets/liveasr/` 底下的 ASR 引擎腳本保留了完整的未壓縮原始碼與註解
  * 本地 AI 與視覺推論使用 ONNX Runtime Web `1.26.0` 與 `@mediapipe/tasks-vision` `0.10.34`
    - ONNX Runtime 透過 WebGPU 與 WASM SIMD 在本地執行 YouTube 直播語音辨識
    - MediaPipe Vision 用於 9:16 豎屏影片剪輯之人臉與主體追蹤
  * 資料儲存層整合 `idb` `8.0.0`、`chrome.storage.local`、`chrome.storage.session` 與 Cache Storage API
  * 語言處理套件包含 `opencc-js`、`pinyin-pro`、`pako`、`he`、`striptags` 與 `youtube-transcript`
  * 渲染與匯出套件包含 `marked`、`katex`、`html2canvas-pro` 與 `qrcode-generator`
  * 遙測與分析採用 `posthog-js-lite` `4.4.0`，將事件上報至 `https://posthog.itoytoy.com`

## 完整檔案目錄架構與體積分布

  ### 目錄樹

```text
ChromeExtension/Subkun/                              (總計 68 MB，共 60 個檔案)
├── manifest.json                                    (5.5 KB — MV3 核心設定檔)
├── popup.html                                       (312 B  — Action Popup 備援入口)
├── popup.e8331950.js                                (2.5 MB — Popup React 入口)
├── background.832fff01.webp                         (104 KB — 東京晴空塔夕陽背景圖)
├── vision_bundle.6677abaf.js                        (134 KB — @mediapipe/tasks-vision 視覺追蹤)
├── icon{16,32,48,64,128}.plasmo.*.png               (共 36 KB — Plasmo 產生的 5 種尺寸圖示)
│
├── [Manifest 靜態宣告的 Content Scripts — 13 JS + 3 CSS]
│   ├── content.fda02ec3.js                          (7.0 MB — YouTube 核心雙語字幕 / AI 側邊欄 / 站點同步)
│   ├── content.33e7798f.css                         (98 KB  — 共用 UI 樣式)
│   ├── content.4c6d35ed.css                         (498 KB — 內嵌 Base64 KaTeX 字型的進階樣式)
│   ├── bilibili.74ba5dff.js                         (3.3 MB — Bilibili 側邊欄與 WBI 字幕/AI 助理)
│   ├── bilibili.ccd1b1a2.css                        (1.3 KB — Bilibili 專屬樣式)
│   ├── page-tools.25dae4ff.js                       (3.0 MB — 全網頁劃詞翻譯 / 閱讀模式 / arXiv / 懸浮選單)
│   ├── immersive-translate.1f2ea79a.js              (2.5 MB — 全網頁沉浸式雙語翻譯引擎)
│   ├── live-asr.5f9a7987.js                         (2.5 MB — YouTube 本地即時 ASR 協調器)
│   ├── youtube-element-translate.e5fad927.js        (2.4 MB — YouTube 影片標題與留言原地翻譯)
│   ├── live-danmaku.db997997.js                     (2.3 MB — YouTube 直播聊天室彈幕覆蓋層)
│   ├── rickroll.715ded4e.js                         (2.3 MB — Rickroll 彩蛋動畫腳本)
│   ├── smile-skin.fc54eed7.js                       (2.3 MB — Porter Robinson SMILE! 主題彩蛋)
│   ├── yts-install-referral.ddb2816b.js             (120 KB — youtube-transcript.ai 安裝歸因追蹤)
│   ├── theme-inject.b78db2a2.js                     (90 KB  — YouTube 早期 OKLCH 主題/Win98 樣式注入)
│   ├── live-chat-skin.3c0d9d7c.js                   (51 KB  — YouTube 直播聊天室 iframe 主題套用)
│   └── ask-ai-paste.e04120c8.js                     (3.4 KB — Gemini / Claude / ChatGPT 提示詞自動貼上)
│
├── [由 Background 動態註冊的 MAIN World 腳本 — 4 JS]
│   ├── live-chat-tap.4505796b.js                    (7.9 KB — 攔截 YouTube Live Chat API 回應)
│   ├── live-asr-tap.4e22941c.js                     (6.8 KB — 攔截 MediaSource / 音訊串流供本地 ASR 使用)
│   ├── xhrInterceptor.44c44713.js                   (4.7 KB — 攔截 fetch/XHR /api/timedtext 字幕資料)
│   └── youtubeChaptersMain.6380436b.js              (3.2 KB — 操作 YouTube 播放器內部結構注入 AI 章節)
│
├── static/
│   └── background/
│       └── index.js                                 (2.5 MB — MV3 Service Worker 核心協調與 API 代理)
│
├── tabs/                                            (獨立擴充頁籤：權限修復精靈)
│   ├── fix-access.html                              (322 B)
│   ├── fix-access.6f9ddb8c.css                      (2.0 KB)
│   └── fix-access.b510647a.js                       (2.4 MB)
│
├── assets/                                          (共 ~31.6 MB)
│   ├── icon.png                                     (25 KB — 品牌圖示，用於通知與 UI)
│   ├── pin.webp                                     (23 KB — 釘選工具列教學圖)
│   ├── fonts/                                       (共 ~3.9 MB — 6 個字型檔)
│   │   ├── OpenDyslexic-Regular.woff                (16 KB  — 閱讀障礙友善字型)
│   │   └── ark-pixel-12px-proportional-{ja,ko,latin,zh_cn,zh_tw}.ttf.woff2  (各 ~772–792 KB)
│   ├── reading/
│   │   └── ja.tsv.gz                                (1.6 MB — Gzip 壓縮之日文振假名讀音辭典)
│   └── liveasr/                                     (共 ~25.9 MB — 本地即時語音辨識引擎)
│       ├── frame.html                               (559 B  — 隱藏 iframe 宿主頁，未壓縮)
│       ├── config.js                                (968 B  — 遠端模型 CDN 設定，未壓縮)
│       ├── frame.js                                 (21 KB  — postMessage 橋接與斷點續傳下載器，未壓縮)
│       ├── granite-engine.js                        (75 KB  — IBM Granite CTC 完整推論管線，未壓縮)
│       └── ort/
│           ├── ort.all.min.js                       (776 KB — ONNX Runtime Web v1.26.0)
│           ├── ort-wasm-simd-threaded.jsep.mjs      (45 KB  — Emscripten JSEP 膠水層)
│           └── ort-wasm-simd-threaded.jsep.wasm     (25 MB  — ONNX SIMD + WebGPU/JSEP WASM 核心)
│
├── _locales/                                        (9 種語系，每個 messages.json 約 380–527 B)
│   └── {en,es,fr,ja,ko,pt_BR,ru,zh_CN,zh_TW}/messages.json
│
└── _metadata/
    └── verified_contents.json                       (8.7 KB — Chrome Web Store SHA-256 完整性校驗清單)
```

  ### 磁碟體積分布剖析

  * 12 個大型與 7 個中小型 JS bundle 合計約 35.4 MB，佔總體積約 52%
    - 由於各入口點未拆分共用 chunk，約 2.3 MB 的 `~/i18n` 語系字典被重複打包 12 次
    - 重複冗餘的語系資料在磁碟上浪費超過 27 MB 空間
  * ONNX Runtime WASM 核心（`assets/liveasr/ort/`）合計約 25.8 MB，佔總體積約 38%
    - 主要來自 `ort-wasm-simd-threaded.jsep.wasm`（25 MB）以支援 WebGPU 與 WASM 本地推論
  * 字型資源（`assets/fonts/`）合計約 3.9 MB，佔總體積約 6%
    - 包含 5 語系 Ark Pixel 像素字型與 OpenDyslexic 無障礙字型
  * 日文讀音辭典（`assets/reading/ja.tsv.gz`）佔 1.6 MB，提供離線日文漢字假名標註
  * CSS、圖片與其餘設定檔合計約 0.8 MB，其中 `content.4c6d35ed.css` 內嵌了 Base64 KaTeX 字型

## 系統架構與跨執行環境通訊圖
以下架構圖呈現 `MAIN` World 腳本、隔離世界 Content Scripts、本地 ASR 隱藏 iframe、Service Worker 與外部服務的資料流向。

```mermaid
flowchart TB
    subgraph PageMain["網頁主環境 (MAIN World — 動態註冊)"]
        M1["xhrInterceptor.js\n攔截 timedtext 字幕"]
        M2["live-asr-tap.js\n攔截 MediaSource 音訊"]
        M3["live-chat-tap.js\n攔截 Live Chat API"]
        M4["youtubeChaptersMain.js\n注入播放器 AI 章節"]
    end

    subgraph ContentIsolated["內容腳本隔離環境 (ISOLATED World)"]
        C1["content.js\nYouTube 核心字幕與 AI 側邊欄"]
        C2["live-asr.js\n即時語音辨識協調器"]
        C3["live-danmaku.js\n直播彈幕覆蓋層"]
        C4["bilibili.js\nBilibili 字幕與 AI 助理"]
        C5["immersive-translate.js\n全網頁沉浸式翻譯"]
        C6["page-tools.js\n劃詞翻譯 / 閱讀器 / 設定 Modal"]
        C7["主題與輔助腳本\ntheme-inject / live-chat-skin /\nyoutube-element-translate /\nask-ai-paste / rickroll / smile-skin"]
    end

    subgraph ExtIframe["擴充功能隱藏 Iframe (Extension Origin)"]
        ASR["assets/liveasr/frame.html\nGranite 5.0 470M CTC + ORT WebGPU\n(Cache Storage 存放 ~311 MB 權重)"]
    end

    subgraph ExtPages["擴充功能頁面"]
        POP["popup.html\n備援選單與權限檢查"]
        FIX["tabs/fix-access.html\n站點存取權限修復頁"]
    end

    subgraph BG["Background Service Worker (static/background/index.js)"]
        SW["核心路由器 / 認證管理 / 雲端同步\nwebRequest / alarms / notifications /\ncontextMenus / scripting"]
    end

    subgraph External["外部服務與儲存"]
        API["SubKun 後端\nvttapi.subkun.com\nauth.subkun.com\nsubkun.com (模型 CDN)"]
        THIRD["第三方端點\nGoogle Translate / YouTube /\nBilibili / arXiv / PostHog"]
        STORE["瀏覽器儲存\nchrome.storage (local/session)\nIndexedDB (idb) / Cache Storage"]
    end

    M1 -- "window.postMessage" --> C1
    M2 -- "window.postMessage" --> C2
    M3 -- "window.postMessage" --> C3
    M4 <-- "window.postMessage" --> C1

    C2 <-- "postMessage (PCM / Transcript)" --> ASR
    ASR -- "4 MB Range 斷點續傳" --> API

    C1 & C2 & C4 & C5 & C6 <-- "onMessage / onConnect Port" --> SW
    POP & FIX <-- "chrome.runtime / permissions" --> SW

    SW -- "Bearer / SSE / NDJSON / ASR輪詢" --> API
    SW & C1 & C4 & C5 -- "直連 API / 遙測" --> THIRD
    SW & C1 & C5 & C6 <-- "讀寫狀態與快取" --> STORE
```

## manifest.json 權限、CSP 與資源暴露分析

  ### 權限宣告與實際用途

  * `scripting` 用於動態註冊 4 支 `MAIN` World 腳本、按需注入翻譯腳本及自動填入 `input[type="file"]`
  * `storage` 與 `unlimitedStorage` 用於儲存設定、Token、翻譯 LRU 快取、ASR 任務與暫存影片
  * `tabs` 用於監聽登入回呼 URL、向分頁廣播訊息及重新整理已授權分頁
  * `alarms` 用於每 0.5 分鐘觸發 `subkun_poll_tick`，在 SW 休眠喚醒後繼續輪詢雲端 ASR 任務
  * `contextMenus` 用於註冊右鍵選單 `snowball-translate` 與 `snowball-translate-page`
  * `webRequest` 用於非阻斷式監聽 `youtube.com/api/timedtext*` 並將字幕連結轉傳給分頁
  * `notifications` 用於顯示權限受阻警示、雲端 ASR 完成/失敗通知與翻譯完成通知
  * `host_permissions` 宣告 `https://*/*`，支援跨網域 API 代理、arXiv 探測與全網頁翻譯注入

  ### 跨站通訊與安全政策

  * `externally_connectable` 僅開放 `*://subkun.com/*` 與 `*://*.subkun.com/*`
    - 支援官網透過外部訊息通知擴充功能執行登出或語系同步
  * `content_security_policy` 於 `extension_pages` 啟用 `'wasm-unsafe-eval'`
    - 供 ONNX Runtime Web 與 MediaPipe Vision 編譯並執行 WebAssembly
  * `web_accessible_resources` 共設定 4 組規則對外暴露資源
    - YouTube 網域可存取 `assets/liveasr/*` 與 `assets/reading/ja.tsv.gz`
    - `<all_urls>` 可存取 `assets/icon.png`、`assets/pin.webp` 與 6 個字型檔
    - YouTube 與自家網域可存取 `vision_bundle.6677abaf.js` 與 `background.832fff01.webp`
    - `http://*/*` 與 `https://*/*` 可存取 `background.832fff01.webp`

## 核心模組拆解

  ### Background Service Worker

  * 檔案位於 `static/background/index.js`（2.5 MB），未使用 `@plasmohq/messaging`，改採原生 `chrome.runtime` API
  * 實作動態 Action Popup 覆寫機制
    - SW 啟動時呼叫 `chrome.action.setPopup({ popup: "" })` 清空預設彈窗，改由 `onClicked` 攔截
    - 在 YouTube 分頁發送 `openOptionsModal` 開啟頁內設定，在其他網頁發送 `showIconMenu` 顯示懸浮選單
    - 若目標分頁無法注入腳本（例如受限頁面），才回退開啟 `popup.html`

  * 透過 `chrome.runtime.onConnect` 建立 3 個長連線串流代理
    - `immersiveTranslate_stream` 代理 `vttapi.subkun.com/api/immersive-translate` 的 NDJSON 串流
    - `askAI_chat_stream` 代理 `/upload/chat-stream`（附帶 Bearer Token，HTTP 429 映射為 `quota_exceeded`）
    - `askAI_chat_followups` 代理 `/upload/chat-followups`

  * 透過 `onMessage` 與 `onMessageExternal` 處理一次性指令路由
    - 翻譯與閱讀工具包含 `ICON_MENU_TRANSLATE`、`POPUP_TRANSLATE_TAB`、`ARXIV_HTML_URL` 與 `CLEAN_TEXT_OPEN`
    - 認證與同步包含 `OPEN_SIGN_IN`、`OPEN_SITE_SIGNED_IN`、`REFRESH_ACCESS_TOKEN` 與跨站登出/語系訊息
    - 雲端 ASR 任務使用 `subkun_register_job` 與 `subkun_remove_job`，持久化於 `storage.local`（上限 20 筆）
    - 跨站影片上傳使用 `snowplay_storePendingVideo`，以 `executeScript` 合成 `DataTransfer` `File` 填入目標網頁

  * 維護認證狀態機與雲端設定同步（`settingsSync`）
    - `OPEN_SIGN_IN` 將原分頁記錄於 `storage.session`，攔截 `auth.subkun.com/?access_token=...` 後關閉分頁並切回
    - `REFRESH_ACCESS_TOKEN` 具備請求去重、3 次指數退避與連續 3 次 401 才登出的保護機制
    - 偵測 `youtube.com/favicon.ico` 與 `auth.subkun.com` 連通性以診斷分流 VPN 異常
    - 監聽 42 項以上設定鍵值變更，經 3 秒 debounce 後同步至 `vttapi.subkun.com/api/settings`

  * 執行站點存取權限自檢
    - 檢查 `chrome.permissions.contains({ origins: ["https://www.youtube.com/*"] })`
    - 若權限遭限制為「點擊時」，掛上紅色驚嘆號 Badge 並推送 `site_access_blocked` 通知導向 `tabs/fix-access.html`

  ### 13 個 Manifest 靜態 Content Scripts
13 支腳本均未使用 Plasmo 的 `plasmo-csui` 包裝，僅在劃詞翻譯與 IconMenuOverlay 兩處手動建立 Shadow DOM，其餘主介面皆掛載於 Light DOM。

  * `content.fda02ec3.js`（7.0 MB）搭配 `content.33e7798f.css` 與 `content.4c6d35ed.css` 注入 YouTube 與自家網域
    - Path A 接收 `xhrInterceptor` 攔截的 JSON3 與 `webRequest` 字幕連結
    - Path B 主動偽裝 Android 客戶端（`21.02.35`）呼叫 `/youtubei/v1/player` 取得 VTT 字幕軌
    - 計算音節加權字詞時間軸，整合 IndexedDB 快取、日文振假名、漢語拼音與繁簡轉換
    - 渲染 React 側邊欄提供逐字稿搜尋、詞頻熱圖、AI 對話摘要、長截圖、MediaPipe 豎屏剪輯與 AI 章節
    - 在 `subkun.com`、`itoytoy.com` 與 `firgrow.com` 執行登入同步與定價頁 User ID 寫入

  * `bilibili.74ba5dff.js`（3.3 MB）搭配 `bilibili.ccd1b1a2.css` 注入 Bilibili 影片頁
    - 掛載 `SiteAssistant` 側邊欄至 `.right-container-inner`
    - 實作 WBI MD5 簽章呼叫 `api.bilibili.com` 取得影片資訊與 CC 字幕，支援 AI 摘要與對話

  * `page-tools.25dae4ff.js`（3.0 MB）注入全網頁（排除 YouTube 與自家三網域）
    - 提供劃詞翻譯與 TTS、AI 概念解釋（`Understand` / `MathChip`）與 Clean Text 純淨閱讀器
    - 偵測 arXiv PDF 並透過 `ARXIV_HTML_URL` 切換為 HTML 版面
    - 渲染頁內設定 Modal（`openOptionsModal`）、Listen Later QR 對話框與最高層級懸浮選單

  * `immersive-translate.1f2ea79a.js`（2.5 MB）注入全網頁（排除 YouTube 與 YT Music）
    - `DOMWalker` 支援遍歷 Shadow DOM 並以 `<g0>` 佔位符保留行內標籤
    - 透過 `IntersectionObserver` 優先翻譯視口內容，並以 `storage.local` 維護 500 筆 LRU 快取
    - 支援 Google Translate 直連與 Gemini 串流翻譯，預設快捷鍵為 `Alt+T`

  * `live-asr.5f9a7987.js`（2.5 MB）注入 YouTube 頁面協調本地即時語音辨識
    - 接收 `live-asr-tap` 的 MP4 音訊片段，解碼為 16 kHz PCM 送入 `assets/liveasr/frame.html`
    - 翻譯辨識結果並同步顯示至 `#snowcc`，支援影片延遲播放與 1 小時閒置自動暫停

  * `youtube-element-translate.e5fad927.js`（2.4 MB）注入 YouTube 頁面
    - 針對影片標題與留言進行原地雙語翻譯，並初始化全域搜尋功能

  * `live-danmaku.db997997.js`（2.3 MB）在 `document_end` 時機注入 YouTube 頁面
    - 消費 `live-chat-tap` 攔截的聊天訊息，於 `#movie_player` 繪製彈幕並加入 `.sbd-toggle` 開關

  * `rickroll.715ded4e.js`（2.3 MB）與 `smile-skin.fc54eed7.js`（2.3 MB）為彩蛋腳本
    - `rickroll.js` 僅在 `v=dQw4w9WgXcQ` 套用 OKLCH 彩虹與跳動旋轉動畫
    - `smile-skin.js` 偵測 Porter Robinson 影片並套用 SMILE! 粉白黑主題

  * `yts-install-referral.ddb2816b.js`（120 KB）注入 `youtube-transcript.ai`
    - 讀取並清除 `localStorage["yts_subkun_ref"]` 後向 PostHog 回報安裝歸因事件

  * `theme-inject.b78db2a2.js`（90 KB）於 `document_start` 注入 YouTube 頁面
    - 生成 OKLCH 色票覆寫 YouTube CSS 變數，支援直角模式、自訂游標與 Windows 98 主題

  * `live-chat-skin.3c0d9d7c.js`（51 KB）於 `document_start` 注入 YouTube 直播聊天室 iframe
    - 將主頁面的 `snowball_theme` 主題色與自訂字型套用至聊天室框架內

  * `ask-ai-paste.e04120c8.js`（3.4 KB）注入 Gemini、Claude 與 ChatGPT 網頁
    - 讀取 60 秒效期的 `ask_ai_pending_paste`，自動將影片字幕 Prompt 填入對話輸入框

  ### 動態註冊的 MAIN World 腳本
由 Service Worker 透過 `chrome.scripting.registerContentScripts` 於 `document_start` 動態註冊，經由 `window.postMessage` 與隔離世界通訊。

  * `xhrInterceptor.44c44713.js`（4.7 KB）覆寫 `fetch` 與 `XMLHttpRequest` 攔截 `/api/timedtext` 回應
  * `live-asr-tap.4e22941c.js`（6.8 KB）攔截 `MediaSource` 與 `SourceBuffer` 擷取原始 MP4 音訊
  * `live-chat-tap.4505796b.js`（7.9 KB）於 `all_frames: true` 攔截 `get_live_chat` API 訊息
  * `youtubeChaptersMain.6380436b.js`（3.2 KB）操作 YouTube 播放器內部結構以渲染 AI 章節

  ### 擴充功能 UI 頁面

  * `popup.html` 與 `popup.e8331950.js`（2.5 MB）作為非注入頁面或權限受阻時的備援入口
    - 權限受阻時引導請求 `https://*/*` 存取權，授權正常時則開啟頁內設定或顯示 `<IconMenu>`
  * `tabs/fix-access.html` 與 `tabs/fix-access.b510647a.js`（2.4 MB）為獨立權限修復分頁
    - 引導使用者恢復「在所有網站上」權限，授權成功後自動重整所有 YouTube 與 SubKun 分頁

  ### 本地端即時語音辨識引擎
此模組（`assets/liveasr/`）改寫自 `ibm-granite/granite-speech-streaming-webgpu`，保留完整未壓縮原始碼與中文註解。

  * 隔離執行架構將 `assets/liveasr/frame.html` 作為隱藏 iframe 嵌入 YouTube 頁面
    - 將 WebGPU 模型推論移出 YouTube 主執行緒，並將權重快取隔離於擴充功能 Origin 下
  * 模型採用 IBM Granite Speech 5.0 470M TurboCTC 量化版（約 311 MB，支援 7 語系與大小寫標點）
  * `frame.js` 實作安全檢查與斷點續傳下載器
    - 開始下載前先驗證 `navigator.gpu.requestAdapter()`，不支援 WebGPU 則直接報錯中止
    - 透過 HTTP Range 每次 4 MB 分塊下載至 Cache Storage（`granite-ctc-models-v2`）
    - 使用 Web Locks 防止多分頁重複下載，並具備 20 秒無回應逾時與指數退避重試
  * `granite-engine.js`（1,801 行）實作 5 階段推論與串流管線
    - `ctc-frontend.js` 實作純 JS Radix-2 FFT、150 ms 自動增益控制與 Mel 頻譜特徵堆疊
    - `ctc-tokenizer.js` 實作 SentencePiece BPE 解碼與以 80 ms/frame 計算詞彙時間戳的 `decodeWords()`
    - `ctc-engine.js` 驅動 `ort.InferenceSession` 執行 512 frames 固定區塊推論，並於 GPU 圖內完成 argmax
    - `ctc-streaming.js` 包含自適應底噪門檻、幻覺過濾、全域互斥鎖與低延遲 Push Mode（5 秒視窗上限與 120 ms 靜音間隙 `carryOver()` 切分）
    - `app.js` 針對 MV3 CSP 限制直接設定靜態 `wasmPaths`，並以 `MessageChannel` 避免背景 timer 節流

## 外部 API 端點與資料流總覽

  * SubKun 核心後端 `https://vttapi.subkun.com` 負責沉浸式翻譯、AI 對話串流、雲端 ASR 輪詢與設定同步
  * SubKun 認證中心 `https://auth.subkun.com` 負責 Google/Apple OAuth 登入、Token 刷新與一次碼交換
  * SubKun 官網與 CDN `https://subkun.com` 提供引導頁、卸載頁、方案頁與 311 MB Granite ONNX 權重下載
  * 遙測端點 `https://posthog.itoytoy.com` 接收 `posthog-js-lite` 上報的功能事件、歸因與頁面主機名稱
  * 翻譯直連端點包含 `clients5.google.com/translate_a/t` 與 `translate.googleapis.com/translate_a/single`
  * 影音與學術端點涵蓋 `youtube.com/youtubei/v1/player`、`api.bilibili.com`、`arxiv.org/html/*` 與 `ar5iv.labs.arxiv.org`
  * 外部字型 CDN 包含 `fonts.googleapis.com` 與 `cdn.jsdelivr.net`（霞鶩文楷與小賴字體）

## 架構評估與潛在風險

  ### 高優先度問題

  * 打包重複與 YouTube 頁面載入開銷過大
    - 約 2.3 MB 的 `~/i18n` 字典在 12 個 bundle 中重複複製，造成超過 27 MB 的體積浪費
    - 每次開啟任意 YouTube 頁面須同時解析 7 支隔離腳本（近 19 MB JS）與 4 支 `MAIN` World 腳本
    - 兩個彩蛋腳本（`rickroll.js` 與 `smile-skin.js`）在每個 YouTube 頁面白白解析約 4.6 MB JS
    - 建議將多語系檔抽離為靜態 JSON 按需載入，並將彩蛋改為輕量條件觸發後再動態載入

  * 過度寬鬆的主機權限與全網頁自動注入
    - 宣告 `host_permissions: ["https://*/*"]`，且 `immersive-translate.js` 與 `page-tools.js` 會注入所有網頁
    - 包含網銀、密碼管理器與企業系統皆會載入共 5.5 MB 以上的腳本，增加 CWS 審查風險與記憶體負擔
    - 建議針對非影音網站改採 `activeTab` 搭配 `chrome.scripting.executeScript` 按需注入

  * OAuth Token 暴露於分頁 URL Query String
    - `OPEN_SIGN_IN` 透過 `tabs.onUpdated` 讀取 `auth.subkun.com/?access_token=...&refresh_token=...`
    - 憑證會殘留於瀏覽器歷史紀錄、伺服器日誌，並可能被其他具有 `tabs` 權限的擴充功能讀取
    - 建議改用短期一次性 Authorization Code 搭配 PKCE，或透過 `externally_connectable` 在記憶體交握

  * 正式版殘留開發用 API Base 覆寫風險
    - `askAI_chat_stream` 若偵測到 `storage.local` 存在 `https://` 開頭的 `dev_chat_api_base`，會將 Bearer Token 送往該位址
    - 建議於正式版建置時透過編譯旗標移除此覆寫邏輯，或嚴格限制僅允許 `*.subkun.com`

  * 跨世界 `window.postMessage(..., "*")` 缺乏雙向驗證
    - 4 支 `MAIN` World 腳本未驗證訊息來源與單次頁面 Nonce，目標頁面其他腳本可監聽或偽造訊息
    - 建議比照 `assets/liveasr/frame.js` 嚴格檢查來源，並在 `MAIN` 與 `ISOLATED` 間加入隨機 Nonce 驗證

  ### 中優先度問題

  * Service Worker 全域記憶體狀態遺失風險
    - 翻譯通知跳轉網址存放於記憶體 `Map` 中，SW 閒置 30 秒回收後點擊通知將無法開啟目標頁
    - 建議比照 `subkun_asr_jobs` 一併持久化至 `chrome.storage.session` 或 `storage.local`
  * `web_accessible_resources` 暴露範圍過廣
    - 對 `<all_urls>` 與 `http/https` 開放多項資源，第三方網站可透過探測特定資源路徑進行擴充功能指紋識別
  * `snowplay_storePendingVideo` 跨站檔案注入缺乏目標網域檢查
    - 透過 `executeScript` 自動填入 `input[type="file"]` 前，應驗證 `uploadUrl` 是否屬於預期支援的平台上傳網址
  * 遺留網域與冗餘權限建議收斂
    - `webRequest` 與 `xhrInterceptor.js` 功能高度重疊，若可移除能減少一項需向商店說明的高敏權限
    - `content.fda02ec3.js` 仍匹配 `*.itoytoy.com` 與 `*.firgrow.com`，應確認網域所有權與續約狀態避免遭搶註
  * 遙測資料揭露合規性
    - PostHog 上報事件包含當前網頁主機名稱，須確保 Chrome Web Store 隱私權政策明確揭露此項蒐集行為
