import { categories, createRequestSchema, pageSize, reportSchema, transitions } from '@microvolunteer/shared';
import type { Action, Activity, Filters, Profile, RequestCard, RequestDetail } from '@microvolunteer/shared';
import type { DataSource } from './api';
import { prepareDemoPhoto } from './demo-photo';
import { mediaUrl } from './runtime';

type DemoUser = 'maya' | 'arun';
interface DemoRequest extends RequestCard {
  owner: DemoUser;
  volunteer: DemoUser | null;
  claimedAt: string | null;
  submittedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  completionImageUrl?: string | null;
  updatedAt: string;
}

const storageKey = 'microvolunteer.demo.v1';
export const demoUsers: Record<DemoUser, Profile> = {
  maya: { id: 'maya', name: 'Maya Nair', email: 'maya@example.test', phone: null, affiliation: 'Undergraduate student', contactMethod: 'email', admin: false },
  arun: { id: 'arun', name: 'Arun Kumar', email: 'arun@example.test', phone: null, affiliation: 'Undergraduate student', contactMethod: 'email', admin: false },
};
const day = 86400000;

export function sampleRequests(now = Date.now()): DemoRequest[] {
  const iso = (offset: number) => new Date(now + offset).toISOString();
  const common = {
    owner: 'arun' as DemoUser, volunteer: null, status: 'OPEN' as const,
    claimedAt: null, submittedAt: null, completedAt: null, cancelledAt: null,
    deadline: null, imageUrl: null,
  };
  const historical = (offset: number) => ({ createdAt: iso(-day * (offset + 1)), updatedAt: iso(-day * offset) });
  const finished = (offset: number, owner: DemoUser, volunteer: DemoUser) => ({
    ...historical(offset), owner, volunteer, status: 'COMPLETED' as const,
    claimedAt: iso(-day * offset - 3600000), submittedAt: iso(-day * offset - 600000), completedAt: iso(-day * offset),
  });
  return [
    { ...common, id: 'courtyard-cleanup', title: 'Quick clean-up by the hostel courtyard', description: 'Help pick up cups and paper near the courtyard planters. Gloves and a bag are ready. We’ll stick to ordinary dry litter.', category: 'environment', location: 'Hostel Common Areas', minutes: 15, imageUrl: '/media/courtyard-cleanup.webp', createdAt: iso(-3600000), updatedAt: iso(-3600000) },
    { ...common, id: 'donation-books', title: 'Sort books for the donation shelf', description: 'Can someone help sort a box of donated books into textbooks and general reading? Meet me near the library entrance.', category: 'community', location: 'Central Library', minutes: 30, imageUrl: '/media/book-donations.webp', createdAt: iso(-7200000), updatedAt: iso(-7200000) },
    { ...common, id: 'python-loops', title: 'Explain Python loops to a junior', description: 'A quick walkthrough of for-loops would help me finish a practice exercise. We can work through it in the academic block common area.', category: 'academic', location: 'Academic Blocks', minutes: 10, createdAt: iso(-10800000), updatedAt: iso(-10800000) },
    { ...common, id: 'sealed-package', title: 'Pick up a sealed package at the gate', description: 'Please collect a prepaid sealed parcel from the main gate and bring it to the Student Centre. Campus pickup rules apply.', category: 'essential', location: 'Main Gate', minutes: 5, deadline: iso(day), createdAt: iso(-day), updatedAt: iso(-day) },
    { ...common, id: 'event-signs', title: 'Set up directions for the book drive', description: 'We need a hand placing accessible direction signs between the main entrance and the campus book drive.', category: 'accessibility', location: 'Student Centre', minutes: 20, owner: 'maya', createdAt: iso(-day * 2), updatedAt: iso(-day * 2) },
    { ...common, ...finished(4, 'arun', 'maya'), id: 'supplies', title: 'Carry art supplies to the Student Centre', description: 'Help carry two small boxes of craft materials from the courtyard to the Student Centre.', category: 'community', location: 'Student Centre', minutes: 20 },
    { ...common, ...finished(7, 'maya', 'arun'), id: 'library-catalogue', title: 'Show a junior how to use the library catalogue', description: 'Walk through a catalogue search at the library entrance and show how to find the shelf number for a textbook.', category: 'academic', location: 'Central Library', minutes: 10 },
    { ...common, ...finished(9, 'arun', 'maya'), id: 'reuse-box', title: 'Sort clean paper for the reuse box', description: 'Separate blank sheets from printed pages for the stationery reuse box in the student common area.', category: 'environment', location: 'Student Centre', minutes: 15 },
    { ...common, ...historical(11), id: 'sports-markers', title: 'Gather cones after indoor practice', description: 'Bring training cones back to the sports desk once the practice group has finished.', category: 'other', location: 'Sports Grounds', minutes: 10, status: 'CANCELLED', cancelledAt: iso(-day * 11) },
  ];
}

interface DemoState { user: DemoUser; rows: DemoRequest[]; reports: string[] }
let fallback: DemoState | undefined;

function read(): DemoState {
  if (fallback) return fallback;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const state = JSON.parse(raw) as DemoState;
      if (demoUsers[state.user] && Array.isArray(state.rows) && Array.isArray(state.reports)) return state;
    }
  } catch { /* The demo works in memory when browser storage is unavailable. */ }
  const initial: DemoState = { user: 'maya', rows: sampleRequests(), reports: [] };
  write(initial);
  return initial;
}

function write(state: DemoState) {
  const snapshot = JSON.stringify(state);
  if (snapshot.length > 2_000_000) throw new Error('This demo is full. Reset it to try another upload.');
  try {
    localStorage.setItem(storageKey, snapshot);
    fallback = undefined;
  } catch { fallback = state; }
}

export function resetDemo() { write({ user: 'maya', rows: sampleRequests(), reports: [] }); }
export function switchDemo(user: DemoUser) { write({ ...read(), user }); }

function card(row: DemoRequest): RequestCard {
  return {
    id: row.id, title: row.title, description: row.description, category: row.category,
    location: row.location, minutes: row.minutes, status: row.status,
    deadline: row.deadline, createdAt: row.createdAt,
    imageUrl: row.imageUrl?.startsWith('/media/') ? mediaUrl(row.imageUrl.slice(7)) : row.imageUrl,
  };
}

function detail(row: DemoRequest, user: DemoUser): RequestDetail {
  const role = row.owner === user ? 'requester' : row.volunteer === user ? 'volunteer' : null;
  const counterpart = role === 'requester' ? row.volunteer : role === 'volunteer' ? row.owner : null;
  const visible = row.status === 'AWAITING_CONFIRMATION' || row.status === 'CLAIMED';
  const contact = counterpart && visible ? demoUsers[counterpart] : null;
  return {
    ...card(row),
    role,
    actions: (Object.keys(transitions) as Action[]).filter((action) =>
      transitions[action].from === row.status && transitions[action].actor === (role ?? 'other')
        && (action !== 'claim' || !row.deadline || Date.parse(row.deadline) > Date.now())),
    requesterName: demoUsers[row.owner].name!,
    requesterAffiliation: demoUsers[row.owner].affiliation,
    contact: contact ? { name: contact.name!, method: contact.contactMethod, value: contact.email } : null,
    completionImageUrl: role ? row.completionImageUrl ?? null : null, claimedAt: row.claimedAt, submittedAt: row.submittedAt,
    completedAt: row.completedAt, cancelledAt: row.cancelledAt,
  };
}

function find(id: string, state: DemoState) {
  const row = state.rows.find((request) => request.id === id);
  if (!row) throw new Error('Demo request not found.');
  return row;
}

function listMatches(row: DemoRequest, filters: Filters) {
  if (filters.time || filters.status === 'open') {
    if (row.status !== 'OPEN' || row.deadline && Date.parse(row.deadline) <= Date.now()) return false;
  } else if (filters.status === 'completed' && row.status !== 'COMPLETED') return false;
  const search = filters.q?.toLowerCase();
  return (!filters.time || row.minutes <= Number(filters.time))
    && (!filters.category || row.category === filters.category)
    && (!filters.location || row.location === filters.location)
    && (!search || row.title.toLowerCase().includes(search) || row.description.toLowerCase().includes(search));
}

export const demo: DataSource = {
  async me() { return { profile: demoUsers[read().user] }; },
  async list(filters) {
    function compare(first: DemoRequest, second: DemoRequest) {
      if (filters.sort === 'duration' && first.minutes !== second.minutes) return first.minutes - second.minutes;
      if (filters.sort === 'deadline' && first.deadline !== second.deadline) {
        if (!first.deadline) return 1;
        if (!second.deadline) return -1;
        return first.deadline.localeCompare(second.deadline);
      }
      return second.createdAt.localeCompare(first.createdAt);
    }
    const results = read().rows.filter((row) => listMatches(row, filters)).sort(compare);
    const offset = (filters.page - 1) * pageSize;
    return { items: results.slice(offset, offset + pageSize).map(card), hasMore: results.length > offset + pageSize };
  },
  async detail(id) { const state = read(); return detail(find(id, state), state.user); },
  async create(data) {
    const { image, ...fields } = Object.fromEntries(data);
    const input = createRequestSchema.safeParse(fields);
    if (!input.success) throw new Error(input.error.issues[0].message);
    if (input.data.contactMethod !== 'email') throw new Error('Choose the fictional email contact method.');
    const owner = read().user;
    const imageUrl = image instanceof File ? await prepareDemoPhoto(image) : null;
    const state = read();
    if (state.user !== owner) throw new Error('The demo profile changed. Check who is posting and try again.');
    const createdAt = new Date().toISOString();
    const id = crypto.randomUUID();
    const { title, description, category, location, minutes, deadline } = input.data;
    const row: DemoRequest = {
      id, title, description, category, location, minutes, deadline: deadline ?? null,
      status: 'OPEN', owner, volunteer: null, imageUrl,
      claimedAt: null, submittedAt: null, completedAt: null, cancelledAt: null, createdAt, updatedAt: createdAt,
    };
    write({ ...state, rows: [row, ...state.rows] });
    return { id };
  },
  async act(id, action, file) {
    const actor = read().user;
    const completionImageUrl = action === 'submit' && file ? await prepareDemoPhoto(file) : null;
    const state = read();
    if (state.user !== actor) throw new Error('The demo profile changed. Check who is acting and try again.');
    const current = find(id, state);
    if (!detail(current, state.user).actions.includes(action)) throw new Error('That action is unavailable.');
    const now = new Date().toISOString();
    const changes = {
      claim: { volunteer: state.user, claimedAt: now },
      release: { volunteer: null, claimedAt: null },
      submit: { submittedAt: now, completionImageUrl },
      confirm: { completedAt: now },
      reopen: { submittedAt: null, completionImageUrl: null },
      cancel: { cancelledAt: now },
    }[action];
    const updated = { ...current, ...changes, status: transitions[action].to, updatedAt: now };
    write({ ...state, rows: state.rows.map((row) => row.id === id ? updated : row) });
  },
  async activity() {
    const { rows, user } = read();
    return { items: rows.filter((row) => row.owner === user || row.volunteer === user)
      .sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))
      .map((row): Activity => ({
        id: row.id, title: row.title, status: row.status, category: row.category,
        location: row.location, minutes: row.minutes, updatedAt: row.updatedAt,
        role: row.owner === user ? 'requester' : 'volunteer',
      })) };
  },
  async impact() {
    const { rows } = read();
    const completed = rows.filter((row) => row.status === 'COMPLETED');
    const closed = rows.filter((row) => row.status === 'COMPLETED' || row.status === 'CANCELLED').length;
    return {
      completed: completed.length,
      volunteers: new Set(completed.map((row) => row.volunteer)).size,
      minutes: completed.reduce((sum, row) => sum + row.minutes, 0),
      closed,
      completionRate: closed ? Math.round(completed.length * 100 / closed) : null,
      categories: categories.map((category) => ({ category, count: completed.filter((row) => row.category === category).length })),
    };
  },
  async report(id, input) {
    if (!reportSchema.safeParse(input).success) throw new Error('Choose a report reason and keep the details under 500 characters.');
    const state = read();
    find(id, state);
    const key = id + ':' + state.user;
    if (state.reports.includes(key)) throw new Error('You have already reported this request.');
    write({ ...state, reports: [...state.reports, key] });
  },
};
