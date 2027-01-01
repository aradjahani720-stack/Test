/**
 * RegistrationFlow = the controller of the whole page.
 */
import { CONFIG } from '../config.js';
import { authApi, ApiError } from '../services/api.js';
import { validateName, validatePhone } from '../utils/validators.js';
import { digitsOnly, normalizeName, maskPhone, formatClock } from '../utils/text.js';
import { OtpInput } from '../ui/otpInput.js';
import { Countdown } from '../ui/countdown.js';
import { setButtonLoading } from '../ui/loading.js';
import { showToast } from '../ui/toast.js';

const $ = (id) => document.getElementById(id);

/** مسیر امن و نسبی، مستقل از <base> و اسلش آخر */
function appUrl(file) {
  const p = window.location.pathname;
  const dir = p.substring(0, p.lastIndexOf('/') + 1);
  return dir + file;
}

export class RegistrationFlow {
  constructor() {
    this.state = { step: 1, firstName: '', lastName: '', phone: '', busy: false };

    this.el = {
      detailsForm: $('detailsForm'),
      otpForm: $('otpForm'),
      successView: $('successView'),
      sendBtn: $('sendBtn'),
      verifyBtn: $('verifyBtn'),
      resendBtn: $('resendBtn'),
      editPhoneBtn: $('editPhoneBtn'),
      maskedPhone: $('maskedPhone'),
      otpMsg: $('otpMsg'),
      timer: $('timer'),
      stepLabel: $('stepLabel'),
      progress: $('progress'),
    };

    // فرمها را از اعتبارسنجی و ارسال نیتیو مرورگر خارج کن
    if (this.el.detailsForm) this.el.detailsForm.noValidate = true;
    if (this.el.otpForm) this.el.otpForm.noValidate = true;

    // اگر یکی از فرمهای اصلی در صفحه نیست، کاری نکن (جلوگیری از خطای null)
    if (!this.el.detailsForm || !this.el.otpForm) {
      console.warn('[RegistrationFlow] فرمهای ثبتنام در صفحه پیدا نشد.');
      return;
    }

    this.fields = {
      firstName: this.#field('firstName'),
      lastName: this.#field('lastName'),
      phone: this.#field('phone'),
    };

    this.otp = new OtpInput($('otpGroup'), {
      length: CONFIG.OTP_LENGTH,
      onChange: () => this.#syncVerifyButton(),
      onComplete: () => this.#submitOtp(),
    });

    this.timer = new Countdown({
      onTick: (left) => this.#renderTimer(left),
      onComplete: () => this.#onTimerEnd(),
    });

    this.#bindEvents();
  }

  /* ================= wiring ================= */

  #field(name) {
    return {
      wrap: $(`${name}Field`),
      input: $(name),
      msg: $(`${name}Msg`),
    };
  }

  #bindEvents() {
    // جلوی ارسال نیتیو فرمها را در هر صورت بگیر
    this.el.detailsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.#submitDetails();
    });

    this.el.otpForm.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.#submitOtp();
    });

    this.el.resendBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.#requestCode({ from: 'resend' });
    });
    this.el.editPhoneBtn.addEventListener('click', (e) => {
      e.preventDefault();
      this.#editPhone();
    });

    const { firstName, lastName, phone } = this.fields;

    phone.input.addEventListener('input', () => {
      phone.input.value = digitsOnly(phone.input.value).slice(0, 11);
      if (phone.wrap.classList.contains('is-invalid')) this.#validateField('phone');
    });

    [firstName, lastName, phone].forEach(({ input }, i) => {
      const name = ['firstName', 'lastName', 'phone'][i];
      input.addEventListener('blur', () => input.value && this.#validateField(name));
      if (name !== 'phone') {
        input.addEventListener('input', () => {
          if (this.fields[name].wrap.classList.contains('is-invalid')) this.#validateField(name);
        });
      }
    });
  }

  /* ================= validation ================= */

  #validateField(name) {
    const { input } = this.fields[name];
    const error =
      name === 'phone'
        ? validatePhone(input.value)
        : validateName(input.value, name === 'firstName' ? 'نام' : 'نام خانوادگی');
    this.#setFieldError(name, error);
    return !error;
  }

  #setFieldError(name, error) {
    const { wrap, input, msg } = this.fields[name];
    wrap.classList.remove('is-invalid');
    if (error) {
      void wrap.offsetWidth;
      wrap.classList.add('is-invalid');
    }
    input.setAttribute('aria-invalid', String(Boolean(error)));
    msg.textContent = error;
  }

  /* ================= step 1 ================= */

  async #submitDetails() {
    if (this.state.busy) return;

    const results = ['firstName', 'lastName', 'phone'].map((n) => [n, this.#validateField(n)]);
    const firstInvalid = results.find(([, ok]) => !ok);
    if (firstInvalid) {
      this.fields[firstInvalid[0]].input.focus();
      return;
    }

    this.state.firstName = normalizeName(this.fields.firstName.input.value);
    this.state.lastName = normalizeName(this.fields.lastName.input.value);
    this.state.phone = this.fields.phone.input.value;

    await this.#requestCode({ from: 'details' });
  }

  async #requestCode({ from }) {
    if (this.state.busy) return;
    const button = from === 'details' ? this.el.sendBtn : this.el.resendBtn;

    this.#setBusy(true, button, 'در حال ارسال…');
    try {
      const { resendAfter } = await authApi.sendOtp(this.state.phone);
      this.#openOtpStep(resendAfter);
      showToast('کد تایید پیامک شد.', 'success');
    } catch (err) {
      this.#handleSendError(err);
    } finally {
      this.#setBusy(false, button);
    }
  }

  #handleSendError(err) {
    if (!(err instanceof ApiError)) throw err;

    if (err.fields) {
      Object.entries(err.fields).forEach(([name, message]) => this.fields[name] && this.#setFieldError(name, message));
      showToast(err.message, 'error');
      return;
    }

    if (err.code === 'RATE_LIMITED' && err.retryAfter) {
      this.#openOtpStep(err.retryAfter, { inputsEnabled: Boolean(err.codeActive) });
      showToast(
        err.codeActive ? 'کد قبلی هنوز معتبر است. همان را وارد کنید.' : err.message,
        err.codeActive ? 'info' : 'error',
      );
      return;
    }

    showToast(err.message, 'error');
  }

  /* ================= step 2 ================= */

  #openOtpStep(seconds, { inputsEnabled = true } = {}) {
    this.el.maskedPhone.textContent = maskPhone(this.state.phone);
    this.el.otpMsg.textContent = inputsEnabled ? '' : 'کد قبلی باطل شده است. پس از پایان زمان، کد جدید دریافت کنید.';
    this.otp.clear();
    this.otp.setDisabled(!inputsEnabled);
    this.#goTo(2);
    this.timer.start(seconds);
    this.#syncVerifyButton();
    if (inputsEnabled) this.otp.focus(0);
  }

  #renderTimer(left) {
    this.el.timer.textContent = formatClock(left);
    this.el.resendBtn.disabled = left > 0;
  }

  #onTimerEnd() {
    this.otp.setDisabled(true);
    this.el.verifyBtn.disabled = true;
    this.el.otpMsg.textContent = 'مهلت وارد کردن کد تمام شد. کد جدید دریافت کنید.';
    this.el.resendBtn.focus();
  }

  #editPhone() {
    this.timer.stop();
    this.otp.clear();
    this.#goTo(1);
    this.fields.phone.input.focus();
    this.fields.phone.input.select();
  }

  #syncVerifyButton() {
    this.el.verifyBtn.disabled = !this.otp.isComplete || this.state.busy;
  }

  async #submitOtp() {
    if (this.state.busy || !this.otp.isComplete) return;

    this.el.otpMsg.textContent = '';
    this.#setBusy(true, this.el.verifyBtn, 'در حال بررسی…');
    this.otp.setDisabled(true);

    try {
      const { user, token, isNewUser } = await authApi.verifyOtp({
        firstName: this.state.firstName,
        lastName: this.state.lastName,
        phone: this.state.phone,
        code: this.otp.value,
      });
      this.timer.stop();
      localStorage.setItem('token', token);
      this.#showSuccess(user, isNewUser);
    } catch (err) {
      this.#handleVerifyError(err);
    } finally {
      this.#setBusy(false, this.el.verifyBtn);
      this.#syncVerifyButton();
    }
  }

  #handleVerifyError(err) {
    if (!(err instanceof ApiError)) throw err;
    this.el.otpMsg.textContent = err.message;
    showToast(err.message, 'error');

    switch (err.code) {
      case 'OTP_INVALID':
        this.otp.setDisabled(false);
        this.otp.clear();
        this.otp.setInvalid(true);
        this.otp.focus(0);
        break;
      case 'OTP_LOCKED':
      case 'OTP_EXPIRED':
        this.otp.setDisabled(true);
        break;
      default:
        this.otp.setDisabled(false);
        this.otp.focus(this.otp.value.length - 1);
    }
  }

  /* ================= step 3 ================= */

  #showSuccess(user, isNewUser) {
    $('successTitle').textContent = `${isNewUser ? 'خوش آمدید' : 'خوش برگشتید'}، ${user.firstName}!`;
    $('successText').textContent = isNewUser
      ? 'حساب شما ساخته شد و وارد شدهاید.'
      : 'با موفقیت وارد حساب خود شدید.';
    this.#goTo(3);
    showToast(isNewUser ? 'ثبتنام با موفقیت انجام شد.' : 'ورود با موفقیت انجام شد.', 'success');

    setTimeout(() => {
      window.location.replace(appUrl('shop.html'));
    }, 1500);
  }

  /* ================= generic UI helpers ================= */

  #goTo(step) {
    const changed = this.state.step !== step;
    this.state.step = step;
    const views = { 1: this.el.detailsForm, 2: this.el.otpForm, 3: this.el.successView };
    Object.entries(views).forEach(([n, view]) => {
      view.hidden = Number(n) !== step;
      view.classList.remove('is-entering');
    });
    if (changed) {
      void views[step].offsetWidth;
      views[step].classList.add('is-entering');
    }

    const shown = Math.min(step, 2);
    this.el.progress.setAttribute('aria-valuenow', String(shown));
    this.el.progress.children[1].classList.toggle('is-done', step >= 2);
    this.el.stepLabel.textContent = step === 3 ? 'تکمیل شد' : `مرحله ${shown === 1 ? '۱' : '۲'} از ۲`;
  }

  #setBusy(busy, button, busyLabel) {
    this.state.busy = busy;
    setButtonLoading(button, busy, busyLabel);
  }
}
