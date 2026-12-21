import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Accessibility, ArrowRight, BookOpen, Clock3, HandHeart, HeartHandshake,
  Leaf, MapPin, PackageCheck, Shapes, CircleAlert, Inbox, ImagePlus, X,
} from 'lucide-react';
import { categoryNames, imageMaxBytes, imageTypes, statusNames } from '@microvolunteer/shared';
import type { Category, RequestCard, Status } from '@microvolunteer/shared';

const icons = {
  environment: Leaf, essential: PackageCheck, academic: BookOpen,
  community: HeartHandshake, accessibility: Accessibility, other: Shapes,
};

export function CategoryIcon({ category, size = 20 }: { category: Category; size?: number }) {
  const Icon = icons[category];
  return <Icon size={size} aria-hidden="true" />;
}

export function Brand({ to = '/' }: { to?: string }) {
  return <Link className="brand" to={to}>
    <span className="brand-icon"><HandHeart size={23} strokeWidth={2} aria-hidden="true" /></span>
    <span>Micro<span className="brand-accent">Volunteer</span></span>
  </Link>;
}

export function StatusPill({ status, deadline }: { status: Status; deadline?: string | null }) {
  const expired = status === 'OPEN' && !!deadline && Date.parse(deadline) <= Date.now();
  return <span className={'status status-' + (expired ? 'expired' : status.toLowerCase())}>
    <span aria-hidden="true" />{expired ? 'Past deadline' : statusNames[status]}
  </span>;
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value));
}

export function RequestCardView({ item, base }: { item: RequestCard; base: string }) {
  return <article className="request-card">
    <Link className="request-card-link" to={base + '/requests/' + item.id}>
      <div className={'card-visual palette-' + item.category}>
        {item.imageUrl
          ? <img src={item.imageUrl} alt="" loading="lazy" />
          : <span className="card-placeholder"><CategoryIcon category={item.category} size={32} /></span>}
        <StatusPill status={item.status} deadline={item.deadline} />
      </div>
      <div className="request-card-content">
        <span className={'category-text category-' + item.category}><CategoryIcon category={item.category} size={15} />{categoryNames[item.category]}</span>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <div className="card-meta">
          <span><MapPin size={16} aria-hidden="true" />{item.location}</span>
          <span><Clock3 size={16} aria-hidden="true" />{item.minutes} min</span>
          <ArrowRight className="card-arrow" size={18} aria-hidden="true" />
        </div>
      </div>
    </Link>
  </article>;
}

export function Feedback({ children, success = false }: { children: ReactNode; success?: boolean }) {
  return <div className={'feedback ' + (success ? 'feedback-success' : 'feedback-error')} role={success ? 'status' : 'alert'}>
    {!success && <CircleAlert size={19} aria-hidden="true" />}{children}
  </div>;
}

export function Loading() { return <p className="loading" role="status"><span />Loading…</p>; }

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="empty"><span className="square-icon"><Inbox size={24} aria-hidden="true" /></span>
    <h3>{title}</h3><p>{children}</p>{action}
  </div>;
}

export function PageHeading({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <header className="page-heading">
    <div><h1>{title}</h1>{children && <p>{children}</p>}</div>{action}
  </header>;
}

export function TimeChoices({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <div className="time-choices" aria-label="Available time">
    {['', '5', '15', '30', '60'].map((time) =>
      <button className="time-chip" type="button" key={time} aria-pressed={value === time} onClick={() => onChange(time)}>
        {time ? time + ' min' : 'Any duration'}
      </button>)}
  </div>;
}

export function ImageInput({ id, file, onChange }: { id: string; file?: File; onChange: (file?: File) => void }) {
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<{ file: File; url: string }>();
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return <div className="image-input">
    <label htmlFor={id} className="image-drop">
      {file && preview?.file === file ? <img src={preview.url} alt="Selected photo preview" /> : <ImagePlus size={25} aria-hidden="true" />}
      <span><strong>{file ? file.name : 'Choose an image'}</strong><small>JPEG, PNG or WebP · up to 5 MB</small></span>
      <input type="file" className="sr-only" id={id} accept={imageTypes.join(',')}
        onChange={(event) => {
          const picked = event.target.files?.[0];
          if (!picked) return;
          if (picked.size > imageMaxBytes || !imageTypes.some((type) => type === picked.type)) {
            setError('Choose a JPEG, PNG or WebP image under 5 MB.');
          } else { setError(''); onChange(picked); }
          event.target.value = '';
        }}
      />
    </label>
    {file && <button type="button" className="text-button" onClick={() => { onChange(undefined); setError(''); }}><X size={16} aria-hidden="true" /> Remove image</button>}
    {error && <Feedback>{error}</Feedback>}
  </div>;
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');
}
