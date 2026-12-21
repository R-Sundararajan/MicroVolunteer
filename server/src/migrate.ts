import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { loadEnvironment } from './config.js';

export async function migrateDatabase(connectionString: string) {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query('SET lock_timeout = 30000');
    await client.query('SELECT pg_advisory_lock(871509336)');
    await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL('../migrations', import.meta.url)) });
  } finally {
    await client.end();
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    loadEnvironment();
    const direct = process.env.DATABASE_DIRECT_URL;
    if (!direct) throw new Error('Set DATABASE_DIRECT_URL to a direct PostgreSQL connection.');
    if (new URL(direct).hostname.includes('-pooler.')) throw new Error('Use the direct Neon endpoint for migrations.');
    await migrateDatabase(direct);
    console.log('Database migrations applied.');
  } catch (error) {
    console.error('Migration failed:', error instanceof Error && 'code' in error ? error.code : error instanceof Error ? error.name : 'unknown');
    process.exitCode = 1;
  }
}
