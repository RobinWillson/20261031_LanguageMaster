import { translateAndEnrich } from '../services/translator.js';
import { CardRepo, DeckRepo } from '../db/db.js';
import { pronounce, SoundFX } from '../services/audio.js';

export async function renderTranslate(container, navigateTo) {
  const decks = await DeckRepo.getAllDecks();

  container.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 1.25rem; max-width: 860px; margin: 0 auto; width: 100%;">
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>即時翻譯工作台</span>
            <span class="eng-tag">TRANSLATOR</span>
          </div>
          <div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--beam-blue); font-weight: 600;">
            AUTO-DETECT / MULTILINGUAL
          </div>
        </div>

        <!-- Translation input/output responsive grid -->
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 1rem;">
          <!-- Input side -->
          <div style="display: flex; flex-direction: column; gap: 0.65rem;">
            <label style="font-size: 0.82rem; font-weight: 600; color: var(--text-muted); display: flex; justify-content: space-between;">
              <span>輸入目標單字或句子</span>
              <span style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-dim);">INPUT</span>
            </label>
            <textarea id="translate-input" class="mecha-textarea" placeholder="在此輸入欲查詢或背誦的生詞、片語或長句..." style="min-height: 120px; font-size: 1rem;"></textarea>
            <div style="display: flex; gap: 0.5rem; flex-wrap: wrap;">
              <button id="btn-do-translate" class="mecha-btn btn-primary" style="flex: 1; min-width: 140px;">
                ⚡ 執行翻譯 / TRANSLATE
              </button>
              <button id="btn-clear-input" class="mecha-btn">
                清空
              </button>
            </div>
          </div>

          <!-- Output side -->
          <div style="display: flex; flex-direction: column; gap: 0.65rem;">
            <label style="font-size: 0.82rem; font-weight: 600; color: var(--text-muted); display: flex; justify-content: space-between;">
              <span>翻譯與語意解析</span>
              <span id="provider-badge" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--beam-blue); font-weight: 600;">READY</span>
            </label>
            <div id="translate-output-box" style="background: var(--bg-panel-soft); border: 1px solid var(--border-line); clip-path: var(--chamfer-sm-clip); padding: 0.9rem; min-height: 120px; display: flex; flex-direction: column; justify-content: space-between;">
              <div id="translate-result-text" style="color: var(--text-dim); font-size: 0.9rem;">
                尚未輸入內容。輸入後點擊執行或按 Ctrl+Enter 快速翻譯。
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
        <div class="panel-header">
          <div class="panel-title">
            <span>收錄為單字卡</span>
            <span class="eng-tag">ADD FLASHCARD</span>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1rem; margin-bottom: 1rem;">
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">卡片正面 (目標詞彙)</label>
            <input type="text" id="card-front-input" class="mecha-input" />
          </div>
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">卡片背面 (中文釋義)</label>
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
            ✚ 加入字卡庫 / ADD TO DECK
          </button>
        </div>
      </div>
    </div>
  `;

  let currentResult = null;

  async function performTranslation() {
    const input = container.querySelector('#translate-input').value.trim();
    if (!input) return;

    SoundFX.click();
    const resultBox = container.querySelector('#translate-result-text');
    const enrichBox = container.querySelector('#translate-enrich-details');
    const badge = container.querySelector('#provider-badge');
    const btnAudio = container.querySelector('#btn-audio-listen');
    const enlistPanel = container.querySelector('#add-to-deck-panel');

    resultBox.innerHTML = '<span style="color: var(--beam-blue);">正在查詢翻譯中...</span>';
    badge.textContent = 'TRANSLATING...';

    try {
      currentResult = await translateAndEnrich(input);
      badge.textContent = currentResult.provider.toUpperCase();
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
      enlistPanel.style.display = 'block';

      SoundFX.click();
    } catch (err) {
      resultBox.innerHTML = `<span style="color: var(--rating-again);">翻譯失敗: ${err.message}</span>`;
      badge.textContent = 'ERROR';
    }
  }

  // Bind actions
  container.querySelector('#btn-do-translate')?.addEventListener('click', performTranslation);

  container.querySelector('#translate-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      performTranslation();
    }
  });

  container.querySelector('#btn-clear-input')?.addEventListener('click', () => {
    SoundFX.click();
    container.querySelector('#translate-input').value = '';
    container.querySelector('#translate-result-text').textContent = '尚未輸入內容。';
    container.querySelector('#translate-enrich-details').style.display = 'none';
    container.querySelector('#btn-audio-listen').style.display = 'none';
    container.querySelector('#add-to-deck-panel').style.display = 'none';
  });

  container.querySelector('#btn-audio-listen')?.addEventListener('click', () => {
    if (currentResult?.sourceText) {
      SoundFX.click();
      pronounce(currentResult.sourceText);
    }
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

    SoundFX.victory();
    await CardRepo.createCard(deckId, {
      front,
      back,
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
