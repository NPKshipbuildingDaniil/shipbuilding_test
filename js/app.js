/* =============================================
   ТЕСТОВЫЕ ФОРМЫ — ГЛАВНАЯ СТРАНИЦА
   Читает TESTS_CONFIG из tests-config.js
   ============================================= */

// --- PWA: Service Worker ---
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// --- PWA: Install Prompt ---
let deferredPrompt = null;
const installBtn = document.getElementById('install-btn');

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (installBtn) installBtn.classList.remove('hidden');
});

if (installBtn) {
  installBtn.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') installBtn.classList.add('hidden');
    deferredPrompt = null;
  });
}

window.addEventListener('appinstalled', () => {
  if (installBtn) installBtn.classList.add('hidden');
  deferredPrompt = null;
});

// --- Render Tests ---
function loadTests() {
  const grid = document.getElementById('tests-grid');
  if (!grid) return;

  if (typeof TESTS_CONFIG === 'undefined' || !TESTS_CONFIG.length) {
    grid.innerHTML = '<div class="state-empty">Тесты пока не добавлены</div>';
    return;
  }

  grid.innerHTML = '';
  TESTS_CONFIG.forEach((test, i) => {
    grid.appendChild(createTestCard(test, i));
  });
}

function createTestCard(test, index) {
  // Все тесты теперь ведут на runner.html?test=<id>
  const url = `runner.html?test=${encodeURIComponent(test.id)}`;

  const el = document.createElement(test.available ? 'a' : 'div');
  if (test.available) el.href = url;
  el.className = 'test-card' + (test.available ? '' : ' unavailable');
  el.style.animation = `fadeInUp 0.4s ${0.1 + 0.08 * index}s ease both`;
  el.style.opacity = '0';
  el.setAttribute('role', 'listitem');

  el.innerHTML = `
    <div class="card-icon">${test.icon || '📋'}</div>
    <div class="card-body">
      <div class="card-title">${escapeHtml(test.title)}</div>
      <div class="card-desc">${escapeHtml(test.description)}</div>
    </div>
    <div class="card-arrow">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
           stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="9 18 15 12 9 6"/>
      </svg>
    </div>`;

  return el;
}

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str || '';
  return d.innerHTML;
}

document.addEventListener('DOMContentLoaded', loadTests);
