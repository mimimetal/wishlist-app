const API_URL = 'https://jsonplaceholder.typicode.com/todos?userId=2';
const LS_KEY = 'wishlist_items_backup';
const LS_MIGRATED_KEY = 'wishlist_migrated_to_idb';
const LS_SAVED_AMOUNT_KEY = 'wishlist_saved_amount';
const DB_NAME = 'WishlistDB';
const DB_VERSION = 1;
const STORE_NAME = 'wishes';

const DEFAULT_WISHES = [
  { id: 1, title: 'Бездротові навушники', price: 2500, priority: 'високий', url: 'https://rozetka.com.ua', purchased: false },
  { id: 2, title: 'Механічна клавіатура', price: 3800, priority: 'середній', url: '', purchased: false },
  { id: 3, title: 'Настільна лампа', price: 900, priority: 'низький', url: '', purchased: true },
  { id: 4, title: 'Ігровий монітор', price: 8500, priority: 'високий', url: 'https://hotline.ua', purchased: false }
];

let savedAmount = Number(localStorage.getItem(LS_SAVED_AMOUNT_KEY));
if (Number.isNaN(savedAmount) || savedAmount < 0) savedAmount = 2500;

function saveToLocalStorage(items) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(items));
  } catch (e) {
    console.error(e);
  }
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('IndexedDB не підтримується'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function putWishToDB(wish) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({ ...wish });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllWishesFromDB() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function deleteWishFromDB(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function ensureSeedData() {
  try {
    let items = await getAllWishesFromDB();
    const isMigrated = localStorage.getItem(LS_MIGRATED_KEY) === 'true';
    if (items.length === 0 && !isMigrated) {
      const legacy = loadFromLocalStorage();
      const initial = legacy.length > 0 ? legacy : DEFAULT_WISHES;
      for (const item of initial) {
        await putWishToDB(item);
      }
      localStorage.setItem(LS_MIGRATED_KEY, 'true');
      saveToLocalStorage(initial);
      items = await getAllWishesFromDB();
    }
    return items;
  } catch (error) {
    console.error('Помилка IndexedDB, використовуємо localStorage:', error);
    const fallback = loadFromLocalStorage();
    return fallback.length > 0 ? fallback : DEFAULT_WISHES;
  }
}

function calcProgress(price, purchased) {
  if (purchased || price <= 0) return 100;
  return Math.min(100, Math.round((Math.max(0, savedAmount) / price) * 100));
}

// Повторно використовувана функція рендеру картки бажання (Практикум 7 + 12 + 13)
function createWishCardElement(wish) {
  const article = document.createElement('article');
  article.className = 'wish-card';
  if (wish.priority === 'високий') article.classList.add('priority-high');
  if (wish.purchased) article.classList.add('is-purchased');
  article.dataset.id = wish.id;

  const badgeClass =
    wish.priority === 'високий'
      ? 'priority-high'
      : wish.priority === 'середній'
      ? 'priority-medium'
      : 'priority-low';

  const percent = calcProgress(wish.price, wish.purchased);
  const isReady = !wish.purchased && percent >= 100;

  article.innerHTML = `
    <h3>
      <a href="#/wishes/${wish.id}" data-link class="wish-title-link">${wish.title}</a>
    </h3>
    <p class="wish-price">${wish.price} грн</p>

    <div class="wish-progress-section">
      <div class="progress-header">
        <span>Накопичено: ${percent}%</span>
        ${isReady ? '<span class="progress-ready-badge">Можна купувати!</span>' : ''}
      </div>
      <div class="progress-track">
        <div class="progress-fill ${percent >= 100 ? 'is-complete' : ''}" style="width: ${percent}%"></div>
      </div>
    </div>

    <span class="wish-priority ${badgeClass}">Пріоритет: ${wish.priority}</span>

    <label class="purchased-checkbox-label">
      <input type="checkbox" class="js-toggle-purchased" ${wish.purchased ? 'checked' : ''}>
      <span>${wish.purchased ? 'Придбано' : 'Позначити як придбане'}</span>
    </label>

    <div class="card-actions-row">
      <a href="#/wishes/${wish.id}" data-link class="btn-details">🔍 Детальніше</a>
      <button type="button" class="btn-delete js-delete-wish">🗑️ Видалити</button>
    </div>
  `;

  return article;
}

// ============================================================================
// Практична робота №13: Таблиця маршрутів SPA (Варіант 7 — hash-based роутинг)
// Маршрути: '/' (усі бажання), '/wishes/:id' (деталі товару), '/purchased' (куплені)
// ============================================================================
const routes = [
  { path: '/', view: renderHome },
  { path: '/wishes/:id', view: renderWishDetail },
  { path: '/purchased', view: renderPurchased }
];

function matchRoute(path) {
  const pathParts = path.split('/').filter(Boolean);

  for (const route of routes) {
    const routeParts = route.path.split('/').filter(Boolean);
    if (routeParts.length !== pathParts.length) continue;

    const params = {};
    const isMatch = routeParts.every((part, i) => {
      if (part.startsWith(':')) {
        params[part.slice(1)] = pathParts[i];
        return true;
      }
      return part === pathParts[i];
    });

    if (isMatch) {
      return { view: route.view, params };
    }
  }

  return null;
}

function updateActiveNavLink(currentPath) {
  document.querySelectorAll('.nav-link').forEach((link) => {
    const routePath = link.getAttribute('data-route');
    link.classList.toggle('active', routePath === currentPath);
  });
}

// Маршрут 1: Головна сторінка '/' — форма + повний список бажань + підсумок
async function renderHome() {
  const appContainer = document.getElementById('app');
  const wishes = await ensureSeedData();
  const total = wishes.reduce((sum, w) => sum + w.price, 0);
  const purchasedCount = wishes.filter((w) => w.purchased).length;

  appContainer.innerHTML = `
    <div class="app-layout">
      <div class="main-column">
        <section class="form-section">
          <h2>Додати бажання</h2>
          <form id="wish-form">
            <div class="form-group">
              <label for="wish-title">Назва бажання</label>
              <input type="text" id="wish-title" required placeholder="Наприклад: Бездротова мишка">
            </div>
            <div class="form-group">
              <label for="wish-price">Ціна (грн)</label>
              <input type="number" id="wish-price" required min="0" placeholder="1500">
            </div>
            <div class="form-group">
              <label for="wish-url">Посилання на товар (необов'язково)</label>
              <input type="url" id="wish-url" placeholder="https://rozetka.com.ua/...">
            </div>
            <div class="form-group">
              <label for="wish-priority">Пріоритет:</label>
              <select id="wish-priority">
                <option value="високий">Високий</option>
                <option value="середній" selected>Середній</option>
                <option value="низький">Низький</option>
              </select>
            </div>
            <button type="submit" class="btn-submit">Додати у список</button>
          </form>
        </section>

        <section class="wishes-section">
          <div class="section-header-row">
            <h2>Мої бажання (${wishes.length})</h2>
            <button type="button" id="btn-api-import" class="btn-reload">🔄 Імпортувати з API</button>
          </div>
          <div id="api-status"></div>
          <div id="wishlist" class="wishlist-grid"></div>
        </section>
      </div>

      <aside class="summary-aside">
        <h2>Підсумок</h2>
        <p>Загальна вартість: <strong>${total} грн</strong></p>
        <p>Придбано: ${purchasedCount} з ${wishes.length}</p>

        <div class="savings-box">
          <label for="saved-input">💰 Накопичено (грн):</label>
          <input type="number" id="saved-input" value="${savedAmount}" min="0" step="100" class="savings-input">
          <div class="savings-quick-btns">
            <button type="button" class="btn-quick-save" data-add="500">+500 грн</button>
            <button type="button" class="btn-quick-save" data-add="1000">+1000 грн</button>
            <button type="button" class="btn-quick-reset" id="btn-reset-savings">Скинути</button>
          </div>
        </div>
      </aside>
    </div>
  `;

  const grid = document.getElementById('wishlist');
  if (wishes.length === 0) {
    grid.innerHTML = '<p class="empty-state">Список бажань поки порожній. Додайте перший товар вище!</p>';
  } else {
    wishes.forEach((wish) => grid.appendChild(createWishCardElement(wish)));
  }

  attachCardHandlers(grid, renderHome);

  // Обробка додавання нового бажання
  document.getElementById('wish-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = document.getElementById('wish-title').value.trim();
    const price = Number(document.getElementById('wish-price').value);
    const url = document.getElementById('wish-url').value.trim();
    const priority = document.getElementById('wish-priority').value;

    if (!title || Number.isNaN(price) || price < 0) return;

    await putWishToDB({
      id: Date.now(),
      title,
      price,
      url,
      priority,
      purchased: false
    });

    const updated = await getAllWishesFromDB();
    saveToLocalStorage(updated);
    await renderHome();
  });

  // Керування накопиченою сумою
  const savedInput = document.getElementById('saved-input');
  savedInput.addEventListener('change', async () => {
    savedAmount = Math.max(0, Number(savedInput.value) || 0);
    localStorage.setItem(LS_SAVED_AMOUNT_KEY, String(savedAmount));
    await renderHome();
  });

  document.querySelectorAll('.btn-quick-save').forEach((btn) => {
    btn.addEventListener('click', async () => {
      savedAmount += Number(btn.dataset.add);
      localStorage.setItem(LS_SAVED_AMOUNT_KEY, String(savedAmount));
      await renderHome();
    });
  });

  document.getElementById('btn-reset-savings').addEventListener('click', async () => {
    savedAmount = 0;
    localStorage.setItem(LS_SAVED_AMOUNT_KEY, '0');
    await renderHome();
  });

  // Імпорт з API
  document.getElementById('btn-api-import').addEventListener('click', async () => {
    const statusBox = document.getElementById('api-status');
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const apiWishes = data.slice(0, 6).map((item, idx) => ({
        id: item.id,
        title: item.title.charAt(0).toUpperCase() + item.title.slice(1),
        price: (idx + 1) * 650,
        priority: item.completed ? 'низький' : idx % 2 === 0 ? 'високий' : 'середній',
        url: '',
        purchased: item.completed
      }));
      for (const w of apiWishes) {
        await putWishToDB(w);
      }
      saveToLocalStorage(await getAllWishesFromDB());
      await renderHome();
    } catch (err) {
      statusBox.innerHTML = '<div class="status-message status-error">⚠️ Список бажань недоступний офлайн</div>';
    }
  });
}

// Маршрут 2: Сторінка деталей товару '/wishes/:id' (Варіант 7: price, url, статус)
async function renderWishDetail(params) {
  const appContainer = document.getElementById('app');
  const wishes = await ensureSeedData();
  const wishId = Number(params.id);
  const wish = wishes.find((w) => w.id === wishId);

  if (!wish) {
    renderNotFound();
    return;
  }

  const percent = calcProgress(wish.price, wish.purchased);

  appContainer.innerHTML = `
    <div class="single-page-wrap">
      <article class="detail-card">
        <a href="#/" data-link class="btn-back">← Назад до списку бажань</a>

        <h2>${wish.title}</h2>
        <p class="wish-price">${wish.price} грн</p>

        <div class="detail-meta">
          <span class="wish-priority ${
            wish.priority === 'високий'
              ? 'priority-high'
              : wish.priority === 'середній'
              ? 'priority-medium'
              : 'priority-low'
          }">Пріоритет: ${wish.priority}</span>

          <span class="wish-priority ${wish.purchased ? 'priority-low' : 'priority-medium'}">
            Статус: ${wish.purchased ? '✅ Вже придбано' : '🛒 У планах'}
          </span>
        </div>

        <div class="wish-progress-section">
          <div class="progress-header">
            <span>Прогрес накопичення (${savedAmount} / ${wish.price} грн)</span>
            <span>${percent}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${percent >= 100 ? 'is-complete' : ''}" style="width: ${percent}%"></div>
          </div>
        </div>

        <div class="detail-url-box">
          <strong>Посилання на товар:</strong><br>
          ${
            wish.url
              ? `<a href="${wish.url}" target="_blank" rel="noopener noreferrer">${wish.url}</a>`
              : '<span>Посилання не вказано</span>'
          }
        </div>

        <label class="purchased-checkbox-label">
          <input type="checkbox" id="detail-toggle-purchased" ${wish.purchased ? 'checked' : ''}>
          <span>${wish.purchased ? 'Придбано (зняти позначку)' : 'Позначити товар як придбаний'}</span>
        </label>
      </article>
    </div>
  `;

  document.getElementById('detail-toggle-purchased').addEventListener('change', async () => {
    const updated = { ...wish, purchased: !wish.purchased };
    await putWishToDB(updated);
    saveToLocalStorage(await getAllWishesFromDB());
    await renderWishDetail(params);
  });
}

// Маршрут 3: Сторінка-фільтр куплених товарів '/purchased' (purchased: true)
async function renderPurchased() {
  const appContainer = document.getElementById('app');
  const wishes = await ensureSeedData();
  const purchasedWishes = wishes.filter((w) => w.purchased);
  const purchasedSum = purchasedWishes.reduce((sum, w) => sum + w.price, 0);

  appContainer.innerHTML = `
    <div class="single-page-wrap" style="max-width: 1100px;">
      <section class="wishes-section">
        <div class="section-header-row">
          <h2>✅ Придбані бажання (${purchasedWishes.length})</h2>
          <a href="#/" data-link class="btn-details">← До всіх бажань</a>
        </div>
        <p>Загальна вартість придбаних товарів: <strong>${purchasedSum} грн</strong></p>
        <div id="purchased-grid" class="wishlist-grid"></div>
      </section>
    </div>
  `;

  const grid = document.getElementById('purchased-grid');
  if (purchasedWishes.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <p>Ви ще не позначили жодного товару як придбаний.</p>
        <a href="#/" data-link class="btn-back">Перейти до списку бажань</a>
      </div>
    `;
  } else {
    purchasedWishes.forEach((wish) => grid.appendChild(createWishCardElement(wish)));
    attachCardHandlers(grid, renderPurchased);
  }
}

// Обробка неіснуючого маршруту (сторінка 404)
function renderNotFound() {
  const appContainer = document.getElementById('app');
  appContainer.innerHTML = `
    <div class="single-page-wrap">
      <section class="empty-state">
        <h2>404 — Сторінку не знайдено</h2>
        <p>Запитаний маршрут не існує у застосунку «Список бажань».</p>
        <a href="#/" data-link class="btn-back">🏠 Повернутися на головну</a>
      </section>
    </div>
  `;
}

// Спільний делегований обробник дій усередині карток (чекбокс та видалення)
function attachCardHandlers(container, rerenderCallback) {
  container.addEventListener('change', async (event) => {
    if (!event.target.classList.contains('js-toggle-purchased')) return;
    const card = event.target.closest('.wish-card');
    const id = Number(card.dataset.id);
    const wishes = await getAllWishesFromDB();
    const target = wishes.find((w) => w.id === id);
    if (!target) return;

    await putWishToDB({ ...target, purchased: !target.purchased });
    saveToLocalStorage(await getAllWishesFromDB());
    await rerenderCallback();
  });

  container.addEventListener('click', async (event) => {
    if (!event.target.classList.contains('js-delete-wish')) return;
    const card = event.target.closest('.wish-card');
    const id = Number(card.dataset.id);
    await deleteWishFromDB(id);
    saveToLocalStorage(await getAllWishesFromDB());
    await rerenderCallback();
  });
}

// Головна функція роутера
async function router() {
  const rawHash = location.hash.slice(1);
  const path = rawHash || '/';
  updateActiveNavLink(path);

  const matched = matchRoute(path);
  if (matched) {
    await matched.view(matched.params);
  } else {
    renderNotFound();
  }
}

// Перехоплення кліків за внутрішніми посиланнями з атрибутом data-link
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-link]');
  if (!link) return;

  event.preventDefault();
  const href = link.getAttribute('href');
  if (location.hash !== href) {
    location.hash = href;
  } else {
    router();
  }
});

// Обробка навігації браузера («Назад» / «Вперед» та перше завантаження)
window.addEventListener('hashchange', router);
window.addEventListener('DOMContentLoaded', () => {
  if (!location.hash) {
    location.hash = '#/';
  } else {
    router();
  }
});