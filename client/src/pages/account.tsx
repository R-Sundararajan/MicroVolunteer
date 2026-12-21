import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CircleCheck, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { affiliations, profileSchema } from '@microvolunteer/shared';
import type { Profile } from '@microvolunteer/shared';
import { api, errorMessage } from '../lib/api';
import { useApp } from '../lib/state';
import { Empty, Feedback, Loading, PageHeading, initials } from '../ui';

const nextKey = 'microvolunteer.signin.next';

function safeNext(value: string | null) {
  return value && /^\/(?:post|activities|profile|explore|reports|requests\/[a-zA-Z0-9-]+)$/.test(value) ? value : '/explore';
}

function storeNext(next: string) {
  try { sessionStorage.setItem(nextKey, next); } catch { /* Sign-in still works without a return path. */ }
}

function readNext() {
  try { return safeNext(sessionStorage.getItem(nextKey)); } catch { return '/explore'; }
}

export function AccountGate({ title }: { title: string }) {
  const { viewer } = useApp();
  const { pathname } = useLocation();
  const target = viewer ? '/profile?next=' + encodeURIComponent(pathname) : '/signin?next=' + encodeURIComponent(pathname);
  return <div className="shell page">
    <PageHeading title={title} />
    <Empty title={viewer ? 'Complete your campus profile' : 'Sign in with your campus email'} action={
      <Link className="button button-primary" to={target}>{viewer ? 'Set up profile' : 'Sign in'}<ArrowRight size={17} aria-hidden="true" /></Link>
    }>{viewer ? 'Add your name and contact preference to participate.' : 'Campus participation starts with a verified campus email address.'}</Empty>
  </div>;
}

export function SignIn() {
  const { viewer, loading, sessionError } = useApp();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    setBusy(true); setError('');
    try {
      await api('/auth/email', { email });
      storeNext(next); setSent(email);
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  if (viewer) return <Navigate replace to={viewer.name ? next : '/profile?next=' + encodeURIComponent(next)} />;
  return <div className="shell page account-page"><div className="panel account-card">
    <span className="square-icon">{sent ? <CircleCheck size={26} aria-hidden="true" /> : <Mail size={26} aria-hidden="true" />}</span>
    <h1>{sent ? 'Check your inbox' : 'Sign in'}</h1>
    {sent ? <>
      <p>We sent a verification link to <strong className="break-word">{sent}</strong>. Open it and select Verify and sign in within 15 minutes.</p>
      <button className="button button-outline" onClick={() => setSent('')}>Use another email or send again</button>
    </> : <>
      <p>We’ll send a one-time link to your campus email address.</p>
      {sessionError && <Feedback>{sessionError}</Feedback>}
      <form className="stack-form" onSubmit={send}>
        <label>Campus email<input name="email" type="email" maxLength={254} required placeholder="you@ssn.edu.in" autoComplete="email" /></label>
        {error && <Feedback>{error}</Feedback>}
        <button className="button button-primary" disabled={busy || loading}>{busy ? 'Sending link…' : 'Send verification link'} <ArrowRight size={18} aria-hidden="true" /></button>
      </form>
      <Link className="text-button" to="/demo/explore">Explore the interactive demo</Link>
    </>}
  </div></div>;
}

export function Verify() {
  const { refresh } = useApp();
  const navigate = useNavigate();
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function verify() {
    if (!token) return;
    setBusy(true); setError('');
    try {
      await api('/auth/verify', { token });
      const { profile } = await api<{ profile: Profile | null }>('/auth/me');
      const next = readNext();
      refresh();
      navigate(profile?.name ? next : '/profile?next=' + encodeURIComponent(next), { replace: true });
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <div className="shell page account-page"><div className="panel account-card">
    <span className="square-icon"><ShieldCheck size={26} aria-hidden="true" /></span>
    <h1>Verify your campus email</h1>
    <p>{token ? 'Confirm that you want to verify this email and sign in.' : 'Open the verification link from your email.'}</p>
    {error && <Feedback>{error}</Feedback>}
    {token && <button type="button" className="button button-primary" onClick={() => void verify()} disabled={busy}>{busy ? 'Verifying…' : 'Verify and sign in'}</button>}
    <Link className="text-button" to="/signin"><ArrowLeft size={16} aria-hidden="true" /> Request a new link</Link>
  </div></div>;
}

function ProfileForm({ viewer }: { viewer: Profile }) {
  const { refresh } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; success: boolean }>();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = profileSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!input.success) { setMessage({ success: false, text: input.error.issues[0].message }); return; }
    setBusy(true); setMessage(undefined);
    try {
      await api('/auth/profile', input.data, 'PUT');
      setMessage({ success: true, text: 'Profile saved.' });
      refresh();
      if (params.has('next')) navigate(safeNext(params.get('next')), { replace: true });
    } catch (error) { setMessage({ success: false, text: errorMessage(error) }); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true); setMessage(undefined);
    try { await api('/auth/logout', {}); refresh(); navigate('/', { replace: true }); }
    catch (error) { setMessage({ success: false, text: errorMessage(error) }); }
    finally { setBusy(false); }
  }

  return <form className="stack-form request-form" onSubmit={save}>
    <label>Full name<input name="name" autoComplete="name" required minLength={2} maxLength={70} defaultValue={viewer.name ?? ''} /></label>
    <label>Campus affiliation<select name="affiliation" required defaultValue={viewer.affiliation ?? ''}>
      <option value="" disabled>Choose your affiliation</option>
      {affiliations.map((affiliation) => <option key={affiliation}>{affiliation}</option>)}
    </select></label>
    <label>Verified campus email<input value={viewer.email} readOnly /></label>
    <label>Phone number <span className="optional">optional</span><input name="phone" autoComplete="tel" type="tel" maxLength={22} defaultValue={viewer.phone ?? ''} placeholder="+91 …" /></label>
    <label>Preferred contact method<select name="contactMethod" defaultValue={viewer.contactMethod}>
      <option value="email">Campus email</option><option value="phone">Phone</option>
    </select></label>
    {message && <Feedback success={message.success}>{message.text}</Feedback>}
    <div className="form-actions"><button className="button button-outline" type="button" disabled={busy} onClick={() => void logout()}>Sign out</button>
      <button className="button button-primary" disabled={busy}>{busy ? 'Please wait…' : 'Save profile'}</button></div>
  </form>;
}

export function ProfilePage() {
  const { viewer, loading, sessionError, isDemo } = useApp();
  if (loading) return <div className="shell page"><Loading /></div>;
  if (sessionError) return <div className="shell page"><Feedback>{sessionError}</Feedback></div>;
  if (!viewer) return <AccountGate title="Profile" />;
  return <div className="shell page form-page">
    <PageHeading title={viewer.name ? 'Your profile' : 'Set up your profile'}>{isDemo ? 'Switch fictional accounts using the demo bar.' : 'Manage your affiliation and contact preferences.'}</PageHeading>
    <div className="form-layout">
      {isDemo ? <section className="demo-profile">
        <div className="profile-identity"><span className="avatar avatar-large">{viewer.name ? initials(viewer.name) : <UserRound aria-hidden="true" />}</span>
          <h2>{viewer.name}</h2></div>
        <dl><div><dt>Campus affiliation</dt><dd>{viewer.affiliation}</dd></div>
          <div><dt>Sample email</dt><dd className="break-word">{viewer.email}</dd></div>
          <div><dt>Preferred contact</dt><dd>Email</dd></div></dl>
      </section> : <ProfileForm viewer={viewer} />}
      <aside className="safety-panel">
        <h2>Contact privacy</h2><p>{isDemo ? 'The fictional contact becomes visible to both participants after a volunteer accepts the request.' : 'Only your preferred contact method is shared with the other participant during an active request.'}</p>
        {viewer.admin && <Link className="button button-outline" to="/reports">Review reports</Link>}
      </aside>
    </div>
  </div>;
}
