# Blueprint
LanguageMaster Extension Development Plan
* Based on Subkun, with all its features and functionality
* Create a new extension for LanguageMaster
* Replace API link as http://test.com/
* Create a Dev-Mode for testing.
* Remove all the branding of Subkun, Replaced as LanguageMaster
* 修正 SubKun_Review.md 裡 "架構評估與潛在風險" 裡面提到的內容，移除彩蛋功能。
* 重新安裝乾淨的第三方 bundle, 不要從 SubKun 裡複製

# Develop Plan
本開發計畫依據上述藍圖與 `Dev Doc/Subkun_Review.md` 審查結果制定，目標為建置全新的 `ChromeExtension/LanguageMaster/` 擴充功能。

## Phase 1：全新專案初始化與乾淨依賴安裝

  ### 專案結構與建置環境

  * 於 `ChromeExtension/LanguageMaster/` 建立全新 Plasmo + TypeScript + React 18 + Tailwind CSS 專案
  * 設定 Manifest V3 架構，與既有 `ChromeExtension/Subkun/` 完全隔離
  * 僅從官方 npm registry 重新安裝乾淨的第三方套件，不從 SubKun 複製任何已編譯檔案
    - 核心框架安裝 `plasmo`、`react`、`react-dom`、`tailwindcss`、`typescript`
    - AI 與視覺安裝 `onnxruntime-web` 與 `@mediapipe/tasks-vision`
    - 語言與文字安裝 `opencc-js`、`pinyin-pro`、`pako`、`he`、`striptags`、`youtube-transcript`
    - 儲存與匯出安裝 `idb`、`marked`、`katex`、`html2canvas-pro`、`qrcode-generator`

  ### 靜態資源與 i18n 架構重構

  * 從官方上游重新取得乾淨的 ONNX Runtime WASM、MediaPipe 模型與字型檔（OpenDyslexic、Ark Pixel）
  * 重新整理並建立乾淨的日文振假名讀音辭典（`assets/reading/ja.tsv.gz`）
  * 重構多語系機制以解決 SubKun 重複打包超過 27 MB 的問題
    - 將 16 種語系檔改為獨立靜態 JSON 置於 `assets/i18n/`
    - 透過 `chrome.runtime.getURL` 依當前語系按需載入，避免每個 bundle 重複內嵌 `~/i18n`

## Phase 2：全面去品牌化與 API 端點集中化

  ### LanguageMaster 品牌替換

  * 全面移除 SubKun、字幕君、雪球雙語、`snowplay`、`snowball`、`itoytoy` 與 `firgrow` 字樣
  * 更新 `_locales/` 9 種商店語系名稱與描述為 LanguageMaster
  * 重新設計擴充功能 5 種尺寸圖示、`assets/icon.png` 與工具列釘選教學圖
  * 重新命名所有內部識別符號以消除舊品牌殘留
    - CSS 前綴與 DOM ID 改為 `.lm-*` 與 `#lm-*`
    - Storage 鍵值改為 `lm_*`（例如 `lm_settings`、`lm_asr_jobs`、`lm_theme`）
    - 內部與外部訊息型別改為 `LM_*`
    - `externally_connectable` 改為僅允許 `*://test.com/*` 與 `*://*.test.com/*`

  ### API 端點配置（替換為 `http://test.com/`）

  * 建立統一端點設定模組 `src/config/endpoints.ts`，集中管理所有外部 URL
  * 將所有核心後端、認證中心、模型 CDN 與遙測端點統一指向 `http://test.com/`
    - 核心 API 基底設為 `http://test.com/api/`（沉浸式翻譯、AI 對話串流、ASR 輪詢、設定同步）
    - 認證中心設為 `http://test.com/auth/`（登入、Token 刷新、登出、Auth Code 交換）
    - 官網與本地 ASR 模型 CDN 設為 `http://test.com/live-transcribe/`
    - 引導頁與卸載頁設為 `http://test.com/onboarding` 與 `http://test.com/uninstall`
  * 在 `manifest.json` 的 `host_permissions` 中明確納入 `http://test.com/*`，支援本地與測試站 HTTP 連線

## Phase 3：架構風險修正與精簡（對應 Subkun_Review.md）

  ### 移除非必要模組與冗餘腳本

  * 完全移除 `rickroll` 與 `smile-skin` 兩個彩蛋腳本，節省 YouTube 頁面約 4.6 MB 解析開銷
  * 移除遺留網域（`itoytoy.com`、`firgrow.com`、`youtube-transcript.ai`）的匹配與歸因腳本
  * 移除冗餘的 `webRequest` 權限，統一改由 `xhrInterceptor` 攔截字幕請求

  ### 權限收斂與按需注入

  * 縮減 `host_permissions`，取消自動對所有 `http://*/*` 與 `https://*/*` 網頁注入腳本
  * 將 `immersive-translate` 與 `page-tools` 改為 `activeTab` 搭配 `chrome.scripting.executeScript` 按需注入
  * 提供使用者自訂網域白名單設定，確保網銀、密碼管理器與企業系統不受外掛腳本干擾
  * 收斂 `web_accessible_resources` 匹配範圍，避免對 `<all_urls>` 暴露資源造成指紋追蹤風險

  ### 安全性與 MV3 生命週期強化

  * 修正 OAuth Token 暴露於 URL Query String 的風險
    - 改採短期一次性 Authorization Code 搭配 PKCE 流程
    - 或透過 `externally_connectable` 在記憶體中直接交換憑證
  * 移除正式版任意 `dev_chat_api_base` 覆寫機制，避免 Bearer Token 外洩至未授權網域
  * 強化跨執行環境（`MAIN` World、Content Script、ASR iframe）的 `window.postMessage` 安全驗證
    - 每次頁面載入產生隨機 Session Nonce 隨訊息傳遞
    - 嚴格驗證 `event.source` 與 `event.origin`
  * 修正 Service Worker 記憶體狀態遺失問題，將通知跳轉映射與暫存狀態持久化至 `chrome.storage.session`
  * 為跨站影片上傳（`lm_storePendingVideo`）加入目標平台網域白名單驗證
  * 遙測事件改為預設關閉或匿名化，不未經同意上報使用者造訪的主機名稱

## Phase 4：Dev-Mode 測試模式建置

  ### 編譯期與執行期開關

  * 透過環境變數 `PLASMO_PUBLIC_DEV_MODE` 與 `chrome.storage.local["lm_dev_mode"]` 控制 Dev-Mode 啟用
  * 正式版建置時自動剝除所有 Dev-Mode 覆寫與模擬器程式碼

  ### 本地測試與 Mock 工具鏈

  * 在 Service Worker 建立 Mock API 攔截層，支援離線測試完整功能流程
    - 模擬 `http://test.com/api/` 的 NDJSON 翻譯串流與 SSE AI 對話回應
    - 模擬雲端 ASR 任務狀態機（`queued -> processing -> completed`）與失敗重試
    - 模擬一鍵測試登入、Token 過期自動刷新與 401 登出流程
  * 僅在 Dev-Mode 下允許切換自訂測試 API Base URL（例如 `http://localhost:3000/`）
  * 於設定 Modal 或獨立分頁內建 Dev-Mode 除錯面板
    - 即時檢視訊息匯流排日誌（`onMessage` / `onConnect` / `postMessage`）
    - 一鍵檢視與清除 `chrome.storage`、IndexedDB 字幕快取與 Cache Storage 模型快取
    - 提供分級日誌開關與效能計時器，追蹤 YouTube 頁面腳本解析耗時

## Phase 5：核心功能遷移與整合實作

  ### 影音雙語字幕與 AI 側邊欄

  * 實作 YouTube 雙軌字幕擷取（`xhrInterceptor` 主動攔截 + Android Client API 備援）
  * 實作 Bilibili 影片資訊與 WBI MD5 簽章 CC 字幕擷取
  * 整合音節加權時間軸、IndexedDB 快取、日文振假名、漢語拼音與繁簡轉換
  * 建置 React 側邊欄，支援逐字稿搜尋、詞頻熱圖、AI 摘要對話、長截圖匯出與 AI 章節注入
  * 整合全新安裝的 `@mediapipe/tasks-vision`，實作 `SmartCropExport` 9:16 豎屏人臉追蹤剪輯

  ### 本地即時語音辨識（Live ASR）與彈幕

  * 透過 `live-asr-tap` 擷取 MP4 音訊串流，送入隔離的 `assets/liveasr/frame.html`
  * 整合全新安裝的 `onnxruntime-web` 執行 IBM Granite CTC 模型，模型預設自 `http://test.com/live-transcribe/` 下載
  * 保留 4 MB Range 斷點續傳、Web Locks 多分頁防重複下載與 Push Mode 低延遲切分邏輯
  * 實作 YouTube 直播聊天室攔截（`live-chat-tap`）與播放器彈幕覆蓋層（`live-danmaku`）

  ### 全網頁輔助工具與主題系統

  * 實作按需注入的沉浸式網頁雙語翻譯（支援 Shadow DOM 遍歷、視口優先與 LRU 快取）
  * 實作劃詞翻譯（Shadow DOM 氣泡）、TTS 朗讀、Clean Text 純淨閱讀器與 arXiv HTML 切換
  * 實作 Gemini / Claude / ChatGPT 提示詞自動填入（`ask-ai-paste`）
  * 實作 OKLCH 動態主題引擎、直播聊天室同步換膚與 `tabs/fix-access.html` 權限修復精靈

## Phase 6：驗證與品質把關

  ### 功能與自動化測試

  * 驗證 `http://test.com/` 端點與 Dev-Mode Mock 回應在無外部網路時可完整跑通所有核心流程
  * 驗證 YouTube 與 Bilibili 在 SPA 切換影片時字幕、側邊欄與彈幕不重複掛載且無記憶體洩漏
  * 驗證 Service Worker 休眠 30 秒後由 `chrome.alarms` 喚醒並正確恢復輪詢與通知點擊跳轉

  ### 安全性與效能驗收

  * 檢查打包產物總體積與單頁注入 JS 體積，確認已消除 i18n 重複打包
  * 驗證 `manifest.json` 無過寬權限、無彩蛋殘留、無 SubKun 舊品牌字串與外部未授權請求
  * 於 Chrome 擴充功能開發者模式載入未封裝套件進行完整 E2E 人工與自動化驗收