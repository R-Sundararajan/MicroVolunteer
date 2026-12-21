import { and, asc, desc, eq, exists, gt, ilike, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { Router } from 'express';
import type { Request } from 'express';
import {
  categories, createRequestSchema, filterSchema, pageSize, reportSchema, transitions,
} from '@microvolunteer/shared';
import type { Action, Activity, Impact, RequestCard, RequestDetail } from '@microvolunteer/shared';
import { requireUser } from './auth.js';
import type { Database } from './db.js';
import { HttpError, parse, requestId } from './http.js';
import { normalizeImage, uploadImage } from './images.js';
import { contacts, images, profiles, reports, requests } from './schema.js';

const visible = isNull(requests.hiddenAt);
const available = or(isNull(requests.deadline), gt(requests.deadline, sql`now()`));

function imageExists(db: Database, kind: 'request' | 'completion') {
  return exists(db.select({ id: images.requestId }).from(images)
    .where(and(eq(images.requestId, requests.id), eq(images.kind, kind))));
}

function selection(db: Database) {
  return {
    id: requests.id, title: requests.title, description: requests.description,
    category: requests.category, location: requests.location, minutes: requests.minutes,
    status: requests.status, deadline: requests.deadline, createdAt: requests.createdAt,
    hasImage: sql<boolean>`${imageExists(db, 'request')}`,
  };
}

function asCard({ createdAt, deadline, hasImage, ...fields }: Omit<RequestCard, 'createdAt' | 'deadline' | 'imageUrl'> & {
  createdAt: Date; deadline: Date | null; hasImage: boolean;
}): RequestCard {
  return {
    ...fields,
    createdAt: createdAt.toISOString(),
    deadline: deadline?.toISOString() ?? null,
    imageUrl: hasImage ? '/api/requests/' + fields.id + '/images/request' : null,
  };
}

function isParty(req: Request, data: { requesterId: string; volunteerId: string | null }) {
  return !!req.viewer && (req.viewer.id === data.requesterId || req.viewer.id === data.volunteerId);
}

async function transition(db: Database, req: Request, action: Action) {
  const id = requestId(req);
  const viewer = requireUser(req, true);
  const transitionRule = transitions[action];
  const actorMatch = {
    requester: eq(requests.requesterId, viewer.id),
    volunteer: eq(requests.volunteerId, viewer.id),
    other: ne(requests.requesterId, viewer.id),
  }[transitionRule.actor];

  const now = sql<Date>`now()`;
  const changes = {
    claim: { volunteerId: viewer.id, claimedAt: now },
    release: { volunteerId: null, claimedAt: null },
    submit: { submittedAt: now },
    confirm: { completedAt: now },
    reopen: { submittedAt: null },
    cancel: { cancelledAt: now },
  }[action];
  const image = action === 'submit' ? await normalizeImage(req.file) : undefined;

  await db.transaction(async (tx) => {
    const [updated] = await tx.update(requests).set({ ...changes, status: transitionRule.to, updatedAt: now })
      .where(and(
        eq(requests.id, id), visible, eq(requests.status, transitionRule.from), actorMatch,
        action === 'claim' ? available : undefined,
      )).returning({ id: requests.id });

    if (!updated) {
      const [current] = await tx.select({ requesterId: requests.requesterId, volunteerId: requests.volunteerId, status: requests.status })
        .from(requests).where(and(eq(requests.id, id), visible));
      if (!current) throw new HttpError(404, 'Request not found.');
      if (transitionRule.actor === 'requester' && current.requesterId !== viewer.id ||
          transitionRule.actor === 'volunteer' && current.volunteerId !== viewer.id && current.status !== 'OPEN' ||
          transitionRule.actor === 'other' && current.requesterId === viewer.id) {
        throw new HttpError(403, 'You do not have permission to take that action.');
      }
      throw new HttpError(409, 'This action is no longer available. Refresh the request and check its status.');
    }

    if (action === 'reopen') {
      await tx.delete(images).where(and(eq(images.requestId, id), eq(images.kind, 'completion')));
    }
    if (image) await tx.insert(images).values({ requestId: id, kind: 'completion', bytes: image });
  });
}

export function requestsRouter(db: Database) {
  const router = Router();
  router.get('/', async (req, res) => {
    const filters = parse(filterSchema, req.query);
    const term = filters.q?.replace(/[\\%_]/g, '\\$&');
    const order = {
      newest: desc(requests.createdAt),
      deadline: sql`${requests.deadline} asc nulls last`,
      duration: asc(requests.minutes),
    }[filters.sort];
    const rows = await db.select(selection(db)).from(requests).where(and(
      visible,
      filters.time || filters.status === 'open' ? and(eq(requests.status, 'OPEN'), available) : undefined,
      !filters.time && filters.status === 'completed' ? eq(requests.status, 'COMPLETED') : undefined,
      filters.time ? lte(requests.minutes, Number(filters.time)) : undefined,
      filters.category ? eq(requests.category, filters.category) : undefined,
      filters.location ? eq(requests.location, filters.location) : undefined,
      term ? or(ilike(requests.title, '%' + term + '%'), ilike(requests.description, '%' + term + '%')) : undefined,
    )).orderBy(order, desc(requests.createdAt), desc(requests.id)).limit(pageSize + 1).offset((filters.page - 1) * pageSize);
    res.json({ items: rows.slice(0, pageSize).map(asCard), hasMore: rows.length > pageSize });
  });

  router.post('/', (req, _res, next) => { requireUser(req, true); next(); }, uploadImage, async (req, res) => {
    const viewer = requireUser(req, true);
    const input = parse(createRequestSchema, req.body);
    const image = await normalizeImage(req.file);
    const id = await db.transaction(async (tx) => {
      if (input.contactMethod === 'phone') {
        const [contact] = await tx.select({ phone: contacts.phone }).from(contacts)
          .where(eq(contacts.userId, viewer.id)).for('update');
        if (!contact?.phone) throw new HttpError(400, 'Add a phone number in your profile first.');
      }
      const [created] = await tx.insert(requests).values({
        requesterId: viewer.id, title: input.title, description: input.description,
        category: input.category, location: input.location, minutes: input.minutes,
        deadline: input.deadline ? new Date(input.deadline) : null, contactMethod: input.contactMethod,
      }).returning({ id: requests.id });
      if (image) await tx.insert(images).values({ requestId: created.id, kind: 'request', bytes: image });
      return created.id;
    });
    res.status(201).json({ id });
  });

  router.get('/:id', async (req, res) => {
    const id = requestId(req);
    // A single statement reads both authorization state and contact data from the same snapshot.
    const [row] = await db.select({
      card: selection(db),
      requesterName: profiles.name,
      requesterAffiliation: profiles.affiliation,
      requesterId: requests.requesterId,
      volunteerId: requests.volunteerId,
      claimedAt: requests.claimedAt,
      submittedAt: requests.submittedAt,
      completedAt: requests.completedAt,
      cancelledAt: requests.cancelledAt,
      expired: sql<boolean>`coalesce(${requests.deadline} <= now(), false)`,
      hasCompletionImage: sql<boolean>`${imageExists(db, 'completion')}`,
      contact: sql<RequestDetail['contact']>`(
        select json_build_object(
          'name', p.name,
          'method', case when pref.method = 'phone' then 'phone' else 'email' end,
          'value', case when pref.method = 'phone' then c.phone else c.email end
        )
        from private_contacts c
        join profiles p on p.user_id = c.user_id
        cross join lateral (select case when c.user_id = requests.requester_id then requests.contact_method else c.method end as method) pref
        where requests.status in ('CLAIMED', 'AWAITING_CONFIRMATION')
          and c.user_id = case
            when requests.requester_id = ${req.viewer?.id ?? null}::uuid then requests.volunteer_id
            when requests.volunteer_id = ${req.viewer?.id ?? null}::uuid then requests.requester_id
            else null
          end
      )`,
    }).from(requests).innerJoin(profiles, eq(profiles.userId, requests.requesterId))
      .where(and(eq(requests.id, id), visible));
    if (!row) throw new HttpError(404, 'Request not found.');

    const role = req.viewer?.id === row.requesterId ? 'requester' : req.viewer?.id === row.volunteerId ? 'volunteer' : null;
    const actor = role ?? 'other';
    const actions = req.viewer?.name ? (Object.keys(transitions) as Action[]).filter((action) =>
      transitions[action].from === row.card.status && transitions[action].actor === actor && !(action === 'claim' && row.expired)) : [];
    const response: RequestDetail = {
      ...asCard(row.card), role, actions, contact: row.contact,
      requesterName: row.requesterName, requesterAffiliation: row.requesterAffiliation,
      claimedAt: row.claimedAt?.toISOString() ?? null,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      completedAt: row.completedAt?.toISOString() ?? null,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      completionImageUrl: isParty(req, row) && row.hasCompletionImage ? '/api/requests/' + id + '/images/completion' : null,
    };
    res.json(response);
  });

  router.get('/:id/images/:kind', async (req, res) => {
    const id = requestId(req);
    const kind = req.params.kind;
    if (kind !== 'request' && kind !== 'completion') throw new HttpError(404, 'Image not found.');
    const actor = req.viewer?.id;
    const access = kind === 'completion' ? actor ? or(eq(requests.requesterId, actor), eq(requests.volunteerId, actor)) : sql`false` : undefined;
    const [image] = await db.select({ bytes: images.bytes }).from(images)
      .innerJoin(requests, eq(requests.id, images.requestId))
      .where(and(eq(images.requestId, id), eq(images.kind, kind), visible, access));
    if (!image) throw new HttpError(404, 'Image not found.');
    res.type('image/webp').send(image.bytes);
  });

  for (const action of Object.keys(transitions) as Action[]) {
    const authorize = (req: Request) => requireUser(req, true);
    if (action === 'submit') {
      router.post('/:id/submit', (req, _res, next) => { authorize(req); next(); }, uploadImage,
        async (req, res) => { await transition(db, req, action); res.sendStatus(204); });
    } else {
      router.post('/:id/' + action, async (req, res) => { await transition(db, req, action); res.sendStatus(204); });
    }
  }

  router.post('/:id/report', async (req, res) => {
    const viewer = requireUser(req);
    const id = requestId(req);
    const input = parse(reportSchema, req.body);
    const [target] = await db.select({ id: requests.id }).from(requests).where(and(eq(requests.id, id), visible));
    if (!target) throw new HttpError(404, 'Request not found.');
    const [reported] = await db.insert(reports).values({ ...input, requestId: id, reporterId: viewer.id })
      .onConflictDoNothing().returning({ id: reports.id });
    if (!reported) throw new HttpError(409, 'You have already reported this request.');
    res.status(201).json({ recorded: true });
  });
  return router;
}

export async function activities(db: Database, userId: string) {
  const rows = await db.select({
    id: requests.id, title: requests.title, category: requests.category, minutes: requests.minutes,
    status: requests.status, location: requests.location, updatedAt: requests.updatedAt, requesterId: requests.requesterId,
  }).from(requests).where(and(visible, or(eq(requests.requesterId, userId), eq(requests.volunteerId, userId))))
    .orderBy(desc(requests.updatedAt), desc(requests.id));
  return rows.map(({ requesterId, updatedAt, ...row }): Activity => ({
    ...row, updatedAt: updatedAt.toISOString(), role: requesterId === userId ? 'requester' : 'volunteer',
  }));
}

export async function impact(db: Database): Promise<Impact> {
  const [row] = await db.select({
    completed: sql<number>`count(*) filter (where status = 'COMPLETED')::int`,
    volunteers: sql<number>`count(distinct volunteer_id) filter (where status = 'COMPLETED')::int`,
    minutes: sql<number>`coalesce(sum(minutes) filter (where status = 'COMPLETED'), 0)::int`,
    closed: sql<number>`count(*) filter (where status in ('COMPLETED', 'CANCELLED'))::int`,
    byCategory: sql<Record<string, number>>`(
      select coalesce(json_object_agg(category, total), '{}') from (
        select category, count(*)::int as total from requests
        where status = 'COMPLETED' and hidden_at is null group by category
      ) as counted
    )`,
  }).from(requests).where(visible);
  return {
    completed: row.completed,
    volunteers: row.volunteers,
    minutes: row.minutes,
    closed: row.closed,
    completionRate: row.closed ? Math.round(100 * row.completed / row.closed) : null,
    categories: categories.map((category) => ({ category, count: row.byCategory[category] ?? 0 })),
  };
}
