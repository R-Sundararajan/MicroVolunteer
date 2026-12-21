import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createApp } from './app.js';
import { envSchema, loadEnvironment, rootDir } from './config.js';
import { connect } from './db.js';

loadEnvironment();
const config = envSchema.safeParse(process.env);
if (!config.success) {
  console.error('Invalid server configuration', config.error.issues.map((issue) => issue.path.join('.')).join(', '));
  process.exit(1);
}
const env = config.data;
const { db, pool } = connect(env.DATABASE_URL);
const app = createApp(db, env);
const clientDist = join(rootDir, 'client', 'dist');
const indexFile = join(clientDist, 'index.html');

if (existsSync(indexFile)) {
  app.use(express.static(clientDist, { index: false, maxAge: 3600000 }));
  app.get('/{*path}', (req, res) => {
    if (!req.accepts('html')) return res.sendStatus(404);
    res.set('Cache-Control', 'no-cache').sendFile(indexFile);
  });
} else {
  if (env.NODE_ENV === 'production') {
    console.error('Client build missing. Run npm run build.');
    process.exit(1);
  }
  app.get('/', (_req, res) => res.type('text').send('MicroVolunteer API. Use the Vite development URL for the web app.'));
}

const server = createServer(app);
server.requestTimeout = 30000;
server.listen(env.PORT, '0.0.0.0', () => console.log('MicroVolunteer listening on port ' + env.PORT));

function shutdown() {
  const stop = setTimeout(() => process.exit(1), 10000);
  stop.unref();
  server.close(() => { void pool.end().then(() => clearTimeout(stop)).catch(() => process.exit(1)); });
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
