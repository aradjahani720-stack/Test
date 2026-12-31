/**
 * Route guard
 * - روی صفحه ثبتنام: اگر کاربر از قبل لاگین است → مستقیم برو فروشگاه
 * - روی صفحه فروشگاه: اگر لاگین نیست → برگرد به ثبتنام
 */
const path = window.location.pathname;

const TOKEN_KEYS = ['token', 'authToken', 'accessToken', 'jwt', 'kafsh_token'];

function getStoredToken() {
  for (const key of TOKEN_KEYS) {
    const value = localStorage.getItem(key);
    if (value) return value;
  }
  return null;
}

async function checkAuth() {
  try {
    const token = getStoredToken();

    if (!token) {
      console.warn('[guard] توکنی در localStorage یافت نشد.');
    }

    const res = await fetch('https://test-aq1b.onrender.com/api/auth/verify-otp', {
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });

    // لاگ وضعیت HTTP در کنسول مرورگر
    console.log('[guard] وضعیت پاسخ verify:', res.status, res.statusText);

    if (!res.ok) {
      console.warn('[guard] verify ناموفق بود:', res.status);
      return null;
    }

    const data = await res.json().catch(() => ({}));

    // نمایش پاسخ سرور در کنسول مرورگر
    console.log('[guard] نتیجهٔ verify:', data);

    // اگر سرور صریحاً لاگیننشده اعلام کرد
    if (data.authenticated === false || data.success === false) {
      console.warn('[guard] کاربر لاگین نیست:', data);
      return null;
    }

    // شکلهای مختلف پاسخ سرور
    return data.user || data;
  } catch (err) {
    console.warn('[guard] خطا در verify:', err);
    return null;
  }
}

(async () => {
  console.log('[guard] شروع بررسی احراز هویت، مسیر:', path);

  const user = await checkAuth();
  console.log('[guard] کاربر شناساییشده:', user);

  const isShop = path.endsWith('/shop.html');
  const isAuthPage =
    path.endsWith('/') ||
    path.endsWith('/index.html') ||
    path.endsWith('/signup.html');

  if (isAuthPage && user) {
    console.log('[guard] کاربر لاگین است → انتقال به فروشگاه');
    window.location.replace(new URL('./shop.html', window.location.href));
    return;
  }

  if (isShop && !user) {
    console.warn('[guard] کاربر لاگین نیست → انتقال به صفحهٔ ورود');
    window.location.replace(new URL('./index.html', window.location.href));
    return;
  }

  // کاربر معتبر است (یا صفحهی عمومی) → صفحه را نشان بده
  document.documentElement.classList.add('auth-ready');
})();
