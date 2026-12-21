import { z } from 'zod';

export const categories = [
  'environment', 'essential', 'academic', 'community', 'accessibility', 'other',
] as const;
export type Category = (typeof categories)[number];
export const categoryNames: Record<Category, string> = {
  environment: 'Environment and Cleanliness',
  essential: 'Essential Assistance',
  academic: 'Academic Support',
  community: 'Campus Community',
  accessibility: 'Accessibility Assistance',
  other: 'Other',
};

export const locations = [
  'Main Gate', 'Central Library', 'Academic Blocks', 'Hostel Common Areas',
  'Student Centre', 'Sports Grounds', 'Other Campus Area',
] as const;
export const durations = [5, 15, 30, 60] as const;
export const statuses = ['OPEN', 'CLAIMED', 'AWAITING_CONFIRMATION', 'COMPLETED', 'CANCELLED'] as const;
export type Status = (typeof statuses)[number];
export const statusNames: Record<Status, string> = {
  OPEN: 'Open',
  CLAIMED: 'Claimed',
  AWAITING_CONFIRMATION: 'Awaiting confirmation',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};
export const contactMethods = ['email', 'phone'] as const;
export type ContactMethod = (typeof contactMethods)[number];
export const affiliations = ['Undergraduate student', 'Postgraduate student', 'Research student', 'Other campus member'] as const;
export const reasons = ['Unsafe activity', 'Personal information', 'Harassment', 'Spam or unrelated', 'Other'] as const;
export const imageMaxBytes = 5 * 1024 * 1024;
export const storedImageMaxBytes = 512 * 1024;
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'] as const;

const privateText = /[\w.%+-]+@[\w.-]+\.[a-z]{2,}|\b(?:room|flat|dorm)\s*(?:no\.?|number|#)?\s*[a-z]?\d{1,5}\b|(?<!\w)(?:\+?\d[\s().-]*){9,15}(?!\w)/iu;
const unsafeText = /\b(?:medical emergency|emergency medical|medical advice|buy (?:my |me |some )?(?:medicine|medication)|hazardous waste|asbestos|repair (?:live |electrical )?wiring|wire transfer|send me (?:money|cash))\b/iu;
const cleanText = (min: number, max: number) => z.string().transform((text) =>
  // Strip non-printing controls while preserving line breaks and tabs in descriptions.
  // eslint-disable-next-line no-control-regex
  text.normalize('NFKC').replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/gu, '').trim(),
).pipe(z.string().min(min).max(max));
const publicText = (min: number, max: number) => cleanText(min, max)
  .refine((text) => !privateText.test(text), 'Leave contact details and room numbers out of public fields.')
  .refine((text) => !unsafeText.test(text), 'Requests must follow the campus safety guidelines.');

export const createRequestSchema = z.object({
  title: publicText(5, 90),
  description: publicText(20, 1200),
  category: z.enum(categories),
  location: z.enum(locations),
  minutes: z.coerce.number().int().min(1).max(240),
  deadline: z.preprocess((value) => value === '' ? undefined : value,
    z.iso.datetime({ offset: true }).refine((value) => Date.parse(value) > Date.now(), 'Choose a future deadline.').optional()),
  contactMethod: z.enum(contactMethods),
  safe: z.coerce.string().pipe(z.literal('true')),
}).strict();

export const filterSchema = z.object({
  q: cleanText(0, 100).optional(),
  category: z.enum(categories).optional(),
  location: z.enum(locations).optional(),
  time: z.enum(['5', '15', '30', '60']).optional(),
  status: z.enum(['open', 'all', 'completed']).default('open'),
  sort: z.enum(['newest', 'deadline', 'duration']).default('newest'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
}).strict();
export type Filters = z.output<typeof filterSchema>;
export const pageSize = 18;

export const loginSchema = z.object({ email: z.email().max(254).trim().toLowerCase() }).strict();
export const tokenSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).strict();
export const profileSchema = z.object({
  name: publicText(2, 70),
  affiliation: z.enum(affiliations),
  contactMethod: z.enum(contactMethods),
  phone: z.preprocess((value) => value === '' || value === null ? undefined : value,
    z.string().trim().regex(/^\+?[0-9 ()-]{8,22}$/).refine((value) => {
      const count = value.replace(/\D/g, '').length;
      return count >= 8 && count <= 15;
    }, 'Enter a valid phone number.').optional()),
}).strict().refine((value) => value.contactMethod !== 'phone' || !!value.phone, {
  path: ['phone'],
  message: 'Add a phone number to choose phone as your contact method.',
});
export const reportSchema = z.object({ reason: z.enum(reasons), details: cleanText(0, 500).optional() }).strict();

export type Action = 'claim' | 'release' | 'submit' | 'confirm' | 'reopen' | 'cancel';
export const transitions = {
  claim: { from: 'OPEN', to: 'CLAIMED', actor: 'other' },
  release: { from: 'CLAIMED', to: 'OPEN', actor: 'volunteer' },
  submit: { from: 'CLAIMED', to: 'AWAITING_CONFIRMATION', actor: 'volunteer' },
  confirm: { from: 'AWAITING_CONFIRMATION', to: 'COMPLETED', actor: 'requester' },
  reopen: { from: 'AWAITING_CONFIRMATION', to: 'CLAIMED', actor: 'requester' },
  cancel: { from: 'OPEN', to: 'CANCELLED', actor: 'requester' },
} as const satisfies Record<Action, { from: Status; to: Status; actor: string }>;

export const actionNames: Record<Action, string> = {
  claim: 'Accept request',
  release: 'Release request',
  submit: 'Submit completion',
  confirm: 'Confirm completion',
  reopen: 'Request more work',
  cancel: 'Cancel request',
};
export const actionMessages: Record<Action, string> = {
  claim: 'Request accepted. You can now contact the requester.',
  release: 'Request released and available to other volunteers.',
  submit: 'Completion sent to the requester for confirmation.',
  confirm: 'Completion confirmed. Thank you for helping!',
  reopen: 'The volunteer can continue working on this request.',
  cancel: 'Request cancelled.',
};

export interface Profile {
  id: string;
  email: string;
  name: string | null;
  affiliation: string | null;
  phone: string | null;
  contactMethod: ContactMethod;
  admin: boolean;
}

export interface RequestCard {
  id: string;
  title: string;
  description: string;
  category: Category;
  location: (typeof locations)[number];
  minutes: number;
  status: Status;
  deadline: string | null;
  createdAt: string;
  imageUrl: string | null;
}

export interface RequestDetail extends RequestCard {
  requesterName: string;
  requesterAffiliation: string | null;
  role: 'requester' | 'volunteer' | null;
  actions: Action[];
  contact: { name: string; method: ContactMethod; value: string } | null;
  completionImageUrl: string | null;
  claimedAt: string | null;
  submittedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export interface Impact {
  completed: number;
  volunteers: number;
  minutes: number;
  completionRate: number | null;
  closed: number;
  categories: { category: Category; count: number }[];
}

export interface Activity {
  id: string;
  title: string;
  status: Status;
  category: Category;
  minutes: number;
  location: string;
  updatedAt: string;
  role: 'requester' | 'volunteer';
}

export const safetyRules = [
  'Use a general campus location. Keep room numbers, contact information and medical details private.',
  'Use MicroVolunteer for ordinary campus help. Emergencies, medical advice, medication purchases, hazardous cleanup, dangerous repairs and financial transactions are prohibited.',
  'Only agree to tasks you can do safely. Follow campus rules, including when collecting sealed packages.',
  'Harassment and misuse of personal information are prohibited. Report requests that break these rules.',
] as const;
