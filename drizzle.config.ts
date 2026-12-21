import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './server/src/schema.ts',
  out: './server/migrations',
  dbCredentials: { url: process.env.DATABASE_DIRECT_URL ?? '' },
});
