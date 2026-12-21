import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireUser } from './auth.js';
import type { Database } from './db.js';
import { HttpError, parse, requestId } from './http.js';
import { reports, requests } from './schema.js';

export function moderationRouter(db: Database) {
  const router = Router();
  router.use((req: Request, _res: Response, next: NextFunction) => {
    if (!requireUser(req).admin) throw new HttpError(403, 'Administrator access is required.');
    next();
  });
  router.get('/', async (_req, res) => {
    const items = await db.select({
      id: reports.id, requestId: reports.requestId, title: requests.title, description: requests.description,
      reason: reports.reason, details: reports.details, createdAt: reports.createdAt, hiddenAt: requests.hiddenAt,
    }).from(reports).innerJoin(requests, eq(requests.id, reports.requestId))
      .where(isNull(reports.reviewedAt)).orderBy(asc(reports.createdAt)).limit(100);
    res.json({ items });
  });
  router.post('/:id', async (req, res) => {
    const id = requestId(req);
    const viewer = requireUser(req);
    const { resolution } = parse(z.object({ resolution: z.enum(['dismiss', 'hide']) }).strict(), req.body);
    await db.transaction(async (tx) => {
      const [report] = await tx.update(reports).set({ reviewedAt: sql`now()`, reviewerId: viewer.id, resolution })
        .where(and(eq(reports.id, id), isNull(reports.reviewedAt))).returning({ requestId: reports.requestId });
      if (!report) throw new HttpError(404, 'This report is unavailable or already reviewed.');
      if (resolution === 'hide') {
        await tx.update(requests).set({ hiddenAt: sql`now()` })
          .where(and(eq(requests.id, report.requestId), isNull(requests.hiddenAt)));
      }
    });
    res.sendStatus(204);
  });
  return router;
}
