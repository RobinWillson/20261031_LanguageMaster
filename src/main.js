import { initializeDatabase } from './db/db.js';
import { renderDashboard } from './views/dashboard.js';
import { renderReview } from './views/review.js';
import { renderTranslate } from './views/translate.js';
import { renderImport } from './views/import.js';
import { renderBrowser } from './views/browser.js';
import { renderSettings } from './views/settings.js';
import { SoundFX } from './services/audio.js';
import './styles/index.css';

const ROUTES = {
  dashboard: renderDashboard,
  review: renderReview,
  translate: renderTranslate,
  import: renderImport,
  browser: renderBrowser,
  settings: renderSettings,
};

let currentRoute = 'dashboard';

/**
 * Directional View Transition helper
 */
function navigateWithTransition(updateDOM, direction = 'forward') {
  if (!document.startViewTransition) {
    updateDOM();
    return;
  }
  document.startViewTransition({
    update: updateDOM,
    types: [direction],
  });
}

/**
 * Route switcher
 */
export async function navigateTo(route, params = {}, direction = 'forward') {
  if (!ROUTES[route]) route = 'dashboard';
  currentRoute = route;

  // Update top nav active state
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    if (btn.getAttribute('data-route') === route) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }
  });

  const mainEl = document.querySelector('#main-content');
  navigateWithTransition(async () => {
    mainEl.innerHTML = '';
    const renderFn = ROUTES[route];
    await renderFn(mainEl, navigateTo, params);
  }, direction);
}

/**
 * App initialization
 */
async function initApp() {
  await initializeDatabase();

  const app = document.querySelector('#app');
  app.innerHTML = `
    <!-- Top High-Tech Header -->
    <header class="tactical-header">
      <div class="brand-container">
        <div class="brand-badge">LM</div>
        <div>
          <div class="brand-title">LANGUAGE<span>MASTER</span></div>
          <div class="brand-sub">SPACED REPETITION SYSTEM</div>
        </div>
      </div>

      <nav class="nav-cluster">
        <button class="nav-btn active" data-route="dashboard">
          <span>學習首頁</span>
          <span class="sub-label">HOME</span>
        </button>
        <button class="nav-btn" data-route="review">
          <span>快速複習</span>
          <span class="sub-label">REVIEW</span>
        </button>
        <button class="nav-btn" data-route="translate">
          <span>即時翻譯</span>
          <span class="sub-label">TRANSLATE</span>
        </button>
        <button class="nav-btn" data-route="import">
          <span>批次匯入</span>
          <span class="sub-label">IMPORT</span>
        </button>
        <button class="nav-btn" data-route="browser">
          <span>單字庫</span>
          <span class="sub-label">CARDS</span>
        </button>
        <button class="nav-btn" data-route="settings">
          <span>系統設定</span>
          <span class="sub-label">SETTINGS</span>
        </button>
      </nav>
    </header>

    <!-- Main Viewport -->
    <main id="main-content" class="main-viewport"></main>
  `;

  // Attach nav clicks
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      SoundFX.click();
      const target = btn.getAttribute('data-route');
      navigateTo(target);
    });
  });

  // Render initial dashboard
  await navigateTo('dashboard');
}

// Start app when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
