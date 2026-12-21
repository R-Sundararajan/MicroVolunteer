import nodemailer from 'nodemailer';
import type { Env } from './config.js';
import { HttpError } from './http.js';

export type Deliver = (email: string, verificationUrl: string) => Promise<void>;

export function createDelivery(env: Env): Deliver {
  const smtp = env.EMAIL_TRANSPORT === 'smtp'
    ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    })
    : null;

  return async (email, verificationUrl) => {
    const message = {
      from: env.EMAIL_FROM,
      to: email,
      subject: 'Verify your MicroVolunteer email',
      text: 'Open this link to verify your campus email and sign in to MicroVolunteer. It expires in 15 minutes and can only be used once.\n\n'
        + verificationUrl + '\n\nIf you did not request this link, you can ignore this email.',
    };
    try {
      if (smtp) {
        await smtp.sendMail(message);
        return;
      }
      if (env.EMAIL_TRANSPORT === 'resend') {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify(message),
          signal: AbortSignal.timeout(12000),
        });
        if (response.ok) return;
      }
    } catch {
      // Keep delivery service responses and recipient details out of application logs.
    }
    throw new HttpError(503, 'Verification email is unavailable. Please try again later.');
  };
}
