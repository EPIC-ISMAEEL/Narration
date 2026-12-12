import Link from 'next/link';
import { cn, initials } from '@/lib/utils';

export const Card = ({ className, dark, tone, children }) => (
  <div className={cn('rounded-[1.75rem] p-5', dark ? 'bg-ink text-white' : tone === 'mint' ? 'bg-mint' : tone === 'lilac' ? 'bg-lilac' : tone === 'soft' ? 'bg-mist' : 'bg-white', className)}>{children}</div>
);

export const Badge = ({ tone = 'gray', children }) => (
  <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
    { gray: 'bg-black/[.07] text-black/70', green: 'bg-mint text-ink', purple: 'bg-lilac text-ink', red: 'bg-red-100 text-red-800', dark: 'bg-ink text-white' }[tone])}>{children}</span>
);

export const Avatar = ({ name, size = 36, tone = 'mint' }) => (
  <span style={{ width: size, height: size, fontSize: size * 0.36 }} className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-semibold', tone === 'lilac' ? 'bg-lilac' : tone === 'dark' ? 'bg-ink text-white' : 'bg-mint')}>{initials(name)}</span>
);

export const PageHeader = ({ title, sub, children }) => (
  <div className="mb-6 md:pr-40">
    <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
    {sub && <p className="mt-1 text-sm text-black/55">{sub}</p>}
    {children && <div className="mt-4 flex flex-wrap items-center gap-2">{children}</div>}
  </div>
);

export const LinkBtn = ({ href, children, variant = 'dark' }) => (
  <Link href={href} className={cn('inline-flex rounded-full px-5 py-2.5 text-sm font-medium', variant === 'dark' ? 'bg-ink text-white' : 'bg-white ring-1 ring-black/10')}>{children}</Link>
);

export const Field = ({ label, children, className }) => (
  <div className={className}><label className="f">{label}</label>{children}</div>
);

export const Empty = ({ children }) => <p className="rounded-2xl bg-black/[.04] px-4 py-6 text-center text-sm text-black/50">{children}</p>;

export const Bar = ({ value, max = 100, tone = 'ink', over }) => (
  <div className="h-2 overflow-hidden rounded-full bg-black/10">
    <div className={cn('h-full rounded-full', over ? 'bg-red-500' : tone === 'mint' ? 'bg-mint' : 'bg-ink')} style={{ width: `${Math.min(100, max ? (value / max) * 100 : 0)}%` }} />
  </div>
);

export const FileLinks = ({ files }) =>
  files?.length ? (
    <div className="mt-2 flex flex-wrap gap-2">
      {files.map((f) => <a key={f.id} href={`/api/files/${f.id}`} className="rounded-full bg-black/[.06] px-3 py-1 text-xs hover:bg-black/10">{f.name}</a>)}
    </div>
  ) : null;
