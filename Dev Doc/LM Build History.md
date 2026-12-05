# 🧱 LanguageMaster Extension Build History
記錄 `ChromeExtension/LMaster/` 建置進度與斷點資訊，確保中斷後可立即接續開發。

## 目前狀態

* 已完成基礎架構、核心模組、Dev-Mode 與初次 Plasmo 正式建置驗證
* 產物目錄位於 `ChromeExtension/LMaster/build/chrome-mv3-prod/`
* 後續可接續擴充 Granite 完整推論管線、OKLCH 主題系統與 Bilibili WBI 簽章細節

## 已完成段落紀錄

  ### 2026-12-04 Phase 1 專案骨架與乾淨依賴

  * 建立 `ChromeExtension/LMaster/package.json`（Plasmo 0.90.5、React 18、Tailwind CSS、乾淨第三方套件）
  * 完成 `npm install`（619 個套件），無從 SubKun 複製任何編譯產物
  * 從官方 `onnxruntime-web` 複製乾淨的 `ort.all.min.js` 與 JSEP WASM 檔至 `assets/liveasr/ort/`
  * 產生全新品牌圖示 `assets/icon.png`（4.2 KB）
  * 建立按需載入的靜態語系檔 `assets/i18n/{en,zh_TW,zh_CN}.json` 與商店 `_locales/`

  ### 2026-12-04 Phase 2 & 3 端點、去品牌化與安全修正

  * 建立 `src/config/endpoints.ts`，將所有後端、認證、模型 CDN 與導流頁統一指向 `http://test.com/`
  * 建立 `src/config/devMode.ts` 與 `src/utils/mockApi.ts`，提供離線 Mock 串流、登入與 ASR 輪詢
  * 建立 `src/utils/storage.ts`、`src/utils/db.ts`、`src/utils/linguistics.ts` 與 `src/utils/messaging.ts`
  * 完成 `src/background/index.ts`：使用 `chrome.storage.session` 保存通知跳轉網址並註冊 `MAIN` World 腳本
  * 修正安全與架構問題：移除彩蛋、移除 `webRequest`、改用 `activeTab` 按需翻譯、加入 Nonce 驗證

  ### 2026-12-04 Phase 4 & 5 UI 頁面、內容腳本與建置驗證

  * 建立 `assets/main/youtube-main-hooks.js` 攔截 timedtext、live_chat 與 MediaSource 音訊
  * 建立 `src/contents/youtube-app.tsx`（雙語字幕、AI 摘要、Live ASR iframe、SmartCrop 9:16、長截圖）
  * 建立 `src/contents/bilibili.tsx` 與 `src/contents/ask-ai-paste.ts`
  * 建立 `src/popup.tsx`（含 `activeTab` 按需翻譯與 Dev-Mode 控制）與 `src/tabs/fix-access.tsx`
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證，產出 `build/chrome-mv3-prod/`

## 測試與驗證方法

  ### 開發模式（Dev-Mode）實機測試

  * 於 `ChromeExtension/LMaster` 目錄執行 `npm run dev` 啟動即時編譯
  * 開啟 Chrome 的 `chrome://extensions/` 並啟用右上角開發人員模式
  * 點選載入未封裝項目，選擇 `ChromeExtension/LMaster/build/chrome-mv3-dev/`
  * 點擊工具列 LanguageMaster 圖示，確認 Popup 顯示 DEV MODE 標籤
    - 可切換 Use Mock API 測試離線 AI 串流、模擬登入與 ASR 輪詢
    - 可於 Settings & Site Access 分頁自訂測試 API Base URL 或清除快取
    - 可於任意網頁點擊翻譯目前網頁驗證 `activeTab` 按需注入功能

  ### 正式建置與型別檢查

  * 於 `ChromeExtension/LMaster` 執行 `npx tsc --noEmit` 確認 TypeScript 嚴格型別無誤
  * 於 `ChromeExtension/LMaster` 執行 `npm run build` 產出正式版 `build/chrome-mv3-prod/`
  * 正式版會自動載入 `.env.production` 並剝除 Dev-Mode Mock 與自訂 API 覆寫邏輯
