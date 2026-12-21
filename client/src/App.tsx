import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, BarChart3, ClipboardList, Compass, FlaskConical, Plus, PlusCircle, RotateCcw, UserRound } from 'lucide-react';
import { Brand, Empty, initials } from './ui';
import { useApp } from './lib/state';
import { resetDemo, switchDemo } from './lib/demo';
import { Landing, ImpactPage, Activities, Moderation } from './pages/community';
import { Explore, RequestPage, PostRequest } from './pages/requests';
import { ProfilePage, SignIn, Verify } from './pages/account';

function ScrollToPage() {
  const { pathname, hash } = useLocation();
  const previousPath = useRef(pathname);
  useEffect(() => {
    const changed = previousPath.current !== pathname;
    previousPath.current = pathname;
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) { target.scrollIntoView(); return; }
    }
    if (changed) {
      window.scrollTo(0, 0);
      document.getElementById('main')?.focus({ preventScroll: true });
    }
  }, [pathname, hash]);
  return null;
}

function Header() {
  const { base, isDemo, viewer } = useApp();
  const post = base + '/post';
  return <header className="site-header">
    <div className="shell header-inner">
      <Brand to={isDemo ? '/demo/explore' : '/'} />
      <nav className="desktop-nav" aria-label="Main navigation">
        <NavLink to={base + '/explore'}>Explore</NavLink>
        {viewer ? <NavLink to={base + '/activities'}>My activities</NavLink> : <Link to="/#how-it-works">How it works</Link>}
        <NavLink to={base + '/impact'}>Community impact</NavLink>
      </nav>
      <div className="header-actions">
        {viewer
          ? <Link to={base + '/profile'} className="avatar avatar-nav" aria-label="Profile">{viewer.name ? initials(viewer.name) : <UserRound size={18} />}</Link>
          : !isDemo && <Link className="sign-in-link" to="/signin">Sign in</Link>}
        <Link className="button button-primary button-small header-post" to={post}><Plus size={17} aria-hidden="true" /> Post a request</Link>
      </div>
    </div>
  </header>;
}

function MobileNav() {
  const { base } = useApp();
  const items = [
    ['Explore', '/explore', Compass], ['Post request', '/post', PlusCircle],
    ['My activities', '/activities', ClipboardList], ['Profile', '/profile', UserRound],
  ] as const;
  return <nav className="mobile-nav" aria-label="Quick navigation">
    {items.map(([name, path, Icon]) => <NavLink key={path} to={base + path}><Icon size={21} aria-hidden="true" /><span>{name}</span></NavLink>)}
  </nav>;
}

function DemoBanner() {
  const { refresh, viewer } = useApp();
  const [message, setMessage] = useState('');
  const navigate = useNavigate();
  return <aside className="demo-banner" aria-label="Demo controls">
    <div className="shell demo-banner-inner">
      <div className="demo-label"><FlaskConical size={20} aria-hidden="true" /><div><strong>Interactive demo</strong><span>Fictional requests and profiles</span></div></div>
      <div className="demo-controls">
        <label className="demo-role">View as <select value={viewer?.id ?? 'maya'} onChange={(event) => {
          const user = event.target.value === 'arun' ? 'arun' : 'maya';
          switchDemo(user); refresh(); setMessage('Demo profile switched.');
        }}><option value="maya">Maya Nair</option><option value="arun">Arun Kumar</option></select></label>
        <button className="button button-outline button-small" type="button" onClick={() => {
          resetDemo(); refresh(); navigate('/demo/explore'); setMessage('Demo reset.');
        }}><RotateCcw size={15} aria-hidden="true" /><span>Reset</span></button>
        <Link className="demo-exit" to="/"><ArrowLeft size={15} aria-hidden="true" /> Exit<span> demo</span></Link>
      </div>
      <span className="sr-only" role="status">{message}</span>
    </div>
  </aside>;
}

function Footer() {
  const { base } = useApp();
  return <footer className="site-footer"><div className="shell footer-inner">
    <div><Brand to={base ? '/demo/explore' : '/'} /><p>Built for the SSN campus community.</p></div>
    <Link to={base + '/impact'}><BarChart3 size={18} aria-hidden="true" /> Community impact</Link>
    <p>SSN Youth Red Cross Challenge · December 2026</p>
  </div></footer>;
}

export function App() {
  const { isDemo, base } = useApp();
  return <>
    <a className="skip-link" href="#main">Skip to content</a>
    <ScrollToPage />
    <Header />
    {isDemo && <DemoBanner />}
    <main id="main" tabIndex={-1}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/demo" element={<Navigate to="/demo/explore" replace />} />
        {['', '/demo'].flatMap((prefix) => [
          <Route key={prefix + '/explore'} path={prefix + '/explore'} element={<Explore />} />,
          <Route key={prefix + '/requests'} path={prefix + '/requests/:id'} element={<RequestPage />} />,
          <Route key={prefix + '/post'} path={prefix + '/post'} element={<PostRequest />} />,
          <Route key={prefix + '/activities'} path={prefix + '/activities'} element={<Activities />} />,
          <Route key={prefix + '/profile'} path={prefix + '/profile'} element={<ProfilePage />} />,
          <Route key={prefix + '/impact'} path={prefix + '/impact'} element={<ImpactPage />} />,
        ])}
        <Route path="/signin" element={<SignIn />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/reports" element={<Moderation />} />
        <Route path="*" element={<div className="shell page"><Empty title="Page unavailable" action={<Link className="button button-primary" to={base + '/explore'}>Explore requests</Link>}>Check the address or return to Explore.</Empty></div>} />
      </Routes>
    </main>
    <Footer />
    <MobileNav />
  </>;
}
