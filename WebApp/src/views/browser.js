import { CardRepo, DeckRepo } from '../db/db.js';
import { pronounce, SoundFX } from '../services/audio.js';

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export async function renderBrowser(container, navigateTo) {
  let decks = await DeckRepo.getAllDecks();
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
      <div style="display: flex; flex-direction: column; gap: 1.25rem; max-width: 960px; margin: 0 auto; width: 100%;">
        <div class="mecha-panel">
          <div class="panel-header">
            <div class="panel-title">
              <span>單字庫清單</span>
            </div>
            <div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--beam-blue); font-weight: 600;">
              總計: ${filtered.length} / ${allCards.length}
            </div>
          </div>

          <!-- Filters & Search (Responsive Auto-fit) -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 0.75rem; margin-bottom: 1.25rem;">
            <div>
              <label style="font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">卡組篩選</label>
              <select id="browser-deck-filter" class="mecha-select">
                <option value="all" ${currentDeckId === 'all' ? 'selected' : ''}>所有卡組</option>
                ${decks.map((d) => `<option value="${d.id}" ${currentDeckId === d.id ? 'selected' : ''}>${d.name}</option>`).join('')}
              </select>
            </div>
            <div>
              <label style="font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">關鍵字搜尋</label>
              <input type="text" id="browser-search-input" class="mecha-input" placeholder="搜尋單字、釋義..." value="${searchTerm}" />
            </div>
          </div>

          <!-- Responsive Cards Table -->
          <div class="table-responsive-wrapper" style="max-height: 480px;">
            <table style="width: 100%; min-width: 520px; border-collapse: collapse; font-size: 0.85rem;">
              <thead>
                <tr style="background: var(--bg-panel-soft); color: var(--text-muted); text-align: left; font-family: var(--font-mono); border-bottom: 1px solid var(--border-line);">
                  <th style="padding: 0.6rem 0.8rem;">正面 (點擊編輯)</th>
                  <th style="padding: 0.6rem 0.8rem;">背面</th>
                  <th style="padding: 0.6rem 0.8rem; width: 90px;">狀態</th>
                  <th style="padding: 0.6rem 0.8rem; width: 120px; text-align: right;">操作</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length === 0 ? `
                  <tr>
                    <td colspan="4" style="padding: 2.5rem 1rem; text-align: center; color: var(--text-dim);">
                      無符合條件的單字卡
                    </td>
                  </tr>
                ` : filtered.map((c) => `
                  <tr style="border-bottom: 1px solid var(--border-line);">
                    <td style="padding: 0.55rem 0.8rem;">
                      <div>
                        <a href="javascript:void(0)" class="card-front-link" data-id="${c.id}" title="點擊編輯此單字">
                          ${escapeHtml(c.front)}
                        </a>
                      </div>
                      ${c.phonetic ? `<div style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--beam-blue);">${escapeHtml(c.phonetic)}</div>` : ''}
                    </td>
                    <td style="padding: 0.55rem 0.8rem; color: var(--text-muted); word-break: break-word;">${escapeHtml(c.back)}</td>
                    <td style="padding: 0.55rem 0.8rem; font-family: var(--font-mono); font-size: 0.75rem;">
                      <span style="font-weight: 600; color: ${c.state === 'review' ? 'var(--rating-good)' : c.state === 'learning' ? 'var(--rating-hard)' : 'var(--beam-blue)'};">
                        ${c.state === 'review' ? '複習' : c.state === 'learning' ? '學習中' : '新詞'}
                      </span>
                    </td>
                    <td style="padding: 0.55rem 0.8rem; text-align: right;">
                      <div style="display: inline-flex; gap: 0.35rem;">
                        <button class="mecha-btn btn-audio-card" data-front="${encodeURIComponent(c.front)}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;" title="朗讀發音">🔊</button>
                        <button class="mecha-btn btn-copy-card" data-front="${encodeURIComponent(c.front)}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;" title="複製單字到剪貼簿">📋</button>
                        <button class="mecha-btn btn-delete-card btn-danger" data-id="${c.id}" style="padding: 0.25rem 0.5rem; font-size: 0.75rem;" title="刪除單字卡">✕</button>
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

    container.querySelectorAll('.card-front-link').forEach((link) => {
      link.addEventListener('click', async (e) => {
        e.preventDefault();
        SoundFX.click();
        const cardId = link.getAttribute('data-id');
        await openCardModal(cardId);
      });
    });

    container.querySelectorAll('.btn-audio-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.click();
        const word = decodeURIComponent(btn.getAttribute('data-front'));
        pronounce(word);
      });
    });

    container.querySelectorAll('.btn-copy-card').forEach((btn) => {
      btn.addEventListener('click', async () => {
        SoundFX.click();
        const word = decodeURIComponent(btn.getAttribute('data-front'));
        try {
          await navigator.clipboard.writeText(word);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = word;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }

        const originalText = btn.textContent;
        btn.textContent = '✓';
        btn.style.color = 'var(--rating-good)';
        setTimeout(() => {
          btn.textContent = originalText;
          btn.style.color = '';
        }, 1200);
      });
    });

    container.querySelectorAll('.btn-delete-card').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (confirm('確定要刪除此單字卡嗎？')) {
          SoundFX.click();
          const id = btn.getAttribute('data-id');
          await CardRepo.softDeleteCard(id);
          allCards = await CardRepo.getAllActiveCards();
          render();
        }
      });
    });
  }

  async function openCardModal(cardId) {
    decks = await DeckRepo.getAllDecks();
    allCards = await CardRepo.getAllActiveCards();

    const card = allCards.find((c) => c.id === cardId);
    if (!card) return;

    let currentWordCards = allCards.filter(
      (c) => c.front.trim().toLowerCase() === card.front.trim().toLowerCase()
    );
    if (currentWordCards.length === 0) currentWordCards = [card];
    let currentDeckIds = Array.from(new Set(currentWordCards.map((c) => c.deckId)));

    const existingModal = document.querySelector('#card-edit-modal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.className = 'mecha-modal-overlay';
    modal.id = 'card-edit-modal';

    const exampleEn = card.examples && card.examples[0] ? card.examples[0].en : '';
    const exampleZh = card.examples && card.examples[0] ? card.examples[0].zh : '';

    modal.innerHTML = `
      <div class="mecha-modal-content">
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-line); padding-bottom: 0.75rem;">
          <div style="font-size: 1.05rem; font-weight: 700; color: var(--text-main); display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
            <span>編輯單字卡</span>
          </div>
          <button id="modal-btn-close" class="mecha-btn" style="padding: 0.25rem 0.55rem; font-size: 0.85rem;" title="關閉">✕</button>
        </div>

        <!-- Editable Content Form -->
        <div style="display: flex; flex-direction: column; gap: 0.85rem;">
          <div>
            <label style="font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">正面 (目標單字)</label>
            <input type="text" id="modal-card-front" class="mecha-input" value="${escapeHtml(card.front)}" />
          </div>

          <div>
            <label style="font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">背面 (中文釋義)</label>
            <textarea id="modal-card-back" class="mecha-textarea" style="min-height: 70px;">${escapeHtml(card.back)}</textarea>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 0.75rem;">
            <div>
              <label style="font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">IPA 音標 (選填)</label>
              <input type="text" id="modal-card-phonetic" class="mecha-input" placeholder="/.../" value="${escapeHtml(card.phonetic || '')}" />
            </div>
            <div>
              <label style="font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">詞性 (選填)</label>
              <input type="text" id="modal-card-pos" class="mecha-input" placeholder="n., v., adj..." value="${escapeHtml(card.pos || '')}" />
            </div>
          </div>

          <div>
            <label style="font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">例句 (選填)</label>
            <input type="text" id="modal-card-example-en" class="mecha-input" placeholder="英文例句" value="${escapeHtml(exampleEn)}" style="margin-bottom: 0.35rem;" />
            <input type="text" id="modal-card-example-zh" class="mecha-input" placeholder="例句中文釋義" value="${escapeHtml(exampleZh)}" />
          </div>

          <div>
            <label style="font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.25rem; display: block;">筆記備註 (選填)</label>
            <textarea id="modal-card-notes" class="mecha-textarea" placeholder="自訂記憶聯想或筆記..." style="min-height: 50px;">${escapeHtml(card.notes || '')}</textarea>
          </div>
        </div>

        <!-- Tag-based Deck Management with '+' in the bottom-right -->
        <div class="deck-tags-box">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.65rem;">
            <label style="font-size: 0.8rem; font-weight: 700; color: var(--text-main);">所屬卡組</label>
            <span style="font-size: 0.72rem; color: var(--text-dim); font-family: var(--font-mono);">點擊 ✕ 移除，點擊 ＋ 加入卡組</span>
          </div>

          <!-- Dynamic Tags List -->
          <div id="modal-deck-tags-list" class="deck-tags-list"></div>

          <!-- Bottom-Right Plus Button & Popover -->
          <div style="position: absolute; right: 0.75rem; bottom: 0.75rem;">
            <button id="modal-btn-add-deck" class="mecha-btn btn-primary" style="width: 32px; height: 32px; padding: 0; font-size: 1.15rem; line-height: 1; font-weight: 700; border-radius: 4px; clip-path: none; cursor: pointer;" title="選擇並加入卡組">
              ＋
            </button>
            <div id="modal-deck-picker-popover" class="deck-picker-popover" style="display: none;">
              <div style="font-size: 0.75rem; font-weight: 700; color: var(--text-muted); padding: 0.3rem 0.5rem 0.4rem; border-bottom: 1px solid var(--border-line); margin-bottom: 0.3rem;">
                選擇要加入的卡組
              </div>
              <div id="modal-deck-picker-options" style="max-height: 180px; overflow-y: auto; display: flex; flex-direction: column; gap: 0.25rem;"></div>
            </div>
          </div>
        </div>

        <!-- Action Controls -->
        <div style="display: flex; justify-content: space-between; align-items: center; border-top: 1px solid var(--border-line); padding-top: 0.85rem; flex-wrap: wrap; gap: 0.5rem;">
          <button id="modal-btn-delete" class="mecha-btn btn-danger" style="font-size: 0.82rem;">
            🗑️ 刪除此卡
          </button>
          <div style="display: flex; gap: 0.5rem;">
            <button id="modal-btn-cancel" class="mecha-btn" style="font-size: 0.85rem;">
              取消
            </button>
            <button id="modal-btn-save" class="mecha-btn btn-primary" style="padding: 0.55rem 1.4rem; font-size: 0.85rem;">
              💾 儲存修改
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    function closeModal() {
      SoundFX.click();
      window.removeEventListener('keydown', handleKeyClose);
      modal.remove();
    }

    function handleKeyClose(e) {
      if (e.key === 'Escape') closeModal();
    }
    window.addEventListener('keydown', handleKeyClose);

    modal.querySelector('#modal-btn-close').addEventListener('click', closeModal);
    modal.querySelector('#modal-btn-cancel').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    function getFormData() {
      const front = modal.querySelector('#modal-card-front').value.trim();
      const back = modal.querySelector('#modal-card-back').value.trim();
      const phonetic = modal.querySelector('#modal-card-phonetic').value.trim();
      const pos = modal.querySelector('#modal-card-pos').value.trim();
      const en = modal.querySelector('#modal-card-example-en').value.trim();
      const zh = modal.querySelector('#modal-card-example-zh').value.trim();
      const notes = modal.querySelector('#modal-card-notes').value.trim();

      const examples = en ? [{ en, zh }] : [];
      return { front, back, phonetic, pos, examples, notes };
    }

    // Render deck tags inside the modal
    function renderDeckTags() {
      const listEl = modal.querySelector('#modal-deck-tags-list');
      if (currentDeckIds.length === 0) {
        listEl.innerHTML = `<span style="font-size: 0.78rem; color: var(--text-dim); font-style: italic;">未指派任何卡組（請點擊右下角 ＋ 選擇卡組）</span>`;
        return;
      }

      listEl.innerHTML = currentDeckIds.map((dId) => {
        const deck = decks.find((d) => d.id === dId);
        const deckName = deck ? deck.name : '未知卡組';
        return `
          <span class="deck-tag-pill" data-deck-id="${dId}">
            <span>${escapeHtml(deckName)}</span>
            <button class="deck-tag-del-btn" data-deck-id="${dId}" title="自此卡組移除">✕</button>
          </span>
        `;
      }).join('');

      // Bind 'x' removal click
      listEl.querySelectorAll('.deck-tag-del-btn').forEach((delBtn) => {
        delBtn.addEventListener('click', async (e) => {
          e.stopPropagation();
          SoundFX.click();
          const targetDeckId = delBtn.getAttribute('data-deck-id');

          // Soft delete card in this deck
          const cardInThisDeck = currentWordCards.find((c) => c.deckId === targetDeckId);
          if (cardInThisDeck) {
            await CardRepo.softDeleteCard(cardInThisDeck.id);
            currentWordCards = currentWordCards.filter((c) => c.id !== cardInThisDeck.id);
          }
          currentDeckIds = currentDeckIds.filter((id) => id !== targetDeckId);

          allCards = await CardRepo.getAllActiveCards();
          render();

          if (currentDeckIds.length === 0) {
            closeModal();
          } else {
            renderDeckTags();
          }
        });
      });
    }

    renderDeckTags();

    // Bottom-Right Plus (+) Button & Popover
    const btnAddDeck = modal.querySelector('#modal-btn-add-deck');
    const popoverEl = modal.querySelector('#modal-deck-picker-popover');
    const popoverOptionsEl = modal.querySelector('#modal-deck-picker-options');

    async function toggleDeckPicker(show) {
      const isVisible = popoverEl.style.display === 'block';
      const shouldShow = show !== undefined ? show : !isVisible;

      if (!shouldShow) {
        popoverEl.style.display = 'none';
        return;
      }

      // Always reload latest decks from Dexie
      decks = await DeckRepo.getAllDecks();

      const availableDecks = decks.filter((d) => !currentDeckIds.includes(d.id));
      let optionsHtml = '';
      if (availableDecks.length === 0) {
        optionsHtml = `<div style="font-size: 0.78rem; color: var(--text-dim); padding: 0.5rem; text-align: center;">已加入所有現存卡組</div>`;
      } else {
        optionsHtml = availableDecks.map((d) => `
          <button class="deck-picker-item btn-choose-deck" data-deck-id="${d.id}">
            <span>📚 ${escapeHtml(d.name)}</span>
            <span style="font-size: 0.75rem; color: var(--beam-blue); font-weight: 700;">＋ 加入</span>
          </button>
        `).join('');
      }

      optionsHtml += `
        <button id="btn-popover-create-deck" class="deck-picker-item" style="border-top: 1px dashed var(--border-line); margin-top: 0.25rem; color: var(--beam-blue);">
          <span>＋ 建立新卡組...</span>
        </button>
      `;

      popoverOptionsEl.innerHTML = optionsHtml;
      popoverEl.style.display = 'block';

      popoverOptionsEl.querySelectorAll('.btn-choose-deck').forEach((choiceBtn) => {
        choiceBtn.addEventListener('click', async () => {
          const newDeckId = choiceBtn.getAttribute('data-deck-id');
          SoundFX.victory();

          const form = getFormData();
          const newCard = await CardRepo.createCard(newDeckId, form);
          currentWordCards.push(newCard);
          currentDeckIds.push(newDeckId);

          await toggleDeckPicker(false);
          renderDeckTags();
          allCards = await CardRepo.getAllActiveCards();
          render();
        });
      });

      popoverOptionsEl.querySelector('#btn-popover-create-deck')?.addEventListener('click', async () => {
        SoundFX.click();
        const newName = prompt('請輸入新卡組名稱：');
        if (newName && newName.trim()) {
          const newDeck = await DeckRepo.createDeck(newName.trim());
          decks = await DeckRepo.getAllDecks();

          const form = getFormData();
          const newCard = await CardRepo.createCard(newDeck.id, form);
          currentWordCards.push(newCard);
          currentDeckIds.push(newDeck.id);

          await toggleDeckPicker(false);
          renderDeckTags();
          allCards = await CardRepo.getAllActiveCards();
          render();
        }
      });
    }

    btnAddDeck.addEventListener('click', async (e) => {
      e.stopPropagation();
      SoundFX.click();
      await toggleDeckPicker();
    });

    modal.addEventListener('click', (e) => {
      if (!e.target.closest('#modal-btn-add-deck') && !e.target.closest('#modal-deck-picker-popover')) {
        toggleDeckPicker(false);
      }
    });

    // Save Changes
    modal.querySelector('#modal-btn-save').addEventListener('click', async () => {
      const form = getFormData();
      if (!form.front || !form.back) {
        alert('正面單字與背面釋義不可為空！');
        return;
      }

      for (const c of currentWordCards) {
        await CardRepo.updateCard(c.id, form);
      }
      SoundFX.victory();
      closeModal();
      allCards = await CardRepo.getAllActiveCards();
      render();
    });

    // Delete card from all assigned decks
    modal.querySelector('#modal-btn-delete').addEventListener('click', async () => {
      if (confirm(`確定要刪除「${card.front}」這張單字卡嗎？\n這將會自所有所屬卡組中移除。`)) {
        for (const c of currentWordCards) {
          await CardRepo.softDeleteCard(c.id);
        }
        SoundFX.click();
        closeModal();
        allCards = await CardRepo.getAllActiveCards();
        render();
      }
    });
  }

  render();
}

