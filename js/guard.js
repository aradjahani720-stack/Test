/**
 * Route guard
 * - روی صفحه ثبتنام/ورود: اگر کاربر از قبل لاگین است → مستقیم برو فروشگاه
 * - روی صفحه فروشگاه: اگر لاگین نیست → برگرد به ثبتنام
 */
import { CONFIG } from './config.js';

const path = window.location.pathname;

const isShop = path.endsWith('./shop.html');
const isAuthPage =
  path.endsWith('/index.html') ||
  path.endsWith('/signup.html') ||
  path === '/' ||
  path === '/Test' ||
  path.endsWith('/Test/');

async function checkAuth() {
  const token = localStorage.getItem('token');
  if (!token) return null; // بدون توکن، اصلاً درخواست نفرست

  try {
    const res = await fetch(`${CONFIG.API_BASE.replace(/\/+$/, '')}/api/auth/me`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`, // ✅ توکن واقعی کاربر
      },
    });

    if (!res.ok) {
      // توکن منقضی یا نامعتبر است
      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem('token');
      }
      return null;
    }
    return await res.json().catch(() => null);
  } catch {
    return null; // خطای شبکه → کاربر را بیرون نکن
  }
}

(async () => {
  const user = await checkAuth();

  if (isAuthPage && user) {
    window.location.replace('./shop.html');
    return;
  }

  if (isShop && !user) {
    window.location.replace('./index.html');
    return;
  }

  // کاربر معتبر است → صفحه را نشان بده
  document.documentElement.classList.add('auth-ready');
})();
