import { describe, expect, it } from 'vitest';
import { createRequestSchema, filterSchema, profileSchema, transitions } from '@microvolunteer/shared';

const valid = {
  title: '  Carry library books  ', description: 'Please help carry three large textbooks to the lending desk.',
  category: 'academic', location: 'Central Library', minutes: '15',
  contactMethod: 'email', deadline: '', safe: 'true',
};

describe('shared input and lifecycle rules', () => {
  it('normalizes a valid request and keeps multiline descriptions readable', () => {
    const value = createRequestSchema.parse({ ...valid, description: 'First line of directions.\nSecond line of directions.' });
    expect(value).toMatchObject({ title: 'Carry library books', minutes: 15 });
    expect(value.description).toContain('\n');
    expect(value.deadline).toBeUndefined();
  });

  it.each([
    { minutes: '241' }, { minutes: '2.5' }, { category: 'unavailable' }, { location: 'side gate' },
    { safe: 'false' }, { status: 'COMPLETED' }, { deadline: '2000-01-01T00:00:00.000Z' },
    { description: 'Please send a message to person@example.test before arriving.' },
    { description: 'Meet me at room no. B123 with the books, please.' },
    { description: 'Can someone buy medication for me this morning?' },
    { title: 'Call 90000 00000 for pickup' },
  ])('rejects invalid, unsafe, or private request input %j', (changes) => {
    expect(createRequestSchema.safeParse({ ...valid, ...changes }).success).toBe(false);
  });

  it('defines time choices and rejects unsupported filters', () => {
    expect(filterSchema.parse({ time: '15', sort: 'duration' }).status).toBe('open');
    expect(filterSchema.safeParse({ time: '10' }).success).toBe(false);
    expect(filterSchema.safeParse({ page: '0' }).success).toBe(false);
  });

  it('requires a number for phone contact', () => {
    const base = { name: 'Maya Nair', affiliation: 'Undergraduate student', contactMethod: 'phone' };
    expect(profileSchema.safeParse(base).success).toBe(false);
    expect(profileSchema.safeParse({ ...base, phone: '+91 90000 00000' }).success).toBe(true);
  });

  it('only defines requester confirmation after volunteer submission', () => {
    expect(transitions.submit).toEqual({ from: 'CLAIMED', to: 'AWAITING_CONFIRMATION', actor: 'volunteer' });
    expect(transitions.confirm).toEqual({ from: 'AWAITING_CONFIRMATION', to: 'COMPLETED', actor: 'requester' });
    expect(transitions.reopen).toEqual({ from: 'AWAITING_CONFIRMATION', to: 'CLAIMED', actor: 'requester' });
  });
});
