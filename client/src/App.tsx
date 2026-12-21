import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ChartNoAxesCombined, ClipboardList, Compass, Plus, PlusCircle, UserRound } from 'lucide-react';
import { Brand, Empty, initials } from './ui';
import { useApp } from './lib/state';
import { resetDemo, switchDemo } from './lib/demo';
import { standaloneDemo } from './lib/runtime';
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
  return <header className="site-header">
    <div className="shell header-inner">
      <Brand to={isDemo && !standaloneDemo ? '/demo/explore' : '/'} />
      <nav className="desktop-nav" aria-label="Main navigation">
        <NavLink to={base + '/explore'}>Explore</NavLink>
        <NavLink to={base + '/activities'}>My activities</NavLink>
        <NavLink to={base + '/impact'}>Community impact</NavLink>
      </nav>
      <div className="header-actions">
        {isDemo || viewer
          ? <Link to={base + '/profile'} className="avatar avatar-nav" aria-label={viewer?.name ? 'Profile ' + initials(viewer.name) : 'Profile'}>{viewer?.name ? initials(viewer.name) : <UserRound size={18} aria-hidden="true" />}</Link>
          : <Link className="sign-in-link" to="/signin">Sign in</Link>}
        <Link className="button button-primary button-small header-post" to={base + '/post'}><Plus size={16} aria-hidden="true" /> Post a request</Link>
      </div>
    </div>
  </header>;
}

function MobileNav() {
  const { base } = useApp();
  const items = [
    ['Explore', '/explore', Compass], ['Post', '/post', PlusCircle],
    ['Activities', '/activities', ClipboardList], ['Impact', '/impact', ChartNoAxesCombined],
    ['Profile', '/profile', UserRound],
  ] as const;
  return <nav className="mobile-nav" aria-label="Quick navigation">
    {items.map(([name, path, Icon]) => <NavLink key={path} to={base + path}><Icon size={20} aria-hidden="true" /><span>{name}</span></NavLink>)}
  </nav>;
}

function DemoBanner() {
  const { refresh, viewer } = useApp();
  const [message, setMessage] = useState('');
  const navigate = useNavigate();
  return <aside className="demo-banner" aria-label="Demo controls">
    <div className="shell demo-banner-inner">
      <p className="demo-label"><strong>Interactive demo</strong><span>Fictional data · in this browser only</span></p>
      <div className="demo-controls">
        <label className="demo-role">View as <select value={viewer?.id ?? 'maya'} onChange={(event) => {
          const user = event.target.value === 'arun' ? 'arun' : 'maya';
          switchDemo(user); refresh(); setMessage('Demo profile switched.');
        }}><option value="maya">Maya Nair</option><option value="arun">Arun Kumar</option></select></label>
        <button className="text-button" type="button" onClick={() => {
          resetDemo(); refresh(); navigate('/demo/explore'); setMessage('Demo reset.');
        }}>Reset</button>
        <Link className="demo-exit" to="/">{standaloneDemo ? 'Overview' : 'Exit demo'}</Link>
      </div>
      <span className="sr-only" role="status">{message}</span>
    </div>
  </aside>;
}

function Footer() {
  return <footer className="site-footer"><div className="shell footer-inner">
    <strong>MicroVolunteer</strong>
    <p>SSN Youth Red Cross Challenge · December 2026</p>
  </div></footer>;
}

export function App() {
  const { isDemo, base } = useApp();
  const { pathname } = useLocation();
  return <>
    <a className="skip-link" href="#main" onClick={(event) => {
      event.preventDefault();
      const main = document.getElementById('main');
      main?.focus();
      main?.scrollIntoView();
    }}>Skip to content</a>
    <ScrollToPage />
    <Header />
    {isDemo && pathname !== '/' && <DemoBanner />}
    <main id="main" tabIndex={-1}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/demo" element={<Navigate to="/demo/explore" replace />} />
        {(standaloneDemo ? ['/demo'] : ['', '/demo']).flatMap((prefix) => [
          <Route key={prefix + '/explore'} path={prefix + '/explore'} element={<Explore />} />,
          <Route key={prefix + '/requests'} path={prefix + '/requests/:id'} element={<RequestPage />} />,
          <Route key={prefix + '/post'} path={prefix + '/post'} element={<PostRequest />} />,
          <Route key={prefix + '/activities'} path={prefix + '/activities'} element={<Activities />} />,
          <Route key={prefix + '/profile'} path={prefix + '/profile'} element={<ProfilePage />} />,
          <Route key={prefix + '/impact'} path={prefix + '/impact'} element={<ImpactPage />} />,
        ])}
        {!standaloneDemo && <>
          <Route path="/signin" element={<SignIn />} />
          <Route path="/verify" element={<Verify />} />
          <Route path="/reports" element={<Moderation />} />
        </>}
        <Route path="*" element={<div className="shell page"><Empty title="Page unavailable" action={<Link className="button button-primary" to={base + '/explore'}>Explore requests</Link>}>Check the address or return to Explore.</Empty></div>} />
      </Routes>
    </main>
    <Footer />
    <MobileNav />
  </>;
}
