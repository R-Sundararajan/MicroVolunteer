import { config as loadEnv } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export const rootDir = fileURLToPath(new URL('../../', import.meta.url));
// Source and compiled entry points each sit two directories below the repository root.
export function loadEnvironment() {
  loadEnv({ path: new URL('.env', new URL('../../', import.meta.url)), quiet: true });
}

const optional = <T extends z.ZodType<string>>(schema: T) =>
  z.preprocess((value) => value === '' ? undefined : value, schema.optional());

export const envSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_DIRECT_URL: optional(z.url({ protocol: /^postgres(ql)?$/ })),
  APP_ORIGIN: z.url({ protocol: /^https?$/ }).refine((value) => {
    const url = new URL(value);
    return url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
  }, 'Set an origin with no path, query or credentials.').default('http://localhost:5173')
    .transform((value) => new URL(value).origin),
  NODE_ENV: z.enum(['production', 'development', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  CAMPUS_EMAIL_DOMAIN: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/).default('ssn.edu.in'),
  EMAIL_TRANSPORT: z.enum(['disabled', 'smtp', 'resend']).default('disabled'),
  EMAIL_FROM: optional(z.string()),
  SMTP_HOST: optional(z.string()),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
  SMTP_SECURE: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  SMTP_USER: optional(z.string()),
  SMTP_PASSWORD: optional(z.string()),
  RESEND_API_KEY: optional(z.string()),
  ADMIN_EMAIL: optional(z.email().toLowerCase()),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(4).default(0),
}).superRefine((env, context) => {
  const add = (key: keyof typeof env, message: string) => context.addIssue({ code: 'custom', path: [key], message });
  if (env.NODE_ENV === 'production' && !env.APP_ORIGIN.startsWith('https://')) {
    add('APP_ORIGIN', 'Production requires an HTTPS origin.');
  }
  if (env.EMAIL_TRANSPORT !== 'disabled' && !env.EMAIL_FROM) add('EMAIL_FROM', 'Configure a sender.');
  if (env.EMAIL_TRANSPORT === 'smtp' && !env.SMTP_HOST) add('SMTP_HOST', 'Configure an SMTP host.');
  if (env.EMAIL_TRANSPORT === 'smtp' && !!env.SMTP_USER !== !!env.SMTP_PASSWORD) {
    add('SMTP_PASSWORD', 'Set both SMTP credentials or leave both empty.');
  }
  if (env.EMAIL_TRANSPORT === 'resend' && !env.RESEND_API_KEY) add('RESEND_API_KEY', 'Configure the email API key.');
});

export type Env = z.output<typeof envSchema>;
