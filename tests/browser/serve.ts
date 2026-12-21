import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { simpleParser } from 'mailparser';
import { SMTPServer } from 'smtp-server';
import { connect } from '../../server/src/db.js';
import { loadEnvironment, rootDir } from '../../server/src/config.js';
import { migrateDatabase } from '../../server/src/migrate.js';
import { clearTestDatabase, localTestDatabase } from '../database.js';

loadEnvironment();
const url = localTestDatabase(process.env.BROWSER_DATABASE_URL, 'BROWSER_DATABASE_URL');
await migrateDatabase(url);
const { db, pool } = connect(url);
try { await clearTestDatabase(db); } finally { await pool.end(); }

const inbox = new Map<string, string>();
const smtp = new SMTPServer({
  logger: false,
  authOptional: true,
  disabledCommands: ['AUTH', 'STARTTLS'],
  onData(stream, session, next) {
    void simpleParser(stream).then((message) => {
      const url = message.text?.match(/http:\/\/127\.0\.0\.1:4174\/verify#token=[A-Za-z0-9_-]{43}/)?.[0];
      if (!url) return next(new Error('No verification link in the test message.'));
      for (const recipient of session.envelope.rcptTo) inbox.set(recipient.address, url);
      next();
    }, (error: Error) => next(error));
  },
});
const capture = createServer((request, response) => {
  const email = new URL(request.url ?? '/', 'http://127.0.0.1:4180').searchParams.get('email') ?? '';
  const link = inbox.get(email);
  response.writeHead(link ? 200 : 404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify({ link }));
});
await Promise.all([
  new Promise<void>((resolve) => smtp.listen(4181, '127.0.0.1', resolve)),
  new Promise<void>((resolve) => capture.listen(4180, '127.0.0.1', resolve)),
]);

const child = spawn(process.execPath, ['server/dist/main.mjs'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: {
    ...process.env, NODE_ENV: 'test', DATABASE_URL: url, PORT: '4174', APP_ORIGIN: 'http://127.0.0.1:4174',
    CAMPUS_EMAIL_DOMAIN: 'example.test', EMAIL_TRANSPORT: 'smtp', EMAIL_FROM: 'MicroVolunteer <support@example.test>',
    SMTP_HOST: '127.0.0.1', SMTP_PORT: '4181', SMTP_SECURE: 'false', SMTP_USER: '', SMTP_PASSWORD: '',
    TRUST_PROXY_HOPS: '0', ADMIN_EMAIL: 'moderator@example.test',
  },
});
child.on('exit', (code) => { capture.close(); smtp.close(); process.exitCode = code ?? 1; });
function stop() { child.kill(); }
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
