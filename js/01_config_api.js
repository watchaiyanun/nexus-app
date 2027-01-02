/**
 * js/01_config_api.js
 * ศูนย์กลางตั้งค่า API, State กลาง และตัวส่งคำขอที่ไม่ติด CORS (วางบน GitHub เท่านั้น)
 */
window.NEXUS = window.NEXUS || {};

NEXUS.CONFIG = {
  APP_VERSION: '2.0.0',
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxo1Cs9Ig2JuQiOmCFj1zZwKwg9HbzHBPn9HdWV5vrIHEBDkvnKfK-3TbvAnL7KkeItXA/exec',
  MAX_UPLOAD_MB: 15,
  API_TIMEOUT_MS: 25000,
  STORAGE_KEY_TOKEN: 'nexus_auth_token',
  STORAGE_KEY_THEME: 'nexus_theme_mode'
};

NEXUS.STATE = {
  currentUser: null,
  impersonatedUser: null,
  vaultItems: [],
  portfolioItems: [],
  usersList: [],
  settings: {
    checklist: [],
    workCategories: [],
    personalCategories: [],
    uiPrefs: { theme: 'light' }
  },
  activeTab: 'home'
};

NEXUS.API = {
  getToken() {
    return localStorage.getItem(NEXUS.CONFIG.STORAGE_KEY_TOKEN) || '';
  },

  setToken(token) {
    if (token) {
      localStorage.setItem(NEXUS.CONFIG.STORAGE_KEY_TOKEN, token);
    } else {
      localStorage.removeItem(NEXUS.CONFIG.STORAGE_KEY_TOKEN);
      localStorage.removeItem('nexus_token'); // ล้าง legacy key จากโมดูลเดิม
    }
  },

  async call(action, payload = {}, options = {}) {
    const url = NEXUS.CONFIG.GAS_API_URL;
    const timeoutMs = Number(options.timeoutMs || NEXUS.CONFIG.API_TIMEOUT_MS || 25000);
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timerId = null;

    if (controller && timeoutMs > 0) {
      timerId = setTimeout(() => controller.abort(), timeoutMs);
    }

    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          action: action,
          token: this.getToken(),
          payload: payload
        })
      });
    } catch (err) {
      if (err && err.name === 'AbortError') {
        throw new Error('หมดเวลาเชื่อมต่อเซิร์ฟเวอร์ (Timeout) กรุณาลองใหม่อีกครั้ง');
      }
      throw err;
    } finally {
      if (timerId) clearTimeout(timerId);
    }

    if (!res.ok) {
      throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ' + res.status + ')');
    }

    const data = await res.json();
    if (!data.ok) {
      if (data.code === 'UNAUTHORIZED') {
        this.setToken('');
        if (NEXUS.AUTH && typeof NEXUS.AUTH.showLoginModal === 'function') {
          NEXUS.AUTH.showLoginModal();
        }
      }
      throw new Error(data.error || 'เกิดข้อผิดพลาดจากระบบหลังบ้าน');
    }
    return data;
  },

  fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const sizeMB = file.size / (1024 * 1024);
      if (sizeMB > NEXUS.CONFIG.MAX_UPLOAD_MB) {
        return reject(new Error('ไฟล์มีขนาดเกิน ' + NEXUS.CONFIG.MAX_UPLOAD_MB + ' MB'));
      }
      const reader = new FileReader();
      reader.onload = () => {
        const raw = String(reader.result || '');
        const base64 = raw.includes(',') ? raw.split(',')[1] : raw;
        resolve({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data: base64
        });
      };
      reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
      reader.readAsDataURL(file);
    });
  }
};
