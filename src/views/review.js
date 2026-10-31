import { CardRepo, DeckRepo, getSetting } from '../db/db.js';
import { buildQueue, pickNext, schedule, previewIntervals, Rating } from '../core/srs.js';
import { pronounce, SoundFX } from '../services/audio.js';

let activeKeyHandler = null;

export async function renderReview(container, navigateTo, params = {}) {
  // Clean up any lingering key listeners
  if (activeKeyHandler) {
    window.removeEventListener('keydown', activeKeyHandler);
    activeKeyHandler = null;
  }

  const { deckId } = params;
  const now = Date.now();
  const dailyNewLimit = await getSetting('dailyNewLimit', 20);
  const dailyReviewLimit = await getSetting('dailyReviewLimit', 100);
  const autoPronounce = await getSetting('autoPronounce', true);

  let cards = [];
  let deckName = '所有卡組 / ALL SQUADRONS';
  if (deckId) {
    cards = await CardRepo.getCardsByDeck(deckId);
    const deck = (await DeckRepo.getAllDecks()).find((d) => d.id === deckId);
    if (deck) deckName = deck.name;
  } else {
    cards = await CardRepo.getAllActiveCards();
  }

  let queue = buildQueue(cards, {
    now,
    newLimit: dailyNewLimit,
    reviewLimit: dailyReviewLimit,
  });

  let reviewedInSession = 0;
  const initialTotal = queue.learning.length + queue.review.length + queue.fresh.length;

  if (initialTotal === 0) {
    renderEmptyState();
    return;
  }

  let currentPick = pickNext(queue, Date.now());
  let currentCard = currentPick.card;
  let isFlipped = false;
  let cardStartTime = Date.now();

  function updateHUD() {
    const totalRemaining = queue.learning.length + queue.review.length + queue.fresh.length;
    const progressPercent = initialTotal > 0 ? Math.min(100, Math.round((reviewedInSession / initialTotal) * 100)) : 100;

    container.innerHTML = `
      <div style="display: flex; flex-direction: column; align-items: center; max-width: 760px; margin: 0 auto; width: 100%;">
        <!-- Tactical Session Bar -->
        <div style="width: 100%; display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem;">
          <div style="display: flex; align-items: center; gap: 0.6rem;">
            <button id="btn-exit-review" class="mecha-btn" style="padding: 0.3rem 0.6rem; font-size: 0.75rem;">
              ✕ 退出 / EXIT
            </button>
            <span style="font-family: var(--font-display); font-size: 0.9rem; color: var(--text-muted);">${deckName}</span>
          </div>

          <div style="font-family: var(--font-mono); font-size: 0.8rem; display: flex; gap: 0.8rem;">
            <span style="color: var(--rating-again);">${queue.learning.length} 重學</span>
            <span style="color: var(--rating-good);">${queue.review.length} 複習</span>
            <span style="color: var(--beam-blue);">${queue.fresh.length} 新詞</span>
          </div>
        </div>

        <!-- Progress bar -->
        <div class="hud-progress-bar" style="width: 100%;">
          <div class="hud-progress-fill" style="width: ${progressPercent}%;"></div>
        </div>

        <!-- 3D Flashcard Stage -->
        <div class="flashcard-stage" id="card-stage">
          <div class="flashcard-inner ${isFlipped ? 'flipped' : ''}" id="card-inner">
            <!-- Front Face -->
            <div class="flashcard-face front">
              <div class="card-hud-corner">
                <span class="deck-badge">${currentCard.frontLang.toUpperCase()} TARGET</span>
                <span>STATE: ${currentCard.state.toUpperCase()}</span>
              </div>

              <div class="card-center-content">
                <div class="card-front-word">${currentCard.front}</div>
                ${currentCard.phonetic ? `<div class="card-phonetic">${currentCard.phonetic}</div>` : ''}
                <button id="btn-audio-front" class="mecha-btn" style="padding: 0.35rem 0.8rem; font-size: 0.8rem; margin-top: 0.5rem;">
                  🔊 語音發音 / LISTEN
                </button>
              </div>

              <div class="card-hud-hint">
                [ 點擊卡片 或 按 SPACE 翻轉至背面 ]
              </div>
            </div>

            <!-- Back Face -->
            <div class="flashcard-face back">
              <div class="card-hud-corner">
                <span class="deck-badge">${currentCard.backLang.toUpperCase()} DECODE</span>
                <span>INTERVAL: ${currentCard.interval}d | EASE: ${currentCard.ease}</span>
              </div>

              <div class="card-center-content">
                <div style="font-size: 1.1rem; color: var(--particle-cyan); font-family: var(--font-display); margin-bottom: 0.3rem;">
                  ${currentCard.front}
                </div>
                <div class="card-back-translation">${currentCard.back}</div>
                ${currentCard.pos ? `<div style="font-size: 0.85rem; color: var(--beam-blue); font-family: var(--font-mono); margin-bottom: 0.5rem;">[ ${currentCard.pos} ]</div>` : ''}

                ${currentCard.examples && currentCard.examples.length > 0 ? `
                  <div class="card-example-box">
                    <div class="card-example-en">${currentCard.examples[0].en}</div>
                    ${currentCard.examples[0].zh ? `<div class="card-example-zh">${currentCard.examples[0].zh}</div>` : ''}
                  </div>
                ` : ''}

                ${currentCard.notes ? `
                  <div style="margin-top: 0.75rem; font-size: 0.8rem; color: var(--text-dim); text-align: left;">
                    ${currentCard.notes}
                  </div>
                ` : ''}
              </div>

              <div class="card-hud-hint">
                [ 快捷鍵 1~4 評估記憶程度 ]
              </div>
            </div>
          </div>
        </div>

        <!-- Rating Controls (Visible after flip) -->
        <div class="rating-controls-grid" style="visibility: ${isFlipped ? 'visible' : 'hidden'};">
          ${renderRatingButtons(currentCard)}
        </div>
      </div>
    `;

    bindEvents();
  }

  function renderRatingButtons(card) {
    const previews = previewIntervals(card, Date.now());

    return `
      <button class="rating-btn again" data-rating="1">
        <span class="time-preview">${previews[1].label}</span>
        <span class="rating-label">重來 AGAIN</span>
        <span class="key-hint">[ 1 ]</span>
      </button>
      <button class="rating-btn hard" data-rating="2">
        <span class="time-preview">${previews[2].label}</span>
        <span class="rating-label">困難 HARD</span>
        <span class="key-hint">[ 2 ]</span>
      </button>
      <button class="rating-btn good" data-rating="3">
        <span class="time-preview">${previews[3].label}</span>
        <span class="rating-label">良好 GOOD</span>
        <span class="key-hint">[ 3 ]</span>
      </button>
      <button class="rating-btn easy" data-rating="4">
        <span class="time-preview">${previews[4].label}</span>
        <span class="rating-label">容易 EASY</span>
        <span class="key-hint">[ 4 ]</span>
      </button>
    `;
  }

  function flipCard() {
    if (!isFlipped) {
      isFlipped = true;
      SoundFX.flip();
      updateHUD();
      if (autoPronounce) {
        pronounce(currentCard.front, currentCard.frontLang === 'en' ? 'en-US' : currentCard.frontLang);
      }
    }
  }

  async function handleRating(ratingNumber) {
    if (!isFlipped || !currentCard) return;

    SoundFX.rating(ratingNumber);
    const durationMs = Date.now() - cardStartTime;
    const nextSched = schedule(currentCard, ratingNumber, Date.now());

    await CardRepo.recordReview(currentCard.id, ratingNumber, nextSched, durationMs);
    reviewedInSession++;

    // Remove from current queue bucket and re-insert if still in learning
    removeFromQueue(currentCard.id);
    if (nextSched.state === 'learning' || nextSched.state === 'relearning') {
      queue.learning.push({ ...currentCard, ...nextSched });
    }

    // Pick next card
    currentPick = pickNext(queue, Date.now());
    currentCard = currentPick.card;

    if (!currentCard) {
      renderVictoryState();
      return;
    }

    isFlipped = false;
    cardStartTime = Date.now();
    updateHUD();
  }

  function removeFromQueue(cardId) {
    queue.learning = queue.learning.filter((c) => c.id !== cardId);
    queue.review = queue.review.filter((c) => c.id !== cardId);
    queue.fresh = queue.fresh.filter((c) => c.id !== cardId);
  }

  function bindEvents() {
    container.querySelector('#btn-exit-review')?.addEventListener('click', () => {
      SoundFX.click();
      cleanup();
      navigateTo('dashboard');
    });

    container.querySelector('#card-stage')?.addEventListener('click', (e) => {
      if (e.target.closest('#btn-audio-front')) return;
      flipCard();
    });

    container.querySelector('#btn-audio-front')?.addEventListener('click', (e) => {
      e.stopPropagation();
      SoundFX.click();
      pronounce(currentCard.front, currentCard.frontLang === 'en' ? 'en-US' : currentCard.frontLang);
    });

    container.querySelectorAll('.rating-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rating = parseInt(btn.getAttribute('data-rating'), 10);
        handleRating(rating);
      });
    });
  }

  // Global Keyboard Shortcuts
  activeKeyHandler = (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (!isFlipped) {
        flipCard();
      } else {
        handleRating(Rating.Good); // Space on back defaults to Good
      }
    } else if (e.key === '1' && isFlipped) {
      e.preventDefault();
      handleRating(Rating.Again);
    } else if (e.key === '2' && isFlipped) {
      e.preventDefault();
      handleRating(Rating.Hard);
    } else if (e.key === '3' && isFlipped) {
      e.preventDefault();
      handleRating(Rating.Good);
    } else if (e.key === '4' && isFlipped) {
      e.preventDefault();
      handleRating(Rating.Easy);
    } else if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      pronounce(currentCard.front, currentCard.frontLang === 'en' ? 'en-US' : currentCard.frontLang);
    }
  };
  window.addEventListener('keydown', activeKeyHandler);

  function cleanup() {
    if (activeKeyHandler) {
      window.removeEventListener('keydown', activeKeyHandler);
      activeKeyHandler = null;
    }
  }

  function renderEmptyState() {
    container.innerHTML = `
      <div class="mecha-panel" style="text-align: center; max-width: 540px; margin: 3rem auto; padding: 3rem 2rem;">
        <div style="font-size: 2.8rem; margin-bottom: 1rem;">🛡️</div>
        <div class="panel-title" style="justify-content: center; margin-bottom: 0.5rem;">
          今日戰備任務全數達成
        </div>
        <div style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1.5rem;">
          當前沒有待複習或新分配的單字卡。保持節奏，明日再戰！
        </div>
        <button id="btn-back-dash" class="mecha-btn btn-primary">
          返回戰術儀表板 / DASHBOARD
        </button>
      </div>
    `;
    container.querySelector('#btn-back-dash')?.addEventListener('click', () => {
      SoundFX.click();
      navigateTo('dashboard');
    });
  }

  function renderVictoryState() {
    cleanup();
    SoundFX.victory();
    container.innerHTML = `
      <div class="mecha-panel" style="text-align: center; max-width: 580px; margin: 3rem auto; padding: 3.5rem 2rem;">
        <div style="font-family: var(--font-display); font-size: 3rem; color: var(--particle-cyan); text-shadow: 0 0 20px var(--particle-cyan-glow); margin-bottom: 0.5rem;">
          MISSION COMPLETE
        </div>
        <div style="font-family: var(--font-mono); font-size: 0.85rem; color: var(--beam-blue); letter-spacing: 2px; margin-bottom: 1.5rem;">
          本次作戰已達成全部複習目標
        </div>
        <div style="background: rgba(7, 12, 20, 0.6); padding: 1.25rem; clip-path: var(--chamfer-sm-clip); margin-bottom: 2rem;">
          <div style="font-size: 0.8rem; color: var(--text-dim); font-family: var(--font-mono);">本次完成複習量</div>
          <div style="font-size: 2.5rem; font-weight: 800; color: var(--rating-good); font-family: var(--font-display);">${reviewedInSession} CARDS</div>
        </div>
        <button id="btn-finish-review" class="mecha-btn btn-primary" style="padding: 0.75rem 2rem;">
          返回戰術儀表板 / RETURN TO BASE
        </button>
      </div>
    `;
    container.querySelector('#btn-finish-review')?.addEventListener('click', () => {
      SoundFX.click();
      navigateTo('dashboard');
    });
  }

  updateHUD();
}
