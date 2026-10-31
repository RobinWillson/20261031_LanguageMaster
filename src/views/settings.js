import { getSetting, setSetting } from '../db/db.js';
import { SoundFX } from '../services/audio.js';

export async function renderSettings(container, navigateTo) {
  const dailyNewLimit = await getSetting('dailyNewLimit', 20);
  const dailyReviewLimit = await getSetting('dailyReviewLimit', 100);
  const soundEffects = await getSetting('soundEffects', true);
  const autoPronounce = await getSetting('autoPronounce', true);
  const geminiApiKey = await getSetting('geminiApiKey', '');

  container.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 1.5rem; max-width: 800px; margin: 0 auto; width: 100%;">
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>作戰參數設定</span>
            <span class="eng-tag">SYSTEM PARAMETERS</span>
          </div>
          <div style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--particle-cyan);">
            LOCAL STORAGE / SECURE
          </div>
        </div>

        <form id="settings-form" style="display: flex; flex-direction: column; gap: 1.5rem;">
          <!-- Limits -->
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.25rem;">
            <div>
              <label style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">
                每日新學單字配額 / DAILY NEW LIMIT
              </label>
              <input type="number" id="setting-new-limit" class="mecha-input" min="1" max="500" value="${dailyNewLimit}" />
              <div style="font-size: 0.75rem; color: var(--text-dim); margin-top: 0.25rem;">控制每日新派發的單字卡上限</div>
            </div>
            <div>
              <label style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">
                每日最高複習卡片量 / DAILY REVIEW LIMIT
              </label>
              <input type="number" id="setting-review-limit" class="mecha-input" min="1" max="1000" value="${dailyReviewLimit}" />
              <div style="font-size: 0.75rem; color: var(--text-dim); margin-top: 0.25rem;">控制當日排程到期的最大複習量</div>
            </div>
          </div>

          <!-- Sound & Audio Toggles -->
          <div style="border-top: 1px solid rgba(28,49,86,0.6); padding-top: 1.25rem; display: flex; flex-direction: column; gap: 0.85rem;">
            <label style="display: flex; align-items: center; gap: 0.75rem; cursor: pointer;">
              <input type="checkbox" id="setting-sound-effects" ${soundEffects ? 'checked' : ''} style="width: 18px; height: 18px;" />
              <div>
                <div style="font-size: 0.95rem; font-weight: 600; color: var(--text-main);">啟用鋼彈機械戰術音效 (Sound FX)</div>
                <div style="font-size: 0.75rem; color: var(--text-muted);">使用 Web Audio 即時合成之光束充能、裝甲展開與戰術確認音效</div>
              </div>
            </label>

            <label style="display: flex; align-items: center; gap: 0.75rem; cursor: pointer;">
              <input type="checkbox" id="setting-auto-pronounce" ${autoPronounce ? 'checked' : ''} style="width: 18px; height: 18px;" />
              <div>
                <div style="font-size: 0.95rem; font-weight: 600; color: var(--text-main);">翻卡時自動朗讀發音 (Auto-Pronounce)</div>
                <div style="font-size: 0.75rem; color: var(--text-muted);">翻轉至背面或正面時自動調用原生語音引擎發音</div>
              </div>
            </label>
          </div>

          <!-- Gemini AI Key -->
          <div style="border-top: 1px solid rgba(28,49,86,0.6); padding-top: 1.25rem;">
            <label style="font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">
              Gemini API 金鑰 (選填，啟用更進階的 AI 造句與釋義)
            </label>
            <input type="password" id="setting-gemini-key" class="mecha-input" placeholder="AIzaSy..." value="${geminiApiKey}" />
            <div style="font-size: 0.75rem; color: var(--text-dim); margin-top: 0.35rem;">
              * 預設已採用免金鑰的 Google 翻譯端點；若填寫自己的 Gemini API Key，將啟用高階 AI 雙語例句與記憶輔助解析。金鑰僅儲存於您本地瀏覽器 IndexedDB 中，絕不上傳第三方伺服器。
            </div>
          </div>

          <div style="display: flex; justify-content: flex-end; gap: 1rem; margin-top: 1rem;">
            <button type="submit" class="mecha-btn btn-primary" style="padding: 0.75rem 2rem;">
              💾 儲存作戰設定 / SAVE SETTINGS
            </button>
          </div>
        </form>
      </div>
    </div>
  `;

  container.querySelector('#settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    SoundFX.victory();

    const newLimit = parseInt(container.querySelector('#setting-new-limit').value, 10) || 20;
    const reviewLimit = parseInt(container.querySelector('#setting-review-limit').value, 10) || 100;
    const sound = container.querySelector('#setting-sound-effects').checked;
    const autoVoice = container.querySelector('#setting-auto-pronounce').checked;
    const key = container.querySelector('#setting-gemini-key').value.trim();

    await setSetting('dailyNewLimit', newLimit);
    await setSetting('dailyReviewLimit', reviewLimit);
    await setSetting('soundEffects', sound);
    await setSetting('autoPronounce', autoVoice);
    await setSetting('geminiApiKey', key);

    alert('✓ 設定已成功儲存！');
  });
}
