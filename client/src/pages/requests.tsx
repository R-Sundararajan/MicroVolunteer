import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, CalendarDays, ChevronDown, Clock3, Flag, LockKeyhole,
  Mail, MapPin, Phone, Search, SlidersHorizontal, X,
} from 'lucide-react';
import {
  actionMessages, actionNames, categories, categoryNames, createRequestSchema, filterSchema,
  locations, reasons, safetyRules,
} from '@microvolunteer/shared';
import type { Action, RequestDetail } from '@microvolunteer/shared';
import { useApp, useResource } from '../lib/state';
import { errorMessage } from '../lib/api';
import {
  CategoryIcon, Empty, Feedback, formatDate, ImageInput, initials, Loading,
  PageHeading, RequestCardView, StatusPill, TimeChoices,
} from '../ui';
import { AccountGate } from './account';

export function Explore() {
  const { source, base, revision } = useApp();
  const [params, setParams] = useSearchParams();
  const result = filterSchema.safeParse(Object.fromEntries(params));
  const filters = result.success ? result.data : filterSchema.parse({});
  const key = JSON.stringify(filters);
  const load = useCallback(() => source.list(filterSchema.parse(JSON.parse(key))), [source, key]);
  const [showFilters, setShowFilters] = useState(false);
  const [retry, setRetry] = useState(0);
  const activeFeed = useResource(load, revision + retry);
  const activeFilters = [filters.category, filters.location, filters.status !== 'open'].filter(Boolean).length;
  function update(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (name !== 'page') next.delete('page');
    if (value) next.set(name, value); else next.delete(name);
    if (name === 'time') next.delete('status');
    setParams(next);
  }
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update('q', String(new FormData(event.currentTarget).get('q') ?? '').trim());
  }

  return <div className="shell page">
    <PageHeading title="Explore requests">
      Browse requests from the SSN campus community.
    </PageHeading>
    <section className="availability" aria-label="Time-based volunteering">
      <h2><Clock3 size={19} aria-hidden="true" /> How much time do you have?</h2>
      <TimeChoices value={filters.time ?? ''} onChange={(time) => update('time', time)} />
    </section>
    <div className="feed-toolbar">
      <form className="search-box" role="search" key={filters.q ?? ''} onSubmit={search}>
        <Search size={19} aria-hidden="true" /><input type="search" aria-label="Search requests" maxLength={100} name="q" placeholder="Search requests" defaultValue={filters.q} />
        {filters.q && <button className="icon-button" type="button" onClick={() => update('q', '')} aria-label="Clear search"><X size={17} /></button>}
        <button className="button button-primary button-small">Search</button>
      </form>
      <button className="button button-outline filter-toggle" type="button" aria-expanded={showFilters} aria-controls="feed-filters" onClick={() => setShowFilters(!showFilters)}>
        <SlidersHorizontal size={17} aria-hidden="true" /> Filters{activeFilters ? ' (' + activeFilters + ')' : ''}
      </button>
    </div>
    <div className="feed-layout">
      <aside id="feed-filters" className={'filter-panel' + (showFilters ? ' filter-panel-visible' : '')} aria-label="Request filters">
        <div className="filter-header"><h2>Filters</h2>
          <button className="text-button" type="button" onClick={() => setParams({})}>Clear filters</button></div>
        <label>Category<select value={filters.category ?? ''} onChange={(event) => update('category', event.target.value)}>
          <option value="">All categories</option>
          {categories.map((item) => <option key={item} value={item}>{categoryNames[item]}</option>)}
        </select></label>
        <label>Campus location<select value={filters.location ?? ''} onChange={(event) => update('location', event.target.value)}>
          <option value="">All locations</option>{locations.map((item) => <option key={item}>{item}</option>)}
        </select></label>
        <label>Status<select value={filters.time ? 'open' : filters.status} disabled={!!filters.time} onChange={(event) => update('status', event.target.value)}>
          <option value="open">Open requests</option><option value="all">All statuses</option><option value="completed">Completed</option>
        </select>{filters.time && <small>Time filters show open requests.</small>}</label>
        <button className="button button-outline button-small filter-toggle" type="button" onClick={() => setShowFilters(false)}>
          Done <ChevronDown size={16} aria-hidden="true" />
        </button>
      </aside>
      <section className="feed-results" aria-label="Request results">
        <div className="results-top"><div><h2>{filters.status === 'open' || filters.time ? 'Available requests' : filters.status === 'completed' ? 'Completed requests' : 'All requests'}</h2>
          {activeFeed.data && <p className="results-count" role="status">{activeFeed.data.items.length} shown</p>}</div>
          <label className="sort-label"><span>Sort by</span><select value={filters.sort} onChange={(event) => update('sort', event.target.value)}>
            <option value="newest">Newest first</option><option value="deadline">Earliest deadline</option><option value="duration">Shortest duration</option>
          </select></label></div>
        {activeFeed.loading && <Loading />}
        {activeFeed.error && <Feedback>{activeFeed.error} <button type="button" className="text-button" onClick={() => setRetry((value) => value + 1)}>Retry</button></Feedback>}
        {activeFeed.data && (activeFeed.data.items.length
          ? <div className="request-grid">{activeFeed.data.items.map((item) => <RequestCardView key={item.id} item={item} base={base} />)}</div>
          : <Empty title="No requests found" action={params.size
            ? <button type="button" className="button button-outline" onClick={() => setParams({})}>Clear filters</button>
            : <Link to={base ? base + '/post' : '/demo/explore'} className="button button-outline">{base ? 'Post a request' : 'Try the interactive demo'}</Link>}>
            {params.size ? 'Try a longer time window or change your filters.' : 'New requests will appear here when someone asks for help.'}
          </Empty>)}
        {activeFeed.data && (filters.page > 1 || activeFeed.data.hasMore) && <div className="pagination">
          <button className="button button-outline" disabled={filters.page <= 1} onClick={() => update('page', String(filters.page - 1))}><ArrowLeft size={17} /> Previous</button>
          <span>Page {filters.page}</span>
          <button className="button button-outline" disabled={!activeFeed.data.hasMore} onClick={() => update('page', String(filters.page + 1))}>Next <ArrowRight size={17} /></button>
        </div>}
      </section>
    </div>
  </div>;
}

export function PostRequest() {
  const { viewer, loading, sessionError, isDemo, source, base } = useApp();
  const navigate = useNavigate();
  const [file, setFile] = useState<File>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const deadline = String(data.get('deadline') ?? '');
    if (deadline) data.set('deadline', new Date(deadline).toISOString());
    const checked = createRequestSchema.safeParse(Object.fromEntries(data));
    if (!checked.success) { setError(checked.error.issues[0].message); return; }
    if (file) data.set('image', file);
    setError(''); setBusy(true);
    try {
      const { id } = await source.create(data);
      navigate(base + '/requests/' + id, { state: { success: 'Your request has been posted.' } });
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  if (loading) return <div className="shell page"><Loading /></div>;
  if (sessionError) return <div className="shell page"><Feedback>{sessionError}</Feedback></div>;
  if (!viewer?.name) return <AccountGate title="Post a request" />;
  return <div className="shell page form-page">
    <PageHeading title="Post a request">Describe one task a volunteer can help with on campus.</PageHeading>
    <div className={isDemo ? 'single-form' : 'form-layout posting-layout'}>
      {!isDemo && <aside className="posting-notes"><details className="safety-panel safety-guide"><summary>Safety and privacy</summary>
        <ul>{safetyRules.map((rule) => <li key={rule}>{rule}</li>)}</ul></details></aside>}
      <form className="stack-form request-form" onSubmit={submit}>
        <label>Title<input name="title" required minLength={5} maxLength={90} placeholder="e.g. Sort books for the donation shelf" /></label>
        <label>Description<textarea name="description" required minLength={20} maxLength={1200} rows={5} placeholder="Describe the task, what’s ready and where to meet in a public campus area." /></label>
        <div className="form-row">
          <label>Category<select name="category" required defaultValue=""><option value="" disabled>Choose a category</option>{categories.map((item) =>
            <option value={item} key={item}>{categoryNames[item]}</option>)}</select></label>
          <label>Campus location<select name="location" required defaultValue=""><option value="" disabled>Choose a location</option>{locations.map((item) =>
            <option key={item}>{item}</option>)}</select></label>
        </div>
        <div className="form-row">
          <label>Estimated minutes<input name="minutes" type="number" min={1} max={240} required placeholder="e.g. 15" /></label>
          <label>Deadline <span className="optional">optional · local time</span><input type="datetime-local" name="deadline" /></label>
        </div>
        <div><p className="field-title">Request photo <span className="optional">optional</span></p><ImageInput id="request-photo" file={file} onChange={setFile} /></div>
        {isDemo ? <>
          <input type="hidden" name="contactMethod" value="email" />
          <input type="hidden" name="safe" value="true" />
        </> : <>
          <label>Contact method<select name="contactMethod" defaultValue={viewer.contactMethod}>
            <option value="email">Campus email</option>
            <option value="phone" disabled={!viewer.phone}>Phone{viewer.phone ? '' : ' · add in profile'}</option>
          </select><small>Shared with the assigned volunteer while the request is active.</small></label>
          <label className="check-label"><input type="checkbox" name="safe" value="true" required /> <span>I’ve checked that my request follows the safety and privacy guidelines.</span></label>
        </>}
        {error && <Feedback>{error}</Feedback>}
        <div className="form-actions"><Link to={base + '/explore'} className="button button-outline">Cancel</Link>
          <button className="button button-primary" disabled={busy}>{busy ? 'Posting…' : 'Post request'}</button></div>
      </form>
    </div>
  </div>;
}

function RequestActions({ details, reload, notice }: { details: RequestDetail; reload: () => void; notice?: string }) {
  const { source, viewer, isDemo } = useApp();
  const [success, setSuccess] = useState(notice ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File>();
  const [submitting, setSubmitting] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState(false);
  const [confirmAction, setConfirmAction] = useState<Action>();

  async function act(action: Action) {
    if ((action === 'cancel' || action === 'release') && confirmAction !== action) {
      setConfirmAction(action); return;
    }
    setError(''); setSuccess(''); setBusy(true);
    try {
      await source.act(details.id, action, file);
      setSuccess(actionMessages[action]); setSubmitting(false); setFile(undefined); setConfirmAction(undefined); reload();
    } catch (error) { setError(errorMessage(error)); reload(); }
    finally { setBusy(false); }
  }

  async function report(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError(''); setSuccess(''); setBusy(true);
    try {
      await source.report(details.id, { reason: String(data.get('reason')), details: String(data.get('details') ?? '') });
      setReported(true); setReporting(false); setSuccess(isDemo ? 'Report saved.' : 'Report submitted for review.');
    } catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  return <section className="action-panel" aria-label="Request actions" aria-busy={busy}>
    <h2>{details.role === 'requester' ? 'Manage your request' : details.role === 'volunteer' ? 'Your volunteering task' : details.status === 'OPEN' ? 'Volunteer' : 'Request status'}</h2>
    {details.actions.length === 0 && !viewer && details.status === 'OPEN' && !isDemo && (!details.deadline || Date.parse(details.deadline) > Date.now()) &&
      <Link className="button button-primary" to={'/signin?next=' + encodeURIComponent('/requests/' + details.id)}>Sign in to accept</Link>}
    {details.actions.length === 0 && viewer && !viewer.name && details.status === 'OPEN' && !isDemo &&
      <Link className="button button-primary" to="/profile">Complete your profile</Link>}
    {!details.actions.length && details.status === 'COMPLETED' && <p>The requester has confirmed completion.</p>}
    {!details.actions.length && details.status === 'CANCELLED' && <p>The requester cancelled this task.</p>}
    {!details.actions.length && details.status === 'OPEN' && details.deadline && Date.parse(details.deadline) <= Date.now() && <p>The deadline has passed.</p>}
    {details.status === 'CLAIMED' && details.role !== 'volunteer' && <p>A volunteer has accepted this task.</p>}
    {details.status === 'AWAITING_CONFIRMATION' && <p>{details.role === 'requester' ? 'Review the work and confirm completion or ask the volunteer to continue.' : 'The work has been submitted for confirmation.'}</p>}
    {details.actions.filter((action) => action !== 'submit' || !submitting).map((action) =>
      <button key={action} type="button" className={'button ' + (['claim', 'submit', 'confirm'].includes(action) ? 'button-primary' : 'button-outline')}
        disabled={busy} onClick={() => action === 'submit' ? setSubmitting(true) : void act(action)}>
        {actionNames[action]}
      </button>)}
    {confirmAction && <div className="inline-confirm">
      <p>{confirmAction === 'cancel' ? 'Cancel this open request?' : 'Release this request so another volunteer can accept it?'}</p>
      <button className="button button-primary button-small" disabled={busy} onClick={() => void act(confirmAction)}>Yes, {confirmAction} request</button>
      <button className="text-button" type="button" onClick={() => setConfirmAction(undefined)}>Keep request</button>
    </div>}
    {submitting && details.actions.includes('submit') && <form className="stack-form" onSubmit={(event) => { event.preventDefault(); void act('submit'); }}>
      <div><p className="field-title">Completion photo <span className="optional">optional</span></p>
        <ImageInput id="completion-photo" file={file} onChange={setFile} /></div>
      <button className="button button-primary" disabled={busy}>{busy ? 'Sending…' : 'Send to requester'}</button>
      <button type="button" className="text-button" onClick={() => { setSubmitting(false); setFile(undefined); }}>Back</button>
    </form>}
    {success && <Feedback success>{success}</Feedback>}
    {error && <Feedback>{error}</Feedback>}
    {!reporting && !reported && <button className="text-button report-link" type="button" onClick={() => setReporting(true)}><Flag size={16} aria-hidden="true" /> Report request</button>}
    {reporting && (viewer ? <form className="stack-form report-form" onSubmit={report}>
      <label>Reason<select name="reason" required defaultValue=""><option disabled value="">Select a reason</option>{reasons.map((reason) => <option key={reason}>{reason}</option>)}</select></label>
      <label>Details <span className="optional">optional</span><textarea name="details" rows={3} maxLength={500} /></label>
      <button className="button button-primary" disabled={busy}>Submit report</button>
      <button type="button" className="text-button" onClick={() => setReporting(false)}>Cancel report</button>
    </form> : <div className="report-form"><Link className="text-button" to={'/signin?next=' + encodeURIComponent('/requests/' + details.id)}>Sign in to submit a report</Link>
      <button className="text-button" type="button" onClick={() => setReporting(false)}>Close</button></div>)}
  </section>;
}

export function RequestPage() {
  const { source, base, isDemo, revision, viewer } = useApp();
  const { state } = useLocation();
  const { id = '' } = useParams();
  const [reloadToken, setReloadToken] = useState(0);
  const actor = isDemo ? viewer?.id : undefined;
  const load = useCallback(() => isDemo && !actor ? Promise.resolve(null) : source.detail(id), [source, id, isDemo, actor]);
  const resource = useResource(load, revision + reloadToken, true);
  const details = resource.data;

  return <div className="shell page request-page">
    <Link className="back-link" to={base + '/explore'}><ArrowLeft size={17} aria-hidden="true" /> Back to Explore</Link>
    {!details && resource.loading && <Loading />}
    {resource.error && <Feedback>{resource.error} <button type="button" className="text-button" onClick={() => setReloadToken((value) => value + 1)}>Retry</button></Feedback>}
    {details && <div className="detail-layout">
      <article className="detail-article">
        <header>
          <div className="detail-kicker"><span className={'category-text category-' + details.category}><CategoryIcon category={details.category} size={17} />{categoryNames[details.category]}</span><StatusPill status={details.status} deadline={details.deadline} /></div>
          <h1>{details.title}</h1>
          <div className="detail-meta"><span><MapPin size={18} aria-hidden="true" />{details.location}</span><span><Clock3 size={18} aria-hidden="true" />About {details.minutes} minutes</span>
            {details.deadline && <span><CalendarDays size={18} aria-hidden="true" />Due {formatDate(details.deadline)} IST</span>}</div>
        </header>
        <section className="detail-text"><h2>About this request</h2><p>{details.description}</p></section>
        <footer className="requester"><span className="avatar">{initials(details.requesterName)}</span><div><strong>{details.requesterName}</strong>
          <small>{details.requesterAffiliation ?? 'Campus member'} · Posted {formatDate(details.createdAt)} IST</small></div></footer>
      </article>
      <aside className="detail-sidebar">
        <RequestActions key={id + base + (actor ?? '')} details={details} notice={typeof state?.success === 'string' ? state.success : undefined} reload={() => setReloadToken((value) => value + 1)} />
        {(!isDemo || details.contact) && <section className="contact-panel">
          <h2>{isDemo ? 'Contact' : <><LockKeyhole size={19} aria-hidden="true" /> Private coordination</>}</h2>
          {details.contact ? <><p>{details.contact.name}</p>
            {isDemo ? <strong>{details.contact.value}</strong> : <a className="contact-link" href={(details.contact.method === 'phone' ? 'tel:' : 'mailto:') + details.contact.value}>
              {details.contact.method === 'phone' ? <Phone size={17} aria-hidden="true" /> : <Mail size={17} aria-hidden="true" />}{details.contact.value}</a>}</>
            : <p>Only the requester and assigned volunteer can see contact details during an active task.</p>}
        </section>}
      </aside>
      {(details.imageUrl || details.completionImageUrl || (details.role && details.claimedAt)) && <div className="detail-evidence">
        {details.imageUrl && <section className="detail-text"><h2>Request photo</h2><img className="detail-photo" src={details.imageUrl} alt={'Request photo for ' + details.title} /></section>}
        {details.completionImageUrl && <section className="detail-text"><h2>Completion photo</h2><img className="detail-photo" alt="Completion photo from the assigned volunteer" src={details.completionImageUrl} /></section>}
        {details.role && details.claimedAt && <section className="detail-text detail-history"><h2>Activity</h2><ul>
          <li>Accepted {formatDate(details.claimedAt)} IST</li>
          {details.submittedAt && <li>Submitted {formatDate(details.submittedAt)} IST</li>}
          {details.completedAt && <li>Confirmed {formatDate(details.completedAt)} IST</li>}
        </ul></section>}
      </div>}
    </div>}
  </div>;
}
