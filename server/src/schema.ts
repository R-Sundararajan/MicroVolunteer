import { sql } from 'drizzle-orm';
import {
  check, customType, index, integer, pgEnum, pgTable, primaryKey, text, timestamp,
  unique, uuid,
} from 'drizzle-orm/pg-core';
import { affiliations, categories, contactMethods, locations, reasons, statuses } from '@microvolunteer/shared';

const datetime = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const binary = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
export const categoryEnum = pgEnum('category', categories);
export const locationEnum = pgEnum('campus_location', locations);
export const affiliationEnum = pgEnum('campus_affiliation', affiliations);
export const methodEnum = pgEnum('contact_method', contactMethods);
export const statusEnum = pgEnum('request_status', statuses);
export const imageKindEnum = pgEnum('image_kind', ['request', 'completion']);
export const reasonEnum = pgEnum('report_reason', reasons);

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  verifiedAt: datetime('verified_at').notNull().defaultNow(),
});

export const profiles = pgTable('profiles', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  affiliation: affiliationEnum().notNull(),
}, (table) => [check('profile_name_length', sql`length(${table.name}) between 2 and 70`)]);

export const contacts = pgTable('private_contacts', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  email: text().notNull().unique(),
  phone: text(),
  method: methodEnum().notNull().default('email'),
}, (table) => [check('private_contact_phone_required', sql`${table.method} <> 'phone' or ${table.phone} is not null`)]);

export const verificationTokens = pgTable('verification_tokens', {
  digest: text().primaryKey(),
  email: text().notNull(),
  expiresAt: datetime('expires_at').notNull(),
}, (table) => [index('verification_expiry').on(table.expiresAt)]);

export const sessions = pgTable('sessions', {
  digest: text().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: datetime('expires_at').notNull(),
}, (table) => [index('session_expiry').on(table.expiresAt), index('session_user').on(table.userId)]);

export const requests = pgTable('requests', {
  id: uuid().primaryKey().defaultRandom(),
  requesterId: uuid('requester_id').notNull().references(() => users.id),
  volunteerId: uuid('volunteer_id').references(() => users.id),
  status: statusEnum().notNull().default('OPEN'),
  title: text().notNull(),
  description: text().notNull(),
  category: categoryEnum().notNull(),
  location: locationEnum().notNull(),
  minutes: integer().notNull(),
  deadline: datetime('deadline'),
  contactMethod: methodEnum('contact_method').notNull(),
  createdAt: datetime('created_at').notNull().defaultNow(),
  updatedAt: datetime('updated_at').notNull().defaultNow(),
  claimedAt: datetime('claimed_at'),
  submittedAt: datetime('submitted_at'),
  completedAt: datetime('completed_at'),
  cancelledAt: datetime('cancelled_at'),
  hiddenAt: datetime('hidden_at'),
}, (table) => [
  check('request_bounds', sql`length(${table.title}) between 5 and 90 and length(${table.description}) between 20 and 1200 and ${table.minutes} between 1 and 240`),
  check('request_distinct_users', sql`${table.requesterId} <> ${table.volunteerId}`),
  check('request_participant_state', sql`(${table.status} in ('CLAIMED', 'AWAITING_CONFIRMATION', 'COMPLETED')) = (${table.volunteerId} is not null) and (${table.volunteerId} is null) = (${table.claimedAt} is null)`),
  check('request_timestamp_state', sql`(${table.status} in ('AWAITING_CONFIRMATION', 'COMPLETED')) = (${table.submittedAt} is not null) and (${table.status} = 'COMPLETED') = (${table.completedAt} is not null) and (${table.status} = 'CANCELLED') = (${table.cancelledAt} is not null)`),
  index('request_feed').on(table.status, table.createdAt.desc()).where(sql`${table.hiddenAt} is null`),
  index('request_open_filters').on(table.category, table.location, table.minutes).where(sql`${table.hiddenAt} is null and ${table.status} = 'OPEN'`),
  index('request_owner_history').on(table.requesterId, table.updatedAt.desc()),
  index('request_volunteer_history').on(table.volunteerId, table.updatedAt.desc()),
]);

export const images = pgTable('request_images', {
  requestId: uuid('request_id').notNull().references(() => requests.id, { onDelete: 'cascade' }),
  kind: imageKindEnum().notNull(),
  bytes: binary().notNull(),
}, (table) => [
  primaryKey({ columns: [table.requestId, table.kind] }),
  check('request_image_bytes', sql`octet_length(${table.bytes}) between 1 and 524288`),
]);

export const reports = pgTable('reports', {
  id: uuid().primaryKey().defaultRandom(),
  requestId: uuid('request_id').notNull().references(() => requests.id),
  reporterId: uuid('reporter_id').notNull().references(() => users.id),
  reason: reasonEnum().notNull(),
  details: text(),
  createdAt: datetime('created_at').notNull().defaultNow(),
  reviewedAt: datetime('reviewed_at'),
  reviewerId: uuid('reviewer_id').references(() => users.id),
  resolution: text(),
}, (table) => [
  unique('one_report_per_user_per_request').on(table.requestId, table.reporterId),
  index('report_review_queue').on(table.createdAt).where(sql`${table.reviewedAt} is null`),
  index('report_request').on(table.requestId),
]);
