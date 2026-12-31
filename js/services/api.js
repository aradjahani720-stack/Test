/**
 * تنها فایل فرانتاند که با بکاند ارتباط دارد.
 * UI از authApi.sendOtp(...) و authApi.verifyOtp(...) استفاده میکند.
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

/** اگر پاسخ شامل کد تایید باشد، در کنسول مرورگر نمایش بده */
function logOtpCode(payload) {
  if (payload?.success === false) return;


function logOtpCode(payload) {
  if (payload?.success === false) return;

  const otpCode =
    payload?.data?.code ??
    payload?.data?.otp ??
    payload?.data?.otpCode ??
    payload?.code ??
    payload?.otp ??
    payload?.otpCode;

  if (otpCode) {
    console.log(
      '%cکد تایید: ' + otpCode,
      'color:#0a0;font-weight:bold;font-size:16px'
    );
  }
}

  const timer = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  try {
    const url = new URL(path, API_BASE_URL).toString();

    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...extraHeaders,
    };

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      credentials: 'include',
      signal: controller.signal,
    });

    // خواندن پاسخ سرور (قبل از استفاده از payload)
    const payload = await response.json().catch(() => null);

    // نمایش پاسخ سرور و کد تایید (در صورت وجود) در کنسول مرورگر
    console.log(`[api] POST ${path} →`, response.status, payload);
    logOtpCode(payload);

    if (!response.ok || !payload?.success) {
      const message =
        payload?.message ||
        `درخواست ناموفق بود (HTTP ${response.status}).`;

      const details = {
        status: response.status,
        code: payload?.code || `HTTP_${response.status}`,
        ...(payload && typeof payload === 'object' ? payload : {}),
      };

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
  sendOtp: async (phone) => {
    const data = await post('/api/auth/send-otp', { phone });
    console.log('[auth] پاسخ send-otp:', data); // در کنسول مرورگر
    logOtpCode({ data });
    return data;
  },

  /** بررسی و تأیید کد یکبارمصرف */
  verifyOtp({ firstName, lastName, phone, code }) {
    return post('/api/auth/verify-otp', {
      firstName,
      lastName,
      phone,
      code,
    });
  },
};
