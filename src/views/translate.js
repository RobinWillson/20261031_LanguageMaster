import { translateAndEnrich } from '../services/translator.js';
import { CardRepo, DeckRepo } from '../db/db.js';
import { pronounce, SoundFX } from '../services/audio.js';

function getVoiceLang(langCode) {
  if (langCode === 'en') return 'en-US';
  if (langCode === 'zh-TW') return 'zh-TW';
  if (langCode === 'ja') return 'ja-JP';
  if (langCode === 'es') return 'es-ES';
  return 'en-US';
}

export async function renderTranslate(container, navigateTo) {
  const decks = await DeckRepo.getAllDecks();

  container.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 1.25rem; max-width: 860px; margin: 0 auto; width: 100%;">
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>即時翻譯工作台</span>
          </div>
        </div>

        <!-- Google Translate style Language Selection & Swap Bar -->
        <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; background: var(--bg-panel-soft); padding: 0.65rem 1rem; border: 1px solid var(--border-line); border-radius: 4px; margin-bottom: 1.25rem; flex-wrap: wrap;">
          <div style="display: flex; align-items: center; gap: 0.5rem; flex: 1; min-width: 140px;">
            <span style="font-size: 0.8rem; font-weight: 700; color: var(--text-muted); white-space: nowrap;">來源語言</span>
            <select id="source-lang-select" class="mecha-select" style="padding: 0.35rem 0.65rem; font-size: 0.85rem; font-weight: 600;">
              <option value="en" selected>英文</option>
              <option value="zh-TW">中文</option>
              <option value="es">西班牙文</option>
              <option value="ja">日文</option>
            </select>
          </div>

          <!-- Quick Swap Button -->
          <button id="btn-swap-lang" class="mecha-btn" style="padding: 0.35rem 0.85rem; font-size: 0.85rem; font-weight: 700;" title="快速切換來源與目標語言 (例如: 英文>中文 <=> 中文>英文)">
            <span style="color: var(--beam-blue); font-size: 1.1rem; line-height: 1;">⇄</span>
            <span>切換</span>
          </button>

          <div style="display: flex; align-items: center; gap: 0.5rem; flex: 1; min-width: 140px; justify-content: flex-end;">
            <span style="font-size: 0.8rem; font-weight: 700; color: var(--text-muted); white-space: nowrap;">目標語言</span>
            <select id="target-lang-select" class="mecha-select" style="padding: 0.35rem 0.65rem; font-size: 0.85rem; font-weight: 600;">
              <option value="zh-TW" selected>中文</option>
              <option value="en">英文</option>
              <option value="es">西班牙文</option>
              <option value="ja">日文</option>
            </select>
          </div>
        </div>

        <!-- Translation input/output responsive grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem;">
          <!-- Input side -->
          <div style="display: flex; flex-direction: column; gap: 0.65rem;">
            <label style="font-size: 0.82rem; font-weight: 600; color: var(--text-muted); display: flex; justify-content: space-between;">
              <span>輸入文字</span>
            </label>
            <textarea id="translate-input" class="mecha-textarea" placeholder="在此輸入欲查詢或背誦的生詞、片語或長句... (按 Enter 查詢，Alt+Enter 換行)" style="min-height: 120px; font-size: 1rem;"></textarea>
            <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
              <button id="btn-do-translate" class="mecha-btn btn-primary" style="flex: 1; min-width: 140px;">
                ⚡ 執行翻譯
              </button>
              <button id="btn-clear-input" class="mecha-btn">
                清空
              </button>
            </div>
          </div>

          <!-- Output side -->
          <div style="display: flex; flex-direction: column; gap: 0.65rem;">
            <label style="font-size: 0.82rem; font-weight: 600; color: var(--text-muted); display: flex; justify-content: space-between;">
              <span>翻譯結果</span>
              <span id="provider-badge" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--beam-blue); font-weight: 600;">準備完成</span>
            </label>
            <div id="translate-output-box" style="background: var(--bg-panel-soft); border: 1px solid var(--border-line); clip-path: var(--chamfer-sm-clip); padding: 0.9rem; min-height: 120px; display: flex; flex-direction: column; justify-content: space-between;">
              <div id="translate-result-text" style="color: var(--text-dim); font-size: 0.9rem;">
                尚未輸入內容。輸入後點擊執行或按 Enter 快速翻譯 (Alt+Enter 換行)。
              </div>
              <div id="translate-enrich-details" style="margin-top: 0.5rem; display: none;"></div>
            </div>
            <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
              <button id="btn-audio-listen" class="mecha-btn" style="display: none; padding: 0.4rem 0.8rem; font-size: 0.8rem;">
                🔊 語音朗讀
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Add to Deck Panel -->
      <div id="add-to-deck-panel" class="mecha-panel" style="display: none;">
        <div class="panel-header" style="display: flex; justify-content: space-between; align-items: center;">
          <div class="panel-title">
            <span>收錄為單字卡</span>
          </div>
          <button id="btn-swap-card-sides" type="button" class="mecha-btn" style="padding: 0.35rem 0.85rem; font-size: 0.82rem; font-weight: 600; display: inline-flex; align-items: center; gap: 0.4rem;" title="互換卡片正面與反面">
            <span style="color: var(--beam-blue); font-size: 1rem; line-height: 1;">⇄</span>
            <span>互換正反面</span>
          </button>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; margin-bottom: 1rem;">
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">卡片正面 (目標詞彙)</label>
            <input type="text" id="card-front-input" class="mecha-input" />
          </div>
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">卡片背面 (釋義)</label>
            <input type="text" id="card-back-input" class="mecha-input" />
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 0.75rem; margin-bottom: 1.25rem;">
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">歸屬卡組</label>
            <select id="card-deck-select" class="mecha-select">
              ${decks.map((d) => `<option value="${d.id}" ${d.isDefault ? 'selected' : ''}>${d.name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">IPA 音標 (選填)</label>
            <input type="text" id="card-phonetic-input" class="mecha-input" placeholder="/.../" />
          </div>
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">標籤 (逗號分隔)</label>
            <input type="text" id="card-tags-input" class="mecha-input" value="即時翻譯" />
          </div>
        </div>

        <div style="display: flex; justify-content: flex-end;">
          <button id="btn-confirm-add-card" class="mecha-btn btn-primary" style="padding: 0.65rem 1.75rem;">
            ✚ 加入字卡庫
          </button>
        </div>
      </div>
    </div>
  `;

  let currentResult = null;
  let cardFrontLang = 'en';
  let cardBackLang = 'zh-TW';

  async function performTranslation() {
    const input = container.querySelector('#translate-input').value.trim();
    if (!input) return;

    SoundFX.click();
    const resultBox = container.querySelector('#translate-result-text');
    const enrichBox = container.querySelector('#translate-enrich-details');
    const badge = container.querySelector('#provider-badge');
    const btnAudio = container.querySelector('#btn-audio-listen');
    const enlistPanel = container.querySelector('#add-to-deck-panel');
    const fromLang = container.querySelector('#source-lang-select').value;
    const targetLang = container.querySelector('#target-lang-select').value;

    resultBox.innerHTML = '<span style="color: var(--beam-blue);">正在查詢翻譯中...</span>';
    badge.textContent = '翻譯中...';

    try {
      currentResult = await translateAndEnrich(input, fromLang, targetLang);
      badge.textContent = currentResult.provider === 'Gemini AI' ? 'Gemini AI' : 'Google 翻譯';
      resultBox.innerHTML = `
        <div style="font-size: 1.2rem; font-weight: 700; color: var(--text-main); margin-bottom: 0.25rem; overflow-wrap: break-word;">
          ${currentResult.translated}
        </div>
      `;

      let enrichHtml = '';
      if (currentResult.phonetic || currentResult.pos) {
        enrichHtml += `<div style="font-family: var(--font-mono); font-size: 0.82rem; color: var(--beam-blue); margin-bottom: 0.4rem;">
          ${currentResult.phonetic ? `<span>${currentResult.phonetic}</span> ` : ''}
          ${currentResult.pos ? `<span style="color: var(--text-muted);">[${currentResult.pos}]</span>` : ''}
        </div>`;
      }

      if (currentResult.examples && currentResult.examples.length > 0) {
        enrichHtml += `
          <div style="background: #ffffff; border-left: 2px solid var(--beam-blue); padding: 0.45rem 0.65rem; margin-top: 0.4rem; border: 1px solid var(--border-line); border-left-width: 3px;">
            <div style="font-size: 0.85rem; color: var(--text-main); line-height: 1.35; overflow-wrap: break-word;">${currentResult.examples[0].en}</div>
            ${currentResult.examples[0].zh ? `<div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 0.15rem; line-height: 1.35; overflow-wrap: break-word;">${currentResult.examples[0].zh}</div>` : ''}
          </div>
        `;
      }

      enrichBox.innerHTML = enrichHtml;
      enrichBox.style.display = enrichHtml ? 'block' : 'none';
      btnAudio.style.display = 'inline-flex';

      // Pre-fill Enlist Panel
      container.querySelector('#card-front-input').value = currentResult.sourceText;
      container.querySelector('#card-back-input').value = currentResult.translated;
      container.querySelector('#card-phonetic-input').value = currentResult.phonetic || '';
      cardFrontLang = fromLang;
      cardBackLang = targetLang;
      enlistPanel.style.display = 'block';

      SoundFX.click();
    } catch (err) {
      resultBox.innerHTML = `<span style="color: var(--rating-again);">翻譯失敗: ${err.message}</span>`;
      badge.textContent = '查詢失敗';
    }
  }

  // Bind actions
  container.querySelector('#btn-do-translate')?.addEventListener('click', performTranslation);

  container.querySelector('#translate-input')?.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) {
      return;
    }

    if (e.key === 'Enter') {
      if (e.altKey || e.shiftKey) {
        e.preventDefault();
        const input = e.target;
        if (!document.execCommand('insertText', false, '\n')) {
          const start = input.selectionStart;
          const end = input.selectionEnd;
          input.value = input.value.substring(0, start) + '\n' + input.value.substring(end);
          input.selectionStart = input.selectionEnd = start + 1;
        }
        input.dispatchEvent(new Event('input', { bubbles: true }));
      } else {
        e.preventDefault();
        performTranslation();
      }
    }
  });

  // Quick Swap languages button
  container.querySelector('#btn-swap-lang')?.addEventListener('click', () => {
    SoundFX.click();
    const sourceSelect = container.querySelector('#source-lang-select');
    const targetSelect = container.querySelector('#target-lang-select');
    const oldSource = sourceSelect.value;
    const oldTarget = targetSelect.value;

    sourceSelect.value = oldTarget;
    targetSelect.value = oldSource;

    const inputEl = container.querySelector('#translate-input');
    // If we have translated text, swap it to the input field
    if (currentResult?.translated && currentResult.translated.trim()) {
      inputEl.value = currentResult.translated.trim();
      performTranslation();
    } else if (inputEl.value.trim()) {
      performTranslation();
    }
  });

  // Language selectors change
  container.querySelector('#source-lang-select')?.addEventListener('change', () => {
    SoundFX.click();
    const sourceSelect = container.querySelector('#source-lang-select');
    const targetSelect = container.querySelector('#target-lang-select');
    if (sourceSelect.value === targetSelect.value) {
      targetSelect.value = sourceSelect.value === 'en' ? 'zh-TW' : 'en';
    }
    const input = container.querySelector('#translate-input').value.trim();
    if (input) performTranslation();
  });

  container.querySelector('#target-lang-select')?.addEventListener('change', () => {
    SoundFX.click();
    const sourceSelect = container.querySelector('#source-lang-select');
    const targetSelect = container.querySelector('#target-lang-select');
    if (targetSelect.value === sourceSelect.value) {
      sourceSelect.value = targetSelect.value === 'en' ? 'zh-TW' : 'en';
    }
    const input = container.querySelector('#translate-input').value.trim();
    if (input) performTranslation();
  });

  container.querySelector('#btn-clear-input')?.addEventListener('click', () => {
    SoundFX.click();
    container.querySelector('#translate-input').value = '';
    container.querySelector('#translate-result-text').textContent = '尚未輸入內容。';
    container.querySelector('#translate-enrich-details').style.display = 'none';
    container.querySelector('#btn-audio-listen').style.display = 'none';
    container.querySelector('#add-to-deck-panel').style.display = 'none';
    currentResult = null;
  });

  container.querySelector('#btn-audio-listen')?.addEventListener('click', () => {
    if (currentResult?.translated) {
      SoundFX.click();
      const targetLang = container.querySelector('#target-lang-select').value;
      pronounce(currentResult.translated, getVoiceLang(targetLang));
    }
  });

  // Swap card front and back
  container.querySelector('#btn-swap-card-sides')?.addEventListener('click', () => {
    SoundFX.click();
    const frontInput = container.querySelector('#card-front-input');
    const backInput = container.querySelector('#card-back-input');
    if (!frontInput || !backInput) return;

    const tmpText = frontInput.value;
    frontInput.value = backInput.value;
    backInput.value = tmpText;

    const tmpLang = cardFrontLang;
    cardFrontLang = cardBackLang;
    cardBackLang = tmpLang;

    showToast('✓ 已互換卡片正面與背面！');
  });

  container.querySelector('#btn-confirm-add-card')?.addEventListener('click', async () => {
    const front = container.querySelector('#card-front-input').value.trim();
    const back = container.querySelector('#card-back-input').value.trim();
    const deckId = container.querySelector('#card-deck-select').value;
    const phonetic = container.querySelector('#card-phonetic-input').value.trim();
    const tagsStr = container.querySelector('#card-tags-input').value.trim();
    const tags = tagsStr ? tagsStr.split(',').map((t) => t.trim()).filter(Boolean) : [];

    if (!front || !back) {
      alert('正面與背面內容不可為空！');
      return;
    }

    const fromLang = container.querySelector('#source-lang-select').value;
    const targetLang = container.querySelector('#target-lang-select').value;

    SoundFX.victory();
    await CardRepo.createCard(deckId, {
      front,
      back,
      frontLang: cardFrontLang || fromLang,
      backLang: cardBackLang || targetLang,
      phonetic,
      pos: currentResult?.pos || '',
      examples: currentResult?.examples || [],
      notes: currentResult?.notes || '',
      tags,
    });

    showToast(`✓ 已成功將「${front}」收錄進字卡庫！`);
    container.querySelector('#add-to-deck-panel').style.display = 'none';
  });
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'mecha-toast';
  toast.innerHTML = `<span>✓</span><span>${message}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 2500);
}

