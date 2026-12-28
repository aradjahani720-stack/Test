
 * The ONLY file that talks to the backend.
 * UI code calls authApi.sendOtp(...) and handles an ApiError – it never touches fetch().
 *
 * Backend response shapes:
 *   success → { success: true,  message, data }
 *   failure → { success: false, code, message, ...extra }
 */

// آدرس دقیق سرور رندر بدون اسلش انتهایی
const API_BASE_URL = 'https://test-aq1b.onrender.com';
const REQUEST_TIMEOUT_MS = 15000; // مهلت انتظار ۱۵ ثانیه

export class ApiError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ApiError';
    Object.assign(this, details); // code, status, retryAfter, attemptsLeft, fields, codeActive
  }
}

async function post(path, body, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  // دریافت توکن از localStorage (در صورت وجود)
  const token =
    localStorage.getItem('token') ||
    localStorage.getItem('authToken') ||
    localStorage.getItem('accessToken');

  try {
    // ترکیب دقیق آدرس رندر با مسیر روت (جلوگیری از دو اسلش //)
    const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}), // اصلاح فرمت استاندارد توکن
        ...extraHeaders,
      },
      body: JSON.stringify(body),
      credentials: 'include', // اتصال کراس‌اوریجین به Render
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload?.success) {
      const { message, code, ...details } = payload ?? {};
      throw new ApiError(message || 'خطای نامشخص از سمت سرور.', {
        status: response.status,
        code: code || `HTTP_${response.status}`,
        ...details,
      });
    }

    return payload.data;
  } catch (err) {
    if (err instanceof ApiError) throw err;

    if (err.name === 'AbortError' || err.code === 20) {
      throw new ApiError('پاسخی از سرور دریافت نشد. زمان درخواست به پایان رسید.', { code: 'TIMEOUT' });
    }

    throw new ApiError('ارتباط با سرور برقرار نشد. اینترنت خود را بررسی کنید.', { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }
}

export const authApi = {
  /** → { expiresIn, resendAfter }  (ارسال کد پیامکی) */
  sendOtp: (phone) => post('/api/auth/send-otp', { phone }),

  /** → { user, token, isNewUser }  (بررسی و تایید کد پیامکی) */
  verifyOtp: ({ firstName, lastName, phone, code }) =>
    post('/api/auth/verify', { firstName, lastName, phone, code }),
}; جوری تنظیم کن که کد به کنسول بیاد نه به رندر و کد اصلاح شده رو برام بفرطست 
