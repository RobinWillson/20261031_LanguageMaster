import { translateAndEnrich } from '../services/translator.js';
import { CardRepo, DeckRepo } from '../db/db.js';
import { pronounce, SoundFX } from '../services/audio.js';

export async function renderTranslate(container, navigateTo) {
  const decks = await DeckRepo.getAllDecks();

  container.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 1.5rem; max-width: 900px; margin: 0 auto; width: 100%;">
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>即時戰術翻譯工作台</span>
            <span class="eng-tag">TACTICAL TRANSLATOR</span>
          </div>
          <div style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--particle-cyan);">
            AUTO-DETECT / MULTILINGUAL
          </div>
        </div>

        <!-- Translation input/output grid -->
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.25rem;">
          <!-- Input side -->
          <div style="display: flex; flex-direction: column; gap: 0.75rem;">
            <label style="font-family: var(--font-display); font-size: 0.85rem; color: var(--text-muted); display: flex; justify-content: space-between;">
              <span>輸入目標單字或句子 (INPUT)</span>
              <span style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-dim);">SOURCE</span>
            </label>
            <textarea id="translate-input" class="mecha-textarea" placeholder="在此輸入欲查詢或背誦的生詞、片語或長句..." style="min-height: 140px; font-size: 1.05rem;"></textarea>
            <div style="display: flex; gap: 0.5rem;">
              <button id="btn-do-translate" class="mecha-btn btn-primary" style="flex: 1;">
                ⚡ 執行解析 / TRANSLATE
              </button>
              <button id="btn-clear-input" class="mecha-btn">
                清空
              </button>
            </div>
          </div>

          <!-- Output side -->
          <div style="display: flex; flex-direction: column; gap: 0.75rem;">
            <label style="font-family: var(--font-display); font-size: 0.85rem; color: var(--text-muted); display: flex; justify-content: space-between;">
              <span>翻譯與語意解析 (OUTPUT)</span>
              <span id="provider-badge" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--beam-blue);">READY</span>
            </label>
            <div id="translate-output-box" style="background: var(--bg-cockpit); border: 1px solid var(--border-line); clip-path: var(--chamfer-sm-clip); padding: 1rem; min-height: 140px; display: flex; flex-direction: column; justify-content: space-between;">
              <div id="translate-result-text" style="color: var(--text-dim); font-style: italic;">
                尚未輸入內容。輸入後點擊執行或按 Ctrl+Enter 快速翻譯。
              </div>
              <div id="translate-enrich-details" style="margin-top: 0.75rem; display: none;"></div>
            </div>
            <div style="display: flex; gap: 0.5rem; justify-content: flex-end;">
              <button id="btn-audio-listen" class="mecha-btn" style="display: none;">
                🔊 朗讀發音
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Card Draft & Add to Deck Panel -->
      <div id="add-to-deck-panel" class="mecha-panel" style="display: none;">
        <div class="panel-header">
          <div class="panel-title">
            <span>收錄為作戰字卡</span>
            <span class="eng-tag">ENLIST FLASHCARD</span>
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 1.25rem; margin-bottom: 1.25rem;">
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">卡片正面 (Front / Target Word)</label>
            <input type="text" id="card-front-input" class="mecha-input" />
          </div>
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">卡片背面 (Back / Translation)</label>
            <input type="text" id="card-back-input" class="mecha-input" />
          </div>
        </div>

        <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 1rem; margin-bottom: 1.25rem;">
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">目標卡組 / SQUADRON</label>
            <select id="card-deck-select" class="mecha-select">
              ${decks.map((d) => `<option value="${d.id}" ${d.isDefault ? 'selected' : ''}>${d.name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">IPA 音標 / PHONETIC</label>
            <input type="text" id="card-phonetic-input" class="mecha-input" placeholder="/.../" />
          </div>
          <div>
            <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">標籤 / TAGS (逗號分隔)</label>
            <input type="text" id="card-tags-input" class="mecha-input" value="即時翻譯" />
          </div>
        </div>

        <div style="display: flex; justify-content: flex-end; gap: 1rem;">
          <button id="btn-confirm-add-card" class="mecha-btn btn-primary" style="padding: 0.75rem 2rem;">
            ✚ 確認收錄進字卡庫 / ADD TO DECK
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

    resultBox.innerHTML = '<span style="color: var(--particle-cyan);">⚡ 機體正在解析詞義中...</span>';
    badge.textContent = 'ANALYZING...';

    try {
      currentResult = await translateAndEnrich(input);
      badge.textContent = currentResult.provider.toUpperCase();
      resultBox.innerHTML = `
        <div style="font-size: 1.3rem; font-weight: 700; color: var(--text-main); margin-bottom: 0.3rem;">
          ${currentResult.translated}
        </div>
      `;

      let enrichHtml = '';
      if (currentResult.phonetic || currentResult.pos) {
        enrichHtml += `<div style="font-family: var(--font-mono); font-size: 0.85rem; color: var(--particle-cyan); margin-bottom: 0.5rem;">
          ${currentResult.phonetic ? `<span>${currentResult.phonetic}</span> ` : ''}
          ${currentResult.pos ? `<span style="color: var(--beam-blue);">[${currentResult.pos}]</span>` : ''}
        </div>`;
      }

      if (currentResult.examples && currentResult.examples.length > 0) {
        enrichHtml += `
          <div style="background: rgba(7, 12, 20, 0.4); border-left: 2px solid var(--beam-blue); padding: 0.5rem 0.75rem; margin-top: 0.5rem;">
            <div style="font-size: 0.85rem; color: var(--text-main);">${currentResult.examples[0].en}</div>
            ${currentResult.examples[0].zh ? `<div style="font-size: 0.75rem; color: var(--text-muted);">${currentResult.examples[0].zh}</div>` : ''}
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
      resultBox.innerHTML = `<span style="color: var(--rating-again);">解析失敗: ${err.message}</span>`;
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

    // Show temporary feedback toast
    showToast(`✓ 已成功將「${front}」收錄進字卡庫！`);
    container.querySelector('#add-to-deck-panel').style.display = 'none';
  });
}

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'mecha-toast';
  toast.innerHTML = `<span>🛡️</span><span>${message}</span>`;
  document.body.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3000);
}
