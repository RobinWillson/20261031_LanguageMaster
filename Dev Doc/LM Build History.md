# 🧱 LanguageMaster Extension Build History
記錄 `ChromeExtension/LMaster/` 已完成之功能與關鍵問題排除歷程，作為後續開發與接續的基準文件。

## 目前狀態

* 已完成 LanguageMaster MV3 基礎架構、Dev-Mode、按需網頁翻譯與 YouTube 雙語智慧字幕核心
* 產物目錄位於 `ChromeExtension/LMaster/build/chrome-mv3-prod/` 與 `build/chrome-mv3-dev/`
* 目前 Dev-Mode 翻譯串流預設回傳 `[zh-TW Mock]` 模擬譯文，待後續串接真實翻譯或後端端點

## 已開發功能紀錄

  ### 專案骨架與乾淨依賴

  * 於 `ChromeExtension/LMaster/` 建立 Plasmo 0.90.5 + React 18 + Tailwind CSS + TypeScript 專案
  * 透過 npm 重新安裝乾淨第三方依賴，並自官方 `onnxruntime-web` 取得 WASM 核心至 `assets/liveasr/ort/`
  * 將多語系字典抽離為 `assets/i18n/{en,zh_TW,zh_CN}.json`，透過 `src/utils/i18n.ts` 按需載入
  * 全面移除 SubKun 舊品牌、彩蛋腳本與遺留網域，並產生全新品牌圖示 `assets/icon.png`

  ### 端點集中化、Dev-Mode 與安全架構

  * 建立 `src/config/endpoints.ts`，將 API、Auth 與 Live ASR CDN 預設統一指向 `http://test.com/`
  * 建立 `src/config/devMode.ts` 與 `src/utils/mockApi.ts`，支援離線測試 AI 串流、模擬登入與 ASR 輪詢
  * 建立 `src/background/index.ts` 管理串流 Port、`chrome.alarms` 輪詢與 `chrome.storage.session` 通知跳轉
  * 強制驗證跨世界 `window.postMessage` 的隨機 Nonce 與目標上傳網域白名單

  ### 按需網頁翻譯與輔助工具

  * 建立 `assets/inject/immersive-translate.js`，由 `src/popup.tsx` 與右鍵選單透過 `activeTab` 按需注入
  * 支援開關切換、Open Shadow DOM 遍歷、`IntersectionObserver` 視口優先翻譯與 500 筆 LRU 快取
  * 支援 Closed Shadow DOM 劃詞翻譯氣泡、Gemini / Claude / ChatGPT 提示詞貼上（`ask-ai-paste.ts`）與權限修復頁（`fix-access.tsx`）

  ### YouTube / Bilibili 字幕、卡拉 OK 與 Live ASR

  * 建立 `src/contents/youtube-app.tsx`、`src/contents/bilibili.tsx` 與 `assets/main/youtube-main-hooks.js`
  * 支援播放器內雙語字幕覆蓋層 `#lm-subtitle-overlay`、直播彈幕 `#lm-danmaku-layer` 與 OKLCH / Win98 主題
  * 支援 AI 總結對話、長字幕截圖（`html2canvas-pro`）與 MediaPipe 9:16 豎屏人臉追蹤預覽
  * 接通 `assets/liveasr/frame.js` 雙向 `postMessage` 交握與 Dev-Mode 即時模擬字幕辨識
  * 實作逐字時間軸計算（優先讀取 `tOffsetMs`，無則依字長與標點合成），於播放器與側邊欄同步呈現藍字卡拉 OK 高亮

## 問題診斷與解決過程

  ### 無法偵測 YouTube 字幕軌（PO Token 限制）

  * 現象為單純攔截 `fetch` 或直接抓取桌面版 `getPlayerResponse()` 字幕網址會收到空白回應
  * 原因在於桌面版網頁字幕網址需要動態 `pot`（Proof of Origin Token），且未開啟 CC 時播放器不會發出字幕請求
  * 解法為於 `youtube-app.tsx` 實作 Android InnerTube `youtubei/v1/player`（Client `21.02.35`）主動擷取（Path B）
  * 同時擴充 `youtube-main-hooks.js` 兼顧 `XMLHttpRequest` 與 `yt-navigate-finish` SPA 換片重置，並依 `audioTracks` 優先選取原聲語言字幕

  ### 播放器控制列雙語字幕開關與多外掛共存

  * 現象為需要於 YouTube 播放器右下角提供類似 Subkun 的字幕顯示開關，且不干擾其他外掛
  * 解法為於 `youtube-app.tsx` 模組層級實作獨立原生 DOM `mountLmControlBar()`
  * 使用專屬命名 `#lm-control-container` 與 `.lm-control-bar`，透過 `insertBefore(container, rightControls.firstChild)` 插入 `.ytp-right-controls` 最左側
  * 搭配 `src/utils/storage.ts` 的 `showSubtitleOverlay` 欄位持久化開關狀態

  ### 側邊欄自動滾動定位偏移

  * 現象為使用固定像素偏移（`76px`）計算滾動位置時，會因每句話行數不同而導致定位不準
  * 解法為改用 DOM 區塊索引對齊，計算 `anchorIdx = Math.max(0, activeCueIdx - 1)`
  * 透過 `getBoundingClientRect()` 將前導句 `data-lm-cue-idx` 直接對齊容器頂部，使當前播放句穩定停留在第二個區塊
  * 偵測使用者滾輪滑動（`onWheel`）時暫停自動跟隨 4 秒，避免干擾手動閱讀

  ### YouTube 原始字幕斷句沒頭沒尾

  * 現象為 YouTube 原始 JSON3 依固定時間窗切分，常將同一句話拆散或把上一句尾端與下一句開頭黏在一起
  * 解法為於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 本地詞流智慧斷句引擎
  * 將原始碎片打平為連續的 `WordTiming[]` 詞流，依句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號重新組句
  * 完整保留每個單字的原始 `start` / `end` 時間戳，讓智慧斷句後的字幕仍可精準維持藍字卡拉 OK 同步
  * 將 IndexedDB 快取鍵升級為 `v2:${targetLang}` 以自動刷新舊快取

## 測試與驗證方法

  ### 開發模式與正式建置

  * 開發測試於 `ChromeExtension/LMaster` 執行 `npm run dev`，在 `chrome://extensions/` 載入 `build/chrome-mv3-dev/`
  * 正式建置執行 `npx tsc --noEmit` 與 `npm run build` 產出 `build/chrome-mv3-prod/`（自動剝除 Dev-Mode Mock 與測試覆寫）
