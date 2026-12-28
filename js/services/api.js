/**
 * تنها فایل فرانت‌اند که با بک‌اند ارتباط دارد.
 * کد رابط کاربری از authApi.sendOtp(...) استفاده می‌کند
 * و خطاهای ApiError را مدیریت می‌کند؛ مستقیم fetch صدا نمی‌زند.
 *
 * پاسخ موفق:
 *   { success: true, message, data }
 *
 * پاسخ ناموفق:
 *   { success: false, code, message, ...extra }
 */

// آدرس سرور رندر، بدون اسلش انتهایی
const API_BASE_URL = 'https://test-aq1d.onrender.com';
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
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...extraHeaders,
      },
      body: JSON.stringify(body),
      credentials: 'include',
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
    if (err instanceof ApiError) {
      throw err;
    }

    if (err?.name === 'AbortError' || err?.code === 20) {
      throw new ApiError(
        'پاسخی از سرور دریافت نشد. زمان درخواست به پایان رسید.',
        { code: 'TIMEOUT' }
      );
    }

    throw new ApiError(
      'ارتباط با سرور برقرار نشد. اینترنت خود را بررسی کنید.',
      { code: 'NETWORK' }
    );
  } finally {
    clearTimeout(timer);
  }
}

export const authApi = {
  /** ارسال کد یک‌بارمصرف */
  sendOtp: (phone) =>
    post('/api/auth/send-otp', { phone }),

  /** بررسی و تأیید کد یک‌بارمصرف */
  verifyOtp: ({ firstName, lastName, phone, code }) =>
    post('/api/auth/verify', {
      firstName,
      lastName,
      phone,
      code,
    }),
};
