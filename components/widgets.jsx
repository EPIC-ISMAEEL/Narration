import Link from 'next/link';
import { ArrowUpRight, Bell, Upload, Pause, MoreHorizontal, ChevronLeft, ChevronRight, MapPin, Phone, Mail } from 'lucide-react';
import { Card, Avatar, Badge } from './ui';
import { cn } from '@/lib/utils';

const Dots = () => <MoreHorizontal size={18} className="text-black/30" />;

/* Small stat tile: icon, big number, label (reference: top row of the dashboard) */
export function StatCard({ icon: Icon, value, label, href }) {
  const body = (
    <Card tone="soft" className="h-full !p-4">
      <div className="flex items-start justify-between"><Icon size={22} strokeWidth={1.6} /><Dots /></div>
      <p className="mt-4 text-2xl font-semibold">{value}</p>
      <p className="text-xs text-black/55">{label}</p>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/* Dark card with two tall stacked bars ("Sales statistics") */
export function BarsCard({ title, sub, big, bigLabel, bars }) {
  const max = Math.max(1, ...bars.map((b) => b.a + b.b));
  return (
    <Card dark className="flex flex-col justify-between !p-5">
      <div className="flex items-start justify-between gap-3">
        <div><p className="font-medium">{title}</p><p className="text-xs text-white/50">{sub}</p></div>
      </div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <div><p className="text-xs text-white/50">{bigLabel}</p><p className="text-5xl font-semibold leading-none">{big}</p></div>
        <div className="flex h-36 flex-1 items-end justify-end gap-2">
          {bars.slice(0, 4).map((b) => (
            <div key={b.label} className="flex h-full w-14 flex-col justify-end rounded-2xl bg-white/10 p-1" title={`${b.label}: ${b.a} done, ${b.b} open`}>
              <p className="mb-1 truncate text-center text-[10px] text-white/60">{b.label}</p>
              <div className="flex flex-col justify-end gap-1" style={{ height: `${Math.max(12, ((b.a + b.b) / max) * 80)}%` }}>
                {b.a > 0 && <div className="rounded-xl bg-mint" style={{ flex: b.a }} />}
                {b.b > 0 && <div className="rounded-xl bg-lilac" style={{ flex: b.b }} />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

/* Mint card with half-ring gauge ("Current balance") */
export function GaugeCard({ title, value, sub, pct, note }) {
  const r = 78, len = Math.PI * r;
  const arc = `M ${100 - r} 100 A ${r} ${r} 0 0 1 ${100 + r} 100`;
  return (
    <Card tone="mint" className="flex flex-col justify-between">
      <div className="flex items-center justify-between"><p className="font-medium">{title}</p><span className="rounded-full bg-white/60 p-2"><ArrowUpRight size={14} /></span></div>
      <div className="relative mx-auto mt-3 w-full max-w-[260px]">
        <svg viewBox="0 0 200 110" className="w-full">
          <defs><pattern id="gh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="5" fill="#0e0e0e" opacity=".55" /></pattern></defs>
          <path d={arc} fill="none" stroke="rgba(0,0,0,.12)" strokeWidth="22" strokeLinecap="round" />
          <path d={arc} fill="none" stroke="url(#gh)" strokeWidth="22" />
          <path d={arc} fill="none" stroke="#0e0e0e" strokeWidth="22" strokeLinecap="round" strokeDasharray={`${(Math.min(100, pct) / 100) * len} ${len}`} />
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center"><p className="text-3xl font-semibold leading-none">{value}</p><p className="text-xs text-black/60">{sub}</p></div>
      </div>
      {note && <p className="mt-3 text-xs text-black/60">{note}</p>}
    </Card>
  );
}

/* White "your score" gauge with dashed remainder */
export function ScoreGauge({ title = 'Your score', value, max = 5, caption }) {
  const r = 70, len = Math.PI * r, p = Math.min(1, value / max);
  const arc = `M ${100 - r} 100 A ${r} ${r} 0 0 1 ${100 + r} 100`;
  return (
    <Card className="flex flex-col items-center justify-between text-center">
      <div className="relative w-full max-w-[230px]">
        <svg viewBox="0 0 200 105" className="w-full">
          <path d={arc} fill="none" stroke="#d6dde3" strokeWidth="14" strokeDasharray="2 5" />
          <path d={arc} fill="none" stroke="#2fe85c" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${p * len} ${len}`} />
        </svg>
        <div className="absolute inset-x-0 bottom-0"><p className="text-4xl font-semibold leading-none">{value ? value.toFixed(1) : '—'}</p><p className="mt-1 text-xs tracking-wide text-black/45">{title}</p></div>
      </div>
      <p className="mt-4 text-sm text-black/70">{caption}</p>
    </Card>
  );
}

function smooth(pts) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], cx = (x0 + x1) / 2; d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`; }
  return d;
}

/* White line chart with glowing end point ("$145.32 weekly") */
export function LineCard({ title, value, sub, points, className }) {
  const W = 300, H = 110, max = Math.max(1, ...points.map((p) => p.v));
  const xy = points.map((p, i) => [10 + (i * (W - 20)) / Math.max(1, points.length - 1), H - 12 - (p.v / max) * (H - 30)]);
  const last = xy[xy.length - 1];
  return (
    <Card className={className}>
      <div className="flex items-start justify-between"><p className="text-sm text-black/55">{title}</p><Dots /></div>
      <p className="mt-1 text-4xl font-semibold">{value}</p>
      <p className="text-xs text-black/50">{sub}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full">
        <path d={smooth(xy)} fill="none" stroke="#2fe85c" strokeWidth="3" strokeLinecap="round" />
        <circle cx={last[0]} cy={last[1]} r="11" fill="#2fe85c" opacity=".2" /><circle cx={last[0]} cy={last[1]} r="5" fill="#fff" stroke="#2fe85c" strokeWidth="2.5" />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-black/45">{points.map((p) => <span key={p.label}>{p.label}</span>)}</div>
    </Card>
  );
}

/* Lilac card with area sparkline ("Market cap forecast") */
export function MiniArea({ title, value, values }) {
  const W = 200, H = 70, max = Math.max(1, ...values);
  const xy = values.map((v, i) => [(i * W) / Math.max(1, values.length - 1), H - 6 - (v / max) * (H - 18)]);
  return (
    <Card tone="lilac" className="flex flex-col justify-between">
      <div className="flex items-start justify-between"><p className="text-xs text-black/60">{title}</p><ArrowUpRight size={16} /></div>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full">
        <defs><pattern id="ah" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.5" height="4" fill="#0e0e0e" opacity=".35" /></pattern></defs>
        <path d={`${smooth(xy)} L${W},${H} L0,${H} Z`} fill="url(#ah)" /><path d={smooth(xy)} fill="none" stroke="#0e0e0e" strokeWidth="2" />
        <circle cx={xy.at(-1)[0] - 3} cy={xy.at(-1)[1]} r="4.5" fill="#2fe85c" stroke="#0e0e0e" strokeWidth="1.5" />
      </svg>
    </Card>
  );
}

/* Mint card with hatched progress bar ("BTC price") */
export function ProgressCard({ title, value, delta, pct }) {
  return (
    <Card tone="mint" className="flex flex-col justify-between">
      <div className="flex items-start justify-between"><p className="text-xs text-black/60">{title}</p><ArrowUpRight size={16} /></div>
      <p className="mt-2 text-3xl font-semibold">{value}</p>
      <div className="mt-6 flex items-center gap-3">
        <span className="text-xs font-medium">{delta}</span>
        <div className="hatch relative h-4 flex-1 overflow-hidden rounded-full bg-black/10">
          <div className="absolute inset-y-0 left-0 rounded-full bg-ink" style={{ width: `${Math.min(100, pct)}%` }} />
          <span className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-lilac ring-2 ring-ink" style={{ left: `calc(${Math.min(100, pct)}% - 7px)` }} />
        </div>
      </div>
    </Card>
  );
}

/* Vertical timeline ("Market forecast") */
export function TimelineCard({ title, icon: Icon = Bell, items, empty = 'Nothing coming up.' }) {
  return (
    <Card>
      <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-mint"><Icon size={18} /></span><p className="font-medium">{title}</p></div>
      <ol className="mt-4 space-y-4 border-l border-black/15 pl-5">
        {items.length === 0 && <li className="text-sm text-black/50">{empty}</li>}
        {items.map((it, i) => (
          <li key={i} className="relative">
            <span className={cn('absolute -left-[26px] top-1 h-3 w-3 rounded-full border border-black/30 bg-white', it.active && 'border-ink bg-ink')} />
            <p className="text-sm font-medium">{it.when}</p>
            <p className="text-xs text-black/55">{it.text}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/* Black status card with progress + white button ("Formation status") */
export function StatusCard({ title, status, pct, note, cta, href }) {
  return (
    <div className="rounded-[1.75rem] bg-ink p-5 text-white">
      <p className="text-lg font-medium">{title}</p>
      <p className="text-xs text-white/60">{status}</p>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, pct)}%` }} /></div>
      <p className="mt-4 text-center text-xs text-white/70">{note}</p>
      {cta && <Link href={href} className="mt-3 block rounded-2xl bg-white py-2.5 text-center text-sm font-medium text-ink">{cta}</Link>}
    </div>
  );
}

/* Black upload/progress pill ("75% Uploading") */
export function UploadCard({ pct, title, note, href }) {
  const body = (
    <div className="rounded-[1.75rem] bg-ink p-5 text-white">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full ring-1 ring-white/40"><Upload size={20} /></span>
        <div className="min-w-0 flex-1"><p className="truncate text-sm"><span className="font-semibold">{pct}%</span> <span className="text-white/60">{title}</span></p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-live" style={{ width: `${pct}%` }} /></div></div>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15"><Pause size={14} /></span>
      </div>
      <p className="mt-4 text-center text-sm text-white/80">{note}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/* To-do list with black square icons */
export function TodoCard({ title = 'To-do list', items, empty = 'You are all caught up.' }) {
  return (
    <Card tone="soft" className="!bg-transparent !p-1">
      <p className="mb-3 font-medium">{title}</p>
      <div className="space-y-3">
        {items.length === 0 && <p className="text-sm text-black/50">{empty}</p>}
        {items.map((it, i) => (
          <Link key={i} href={it.href || '#'} className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ink text-white"><it.icon size={18} /></span>
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{it.title}</span><span className="block truncate text-xs text-black/50">{it.sub}</span></span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

/* Recent emails / messages list */
export function RecentList({ title, rows, empty = 'No messages yet.' }) {
  return (
    <Card tone="soft">
      <p className="mb-3 font-medium">{title}</p>
      <div className="space-y-3">
        {rows.length === 0 && <p className="text-sm text-black/50">{empty}</p>}
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-3 text-sm">
            <Avatar name={r.name} tone={i % 2 ? 'lilac' : 'mint'} />
            <span className="w-28 shrink-0 truncate text-black/60">{r.name}</span>
            <span className="min-w-0 flex-1 truncate">{r.text}</span>
            <span className="shrink-0 text-xs text-black/45">{r.time}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

/* Month calendar with dark deadline days and a green "today" dot */
export function CalendarCard({ month, marked = [], prev, next }) {
  const y = month.getUTCFullYear(), m = month.getUTCMonth();
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay(), days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const now = new Date(), isNow = now.getUTCFullYear() === y && now.getUTCMonth() === m;
  const set = new Set(marked.map((d) => new Date(d)).filter((d) => d.getUTCFullYear() === y && d.getUTCMonth() === m).map((d) => d.getUTCDate()));
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <Card>
      <div className="flex items-center justify-between">
        <Link href={prev} className="rounded-full p-1.5 ring-1 ring-black/10" aria-label="Previous month"><ChevronLeft size={14} /></Link>
        <p className="text-sm font-medium">{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
        <Link href={next} className="rounded-full p-1.5 ring-1 ring-black/10" aria-label="Next month"><ChevronRight size={14} /></Link>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-y-1 text-center text-[11px] text-black/45">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="mt-1 grid grid-cols-7 gap-y-1 text-center text-sm">
        {cells.map((d, i) => (
          <span key={i} className="flex flex-col items-center">
            <span className={cn('flex h-8 w-8 items-center justify-center rounded-full', set.has(d) && 'bg-ink text-white')}>{d}</span>
            <span className={cn('h-1 w-1 rounded-full', isNow && d === now.getUTCDate() ? 'bg-live' : 'bg-transparent')} />
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-black/45">Dark days have a deadline.</p>
    </Card>
  );
}

/* Four date tiles (21 Monday …) */
export function DateChips({ days }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {days.map((d) => (
        <div key={d.date} className={cn('rounded-2xl p-3 text-center shadow-sm', d.busy ? 'bg-ink text-white' : 'bg-white')}>
          <p className="text-xl font-semibold">{d.num}</p><p className={cn('text-[10px]', d.busy ? 'text-white/60' : 'text-black/45')}>{d.wd}</p>
        </div>
      ))}
    </div>
  );
}

/* Chips card ("Labels") */
export function LabelsCard({ title, labels, active = [] }) {
  return (
    <Card>
      <div className="flex items-center justify-between"><p className="text-sm font-medium">{title}</p><Dots /></div>
      <div className="mt-3 flex flex-wrap gap-2">
        {labels.length === 0 && <p className="text-sm text-black/50">None yet.</p>}
        {labels.map((l) => <span key={l} className={cn('rounded-full px-3 py-1 text-xs ring-1 ring-black/10', active.includes(l) ? 'bg-ink text-white ring-0' : 'bg-white')}>{l}</span>)}
      </div>
    </Card>
  );
}

/* Count list ("Notification  Liability 07") */
export function NotifyCard({ title, rows }) {
  return (
    <Card>
      <div className="flex items-center justify-between"><p className="text-sm font-medium">{title}</p><Dots /></div>
      <div className="mt-2 divide-y divide-black/10">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between py-2.5 text-sm"><span className="text-black/70">{r.label}</span><span className="rounded-lg bg-black/[.06] px-2 py-0.5 text-xs font-medium">{String(r.count).padStart(2, '0')}</span></div>
        ))}
      </div>
    </Card>
  );
}

/* Small alert card with bell ("Payment") */
export function AlertCard({ title, text, href }) {
  const body = (
    <Card className="!p-4">
      <div className="flex items-center justify-between"><p className="font-medium">{title}</p><Bell size={16} /></div>
      <p className="mt-1 text-xs text-black/55">{text}</p>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/* Person card ("Jay Vaughn · Manager") */
export function ProfileCard({ user, extra }) {
  return (
    <Card>
      <div className="flex items-center gap-4">
        <Avatar name={user.name} size={64} />
        <div className="min-w-0">
          <p className="text-lg font-semibold">{user.name}</p>
          <p className="text-xs text-black/55">{user.designation} · {user.department}</p>
          <div className="mt-1"><Badge tone={user.role === 'admin' ? 'dark' : user.role === 'leader' ? 'purple' : 'green'}>{{ admin: 'Admin', leader: 'Project leader', member: 'Team member' }[user.role]}</Badge></div>
        </div>
      </div>
      <div className="mt-4 space-y-1.5 text-xs text-black/60">
        <p className="flex items-center gap-2"><Mail size={13} />{user.email}</p>
        <p className="flex items-center gap-2"><MapPin size={13} />{user.employeeId} · {user.department}</p>
        {extra && <p className="flex items-center gap-2"><Phone size={13} />{extra}</p>}
      </div>
    </Card>
  );
}

/* Dark feature card with progress (the "Yokohama" card, without a photo) */
export function FeatureCard({ title, text, pct, href }) {
  const body = (
    <div className="relative min-h-[220px] overflow-hidden rounded-[1.75rem] bg-gradient-to-b from-[#3a3f44] to-ink p-5 text-white">
      <svg viewBox="0 0 300 120" className="absolute inset-x-0 bottom-0 w-full opacity-40"><path d="M0 120 L60 55 L95 80 L150 20 L210 85 L250 50 L300 100 L300 120Z" fill="#fff" opacity=".25" /><path d="M0 120 L40 90 L100 105 L170 70 L240 100 L300 80 L300 120Z" fill="#fff" opacity=".2" /></svg>
      <p className="relative text-lg font-semibold leading-snug">{title}</p>
      <p className="relative mt-1 text-xs text-white/65">{text}</p>
      <div className="relative mt-16 h-1 rounded-full bg-white/25"><div className="h-full rounded-full bg-live" style={{ width: `${Math.min(100, pct)}%` }} /></div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/* Feedback / article card with portrait */
export function QuoteCard({ name, title, text, date }) {
  return (
    <Card className="flex gap-4">
      <Avatar name={name} size={56} tone="lilac" />
      <div className="min-w-0"><p className="font-semibold">{title}</p><p className="mt-1 line-clamp-3 text-sm text-black/65">{text}</p><p className="mt-2 text-sm font-medium">{name}</p><p className="text-xs text-black/45">{date}</p></div>
    </Card>
  );
}

/* Row of quick-action icons ("tab bar" card) */
export function QuickLinks({ items }) {
  return (
    <Card className="!p-2"><div className="flex justify-around">{items.map(({ href, icon: I, label }) => <Link key={href} href={href} title={label} aria-label={label} className="rounded-2xl p-3 text-black/50 hover:bg-black/5 hover:text-ink"><I size={20} /></Link>)}</div></Card>
  );
}
