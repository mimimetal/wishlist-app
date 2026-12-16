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

function saveToLocalStorage(items) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(items));
  } catch (error) {
    console.error('Помилка запису в localStorage:', error);
  }
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (error) {
    console.error('Пошкоджені дані в localStorage:', error);
    return [];
  }
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error('Ваш браузер не підтримує IndexedDB'));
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
    request.onerror = () => reject(request.error || new Error('Не вдалося відкрити IndexedDB'));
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

const WishItem = {
  props: {
    id: { type: Number, required: true },
    itemTitle: { type: String, required: true },
    price: { type: Number, required: true },
    priority: { type: String, required: true },
    url: { type: String, default: '' },
    purchased: { type: Boolean, default: false },
    savedAmount: { type: Number, default: 0 }
  },
  emits: ['toggle', 'remove'],
  computed: {
    priorityBadgeClass() {
      if (this.priority === 'високий') return 'priority-high';
      if (this.priority === 'середній') return 'priority-medium';
      return 'priority-low';
    },
    // Розрахунок відсотка накопичення для прогрес-бару (Практична №12)
    progressPercent() {
      if (this.purchased || this.price <= 0) return 100;
      const ratio = (Math.max(0, this.savedAmount) / this.price) * 100;
      return Math.min(100, Math.round(ratio));
    },
    isReadyToBuy() {
      return !this.purchased && this.progressPercent >= 100;
    }
  },
  template: `
    <article
      class="wish-card"
      :class="{
        'priority-high': priority === 'високий',
        'is-purchased': purchased
      }"
      :data-priority="priority"
    >
      <h3>{{ itemTitle }}</h3>
      <p class="wish-price">{{ price }} грн</p>

      <!-- Прогрес-бар «Накопичено на купівлю» із плавним CSS transition -->
      <div class="wish-progress-section">
        <div class="progress-header">
          <span>Накопичено: {{ progressPercent }}%</span>
          <span v-if="isReadyToBuy" class="progress-ready-badge">Можна купувати!</span>
        </div>
        <div class="progress-track">
          <div
            class="progress-fill"
            :class="{ 'is-complete': progressPercent >= 100 }"
            :style="{ width: progressPercent + '%' }"
          ></div>
        </div>
      </div>

      <a v-if="url" :href="url" target="_blank" rel="noopener noreferrer" class="wish-link">
        🔗 Переглянути в магазині
      </a>

      <span class="wish-priority" :class="priorityBadgeClass">
        Пріоритет: {{ priority }}
      </span>

      <label class="purchased-checkbox-label">
        <input
          type="checkbox"
          :checked="purchased"
          @change="$emit('toggle', id)"
        >
        <span>{{ purchased ? 'Придбано' : 'Позначити як придбане' }}</span>
      </label>

      <button type="button" class="btn-delete" @click="$emit('remove', id)">
        🗑️ Видалити
      </button>
    </article>
  `
};

const app = Vue.createApp({
  components: {
    WishItem
  },
  data() {
    const storedSavings = Number(localStorage.getItem(LS_SAVED_AMOUNT_KEY));
    return {
      wishes: [],
      savedAmount: !Number.isNaN(storedSavings) && storedSavings > 0 ? storedSavings : 2500,
      newTitle: '',
      newPrice: null,
      newUrl: '',
      newPriority: 'середній',
      isLoading: false,
      errorMessage: '',
      infoMessage: ''
    };
  },
  watch: {
    savedAmount(newVal) {
      const safeVal = Math.max(0, Number(newVal) || 0);
      localStorage.setItem(LS_SAVED_AMOUNT_KEY, String(safeVal));
    }
  },
  computed: {
    totalPrice() {
      return this.wishes.reduce((sum, item) => sum + item.price, 0);
    },
    purchasedCount() {
      return this.wishes.filter(item => item.purchased).length;
    },
    overallPercent() {
      if (this.totalPrice <= 0) return 100;
      const ratio = (Math.max(0, Number(this.savedAmount) || 0) / this.totalPrice) * 100;
      return Math.min(100, Math.round(ratio));
    }
  },
  async mounted() {
    await this.initStorage();
  },
  methods: {
    addSavings(amount) {
      this.savedAmount = (Number(this.savedAmount) || 0) + amount;
    },
    resetSavings() {
      this.savedAmount = 0;
    },
    async initStorage() {
      this.isLoading = true;
      this.errorMessage = '';

      try {
        let dbItems = await getAllWishesFromDB();
        const isMigrated = localStorage.getItem(LS_MIGRATED_KEY) === 'true';

        if (dbItems.length === 0 && !isMigrated) {
          const legacyItems = loadFromLocalStorage();
          const sourceItems = legacyItems.length > 0 ? legacyItems : DEFAULT_WISHES;

          for (const item of sourceItems) {
            await putWishToDB(item);
          }

          localStorage.setItem(LS_MIGRATED_KEY, 'true');
          saveToLocalStorage(sourceItems);
          dbItems = await getAllWishesFromDB();

          if (legacyItems.length > 0) {
            this.infoMessage = 'Дані успішно перенесено з localStorage до IndexedDB';
          }
        }

        this.wishes = dbItems;
      } catch (error) {
        this.errorMessage = 'Локальна база даних IndexedDB недоступна (можливо, увімкнено приватний режим).';
        console.error('Помилка відкриття IndexedDB:', error);
        this.wishes = loadFromLocalStorage();
      } finally {
        this.isLoading = false;
      }
    },

    async addWish() {
      if (!this.newTitle || this.newPrice === null || this.newPrice < 0) return;

      const newItem = {
        id: Date.now(),
        title: this.newTitle,
        price: Number(this.newPrice),
        priority: this.newPriority,
        url: this.newUrl || '',
        purchased: false
      };

      try {
        await putWishToDB(newItem);
        this.wishes = await getAllWishesFromDB();
        saveToLocalStorage(this.wishes);
        this.infoMessage = '';
      } catch (error) {
        this.errorMessage = 'Не вдалося зберегти бажання у IndexedDB.';
        console.error(error);
      }

      this.newTitle = '';
      this.newPrice = null;
      this.newUrl = '';
      this.newPriority = 'середній';
    },

    async toggleWish(id) {
      const target = this.wishes.find(item => item.id === id);
      if (!target) return;

      const updatedItem = { ...target, purchased: !target.purchased };

      try {
        await putWishToDB(updatedItem);
        this.wishes = await getAllWishesFromDB();
        saveToLocalStorage(this.wishes);
      } catch (error) {
        this.errorMessage = 'Не вдалося оновити статус товару в IndexedDB.';
        console.error(error);
      }
    },

    async removeWish(id) {
      try {
        await deleteWishFromDB(id);
        this.wishes = await getAllWishesFromDB();
        saveToLocalStorage(this.wishes);
      } catch (error) {
        this.errorMessage = 'Не вдалося видалити запис із IndexedDB.';
        console.error(error);
      }
    },

    async loadFromAPI() {
      this.isLoading = true;
      this.errorMessage = '';
      this.infoMessage = '';

      try {
        const response = await fetch(API_URL);
        if (!response.ok) {
          throw new Error(`HTTP статус: ${response.status}`);
        }
        const data = await response.json();

        const apiItems = data.slice(0, 6).map((item, index) => ({
          id: item.id,
          title: item.title.charAt(0).toUpperCase() + item.title.slice(1),
          price: (index + 1) * 650,
          priority: item.completed ? 'низький' : (index % 2 === 0 ? 'високий' : 'середній'),
          url: '',
          purchased: item.completed
        }));

        for (const item of apiItems) {
          await putWishToDB(item);
        }

        this.wishes = await getAllWishesFromDB();
        saveToLocalStorage(this.wishes);
      } catch (error) {
        this.errorMessage = 'Список бажань недоступний офлайн';
        console.error('Помилка API:', error);
      } finally {
        this.isLoading = false;
      }
    }
  }
});

app.mount('#app');