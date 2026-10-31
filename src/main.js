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
 * Directional View Transition helper (following modern-web-guidance)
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
    <!-- Tactical Gundam Header -->
    <header class="tactical-header">
      <div class="brand-container">
        <div class="brand-badge">RX-78</div>
        <div>
          <div class="brand-title">LANGUAGE<span>MASTER</span></div>
          <div class="brand-sub">TACTICAL SRS SYSTEM // PWA</div>
        </div>
      </div>

      <nav class="nav-cluster">
        <button class="nav-btn active" data-route="dashboard">
          <span>儀表板</span>
          <span class="sub-label">HUD</span>
        </button>
        <button class="nav-btn" data-route="review">
          <span>開始複習</span>
          <span class="sub-label">SORTIE</span>
        </button>
        <button class="nav-btn" data-route="translate">
          <span>即時翻譯</span>
          <span class="sub-label">DECODE</span>
        </button>
        <button class="nav-btn" data-route="import">
          <span>匯入 CSV</span>
          <span class="sub-label">INGEST</span>
        </button>
        <button class="nav-btn" data-route="browser">
          <span>字卡庫</span>
          <span class="sub-label">ARSENAL</span>
        </button>
        <button class="nav-btn" data-route="settings">
          <span>設定</span>
          <span class="sub-label">CONFIG</span>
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
