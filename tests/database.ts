import { sql } from 'drizzle-orm';
import type { Database } from '../server/src/db.js';

export function localTestDatabase(value: string | undefined, key: string) {
  if (!value) throw new Error('Set ' + key + ' to a dedicated local PostgreSQL database ending in _test.');
  const url = new URL(value);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || !url.pathname.endsWith('_test')) {
    throw new Error(key + ' must select a loopback database ending in _test.');
  }
  return value;
}

export function clearTestDatabase(db: Database) {
  return db.execute(sql`truncate reports, request_images, requests, sessions, verification_tokens, profiles, private_contacts, users`);
}
