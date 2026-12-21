import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, ChartNoAxesCombined, CircleCheck, Clock3, Compass, FlaskConical, HandHeart,
  MapPin, Plus, ShieldCheck, UsersRound, ClipboardCheck,
} from 'lucide-react';
import { categories, categoryNames } from '@microvolunteer/shared';
import { useApp, useResource } from '../lib/state';
import { api, errorMessage } from '../lib/api';
import type { ReviewItem } from '../lib/api';
import { CategoryIcon, Empty, Feedback, formatDate, Loading, PageHeading, StatusPill } from '../ui';
import { AccountGate } from './account';

const steps = [
  { icon: Compass, title: 'Find a request', text: 'Pick how much time you have and find something nearby that fits.' },
  { icon: HandHeart, title: 'Lend a hand', text: 'Accept a request and coordinate directly with the person who posted it.' },
  { icon: CircleCheck, title: 'Confirm the impact', text: 'Send your completion for the requester to review and confirm.' },
];

export function Landing() {
  const { source } = useApp();
  const metrics = useResource(source.impact);
  return <>
    <section className="shell hero">
      <div className="hero-copy">
        <p className="campus-label"><MapPin size={16} aria-hidden="true" /> SSN College of Engineering</p>
        <h1>Small acts.<br /><span>Real impact.</span></h1>
        <p className="hero-description">A little help goes a long way. Find a small task that fits your day, or ask someone nearby for a hand.</p>
        <div className="hero-actions">
          <Link to="/explore" className="button button-primary">Browse requests <ArrowRight size={19} aria-hidden="true" /></Link>
          <Link to="/post" className="button button-outline"><Plus size={19} aria-hidden="true" /> Request help</Link>
        </div>
        <Link to="/demo/explore" className="demo-link"><FlaskConical size={17} aria-hidden="true" /> Try the interactive demo <ArrowRight size={16} aria-hidden="true" /></Link>
      </div>
      <div className="hero-media">
        <img src="/media/campus-volunteers.webp" fetchPriority="high" alt="Three students sort donated books together in a leafy campus courtyard" width="1320" height="990" />
        <Link to="/explore?time=15" className="hero-callout">
          <span className="callout-icon"><Clock3 size={23} aria-hidden="true" /></span>
          <span><strong>Have 15 minutes?</strong><small>Find a quick request nearby</small></span>
          <ArrowRight size={19} aria-hidden="true" />
        </Link>
      </div>
    </section>
    <section className="time-band" aria-label="Find requests by time">
      <div className="shell time-band-inner">
        <div><Clock3 size={22} aria-hidden="true" /><strong>How much time do you have?</strong></div>
        <nav aria-label="Available time">
          {[5, 15, 30, 60].map((time) => <Link className="time-chip" key={time} to={'/explore?time=' + time}>{time} min</Link>)}
          <Link className="time-chip" to="/explore">Any duration</Link>
        </nav>
      </div>
    </section>
    <section id="how-it-works" className="shell how-section">
      <h2>How it works</h2>
      <div className="step-grid">{steps.map(({ icon: Icon, title, text }) => <article key={title} className="step-card">
        <span className="square-icon"><Icon size={24} aria-hidden="true" /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>
    {!!metrics.data?.completed && <section className="shell landing-impact">
      <div><h2>Campus impact</h2><p>{metrics.data.completed} fulfilled {metrics.data.completed === 1 ? 'request' : 'requests'} · {metrics.data.minutes} estimated minutes contributed</p></div>
      <Link className="button button-outline" to="/impact">See campus impact <ArrowRight size={18} aria-hidden="true" /></Link>
    </section>}
  </>;
}

export function ImpactPage() {
  const { source, isDemo, revision } = useApp();
  const [retry, setRetry] = useState(0);
  const { data, error, loading } = useResource(source.impact, revision + retry);
  const stats = data ? [
    [CircleCheck, 'Fulfilled requests', data.completed.toLocaleString()],
    [UsersRound, 'Active volunteers', data.volunteers.toLocaleString()],
    [Clock3, 'Estimated time contributed', data.minutes.toLocaleString() + ' min'],
    [ChartNoAxesCombined, 'Completion rate', data.completionRate === null ? '—' : data.completionRate + '%'],
  ] as const : [];

  return <div className="shell page">
    <PageHeading title="Community impact">{isDemo ? 'Fictional activity for the interactive demo.' : 'See what small acts of volunteering add up to across campus.'}</PageHeading>
    {loading && <Loading />}
    {error && <Feedback>{error} <button className="text-button" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></Feedback>}
    {data && <>
      <div className="stats-grid">{stats.map(([Icon, name, value]) => <article className="panel stat" key={name}>
        <span className="square-icon"><Icon size={23} aria-hidden="true" /></span><strong>{value}</strong><h2>{name}</h2>
      </article>)}</div>
      <div className="impact-layout">
        <section className="panel breakdown"><h2>Completed requests by category</h2>
          {categories.map((category) => {
            const count = data.categories.find((item) => item.category === category)?.count ?? 0;
            return <div className="bar-row" key={category}>
              <div><span><CategoryIcon category={category} size={19} />{categoryNames[category]}</span><strong>{count}</strong></div>
              <progress aria-label={categoryNames[category]} value={count} max={Math.max(data.completed, 1)} />
            </div>;
          })}
        </section>
        <aside className="safety-panel"><span className="square-icon"><ShieldCheck size={22} aria-hidden="true" /></span>
          <h2>How we count</h2>
          <p>Fulfilled requests have been confirmed by the requester. Active volunteers have at least one confirmed completion.</p>
          <p>Estimated time adds the original durations of completed requests. Completion rate divides completed requests by all closed requests, including cancellations. Requests still in progress are excluded.</p>
        </aside>
      </div>
    </>}
  </div>;
}

const activityTabs = ['Posted', 'Accepted', 'Awaiting confirmation', 'Completed'] as const;

export function Activities() {
  const { source, base, viewer, loading: viewerLoading, sessionError, revision } = useApp();
  const [tab, setTab] = useState<(typeof activityTabs)[number]>('Posted');
  const [retry, setRetry] = useState(0);
  const userId = viewer?.id;
  const load = useCallback(() => userId ? source.activity() : Promise.resolve({ items: [] }), [source, userId]);
  const { data, loading, error } = useResource(load, revision + retry);

  if (viewerLoading) return <div className="shell page"><Loading /></div>;
  if (sessionError) return <div className="shell page"><Feedback>{sessionError}</Feedback></div>;
  if (!viewer) return <AccountGate title="My activities" />;
  const items = data?.items.filter((item) => {
    if (tab === 'Posted') return item.role === 'requester' && ['OPEN', 'CLAIMED', 'CANCELLED'].includes(item.status);
    if (tab === 'Accepted') return item.role === 'volunteer' && item.status === 'CLAIMED';
    if (tab === 'Awaiting confirmation') return item.status === 'AWAITING_CONFIRMATION';
    return item.status === 'COMPLETED';
  });
  return <div className="shell page">
    <PageHeading title="My activities" action={<Link className="button button-primary" to={base + '/post'}><Plus size={18} /> Post a request</Link>}>
      Keep track of requests you’ve posted and tasks you’ve volunteered for.
    </PageHeading>
    <div className="activity-tabs" aria-label="Filter activities">
      {activityTabs.map((name) => <button type="button" aria-pressed={tab === name} key={name} onClick={() => setTab(name)}>{name}</button>)}
    </div>
    {loading && <Loading />}
    {error && <Feedback>{error} <button className="text-button" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></Feedback>}
    {items && (items.length ? <div className="activity-list">{items.map((item) => <article className="panel activity" key={item.id}>
      <span className={'square-icon palette-' + item.category}><CategoryIcon category={item.category} size={23} /></span>
      <div className="activity-title"><h2><Link to={base + '/requests/' + item.id}>{item.title}</Link></h2>
        <p>{item.role === 'requester' ? 'Your request' : 'Volunteering'} · {item.location} · {item.minutes} min</p>
        <small>Updated {formatDate(item.updatedAt)} IST</small></div>
      <StatusPill status={item.status} />
      <Link className="button button-outline button-small" to={base + '/requests/' + item.id}>
        {item.status === 'AWAITING_CONFIRMATION' && item.role === 'requester' ? 'Review completion' :
          item.status === 'CLAIMED' && item.role === 'volunteer' ? 'Manage task' : 'View request'} <ArrowRight size={15} aria-hidden="true" /></Link>
    </article>)}</div> : <Empty title="No activities here yet" action={<Link className="button button-outline" to={base + '/explore'}>Explore requests</Link>}>Activities appear here as you post, accept and complete requests.</Empty>)}
  </div>;
}

export function Moderation() {
  const { viewer, loading: viewerLoading, sessionError } = useApp();
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<string>();
  const [message, setMessage] = useState<{ success: boolean; text: string }>();
  const admin = viewer?.admin;
  const load = useCallback(() => admin ? api<{ items: ReviewItem[] }>('/reports') : Promise.resolve({ items: [] }), [admin]);
  const { data, error, loading } = useResource(load, revision);

  async function review(id: string, resolution: 'dismiss' | 'hide') {
    setBusy(id); setMessage(undefined);
    try {
      await api('/reports/' + id, { resolution });
      setMessage({ success: true, text: resolution === 'hide' ? 'Report reviewed and request hidden.' : 'Report dismissed.' });
      setRevision((value) => value + 1);
    } catch (error) { setMessage({ success: false, text: errorMessage(error) }); }
    finally { setBusy(undefined); }
  }

  if (viewerLoading) return <div className="shell page"><Loading /></div>;
  if (sessionError) return <div className="shell page"><Feedback>{sessionError}</Feedback></div>;
  if (!viewer) return <AccountGate title="Review reports" />;
  if (!admin) return <div className="shell page"><Feedback>Administrator access is required.</Feedback></div>;
  return <div className="shell page"><PageHeading title="Review reports">Review flagged requests and hide those that break campus safety rules.</PageHeading>
    {loading && <Loading />}
    {error && <Feedback>{error} <button className="text-button" type="button" onClick={() => setRevision((value) => value + 1)}>Retry</button></Feedback>}
    {message && <Feedback success={message.success}>{message.text}</Feedback>}
    {data && (data.items.length ? <div className="activity-list">{data.items.map((report) => <article className="panel review-panel" key={report.id}>
      <div className="review-title"><ClipboardCheck size={22} aria-hidden="true" /><h2>{report.title}</h2></div>
      <p>{report.description}</p><strong>{report.reason}</strong>{report.details && <p>{report.details}</p>}
      <small>Reported {formatDate(report.createdAt)} IST{report.hiddenAt ? ' · Request hidden' : ''}</small>
      <div className="form-actions">
        <button type="button" className="button button-outline" disabled={busy === report.id} onClick={() => void review(report.id, 'dismiss')}>Dismiss report</button>
        <button type="button" className="button button-primary" disabled={busy === report.id || !!report.hiddenAt} onClick={() => void review(report.id, 'hide')}>Hide request</button>
      </div>
    </article>)}</div> : <Empty title="No reports to review">New reports will appear here when a request is flagged.</Empty>)}
  </div>;
}
