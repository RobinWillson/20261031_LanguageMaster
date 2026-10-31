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
    <div style="display: flex; flex-direction: column; gap: 1.25rem;">
      <!-- Hero Status Banner -->
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>學習狀態儀表板</span>
            <span class="eng-tag">OVERVIEW</span>
          </div>
          <div style="font-family: var(--font-mono); font-size: 0.8rem; color: var(--beam-blue); font-weight: 600;">
            SYSTEM READY
          </div>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 0.75rem; margin-bottom: 1.25rem;">
          <div style="background: var(--bg-panel-soft); padding: 0.9rem; border-left: 3px solid var(--rating-again); clip-path: var(--chamfer-sm-clip);">
            <div style="font-size: 0.75rem; color: var(--text-muted); font-family: var(--font-mono);">待複習 / DUE</div>
            <div style="font-size: 1.9rem; font-weight: 800; font-family: var(--font-display); color: var(--rating-again);">${dueCount}</div>
          </div>
          <div style="background: var(--bg-panel-soft); padding: 0.9rem; border-left: 3px solid var(--rating-hard); clip-path: var(--chamfer-sm-clip);">
            <div style="font-size: 0.75rem; color: var(--text-muted); font-family: var(--font-mono);">學習中 / LEARNING</div>
            <div style="font-size: 1.9rem; font-weight: 800; font-family: var(--font-display); color: var(--rating-hard);">${learningCount}</div>
          </div>
          <div style="background: var(--bg-panel-soft); padding: 0.9rem; border-left: 3px solid var(--beam-blue); clip-path: var(--chamfer-sm-clip);">
            <div style="font-size: 0.75rem; color: var(--text-muted); font-family: var(--font-mono);">今日新詞 / NEW</div>
            <div style="font-size: 1.9rem; font-weight: 800; font-family: var(--font-display); color: var(--beam-blue);">${newCount}</div>
          </div>
          <div style="background: var(--bg-panel-soft); padding: 0.9rem; border-left: 3px solid var(--rating-good); clip-path: var(--chamfer-sm-clip);">
            <div style="font-size: 0.75rem; color: var(--text-muted); font-family: var(--font-mono);">總單字量 / TOTAL</div>
            <div style="font-size: 1.9rem; font-weight: 800; font-family: var(--font-display); color: var(--rating-good);">${allCards.length}</div>
          </div>
        </div>

        <div style="display: flex; gap: 0.75rem; flex-wrap: wrap; align-items: center;">
          <button id="btn-start-review" class="mecha-btn btn-primary" style="padding: 0.75rem 1.6rem; font-size: 0.95rem;" ${totalDueToday === 0 ? 'disabled' : ''}>
            <span>⚡ 開始複習 / START REVIEW (${totalDueToday})</span>
          </button>
          <button id="btn-quick-import" class="mecha-btn">
            <span>📥 匯入 Google 翻譯 CSV</span>
          </button>
          <button id="btn-quick-translate" class="mecha-btn">
            <span>🌐 即時翻譯</span>
          </button>
        </div>
      </div>

      <!-- Decks List -->
      <div class="mecha-panel">
        <div class="panel-header">
          <div class="panel-title">
            <span>單字卡組</span>
            <span class="eng-tag">DECKS</span>
          </div>
          <button id="btn-create-deck" class="mecha-btn" style="padding: 0.35rem 0.75rem; font-size: 0.8rem;">
            + 建立新卡組
          </button>
        </div>

        <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0.85rem;">
          ${decks.map((deck) => {
            const deckCards = allCards.filter((c) => c.deckId === deck.id);
            const deckQueue = buildQueue(deckCards, { now, newLimit: dailyNewLimit, reviewLimit: dailyReviewLimit });
            const deckDue = deckQueue.review.length + deckQueue.learning.length + deckQueue.fresh.length;

            return `
              <div style="background: var(--bg-panel-soft); border: 1px solid var(--border-line); padding: 1rem; clip-path: var(--chamfer-sm-clip); display: flex; flex-direction: column; justify-content: space-between;">
                <div>
                  <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 0.4rem;">
                    <div style="font-weight: 700; font-size: 0.95rem; color: var(--text-main); word-break: break-word;">${deck.name}</div>
                    ${deck.isDefault ? '<span style="font-size: 0.65rem; color: var(--beam-blue); background: var(--beam-blue-soft); border: 1px solid rgba(0,102,255,0.2); padding: 0.1rem 0.3rem; border-radius: 2px;">預設</span>' : ''}
                  </div>
                  <div style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0.85rem; word-break: break-word;">${deck.description || '日常學習單字卡組'}</div>
                </div>

                <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-line); padding-top: 0.65rem;">
                  <div style="font-family: var(--font-mono); font-size: 0.75rem;">
                    <span style="color: var(--rating-again); font-weight: 700;">${deckQueue.learning.length}</span> /
                    <span style="color: var(--rating-good); font-weight: 700;">${deckQueue.review.length}</span> /
                    <span style="color: var(--beam-blue); font-weight: 700;">${deckQueue.fresh.length}</span>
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
    const name = prompt('請輸入新卡組名稱（例如：多益核心字彙）：');
    if (name && name.trim()) {
      await DeckRepo.createDeck(name.trim());
      renderDashboard(container, navigateTo);
    }
  });
}
