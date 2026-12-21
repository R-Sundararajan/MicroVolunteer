import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardCheck } from 'lucide-react';
import { categories, categoryNames, durations } from '@microvolunteer/shared';
import { useApp, useResource } from '../lib/state';
import { api, errorMessage } from '../lib/api';
import type { ReviewItem } from '../lib/api';
import { Empty, Feedback, formatDate, Loading, PageHeading, StatusPill } from '../ui';
import { AccountGate } from './account';
import { mediaUrl, standaloneDemo } from '../lib/runtime';

const steps = [
  { title: 'Find a task', text: 'Filter by time, location or the kind of help you can offer.' },
  { title: 'Accept and coordinate', text: 'Contact the requester after you accept the task.' },
  { title: 'Send for confirmation', text: 'Mark it done so the requester can review and confirm.' },
];

export function Landing() {
  const { source, base } = useApp();
  const metrics = useResource(source.impact);
  return <>
    <section className="shell hero">
      <div className="hero-copy">
        <p className="campus-label">SSN College of Engineering{standaloneDemo ? ' · Interactive demo' : ''}</p>
        <h1>Small acts.<br /><span>Real impact.</span></h1>
        <p className="hero-description">Find a campus volunteering task you can do between classes, or post a request for help.</p>
        <div className="hero-actions">
          <Link to={base + '/explore'} className="button button-primary">Browse requests <ArrowRight size={17} aria-hidden="true" /></Link>
          <Link to={base + '/post'} className="button button-outline">Request help</Link>
        </div>
        {standaloneDemo ? <p className="demo-caption">Requests, profiles and activity are fictional and stay in this browser.</p>
          : <Link to="/demo/explore" className="demo-link">Try the interactive demo <ArrowRight size={15} aria-hidden="true" /></Link>}
      </div>
      <figure className="hero-media">
        <img src={mediaUrl('campus-volunteers.webp')} fetchPriority="high" alt="Three students sort donated books together in a leafy campus courtyard" width="1320" height="990" />
        <figcaption>Example task · Sort books for a campus donation drive</figcaption>
      </figure>
    </section>
    <section className="time-band" aria-label="Find requests by time">
      <div className="shell time-band-inner">
        <h2>Find open requests by time</h2>
        <nav aria-label="Available time">
          {durations.map((time) => <Link className="time-chip" key={time} to={base + '/explore?time=' + time}>{time} min</Link>)}
          <Link className="time-chip" to={base + '/explore'}>Any duration</Link>
        </nav>
      </div>
    </section>
    <section id="how-it-works" className="shell how-section">
      <h2>How it works</h2>
      <ol className="step-grid">{steps.map(({ title, text }, index) => <li key={title}>
        <span aria-hidden="true">{index + 1}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
    </section>
    {!standaloneDemo && !!metrics.data?.completed && <section className="shell landing-impact">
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
    ['Fulfilled requests', data.completed.toLocaleString()],
    ['Active volunteers', data.volunteers.toLocaleString()],
    ['Estimated time contributed', data.minutes.toLocaleString() + ' min'],
    ['Completion rate', data.completionRate === null ? '—' : data.completionRate + '%'],
  ] as const : [];

  return <div className="shell page">
    <PageHeading title="Community impact">{isDemo ? 'Based on fictional requests in this demo.' : 'Confirmed volunteering activity across campus.'}</PageHeading>
    {loading && <Loading />}
    {error && <Feedback>{error} <button className="text-button" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></Feedback>}
    {data && <>
      <div className="stats-grid">{stats.map(([name, value]) => <article className="stat" key={name}>
        <h2>{name}</h2><strong>{value}</strong>
      </article>)}</div>
      <div className="impact-layout">
        <section className="breakdown"><h2>Completed requests by category</h2>
          {categories.map((category) => {
            const count = data.categories.find((item) => item.category === category)?.count ?? 0;
            return <div className="bar-row" key={category}>
              <div><span>{categoryNames[category]}</span><strong>{count}</strong></div>
              <progress aria-label={categoryNames[category]} value={count} max={Math.max(data.completed, 1)} />
            </div>;
          })}
        </section>
        <aside className="safety-panel">
          <h2>How we count</h2>
          <p>Fulfilled requests have been confirmed by the requester. Active volunteers have at least one confirmed completion.</p>
          <p>Estimated time adds the original durations of completed requests. Completion rate divides completed requests by all closed requests, including cancellations. Requests still in progress are excluded.</p>
        </aside>
      </div>
    </>}
  </div>;
}

const activityTabs = ['All activity', 'Posted', 'Accepted', 'Awaiting confirmation', 'Completed'] as const;

export function Activities() {
  const { source, base, viewer, loading: viewerLoading, sessionError, revision } = useApp();
  const [tab, setTab] = useState<(typeof activityTabs)[number]>('All activity');
  const [retry, setRetry] = useState(0);
  const userId = viewer?.id;
  const load = useCallback(() => userId ? source.activity() : Promise.resolve({ items: [] }), [source, userId]);
  const { data, loading, error } = useResource(load, revision + retry);

  if (viewerLoading) return <div className="shell page"><Loading /></div>;
  if (sessionError) return <div className="shell page"><Feedback>{sessionError}</Feedback></div>;
  if (!viewer) return <AccountGate title="My activities" />;
  const items = data?.items.filter((item) => {
    if (tab === 'All activity') return true;
    if (tab === 'Posted') return item.role === 'requester' && ['OPEN', 'CLAIMED', 'CANCELLED'].includes(item.status);
    if (tab === 'Accepted') return item.role === 'volunteer' && item.status === 'CLAIMED';
    if (tab === 'Awaiting confirmation') return item.status === 'AWAITING_CONFIRMATION';
    return item.status === 'COMPLETED';
  });
  return <div className="shell page">
    <PageHeading title="My activities">
      Requests you’ve posted and tasks you’ve accepted.
    </PageHeading>
    <div className="activity-tabs" role="group" aria-label="Filter activities">
      {activityTabs.map((name) => <button type="button" aria-pressed={tab === name} key={name} onClick={() => setTab(name)}>{name}</button>)}
    </div>
    {loading && <Loading />}
    {error && <Feedback>{error} <button className="text-button" type="button" onClick={() => setRetry((value) => value + 1)}>Retry</button></Feedback>}
    {items && (items.length ? <div className="activity-list">{items.map((item) => <article className="activity" key={item.id}>
      <div className="activity-title"><h2>{item.title}</h2>
        <p>{item.role === 'requester' ? 'Your request' : 'Volunteering'} · {item.location} · {item.minutes} min</p>
        <small>Updated {formatDate(item.updatedAt)} IST</small></div>
      <StatusPill status={item.status} />
      <Link className="text-button" to={base + '/requests/' + item.id}>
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
