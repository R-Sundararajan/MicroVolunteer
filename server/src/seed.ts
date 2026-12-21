import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { connect } from './db.js';
import { loadEnvironment, rootDir } from './config.js';
import { contacts, images, profiles, requests, users } from './schema.js';

loadEnvironment();
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || process.env.NODE_ENV === 'production' || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(databaseUrl).hostname)) {
  throw new Error('Development seed requires a loopback PostgreSQL URL and a non-production environment.');
}

const maya = '00000000-0000-4000-8000-000000000001';
const arun = '00000000-0000-4000-8000-000000000002';
const courtesy = '00000000-0000-4000-8000-000000000011';
const donation = '00000000-0000-4000-8000-000000000012';
const completed = '00000000-0000-4000-8000-000000000013';

const { db, pool } = connect(databaseUrl);
try {
  const imagesToSeed = await Promise.all([
    readFile(join(rootDir, 'client/public/media/courtyard-cleanup.webp')),
    readFile(join(rootDir, 'client/public/media/book-donations.webp')),
  ]);
  await db.transaction(async (tx) => {
    const now = new Date();
    await tx.insert(users).values([{ id: maya }, { id: arun }]).onConflictDoNothing();
    await tx.insert(contacts).values([
      { userId: maya, email: 'maya@example.test' }, { userId: arun, email: 'arun@example.test' },
    ]).onConflictDoNothing();
    await tx.insert(profiles).values([
      { userId: maya, name: 'Maya Nair', affiliation: 'Undergraduate student' },
      { userId: arun, name: 'Arun Kumar', affiliation: 'Undergraduate student' },
    ]).onConflictDoNothing();
    await tx.insert(requests).values([
      { id: courtesy, requesterId: arun, category: 'environment', location: 'Hostel Common Areas', minutes: 15, contactMethod: 'email',
        title: 'Quick clean-up by the hostel courtyard', description: 'Help pick up ordinary paper litter by the courtyard planters. Gloves and a bag are ready.' },
      { id: donation, requesterId: maya, category: 'community', location: 'Central Library', minutes: 30, contactMethod: 'email',
        title: 'Sort books for the donation shelf', description: 'Help sort donated books into textbooks and general reading near the library entrance.' },
      { id: completed, requesterId: arun, volunteerId: maya, category: 'community', location: 'Student Centre', minutes: 20, contactMethod: 'email',
        title: 'Carry art supplies to the Student Centre', description: 'Help carry two small boxes of craft materials from the courtyard to the Student Centre.',
        status: 'COMPLETED', claimedAt: now, submittedAt: now, completedAt: now },
    ]).onConflictDoNothing();
    await tx.insert(images).values([
      { requestId: courtesy, kind: 'request', bytes: imagesToSeed[0] },
      { requestId: donation, kind: 'request', bytes: imagesToSeed[1] },
    ]).onConflictDoNothing();
  });
  console.log('Fictional development requests are ready.');
} finally {
  await pool.end();
}
