import { CardRepo, DeckRepo } from '../db/db.js';
import { pronounce, SoundFX } from '../services/audio.js';

export async function renderBrowser(container, navigateTo) {
  const decks = await DeckRepo.getAllDecks();
  let allCards = await CardRepo.getAllActiveCards();
  let currentDeckId = 'all';
  let searchTerm = '';

  function render() {
    let filtered = allCards;
    if (currentDeckId !== 'all') {
      filtered = filtered.filter((c) => c.deckId === currentDeckId);
    }
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      filtered = filtered.filter((c) => c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q));
    }

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 1.5rem; max-width: 1000px; margin: 0 auto; width: 100%;">
        <div class="mecha-panel">
          <div class="panel-header">
            <div class="panel-title">
              <span>戰備字卡庫瀏覽器</span>
              <span class="eng-tag">ARSENAL BROWSER</span>
            </div>
            <div style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--particle-cyan);">
              TOTAL: ${filtered.length} / ${allCards.length}
            </div>
          </div>

          <!-- Filters & Search -->
          <div style="display: grid; grid-template-columns: 240px 1fr; gap: 1rem; margin-bottom: 1.25rem;">
            <div>
              <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">卡組篩選 (DECK)</label>
              <select id="browser-deck-filter" class="mecha-select">
                <option value="all" ${currentDeckId === 'all' ? 'selected' : ''}>所有卡組 / ALL SQUADRONS</option>
                ${decks.map((d) => `<option value="${d.id}" ${currentDeckId === d.id ? 'selected' : ''}>${d.name}</option>`).join('')}
              </select>
            </div>
            <div>
              <label style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.3rem; display: block;">關鍵字搜尋 (SEARCH)</label>
              <input type="text" id="browser-search-input" class="mecha-input" placeholder="搜尋單字、釋義或片語..." value="${searchTerm}" />
            </div>
          </div>

          <!-- Cards Table -->
          <div style="max-height: 520px; overflow-y: auto; border: 1px solid var(--border-line);">
            <table style="width: 100%; border-collapse: collapse; font-size: 0.85rem;">
              <thead>
                <tr style="background: var(--bg-cockpit); color: var(--text-muted); text-align: left; font-family: var(--font-mono); border-bottom: 1px solid var(--border-line);">
                  <th style="padding: 0.6rem 0.8rem;">正面 / FRONT</th>
                  <th style="padding: 0.6rem 0.8rem;">背面 / BACK</th>
                  <th style="padding: 0.6rem 0.8rem; width: 100px;">狀態 / STATE</th>
                  <th style="padding: 0.6rem 0.8rem; width: 80px;">間隔 / IVL</th>
                  <th style="padding: 0.6rem 0.8rem; width: 120px; text-align: right;">操作 / ACTION</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length === 0 ? `
                  <tr>
                    <td colspan="5" style="padding: 2.5rem; text-align: center; color: var(--text-dim);">
                      無符合條件的單字卡
                    </td>
                  </tr>
                ` : filtered.map((c) => `
                  <tr style="border-bottom: 1px solid rgba(28,49,86,0.3);">
                    <td style="padding: 0.6rem 0.8rem;">
                      <div style="font-weight: 600; color: var(--text-main); font-size: 0.95rem;">${c.front}</div>
                      ${c.phonetic ? `<div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--particle-cyan);">${c.phonetic}</div>` : ''}
                    </td>
                    <td style="padding: 0.6rem 0.8rem; color: var(--text-muted);">${c.back}</td>
                    <td style="padding: 0.6rem 0.8rem; font-family: var(--font-mono); font-size: 0.75rem;">
                      <span style="color: ${c.state === 'review' ? 'var(--rating-good)' : c.state === 'learning' ? 'var(--rating-hard)' : 'var(--beam-blue)'};">
                        ${c.state.toUpperCase()}
                      </span>
                    </td>
                    <td style="padding: 0.6rem 0.8rem; font-family: var(--font-mono); color: var(--text-dim);">${c.interval}d</td>
                    <td style="padding: 0.6rem 0.8rem; text-align: right;">
                      <div style="display: inline-flex; gap: 0.35rem;">
                        <button class="mecha-btn btn-audio-card" data-front="${encodeURIComponent(c.front)}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;">🔊</button>
                        <button class="mecha-btn btn-delete-card btn-danger" data-id="${c.id}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;">✕</button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    // Bind events
    container.querySelector('#browser-deck-filter').addEventListener('change', (e) => {
      currentDeckId = e.target.value;
      render();
    });

    container.querySelector('#browser-search-input').addEventListener('input', (e) => {
      searchTerm = e.target.value;
      render();
    });

    container.querySelectorAll('.btn-audio-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.click();
        const word = decodeURIComponent(btn.getAttribute('data-front'));
        pronounce(word);
      });
    });

    container.querySelectorAll('.btn-delete-card').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (confirm('確定要將此單字卡除役移出字卡庫嗎？')) {
          SoundFX.click();
          const id = btn.getAttribute('data-id');
          await CardRepo.softDeleteCard(id);
          allCards = await CardRepo.getAllActiveCards();
          render();
        }
      });
    });
  }

  render();
}
