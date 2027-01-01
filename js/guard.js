import { authApi, ApiError } from './services/api.js';
import { config } from './config.js';

function appUrl(file) {
  const p = window.location.pathname;
  const dir = p.substring(0, p.lastIndexOf('/') + 1);
  return dir + file;
}

function getToken() {
  return localStorage.getItem('token');
}

function clearToken() {
  localStorage.removeItem('token');
}

function isAuthPage(path) {
  return (
    path.endsWith('/index.html') ||
    path.endsWith('/signup.html') ||
    path === '/Test' ||
    path.endsWith('/Test/')
  );
}

export function guard() {
  const path = window.location.pathname;
  const token = getToken();
  const authPage = isAuthPage(path);

  // صفحههای ورود/ثبتنام: اگر توکن معتبر هست، برو به فروشگاه
  if (authPage) {
    if (!token) return;
    verify(token, true);
    return;
  }

  // صفحههای محافظتشده (shop.html ...):
  // بدون توکن → برو به ورود
  if (!token) {
    window.location.replace(appUrl('index.html'));
    return;
  }

  verify(token, false);
}

async function verify(token, fromAuthPage) {
  try {
    await authApi.me(); // هدر Authorization: Bearer <token> داخل api.js اضافه میشود

    // توکن معتبر است
    if (fromAuthPage) {
      window.location.replace(appUrl('shop.html'));
    }
  } catch (err) {
    // فقط خطای احراز هویت → خروج
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      clearToken();
      if (!fromAuthPage) {
        window.location.replace(appUrl('index.html'));
      }
      return;
    }

    // خطای شبکه، تایماوت یا 5xx (cold start رندر) →
    // توکن را نگه دار، کاربر را بیرون نکن، فقط برای امتحان بعدی صبر کن
    console.warn('[guard] بررسی توکن انجام نشد (شبکه/تایماوت):', err?.code || err?.message);
  }
}

// اختیاری: هر ۵ دقیقه یک بار بیسروصدا بررسی کن،
// و فقط اگر قطعاً 401 بود خارج شو
setInterval(() => {
  const token = getToken();
  if (!token) return;
  verify(token, false);
}, 5 * 60 * 1000);
