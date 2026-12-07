# 🧱 LanguageMaster Extension Build History
記錄 `ChromeExtension/LMaster/` 建置進度與斷點資訊，確保中斷後可立即接續開發。

## 目前狀態

* 已完成按需網頁翻譯、YouTube 雙語字幕覆蓋層、Live ASR 管線與直播彈幕實作
* 產物目錄位於 `ChromeExtension/LMaster/build/chrome-mv3-prod/`
* 後續可於 Chrome 載入 `build/chrome-mv3-dev/` 進行端對端功能驗證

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
  * 建立 `src/contents/youtube-app.tsx`、`src/contents/bilibili.tsx` 與 `src/contents/ask-ai-paste.ts`
  * 建立 `src/popup.tsx`（含 `activeTab` 按需翻譯與 Dev-Mode 控制）與 `src/tabs/fix-access.tsx`
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 強化側邊欄藍色卡拉 OK 高亮與自動滾動定位

  * 更新 `src/contents/youtube-app.tsx` 側邊欄 `#lm-transcript-list` 視覺與捲動行為
    - 當前播放句加上藍色左側邊條（`#38bdf8`）與淡藍底色，當前朗讀單字以藍色粗體與亮藍底色標記
    - 新增 `transcriptListRef` 自動平滑滾動，直接以 `data-lm-cue-idx="activeCueIdx - 1"` 對齊容器頂部，確保當前播放句固定位於第二個區塊
    - 偵測使用者滾輪滑動（`onWheel`）時暫停自動滾動 4 秒，避免干擾手動閱讀
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 修正 Plasmo CSUI `export default` 導致 React 崩潰問題

  * 將 `YouTubeSidebar` 與 `BilibiliSidebar` 抽離至 `src/components/`
  * 將 `src/contents/youtube-app.ts` 與 `src/contents/bilibili.ts` 改為 `.ts` 入口，避免 Plasmo 自動包裹 CSUI 並因缺少 `export default` 拋出 `Element type is invalid`
  * 加入空容器防護（`existing.childElementCount > 0`），避免異常時鎖死掛載點
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 強化側邊欄藍色卡拉 OK 高亮與自動滾動定位

  * 更新 `src/contents/youtube-app.tsx` 側邊欄 `#lm-transcript-list` 視覺與捲動行為
    - 當前播放句加上藍色左側邊條（`#38bdf8`）與淡藍底色，當前朗讀單字以藍色粗體與亮藍底色標記
    - 新增 `transcriptListRef` 自動平滑滾動，直接以 `data-lm-cue-idx="activeCueIdx - 1"` 對齊容器頂部，確保當前播放句固定位於第二個區塊
    - 偵測使用者滾輪滑動（`onWheel`）時暫停自動滾動 4 秒，避免干擾手動閱讀
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證，產出 `build/chrome-mv3-prod/`

  ### 2026-12-06 Phase 5 進階功能接通（網頁翻譯與 Live ASR / 彈幕）

  * 建立 `assets/inject/immersive-translate.js` 並串接 `popup.tsx` 與右鍵選單
    - 支援開關切換、Open Shadow DOM 遍歷、`IntersectionObserver` 視口優先批次翻譯
    - 支援 `lm_translation_cache`（500 筆 LRU 快取）與 Closed Shadow DOM 劃詞翻譯氣泡
  * 接通 `youtube-app.tsx` 與 `assets/liveasr/frame.js` 雙向 `postMessage` 交握
    - 新增播放器內雙語字幕覆蓋層 `#lm-subtitle-overlay` 並同步播放時間軸
    - 接通 `start` / `audio` / `transcript` / `status` 管線與 Dev-Mode 即時模擬字幕翻譯
    - 整合 `#lm-danmaku-layer` 直播彈幕覆蓋層與 `lm_settings.themeMode`（OKLCH / Win98 主題）
  * 更新 `bilibili.tsx` 讀取 Bilibili 影片字幕清單並顯示 CC 軌道資訊
  * 再次通過 `npx tsc --noEmit` 與 `npm run build`（2534 ms 完成）

  ### 2026-12-06 修正 YouTube 雙語逐字稿擷取與 SPA 換片同步

  * 更新 `assets/main/youtube-main-hooks.js` 補強字幕抓取覆蓋率
    - 同時攔截 `window.fetch` 與 `XMLHttpRequest` 的 `/api/timedtext` 請求
    - 新增主動擷取邏輯，直接從 `getPlayerResponse()` 或 `ytInitialPlayerResponse` 取得字幕軌並以 `fmt=json3` 下載
    - 監聽 `yt-navigate-finish` 事件並傳送 `LM_YT_NAVIGATE` 通知隔離世界切換影片
  * 更新 `src/contents/youtube-app.tsx` 補齊自動雙語翻譯與換片重整
    - 支援解析 JSON3 與 XML 兩種 YouTube 字幕格式
    - 取得原文逐字稿後自動分批（每批 25 句）透過 `lm_immersiveTranslate_stream` 翻譯並存入 IndexedDB
    - 支援點擊逐字稿時間軸直接跳轉播放器時間點，並提供手動 Reload 按鈕
  * 通過 `npx tsc --noEmit` 與 `npm run build`（1788 ms 完成）

  ### 2026-12-06 實作 YouTube Android InnerTube Path B 字幕擷取

  * 於 `src/contents/youtube-app.tsx` 新增 `fetchCaptionsViaAndroidPlayer` 主動擷取管線
    - 呼叫 `youtubei/v1/player`（ANDROID Client `21.02.35`）繞過桌面版 Web `pot`（PO Token）空白回應限制
    - 新增 `pickOriginalCaptionTrack` 依 `audioTracks` 優先鎖定原聲語言手動字幕
    - 擴充 `parseTimedtextBody` 支援 JSON3、WebVTT（`WEBVTT`）與 XML 三種字幕格式
  * 通過 `npx tsc --noEmit` 與 `npm run build`（1590 ms 完成）

  ### 2026-12-06 實作 YouTube 逐字藍字高亮（卡拉 OK 時間軸同步）

  * 更新 `src/utils/db.ts` 新增 `WordTiming` 介面與 `SubtitleCue.words` 欄位
  * 更新 `src/contents/youtube-app.tsx` 實作逐字時間軸與藍字高亮
    - 解析 JSON3 內建的 `tOffsetMs` 真實逐字時間戳
    - 無 `tOffsetMs` 時使用 `buildSyntheticWordTimings` 依字元長度與標點停頓權重估算時間
    - 將播放器 `#lm-subtitle-overlay` 與側邊欄 `#lm-transcript-list` 同步頻率提升至 80 ms
    - 當前朗讀單字於播放器以亮藍色（`#38bdf8`）高亮，側邊欄同步高亮當前句與當前詞
  * 通過 `npx tsc --noEmit` 與 `npm run build`（2996 ms 完成）

  ### 2026-12-06 新增 YouTube 播放器下方雙語字幕開關按鈕

  * 於 `src/utils/storage.ts` 新增 `showSubtitleOverlay` 設定欄位（預設為 `true`）
  * 於 `src/contents/youtube-app.tsx` 在 `.ytp-right-controls` 插入 `#lm-cc-toggle-btn`（`LM` 膠囊開關）
    - 插入於 YouTube 原生 CC 按鈕旁，不覆蓋或移除任何既有播放器按鈕
    - 點擊可即時開關 `#lm-subtitle-overlay` 雙語字幕顯示並持久化狀態
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 強化側邊欄藍色卡拉 OK 高亮與自動滾動定位

  * 更新 `src/contents/youtube-app.tsx` 側邊欄 `#lm-transcript-list` 視覺與捲動行為
    - 當前播放句加上藍色左側邊條（`#38bdf8`）與淡藍底色，當前朗讀單字以藍色粗體與亮藍底色標記
    - 新增 `transcriptListRef` 自動平滑滾動，直接以 `data-lm-cue-idx="activeCueIdx - 1"` 對齊容器頂部，確保當前播放句固定位於第二個區塊
    - 偵測使用者滾輪滑動（`onWheel`）時暫停自動滾動 4 秒，避免干擾手動閱讀
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 修正 Plasmo CSUI `export default` 導致 React 崩潰問題

  * 將 `YouTubeSidebar` 與 `BilibiliSidebar` 抽離至 `src/components/`
  * 將 `src/contents/youtube-app.ts` 與 `src/contents/bilibili.ts` 改為 `.ts` 入口，避免 Plasmo 自動包裹 CSUI 並因缺少 `export default` 拋出 `Element type is invalid`
  * 加入空容器防護（`existing.childElementCount > 0`），避免異常時鎖死掛載點
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 強化側邊欄藍色卡拉 OK 高亮與自動滾動定位

  * 更新 `src/contents/youtube-app.tsx` 側邊欄 `#lm-transcript-list` 視覺與捲動行為
    - 當前播放句加上藍色左側邊條（`#38bdf8`）與淡藍底色，當前朗讀單字以藍色粗體與亮藍底色標記
    - 新增 `transcriptListRef` 自動平滑滾動，直接以 `data-lm-cue-idx="activeCueIdx - 1"` 對齊容器頂部，確保當前播放句固定位於第二個區塊
    - 偵測使用者滾輪滑動（`onWheel`）時暫停自動滾動 4 秒，避免干擾手動閱讀
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 新增獨立原生 DOM 播放器字幕開關（`#lm-control-container`）

  * 於 `src/utils/storage.ts` 新增 `showSubtitleOverlay` 設定欄位（預設為 `true`）
  * 於 `src/contents/youtube-app.tsx` 模組層級實作獨立的 `mountLmControlBar()`
    - 使用專屬命名 `#lm-control-container` 與 `.lm-control-bar`，不與 Subkun 的 `.custom-button` 衝突
    - 透過 `rightControls.insertBefore(container, rightControls.firstChild)` 插入播放器右下角控制列最左側
    - 獨立於 React 生命週期與 `MutationObserver` 之外，避免重新渲染迴圈
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 強化側邊欄藍色卡拉 OK 高亮與自動滾動定位

  * 更新 `src/contents/youtube-app.tsx` 側邊欄 `#lm-transcript-list` 視覺與捲動行為
    - 當前播放句加上藍色左側邊條（`#38bdf8`）與淡藍底色，當前朗讀單字以藍色粗體與亮藍底色標記
    - 新增 `transcriptListRef` 自動平滑滾動，直接以 `data-lm-cue-idx="activeCueIdx - 1"` 對齊容器頂部，確保當前播放句固定位於第二個區塊
    - 偵測使用者滾輪滑動（`onWheel`）時暫停自動滾動 4 秒，避免干擾手動閱讀
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

  ### 2026-12-06 實作本地詞流智慧斷句引擎（`smartSegmentCues`）

  * 於 `src/utils/linguistics.ts` 新增 `smartSegmentCues()` 智慧斷句函式
    - 將 YouTube 原始碎片字幕打平為單調遞增的 `WordTiming[]` 連續詞流
    - 依據句尾標點（排除常見縮寫與小數）、`1.25s` 以上停頓與子句逗號長度上限重新切分為完整句子
    - 完整保留每個單字的原始 `start` / `end` 時間戳，確保藍字卡拉 OK 同步不跑偏
  * 於 `src/contents/youtube-app.tsx` 整合 `smartSegmentCues` 至 JSON3、VTT 與 XML 解析流程
    - 將 IndexedDB 快取鍵升級為 `v2:${targetLang}`，自動刷新舊有未斷句快取
  * 通過 `npx tsc --noEmit` 與 `npm run build` 驗證

## 測試與驗證方法

  ### 開發模式（Dev-Mode）實機測試

  * 於 `ChromeExtension/LMaster` 目錄執行 `npm run dev` 啟動即時編譯
  * 開啟 Chrome 的 `chrome://extensions/` 並啟用右上角開發人員模式
  * 點選載入未封裝項目，選擇 `ChromeExtension/LMaster/build/chrome-mv3-dev/`
  * 點擊工具列 LanguageMaster 圖示，確認 Popup 顯示 DEV MODE 標籤
    - 可切換 Use Mock API 測試離線 AI 串流、模擬登入、ASR 輪詢與網頁翻譯
    - 可於 Settings & Site Access 分頁自訂測試 API Base URL 或清除快取
    - 可於任意網頁點擊翻譯目前網頁或右鍵選單驗證 `activeTab` 按需注入功能

  ### 正式建置與型別檢查

  * 於 `ChromeExtension/LMaster` 執行 `npx tsc --noEmit` 確認 TypeScript 嚴格型別無誤
  * 於 `ChromeExtension/LMaster` 執行 `npm run build` 產出正式版 `build/chrome-mv3-prod/`
  * 正式版會自動載入 `.env.production` 並剝除 Dev-Mode Mock 與自訂 API 覆寫邏輯
