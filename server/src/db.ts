import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';

export function connect(connectionString: string) {
  const pool = new pg.Pool({ connectionString, max: 8, connectionTimeoutMillis: 7000, query_timeout: 12000 });
  pool.on('error', (error) => console.error('Idle database connection failed', error.name));
  return { pool, db: drizzle(pool, { schema }) };
}

export type Database = ReturnType<typeof connect>['db'];
