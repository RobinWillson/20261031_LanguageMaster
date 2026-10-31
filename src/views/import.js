import { parseVocabularyFile, markDuplicates, frontKey } from '../core/csv.js';
import { CardRepo, DeckRepo } from '../db/db.js';
import { SoundFX } from '../services/audio.js';

export async function renderImport(container, navigateTo) {
  const decks = await DeckRepo.getAllDecks();

  container.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 1.25rem; max-width: 900px; margin: 0 auto; width: 100%;">
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>Google 翻譯 CSV 快速匯入</span>
            <span class="eng-tag">CSV IMPORT</span>
          </div>
          <div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--beam-blue); font-weight: 600;">
            AUTO-DETECTION / RFC-4180
          </div>
        </div>

        <div style="margin-bottom: 1.25rem;">
          <label style="font-size: 0.85rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.35rem; display: block;">
            指定匯入卡組 / TARGET DECK
          </label>
          <select id="import-deck-select" class="mecha-select" style="max-width: 360px;">
            ${decks.map((d) => `<option value="${d.id}" ${d.isDefault ? 'selected' : ''}>${d.name}</option>`).join('')}
          </select>
        </div>

        <!-- Drag & Drop Zone -->
        <div id="drop-zone" style="border: 2px dashed var(--border-bright); background: var(--bg-panel-soft); padding: 2.5rem 1.25rem; text-align: center; clip-path: var(--chamfer-clip); cursor: pointer; transition: all 0.2s ease;">
          <div style="font-size: 2.2rem; margin-bottom: 0.5rem;">📂</div>
          <div style="font-size: 1.1rem; font-weight: 700; color: var(--text-main); margin-bottom: 0.35rem;">
            拖放 Google 翻譯匯出之 CSV 檔案至此
          </div>
          <div style="font-size: 0.82rem; color: var(--text-muted); margin-bottom: 1rem;">
            或點擊瀏覽電腦中的檔案（亦支援標準雙欄 Front,Back CSV）
          </div>
          <input type="file" id="file-input" accept=".csv,.tsv,.txt" style="display: none;" />
          <button id="btn-browse-file" class="mecha-btn btn-primary" type="button">
            選擇檔案 / BROWSE FILE
          </button>
        </div>
      </div>

      <!-- Preview Staging Area -->
      <div id="import-preview-panel" class="mecha-panel" style="display: none;">
        <div class="panel-header">
          <div class="panel-title">
            <span>資料解析預覽與重複審查</span>
            <span class="eng-tag">PREVIEW</span>
          </div>
          <div id="preview-stats" style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--beam-blue); font-weight: 600;"></div>
        </div>

        <!-- Responsive Table Container -->
        <div class="table-responsive-wrapper" style="max-height: 360px; margin-bottom: 1.25rem;">
          <table style="width: 100%; min-width: 500px; border-collapse: collapse; font-size: 0.82rem;">
            <thead>
              <tr style="background: var(--bg-panel-soft); color: var(--text-muted); text-align: left; font-family: var(--font-mono); border-bottom: 1px solid var(--border-line);">
                <th style="padding: 0.5rem 0.75rem; width: 45px;">#</th>
                <th style="padding: 0.5rem 0.75rem;">單字 / FRONT</th>
                <th style="padding: 0.5rem 0.75rem;">釋義 / BACK</th>
                <th style="padding: 0.5rem 0.75rem; width: 130px;">語言配對 / PAIR</th>
                <th style="padding: 0.5rem 0.75rem; width: 95px;">狀態 / STATUS</th>
              </tr>
            </thead>
            <tbody id="preview-tbody"></tbody>
          </table>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 0.75rem;">
          <div style="font-size: 0.78rem; color: var(--text-muted); font-family: var(--font-mono);">
            * 預設自動略過已在庫存中的重複單字
          </div>
          <div style="display: flex; gap: 0.75rem; flex-wrap: wrap;">
            <button id="btn-cancel-import" class="mecha-btn">
              取消 / CANCEL
            </button>
            <button id="btn-confirm-import" class="mecha-btn btn-primary" style="padding: 0.65rem 1.6rem;">
              🚀 確認匯入至卡組 / IMPORT NOW
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  let parsedDrafts = [];

  const dropZone = container.querySelector('#drop-zone');
  const fileInput = container.querySelector('#file-input');

  dropZone.addEventListener('click', () => fileInput.click());
  container.querySelector('#btn-browse-file').addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'var(--beam-blue)';
    dropZone.style.background = 'var(--beam-blue-soft)';
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.style.borderColor = 'var(--border-bright)';
    dropZone.style.background = 'var(--bg-panel-soft)';
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'var(--border-bright)';
    dropZone.style.background = 'var(--bg-panel-soft)';
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  });

  async function handleFile(file) {
    SoundFX.click();
    const text = await file.text();
    const result = parseVocabularyFile(text);

    const targetDeckId = container.querySelector('#import-deck-select').value;
    const existingCards = await CardRepo.getCardsByDeck(targetDeckId);
    const existingKeys = new Set(existingCards.map((c) => frontKey(c.front)));

    const marked = markDuplicates(result.drafts, existingKeys);
    parsedDrafts = marked;

    renderPreviewUI(result, marked);
  }

  function renderPreviewUI(result, drafts) {
    const previewPanel = container.querySelector('#import-preview-panel');
    const statsEl = container.querySelector('#preview-stats');
    const tbody = container.querySelector('#preview-tbody');

    const total = drafts.length;
    const duplicates = drafts.filter((d) => d.duplicate).length;
    const readyToImport = total - duplicates;

    statsEl.innerHTML = `共解析: ${total} 筆 | 就緒: ${readyToImport} 筆 | 重複: ${duplicates} 筆`;
    previewPanel.style.display = 'block';

    const sample = drafts.slice(0, 50);
    tbody.innerHTML = sample.map((d, index) => {
      let statusBadge = '<span style="color: var(--rating-good); font-weight: 600;">可匯入 READY</span>';
      if (d.duplicate === 'existing') {
        statusBadge = '<span style="color: var(--rating-again); font-weight: 600;">已存在 EXIST</span>';
      } else if (d.duplicate === 'file') {
        statusBadge = '<span style="color: var(--rating-hard); font-weight: 600;">重複 DUP</span>';
      }

      return `
        <tr style="border-bottom: 1px solid var(--border-line); background: ${d.duplicate ? 'var(--rating-again-bg)' : 'transparent'};">
          <td style="padding: 0.45rem 0.75rem; font-family: var(--font-mono); color: var(--text-dim);">${index + 1}</td>
          <td style="padding: 0.45rem 0.75rem; font-weight: 600; color: var(--text-main); word-break: break-word;">${d.front}</td>
          <td style="padding: 0.45rem 0.75rem; color: var(--text-muted); word-break: break-word;">${d.back}</td>
          <td style="padding: 0.45rem 0.75rem; font-family: var(--font-mono); font-size: 0.72rem; color: var(--beam-blue);">${d.pair || 'EN → ZH'}</td>
          <td style="padding: 0.45rem 0.75rem; font-family: var(--font-mono); font-size: 0.72rem;">${statusBadge}</td>
        </tr>
      `;
    }).join('');

    previewPanel.scrollIntoView({ behavior: 'smooth' });
  }

  container.querySelector('#btn-cancel-import').addEventListener('click', () => {
    SoundFX.click();
    container.querySelector('#import-preview-panel').style.display = 'none';
    parsedDrafts = [];
  });

  container.querySelector('#btn-confirm-import').addEventListener('click', async () => {
    const targetDeckId = container.querySelector('#import-deck-select').value;
    const importable = parsedDrafts.filter((d) => !d.duplicate);

    if (importable.length === 0) {
      alert('沒有可匯入的新單字（全部皆為重複項）！');
      return;
    }

    SoundFX.victory();
    const created = await CardRepo.bulkCreateCards(targetDeckId, importable, ['GoogleTranslateImport']);
    alert(`🎉 成功匯入 ${created.length} 筆單字卡至卡組！`);
    navigateTo('dashboard');
  });
}
