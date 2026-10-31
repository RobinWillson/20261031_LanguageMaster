import { CardRepo, DeckRepo, getSetting } from '../db/db.js';
import { buildQueue } from '../core/srs.js';
import { SoundFX } from '../services/audio.js';

export async function renderDashboard(container, navigateTo) {
  const decks = await DeckRepo.getAllDecks();
  const allCards = await CardRepo.getAllActiveCards();
  const dailyNewLimit = await getSetting('dailyNewLimit', 20);
  const dailyReviewLimit = await getSetting('dailyReviewLimit', 100);

  const now = Date.now();
  const queue = buildQueue(allCards, {
    now,
    newLimit: dailyNewLimit,
    reviewLimit: dailyReviewLimit,
  });

  const dueCount = queue.review.length;
  const learningCount = queue.learning.length;
  const newCount = queue.fresh.length;
  const totalDueToday = dueCount + learningCount + newCount;

  container.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 1.5rem;">
      <!-- Hero Tactical Status Banner -->
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>機體戰術狀態儀表板</span>
            <span class="eng-tag">TACTICAL HUD</span>
          </div>
          <div style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--particle-cyan);">
            STATUS: READY // ONLINE
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 1.5rem;">
          <div style="background: rgba(7, 12, 20, 0.6); padding: 1rem; border-left: 3px solid var(--rating-again); clip-path: var(--chamfer-sm-clip);">
            <div style="font-size: 0.75rem; color: var(--text-dim); font-family: var(--font-mono);">待複習 / DUE CARDS</div>
            <div style="font-size: 2.2rem; font-weight: 800; font-family: var(--font-display); color: var(--rating-again);">${dueCount}</div>
          </div>
          <div style="background: rgba(7, 12, 20, 0.6); padding: 1rem; border-left: 3px solid var(--rating-hard); clip-path: var(--chamfer-sm-clip);">
            <div style="font-size: 0.75rem; color: var(--text-dim); font-family: var(--font-mono);">學習中 / IN PROGRESS</div>
            <div style="font-size: 2.2rem; font-weight: 800; font-family: var(--font-display); color: var(--rating-hard);">${learningCount}</div>
          </div>
          <div style="background: rgba(7, 12, 20, 0.6); padding: 1rem; border-left: 3px solid var(--beam-blue); clip-path: var(--chamfer-sm-clip);">
            <div style="font-size: 0.75rem; color: var(--text-dim); font-family: var(--font-mono);">今日新詞 / NEW ALLOTMENT</div>
            <div style="font-size: 2.2rem; font-weight: 800; font-family: var(--font-display); color: var(--beam-blue);">${newCount}</div>
          </div>
          <div style="background: rgba(7, 12, 20, 0.6); padding: 1rem; border-left: 3px solid var(--rating-good); clip-path: var(--chamfer-sm-clip);">
            <div style="font-size: 0.75rem; color: var(--text-dim); font-family: var(--font-mono);">庫存總量 / TOTAL ARSENAL</div>
            <div style="font-size: 2.2rem; font-weight: 800; font-family: var(--font-display); color: var(--rating-good);">${allCards.length}</div>
          </div>
        </div>

        <div style="display: flex; gap: 1rem; flex-wrap: wrap; align-items: center;">
          <button id="btn-start-review" class="mecha-btn btn-primary" style="padding: 0.85rem 2rem; font-size: 1.05rem;" ${totalDueToday === 0 ? 'disabled' : ''}>
            <span>⚡ 開始複習 / SORTIE (${totalDueToday})</span>
          </button>
          <button id="btn-quick-import" class="mecha-btn">
            <span>📥 匯入 Google 翻譯 CSV / IMPORT</span>
          </button>
          <button id="btn-quick-translate" class="mecha-btn">
            <span>🌐 即時翻譯 / TRANSLATOR</span>
          </button>
        </div>
      </div>

      <!-- Squadron Decks List -->
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>作戰卡組編隊</span>
            <span class="eng-tag">SQUADRON DECKS</span>
          </div>
          <button id="btn-create-deck" class="mecha-btn" style="padding: 0.35rem 0.8rem; font-size: 0.8rem;">
            + 建立新編隊
          </button>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1rem;">
          ${decks.map((deck) => {
            const deckCards = allCards.filter((c) => c.deckId === deck.id);
            const deckQueue = buildQueue(deckCards, { now, newLimit: dailyNewLimit, reviewLimit: dailyReviewLimit });
            const deckDue = deckQueue.review.length + deckQueue.learning.length + deckQueue.fresh.length;

            return `
              <div style="background: var(--bg-cockpit); border: 1px solid var(--border-line); padding: 1.25rem; clip-path: var(--chamfer-sm-clip); display: flex; flex-direction: column; justify-content: space-between;">
                <div>
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.5rem;">
                    <div style="font-weight: 700; font-family: var(--font-display); font-size: 1rem; color: var(--text-main);">${deck.name}</div>
                    ${deck.isDefault ? '<span style="font-size: 0.65rem; color: var(--particle-cyan); border: 1px solid var(--particle-cyan); padding: 0.1rem 0.3rem;">DEFAULT</span>' : ''}
                  </div>
                  <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 1rem;">${deck.description || '戰術單字卡組'}</div>
                </div>

                <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid rgba(28,49,86,0.6); padding-top: 0.75rem;">
                  <div style="font-family: var(--font-mono); font-size: 0.75rem;">
                    <span style="color: var(--rating-again);">${deckQueue.learning.length}</span> /
                    <span style="color: var(--rating-good);">${deckQueue.review.length}</span> /
                    <span style="color: var(--beam-blue);">${deckQueue.fresh.length}</span>
                  </div>
                  <button class="mecha-btn btn-deck-review" data-deck-id="${deck.id}" style="padding: 0.35rem 0.75rem; font-size: 0.75rem;">
                    進入複習 (${deckDue})
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  // Attach event handlers
  container.querySelector('#btn-start-review')?.addEventListener('click', () => {
    SoundFX.click();
    navigateTo('review');
  });

  container.querySelector('#btn-quick-import')?.addEventListener('click', () => {
    SoundFX.click();
    navigateTo('import');
  });

  container.querySelector('#btn-quick-translate')?.addEventListener('click', () => {
    SoundFX.click();
    navigateTo('translate');
  });

  container.querySelectorAll('.btn-deck-review').forEach((btn) => {
    btn.addEventListener('click', () => {
      SoundFX.click();
      const deckId = btn.getAttribute('data-deck-id');
      navigateTo('review', { deckId });
    });
  });

  container.querySelector('#btn-create-deck')?.addEventListener('click', async () => {
    SoundFX.click();
    const name = prompt('請輸入新作戰卡組名稱（例如：多益核心字彙 / TOEIC 900）：');
    if (name && name.trim()) {
      await DeckRepo.createDeck(name.trim());
      renderDashboard(container, navigateTo);
    }
  });
}
