import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import supertest from 'supertest';
import type { Agent } from 'supertest';
import sharp from 'sharp';
import { and, eq, sql } from 'drizzle-orm';
import { createApp } from '../../server/src/app.js';
import { envSchema, loadEnvironment } from '../../server/src/config.js';
import { connect } from '../../server/src/db.js';
import { migrateDatabase } from '../../server/src/migrate.js';
import { requests, verificationTokens } from '../../server/src/schema.js';
import { clearTestDatabase, localTestDatabase } from '../database.js';

loadEnvironment();
const origin = 'http://localhost:5173';
const sample = {
  title: 'Sort library donations', description: 'Sort the old books into three piles at the library entrance.',
  minutes: 15, category: 'community', location: 'Central Library', contactMethod: 'email', safe: true,
};
const authRoute = '/api/auth/';
const requestsRoute = '/api/requests';
const proof = '/images/completion';
const inbox = new Map<string, string>();
let connection: ReturnType<typeof connect> | undefined;
let app: Express;
let owner: Agent;
let helper: Agent;
let third: Agent;
let admin: Agent;
let image: Buffer;

function post(agent: Agent, route: string, input: Record<string, unknown> = {}) {
  return agent.post(route).set('Origin', origin).send(input);
}

async function sendLink(agent: Agent, email: string) {
  await post(agent, authRoute + 'email', { email }).expect(202);
  return new URLSearchParams(new URL(inbox.get(email)!).hash.slice(1)).get('token')!;
}

async function account(email: string, name: string, contact = {}) {
  const agent = supertest.agent(app);
  const token = await sendLink(agent, email);
  await post(agent, authRoute + 'verify', { token }).expect(200);
  await agent.put(authRoute + 'profile').set('Origin', origin).send({
    name, affiliation: 'Undergraduate student', contactMethod: 'email', ...contact,
  }).expect(200);
  return agent;
}

async function create(overrides: Record<string, unknown> = {}) {
  const response = await post(owner, requestsRoute, { ...sample, ...overrides }).expect(201);
  return requestsRoute + '/' + response.body.id;
}

beforeAll(async () => {
  const url = localTestDatabase(process.env.TEST_DATABASE_URL, 'TEST_DATABASE_URL');
  await migrateDatabase(url);
  connection = connect(url);
  await clearTestDatabase(connection.db);
  const env = envSchema.parse({
    NODE_ENV: 'test', DATABASE_URL: url, APP_ORIGIN: origin,
    CAMPUS_EMAIL_DOMAIN: 'example.test', ADMIN_EMAIL: 'admin@example.test',
  });
  app = createApp(connection.db, env, async (email, url) => { inbox.set(email, url); });
  image = await sharp({
    create: { width: 1300, height: 100, channels: 3, background: '#477858' },
  }).jpeg().withMetadata({ orientation: 1 }).toBuffer();
  [owner, helper, third, admin] = await Promise.all([
    account('requester@example.test', 'Test Requester', { phone: '+91 90000 00000' }),
    account('helper@example.test', 'Test Volunteer'),
    account('third@example.test', 'Other Volunteer'),
    account('admin@example.test', 'Test Moderator'),
  ]);
});

afterAll(async () => { await connection?.pool.end(); });

describe('verified campus identity', () => {
  it('checks the database health endpoint and refuses cross-origin or unverified writes', async () => {
    const guest = supertest.agent(app);
    await guest.get('/api/health').expect(200, { status: 'ok' });
    await guest.post(requestsRoute).send(sample).expect(403);
    await post(guest, requestsRoute, sample).expect(401);
    await post(guest, authRoute + 'email', { email: 'guest@example.org' }).expect(400);
    const token = await sendLink(guest, 'unverified@example.test');
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await guest.get(authRoute + 'me').expect(200, { profile: null });
    const stored = await connection!.db.select().from(verificationTokens).where(eq(verificationTokens.email, 'unverified@example.test'));
    expect(stored[0].digest).not.toBe(token);
    expect(stored[0].digest).toMatch(/^[a-f0-9]{64}$/);
    const verified = await post(guest, authRoute + 'verify', { token }).expect(200);
    expect(verified.headers['set-cookie'][0]).toMatch(/HttpOnly.*SameSite=Lax/i);
    await post(guest, requestsRoute, sample).expect(409);
    await post(guest, authRoute + 'verify', { token }).expect(400);
    await post(guest, authRoute + 'logout').expect(204);
    await guest.get(authRoute + 'me').expect(200, { profile: null });
  });

  it('rejects a verification link after it expires', async () => {
    const agent = supertest.agent(app);
    const token = await sendLink(agent, 'expired@example.test');
    await connection!.db.update(verificationTokens).set({ expiresAt: sql`now() - interval '1 minute'` })
      .where(eq(verificationTokens.email, 'expired@example.test'));
    await post(agent, authRoute + 'verify', { token }).expect(400);
  });

  it('uses HTTPS-only host cookies in production', async () => {
    const httpsOrigin = 'https://microvolunteer.example.test';
    const env = envSchema.parse({
      NODE_ENV: 'production', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ORIGIN: httpsOrigin,
      CAMPUS_EMAIL_DOMAIN: 'example.test',
    });
    let link = '';
    const production = createApp(connection!.db, env, async (_email, url) => { link = url; });
    const browser = supertest(production);
    await browser.post(authRoute + 'email').set('Origin', httpsOrigin).send({ email: 'secure@example.test' }).expect(202);
    const token = new URLSearchParams(new URL(link).hash.slice(1)).get('token');
    const verified = await browser.post(authRoute + 'verify').set('Origin', httpsOrigin).send({ token }).expect(200);
    expect(verified.headers['set-cookie'][0]).toMatch(/^__Host-mv_session=.*Path=\/;.*HttpOnly; Secure; SameSite=Lax/);
  });
});

describe('request lifecycle and privacy', () => {
  it('validates public text, disallows profile and status injection, and filters by search, time, location and category', async () => {
    await post(owner, requestsRoute, { ...sample, minutes: 0 }).expect(400);
    await post(owner, requestsRoute, { ...sample, status: 'COMPLETED' }).expect(400);
    await post(owner, requestsRoute, { ...sample, description: 'Meet me at room 524 with these books.' }).expect(400);
    const faster = await create({ title: 'Carry books quickly', description: 'Bring the atlas and other books to the library desk.', minutes: 10 });
    await create({ title: 'Sort the large atlas shelf', minutes: 45 });
    await create({ title: 'Carry the atlas outside', location: 'Sports Grounds', minutes: 5 });
    await create({ title: 'Find a coding atlas', category: 'academic', minutes: 5 });
    const result = await supertest(app).get(requestsRoute).query({
      q: 'Atlas', time: 15, category: 'community', location: 'Central Library', sort: 'duration',
    }).expect(200);
    expect(result.body.items.map((item: { id: string }) => item.id)).toEqual([faster.split('/').at(-1)]);
    await supertest(app).get(requestsRoute).query({ time: 10 }).expect(400);
    await supertest(app).get(requestsRoute).query({ q: '%' }).expect(200, { items: [], hasMore: false });
    const expired = await create({ title: 'Pick up a test parcel', deadline: new Date(Date.now() + 3600000).toISOString() });
    await connection!.db.update(requests).set({ deadline: sql`now() - interval '1 minute'` })
      .where(eq(requests.id, expired.split('/').at(-1)!));
    await post(helper, expired + '/claim').expect(409);
    await post(owner, expired + '/cancel').expect(204);
  });

  it('uses an atomic claim, reveals contacts only to participants, and supports rework and confirmation', async () => {
    const route = await create({ title: 'Arrange chairs in the library', contactMethod: 'phone' });
    const unclaimed = await supertest(app).get(route).expect(200);
    expect(unclaimed.body.contact).toBeNull();
    expect(unclaimed.text).not.toContain('90000');
    expect(unclaimed.text).not.toContain('@example.test');
    const publicList = await supertest(app).get(requestsRoute).expect(200);
    expect(publicList.text).not.toMatch(/90000|@example\.test|private_contacts|requesterId/);
    await post(owner, route + '/claim').expect(403);
    await post(third, route + '/confirm').expect(403);
    const racers = [helper, third];
    const outcomes = await Promise.all(racers.map((agent) => post(agent, route + '/claim')));
    expect(outcomes.map(({ status }) => status).sort()).toEqual([204, 409]);
    const winner = racers[outcomes.findIndex((outcome) => outcome.status === 204)];
    const other = winner === helper ? third : helper;

    const claimed = await winner.get(route).expect(200);
    expect(claimed.body.contact.value).toBe('+91 90000 00000');
    const counterpart = await owner.get(route).expect(200);
    expect(counterpart.body.contact.value).toMatch(/^(helper|third)@example\.test$/);
    const outsider = await other.get(route).expect(200);
    expect(outsider.body.contact).toBeNull();
    expect((await supertest(app).get(route)).body.contact).toBeNull();
    expect((await admin.get(route)).body.contact).toBeNull();
    await owner.put(authRoute + 'profile').set('Origin', origin)
      .send({ name: 'Test Requester', affiliation: 'Undergraduate student', contactMethod: 'email' }).expect(409);
    await post(owner, route + '/cancel').expect(409);
    await post(owner, route + '/confirm').expect(409);
    await post(owner, route + '/submit').expect(403);
    await post(other, route + '/release').expect(403);
    await winner.post(route + '/submit').set('Origin', origin)
      .attach('image', image, { filename: 'proof.jpg', contentType: 'image/jpeg' }).expect(204);
    await other.get(route + proof).expect(404);
    await supertest(app).get(route + proof).expect(404);
    await owner.get(route + proof).expect('Content-Type', /image\/webp/).expect('Cache-Control', 'no-store').expect(200);
    await post(winner, route + '/confirm').expect(403);
    await post(owner, route + '/reopen').expect(204);
    await owner.get(route + proof).expect(404);
    await post(winner, route + '/submit').expect(204);
    await post(owner, route + '/confirm').expect(204);
    const completed = await owner.get(route).expect(200);
    expect(completed.body).toMatchObject({ status: 'COMPLETED', contact: null });
    expect(completed.body.completedAt).toBeTruthy();
    await post(owner, route + '/confirm').expect(409);
    const activities = await winner.get('/api/activities').expect(200);
    expect(activities.body.items.some((item: { status: string }) => item.status === 'COMPLETED')).toBe(true);
    const impact = await supertest(app).get('/api/impact').expect(200);
    expect(impact.body).toMatchObject({ completed: 1, volunteers: 1, minutes: 15, closed: 2, completionRate: 50 });
  });

  it('can release a claimed request and cancel it once open', async () => {
    const route = await create({ title: 'Move unopened supply boxes' });
    await post(helper, route + '/claim').expect(204);
    await post(helper, route + '/release').expect(204);
    expect((await helper.get(route)).body.contact).toBeNull();
    await post(owner, route + '/cancel').expect(204);
    await post(helper, route + '/claim').expect(409);
    const [stored] = await connection!.db.select().from(requests).where(and(
      eq(requests.id, route.split('/').at(-1)!), eq(requests.status, 'CANCELLED'),
    ));
    expect(stored.cancelledAt).toBeInstanceOf(Date);
    expect(stored.volunteerId).toBeNull();
  });

  it('validates decoded bytes and strips image metadata before controlled serving', async () => {
    const populate = (request: ReturnType<Agent['post']>) => Object.entries(sample)
      .reduce((result, [key, value]) => result.field(key, String(value)), request.set('Origin', origin));
    await populate(owner.post(requestsRoute)).attach('image', Buffer.from('<svg/>'),
      { filename: 'fake.png', contentType: 'image/png' }).expect(422);
    await populate(owner.post(requestsRoute)).attach('image', Buffer.alloc(5 * 1024 * 1024 + 10),
      { filename: 'huge.jpg', contentType: 'image/jpeg' }).expect(413);
    const upload = await populate(owner.post(requestsRoute)).attach('image', image,
      { filename: 'renamed.png', contentType: 'image/png' }).expect(201);
    const detail = await supertest(app).get(requestsRoute + '/' + upload.body.id).expect(200);
    expect(detail.text).not.toContain('data:image');
    const output = await supertest(app).get(detail.body.imageUrl).expect('Content-Type', /image\/webp/).expect(200);
    const metadata = await sharp(output.body).metadata();
    expect(metadata).toMatchObject({ width: 1200, format: 'webp' });
    expect(metadata.exif).toBeUndefined();
  });

  it('restricts report review to the configured admin and hides the moderated content', async () => {
    const route = await create({ title: 'Test flagged request' });
    await post(helper, route + '/report', { reason: 'Unsafe activity', details: 'Evaluation report.' }).expect(201);
    await post(helper, route + '/report', { reason: 'Unsafe activity' }).expect(409);
    await owner.get('/api/reports').expect(403);
    const queue = await admin.get('/api/reports').expect(200);
    expect(queue.body.items[0].title).toBe('Test flagged request');
    await post(admin, '/api/reports/' + queue.body.items[0].id, { resolution: 'hide' }).expect(204);
    await owner.get(route).expect(404);
    await supertest(app).get(requestsRoute).query({ q: 'Test flagged request' }).expect(200, { items: [], hasMore: false });
  });

  it('does not accept a demo session, demo IDs or demo API routes', async () => {
    const guest = supertest.agent(app);
    await guest.get(authRoute + 'me').set('Cookie', 'mv_session=maya').expect(200, { profile: null });
    await guest.get(requestsRoute + '/courtyard-cleanup').expect(404);
    await post(guest, requestsRoute, sample).expect(401);
    await guest.get('/api/demo/requests').expect(404);
  });
});
