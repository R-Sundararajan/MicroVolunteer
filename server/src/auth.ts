import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm';
import { Router } from 'express';
import type { Request, Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { loginSchema, profileSchema, tokenSchema } from '@microvolunteer/shared';
import type { Profile } from '@microvolunteer/shared';
import type { Database } from './db.js';
import type { Env } from './config.js';
import type { Deliver } from './mail.js';
import { contacts, profiles, requests, sessions, users, verificationTokens } from './schema.js';
import { HttpError, parse } from './http.js';

const tokenLifetime = 15 * 60 * 1000;
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const issueToken = () => randomBytes(32).toString('base64url');
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

declare module 'express-serve-static-core' {
  interface Request { viewer?: Profile }
}

const profileSelection = {
  id: contacts.userId,
  email: contacts.email,
  name: profiles.name,
  affiliation: profiles.affiliation,
  phone: contacts.phone,
  contactMethod: contacts.method,
};

export function requireUser(req: Request, complete = false) {
  if (!req.viewer) throw new HttpError(401, 'Verify your campus email to continue.');
  if (complete && !req.viewer.name) throw new HttpError(409, 'Complete your campus profile first.');
  return req.viewer;
}

function domainAllowed(email: string, env: Env) {
  return email.slice(email.lastIndexOf('@') + 1) === env.CAMPUS_EMAIL_DOMAIN;
}

function cookieOptions(env: Env) {
  return { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' };
}

function cookieName(env: Env) {
  return env.NODE_ENV === 'production' ? '__Host-mv_session' : 'mv_session';
}

function sessionKey(req: Request, env: Env) {
  const raw = req.cookies?.[cookieName(env)];
  return typeof raw === 'string' && /^[A-Za-z0-9_-]{43}$/.test(raw) ? digest(raw) : null;
}

export async function loadViewer(req: Request, db: Database, env: Env) {
  const key = sessionKey(req, env);
  if (!key) return;
  const [profile] = await db.select(profileSelection).from(sessions)
    .innerJoin(contacts, eq(contacts.userId, sessions.userId))
    .leftJoin(profiles, eq(profiles.userId, sessions.userId))
    .where(and(eq(sessions.digest, key), gt(sessions.expiresAt, new Date())));
  if (profile && domainAllowed(profile.email, env)) {
    req.viewer = { ...profile, admin: profile.email === env.ADMIN_EMAIL };
  }
}

export function authRouter(db: Database, env: Env, deliver: Deliver) {
  const router = Router();
  const mailLimit = rateLimit({
    windowMs: 15 * 60_000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: 'Too many email requests. Try again in a few minutes.' },
  });

  router.post('/email', mailLimit, async (req, res) => {
    const { email } = parse(loginSchema, req.body);
    if (!domainAllowed(email, env)) throw new HttpError(400, 'Use your @' + env.CAMPUS_EMAIL_DOMAIN + ' campus email.');

    const token = issueToken();
    const tokenDigest = digest(token);
    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email})::bigint)`);
      await tx.delete(verificationTokens).where(lt(verificationTokens.expiresAt, new Date()));
      const pending = await tx.select({ digest: verificationTokens.digest }).from(verificationTokens)
        .where(eq(verificationTokens.email, email)).limit(3);
      if (pending.length >= 3) throw new HttpError(429, 'Too many links for this address. Wait for a previous link to expire.');
      await tx.insert(verificationTokens).values({ digest: tokenDigest, email, expiresAt: new Date(Date.now() + tokenLifetime) });
    });

    try {
      await deliver(email, env.APP_ORIGIN + '/verify#token=' + token);
    } catch (error) {
      await db.delete(verificationTokens).where(eq(verificationTokens.digest, tokenDigest));
      throw error;
    }
    res.status(202).json({ sent: true });
  });

  router.post('/verify', async (req, res) => {
    const { token } = parse(tokenSchema, req.body);
    const session = issueToken();

    await db.transaction(async (tx) => {
      const tokenKey = digest(token);
      const [pending] = await tx.select({ email: verificationTokens.email }).from(verificationTokens)
        .where(eq(verificationTokens.digest, tokenKey));
      if (!pending || !domainAllowed(pending.email, env)) {
        throw new HttpError(400, 'This link is invalid or has expired. Request a new link.');
      }
      const email = pending.email;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email})::bigint)`);
      const [consumed] = await tx.delete(verificationTokens)
        .where(and(eq(verificationTokens.digest, tokenKey), gt(verificationTokens.expiresAt, new Date())))
        .returning({ email: verificationTokens.email });
      if (!consumed) throw new HttpError(400, 'This link is invalid or has expired. Request a new link.');
      const [existing] = await tx.select({ id: contacts.userId }).from(contacts).where(eq(contacts.email, email));
      let userId = existing?.id;
      if (!userId) {
        const [user] = await tx.insert(users).values({}).returning({ id: users.id });
        userId = user.id;
        await tx.insert(contacts).values({ userId, email });
      }

      await tx.delete(sessions).where(lt(sessions.expiresAt, new Date()));
      const priorSession = sessionKey(req, env);
      if (priorSession) await tx.delete(sessions).where(eq(sessions.digest, priorSession));
      await tx.insert(sessions).values({ digest: digest(session), userId, expiresAt: new Date(Date.now() + sessionLifetime) });
    });

    res.cookie(cookieName(env), session, { ...cookieOptions(env), maxAge: sessionLifetime });
    res.json({ verified: true });
  });

  router.post('/logout', async (req, res) => {
    const key = sessionKey(req, env);
    if (key) await db.delete(sessions).where(eq(sessions.digest, key));
    res.clearCookie(cookieName(env), cookieOptions(env));
    res.status(204).end();
  });

  router.get('/me', (req, res) => res.json({ profile: req.viewer ?? null }));
  router.put('/profile', async (req: Request, res: Response) => {
    const viewer = requireUser(req);
    const input = parse(profileSchema, req.body);

    await db.transaction(async (tx) => {
      await tx.select({ id: contacts.userId }).from(contacts).where(eq(contacts.userId, viewer.id)).for('update');
      if (!input.phone) {
        const [activePhoneRequest] = await tx.select({ id: requests.id }).from(requests).where(and(
          eq(requests.requesterId, viewer.id), eq(requests.contactMethod, 'phone'), isNull(requests.hiddenAt),
          inArray(requests.status, ['OPEN', 'CLAIMED', 'AWAITING_CONFIRMATION']),
        )).limit(1);
        if (activePhoneRequest) throw new HttpError(409, 'Keep a phone number until your active phone-contact requests are closed.');
      }
      const profile = { name: input.name, affiliation: input.affiliation };
      await tx.insert(profiles).values({ ...profile, userId: viewer.id })
        .onConflictDoUpdate({ target: profiles.userId, set: profile });
      await tx.update(contacts).set({ phone: input.phone ?? null, method: input.contactMethod })
        .where(eq(contacts.userId, viewer.id));
    });

    res.json({ profile: { ...viewer, ...input, phone: input.phone ?? null } });
  });
  return router;
}
