import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { sql } from 'drizzle-orm';
import { MulterError } from 'multer';
import { authRouter, loadViewer, requireUser } from './auth.js';
import type { Env } from './config.js';
import type { Database } from './db.js';
import { HttpError } from './http.js';
import { createDelivery } from './mail.js';
import type { Deliver } from './mail.js';
import { moderationRouter } from './moderation.js';
import { activities, impact, requestsRouter } from './requests.js';

export function createApp(db: Database, env: Env, deliver: Deliver = createDelivery(env)) {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY_HOPS ? env.TRUST_PROXY_HOPS : false);
  app.disable('x-powered-by');
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      'img-src': ["'self'", 'data:', 'blob:'],
      'script-src': ["'self'"],
      'connect-src': ["'self'"],
      'upgrade-insecure-requests': env.NODE_ENV === 'production' ? [] : null,
    } },
    strictTransportSecurity: env.NODE_ENV === 'production' ? undefined : false,
    referrerPolicy: { policy: 'no-referrer' },
  }));

  const api = express.Router();
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.get('/health', async (_req, res) => {
    try {
      await db.execute(sql`select 1 from requests limit 1`);
      res.json({ status: 'ok' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });

  api.use(rateLimit({
    windowMs: 60_000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many requests. Try again in a minute.' },
  }));
  const mutationLimit = rateLimit({
    windowMs: 60_000, limit: 55, standardHeaders: 'draft-8', legacyHeaders: false,
    keyGenerator: (req) => req.viewer?.id ?? ipKeyGenerator(req.ip ?? req.socket.remoteAddress ?? '127.0.0.1'),
    message: { error: 'Please wait a minute before trying that again.' },
  });
  api.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('origin') !== env.APP_ORIGIN) return next(new HttpError(403, 'This action requires a same-origin request.'));
    return next();
  });
  api.use(express.json({ limit: '32kb' }), cookieParser());
  api.use(async (req, _res, next) => { await loadViewer(req, db, env); next(); });
  api.use((req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    return mutationLimit(req, res, next);
  });

  api.use('/auth', authRouter(db, env, deliver));
  api.use('/requests', requestsRouter(db));
  api.use('/reports', moderationRouter(db));
  api.get('/activities', async (req, res) => res.json({ items: await activities(db, requireUser(req).id) }));
  api.get('/impact', async (_req, res) => res.json(await impact(db)));
  api.use((_req, _res, next) => next(new HttpError(404, 'API route not found.')));
  api.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    void _next;
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message });
    } else if (error instanceof MulterError) {
      res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
        .json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Choose an image smaller than 5 MB.' : 'Send one image and the expected form fields.' });
    } else if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
      res.status(400).json({ error: 'The request contains invalid JSON.' });
    } else if (error instanceof Error && 'status' in error && error.status === 413) {
      res.status(413).json({ error: 'The request is too large.' });
    } else {
      console.error('API operation failed', error instanceof Error ? error.name : 'unknown error');
      res.status(500).json({ error: 'Something went wrong. Please try again.' });
    }
  });
  app.use('/api', api);
  return app;
}
