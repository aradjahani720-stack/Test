/**
 * The ONLY file that talks to the backend.
 * UI code calls authApi.sendOtp(...) and handles an ApiError – it never touches fetch().
 *
 * Backend response shapes:
 *   success → { success: true,  message, data }
 *   failure → { success: false, code, message, ...extra }   (extra: retryAfter, attemptsLeft, fields, codeActive)
 */
import { CONFIG } from '../config.js';

export class ApiError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'ApiError';
    Object.assign(this, details); // code, status, retryAfter, attemptsLeft, fields, codeActive
  }
}

function buildUrl(path) {
  let base = CONFIG.API_BASE.replace(/\/+$/, '');
  let cleanPath = path.startsWith('/') ? path : `/${path}`;

  // اگر base به /api ختم میشود ولی مسیر هم با /api/ شروع میشود،
  // یکی از آنها را حذف کن تا آدرس /api/api/... نشود
  if (base.endsWith('/api') && cleanPath.startsWith('/api/')) {
    base = base.slice(0, -4); // '/api' را از انتهای base بردار
  }

  return `${base}${cleanPath}`;
}


async function post(path, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.REQUEST_TIMEOUT_MS);

  try {
    const token = localStorage.getItem('token');

    const response = await fetch(buildUrl(path), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload?.success) {
      const { message, ...details } = payload ?? {};
      throw new ApiError(message || 'خطای نامشخص از سمت سرور.', {
        status: response.status,
        ...details,
      });
    }
    return payload.data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'AbortError') {
      throw new ApiError('پاسخی از سرور دریافت نشد. دوباره تلاش کنید.', { code: 'TIMEOUT' });
    }
    throw new ApiError('ارتباط با سرور برقرار نشد. اینترنت خود را بررسی کنید.', { code: 'NETWORK' });
  } finally {
    clearTimeout(timer);
  }
}

export const authApi = {
  /** → { expiresIn, resendAfter }  (seconds) */
  sendOtp: (phone) => post('/api/auth/send-otp', { phone }),

  /** → { user, token, isNewUser } */
  verifyOtp: async ({ firstName, lastName, phone, code }) => {
    const data = await post('/api/auth/verify-otp', { firstName, lastName, phone, code });
    if (data?.token) {
      localStorage.setItem('token', data.token);
    }
    return data;
  },
};
