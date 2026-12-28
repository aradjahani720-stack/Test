/**
 * تنها فایل فرانت‌اند که با بک‌اند ارتباط دارد.
 * UI از authApi.sendOtp(...) و authApi.verifyOtp(...) استفاده می‌کند.
 *
 * پاسخ موفق:  { success: true, message, data }
 * پاسخ ناموفق: { success: false, code, message, ...extra }
 */

const API_BASE_URL = 'https://test-aq1b.onrender.com';
const REQUEST_TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ApiError';
    Object.assign(this, details);
  }
}

async function post(path, body, extraHeaders = {}) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS
  );

  try {
    const url = new URL(path, API_BASE_URL).toString();

    // توکن را فقط در محیط مرورگر می‌خوانیم.
    const token =
      typeof window !== 'undefined'
        ? (
            localStorage.getItem('token') ||
            localStorage.getItem('authToken') ||
            localStorage.getItem('accessToken')
          )
        : null;

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...extraHeaders,
    };

    // توکن واقعی را می‌فرستیم؛ مقدار ثابت و ساختگی استفاده نمی‌کنیم.
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: 'include',
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload?.success) {
      const message =
        payload?.message || `درخواست ناموفق بود (HTTP ${response.status}).`;

      const details = {
        status: response.status,
        code: payload?.code || `HTTP_${response.status}`,
        ...(payload && typeof payload === 'object' ? payload : {}),
      };

      // برای خطایابی در کنسول مرورگر؛ اطلاعات حساس را لاگ نکن.
      console.error('[API Error]', {
        url,
        status: response.status,
        code: details.code,
        message,
      });

      throw new ApiError(message, details);
    }

    return payload.data;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }

    if (err?.name === 'AbortError' || err?.code === 20) {
      const error = new ApiError(
        'پاسخی از سرور دریافت نشد؛ زمان درخواست به پایان رسید.',
        { code: 'TIMEOUT' }
      );
      console.error('[API Error]', error.message);
      throw error;
    }

    const error = new ApiError(
      'ارتباط با سرور برقرار نشد. تنظیمات سرور، CORS و اتصال اینترنت را بررسی کنید.',
      { code: 'NETWORK', cause: err }
    );

    console.error('[API Error]', err);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export const authApi = {
  /** ارسال کد یک‌بارمصرف */
  sendOtp(phone) {
    return post('/api/auth/send-otp', { phone });
  },

  /** بررسی و تأیید کد یک‌بارمصرف */
  verifyOtp({ firstName, lastName, phone, code }) {
    return post('/api/auth/verify', {
      firstName,
      lastName,
      phone,
      code,
    });
  },
};
