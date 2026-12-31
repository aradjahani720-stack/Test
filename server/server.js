/**
 * Composition root: the ONLY place where concrete implementations are chosen and wired together.
 *
 *   env -> store (Redis | memory) -.
 *   env -> sms driver ------------+
 *   env -> user repository (SQLite)+-> otpService -.
 *   env -> token service ----------+              +-> authService -> controller -> routes -> app
 */
import cors from 'cors';
import { env } from './config/env.js';
import { createStore } from './store/index.js';
import { createSmsDriver } from './sms/index.js';
import { createUserRepository } from './repositories/userRepository.js';
import { createOrderRepository } from './repositories/orderRepository.js';
import { createOtpService } from './services/otpService.js';
import { createTokenService } from './services/tokenService.js';
import { createAuthService } from './services/authService.js';
import { createOrderService } from './services/orderService.js';
import { createApp } from './app.js';

const store = await createStore(env.redisUrl);
const sms = createSmsDriver(env);
const userRepo = createUserRepository(env.dbPath);
const orderRepo = createOrderRepository({ db: userRepo.db });
orderRepo.init();

const otpService = createOtpService({ store, sms, config: env.otp });
const tokenService = createTokenService({
  secret: env.jwt.secret, // در Render متغیر JWT_SECRET را تنظیم کنید
  expiresInSeconds: env.jwt.expiresInSeconds,
});
const authService = createAuthService({ otpService, userRepo, tokenService });
const orderService = createOrderService({ orderRepository: orderRepo });

const app = createApp({
  otpService,
  authService,
  userRepository: userRepo,
  orderService,
  tokenService,
  config: env,
});

// CORS باید بعد از ساختهشدن app اضافه شود.
app.use(cors({
  origin: 'https://aradjahani720-stack.github.io',
  credentials: true,
}));

const server = app.listen(env.port, () => {
  console.info(`Shoe store auth running -> http://localhost:${env.port}`);
});

// جلوگیری از بستهشدن بیدلیل پروسه (مثلاً روی برخی پلتفرمها).
setInterval(() => {}, 1000 * 60 * 60);

// خاموشی نرم (Docker / PM2 سیگنال SIGTERM میفرستند).
const shutdown = async () => {
  server.close(async () => {
    await store.close();
    userRepo.close();
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
