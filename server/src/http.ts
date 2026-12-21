import type { Request } from 'express';
import { z } from 'zod';

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const field = issue.path.join('.');
  const message = issue.code === 'custom' ? issue.message : field ? 'Check ' + field.replace(/([A-Z])/g, ' $1').toLowerCase() + ' and try again.' : 'Check your input and try again.';
  throw new HttpError(400, message);
}

export function requestId(req: Request) {
  const result = z.uuid().safeParse(req.params.id);
  if (!result.success) throw new HttpError(404, 'Request not found.');
  return result.data;
}
